/**
 * Lấy đầy đủ đơn Shopee để xuất Excel.
 */
const { parseVnDateRangeSec, mapShopeeStatus, toVnDateTime } = require('./helpers');
const { shopGet } = require('./api');

/**
 * Kéo đầy đủ chi tiết đơn hàng Shopee trực tiếp từ API (gồm địa chỉ, SĐT, mã vận đơn, phí sàn, quyết toán)
 * để xuất file Excel đầy đủ cột giống Shopee Seller Center (Order.all)
 */
async function fetchFullOrdersForExport(shopSlot, startDate, endDate) {
  const { fromSec: startSec, toSec: endSec } = parseVnDateRangeSec(startDate, endDate, 7);
  const orderSnSet = new Set();
  const MAX_CHUNK = 14 * 86400;

  for (let tFrom = startSec; tFrom < endSec; tFrom += MAX_CHUNK) {
    const tTo = Math.min(tFrom + MAX_CHUNK, endSec);
    let cursor = '';
    while (true) {
      const listData = await shopGet(shopSlot, '/api/v2/order/get_order_list', {
        time_range_field: 'create_time',
        time_from: tFrom,
        time_to: tTo,
        page_size: 100,
        ...(cursor ? { cursor } : {})
      });
      for (const item of listData.order_list || []) {
        if (item.order_sn) orderSnSet.add(item.order_sn);
      }
      if (!listData.more || !listData.next_cursor) break;
      cursor = listData.next_cursor;
    }
  }

  const orderSns = Array.from(orderSnSet);
  const out = [];

  for (let i = 0; i < orderSns.length; i += 50) {
    const chunk = orderSns.slice(i, i + 50);
    const det = await shopGet(shopSlot, '/api/v2/order/get_order_detail', {
      order_sn_list: chunk.join(','),
      response_optional_fields: [
        'buyer_username', 'item_list', 'total_amount', 'payment_method',
        'cancel_reason', 'order_status', 'recipient_address', 'shipping_carrier',
        'estimated_shipping_fee', 'actual_shipping_fee', 'pay_time',
        'message_to_seller', 'note', 'package_list'
      ].join(',')
    });

    const list = det.order_list || [];
    // Fetch escrow & tracking in parallel batches of 5
    for (let j = 0; j < list.length; j += 5) {
      const sub = list.slice(j, j + 5);
      await Promise.all(sub.map(async (o) => {
        let inc = {};
        let trackingNo = '';
        try {
          const esc = await shopGet(shopSlot, '/api/v2/payment/get_escrow_detail', { order_sn: o.order_sn });
          inc = esc.order_income || {};
        } catch (_e) {}
        try {
          const trk = await shopGet(shopSlot, '/api/v2/logistics/get_tracking_number', { order_sn: o.order_sn });
          trackingNo = String(trk.tracking_number || '');
        } catch (_e) {}

        const rawItems = o.item_list || [];
        const items = rawItems.map(it => {
          const qty = Number(it.model_quantity_purchased) || 1;
          const origP = Math.round(Number(it.model_original_price) || 0);
          const discP = Math.round(Number(it.model_discounted_price) || origP);
          const isGift = /quà tặng|hàng tặng|bàn chải|tăm bông/i.test(`${it.item_name || ''} ${it.model_name || ''}`) || it.promotion_type === 'add_on_deal_sub';
          return {
            item_sku: it.item_sku || '',
            item_name: it.item_name || '',
            model_sku: it.model_sku || '',
            model_name: it.model_name || '',
            qty,
            original_price: isGift ? 0 : origP,
            discounted_price: isGift ? 0 : discP,
            line_total: isGift ? 0 : Math.round(discP * qty)
          };
        });

        out.push({
          order_sn: o.order_sn,
          status: mapShopeeStatus(o.order_status),
          cancel_reason: o.cancel_reason || '',
          tracking_number: trackingNo,
          shipping_carrier: o.shipping_carrier || '',
          create_time: Number(o.create_time) || 0,
          create_time_str: toVnDateTime(o.create_time || 0).timeStr,
          pay_time_str: o.pay_time ? toVnDateTime(o.pay_time).timeStr : '',
          items,
          voucher_from_seller: Math.round(Number(inc.voucher_from_seller) || 0),
          voucher_from_shopee: Math.round(Number(inc.voucher_from_shopee) || 0),
          estimated_shipping_fee: Math.round(Number(o.estimated_shipping_fee) || 0),
          buyer_paid_shipping_fee: Math.round(Number(inc.buyer_paid_shipping_fee) || 0),
          commission_fee: Math.round(Number(inc.commission_fee) || 0),
          service_fee: Math.round(Number(inc.service_fee) || 0),
          seller_transaction_fee: Math.round(Number(inc.seller_transaction_fee) || 0),
          escrow_amount: Math.round(Number(inc.escrow_amount) || 0),
          buyer_username: o.buyer_username || '',
          recipient_address: o.recipient_address || {},
          payment_method: o.payment_method || '',
          message_to_seller: o.message_to_seller || '',
          note: o.note || ''
        });
      }));
    }
  }

  out.sort((a, b) => (b.create_time || 0) - (a.create_time || 0));
  return out;
}

module.exports = {
  fetchFullOrdersForExport
};
