/**
 * Kéo đơn hàng và phí sàn Shopee theo khoảng ngày.
 */
const storage = require('../../storage');
const { parseVnDateRangeSec, toVnDateTime, mapShopeeStatus, keepKnownFees } = require('./helpers');
const { shopGet } = require('./api');

async function syncOrdersAndFees(shopSlot, days = 7, options = {}) {
  const existingDb = await storage.readDb();
  const existingShopeeById = new Map((existingDb.orders || []).filter(x => x.shop_id === shopSlot).map(x => [String(x.order_id), x]));
  const existingRecMap = new Map((existingDb.records || []).map(r => [`${r.shop_id}_${r.date}`, r]));

  const nowSec = Math.floor(Date.now() / 1000);
  const { fromSec, toSec } = parseVnDateRangeSec(options.startDate, options.endDate, days);
  const CHUNK_SEC = 14 * 86400; // Shopee max 15 days per get_order_list window
  const orderSnSet = new Set();

  // Split long custom ranges automatically into 14-day chunks
  const windows = [];
  for (let wStart = fromSec; wStart <= toSec; wStart += CHUNK_SEC) {
    const wEnd = Math.min(wStart + CHUNK_SEC - 1, toSec);
    windows.push([wStart, wEnd]);
  }
  const fieldsToQuery = windows.length === 1 ? ['create_time', 'update_time'] : ['create_time'];

  for (const [wStart, wEnd] of windows) {
    for (const rangeField of fieldsToQuery) {
      let cursor = '';
      for (let page = 0; page < 1000; page++) {
        const resp = await shopGet(shopSlot, '/api/v2/order/get_order_list', {
          time_range_field: rangeField,
          time_from: String(wStart),
          time_to: String(wEnd),
          page_size: '100',
          ...(cursor ? { cursor } : {})
        });
        for (const o of resp.order_list || []) {
          if (o && o.order_sn) orderSnSet.add(o.order_sn);
        }
        if (!resp.more || !resp.next_cursor) break;
        cursor = resp.next_cursor;
      }
    }
  }
  const orderSns = Array.from(orderSnSet);

  const orders = [];
  const dailyMap = {};
  let feeErrors = 0;

  for (let i = 0; i < orderSns.length; i += 50) {
    const chunk = orderSns.slice(i, i + 50);
    const det = await shopGet(shopSlot, '/api/v2/order/get_order_detail', {
      order_sn_list: chunk.join(','),
      response_optional_fields: 'buyer_username,item_list,total_amount,payment_method,cancel_reason,order_status,pay_time'
    });
    for (const o of det.order_list || []) {
      const items = (o.item_list || []).map(it => {
        const qty = Number(it.model_quantity_purchased) || 1;
        const unitPrice = Number(it.model_discounted_price) || Number(it.model_original_price) || 0;
        const lineAmt = Math.round(unitPrice * qty);
        return {
          sku_id: String(it.model_id || it.item_id || ''),
          product: it.item_name || 'Sản phẩm Shopee',
          variant: it.model_name || '',
          qty,
          gmv: lineAmt,
          orig_gmv: lineAmt
        };
      });
      const totalQty = items.reduce((s, it) => s + it.qty, 0) || 1;
      const itemsGmv = items.reduce((s, it) => s + it.gmv, 0);

      let fixedFee = 0, serviceFee = 0, payFee = 0, sellerDiscount = 0;
      let orderGmv = itemsGmv > 0 ? itemsGmv : (Number(o.total_amount) || 0);
      try {
        const esc = await shopGet(shopSlot, '/api/v2/payment/get_escrow_detail', { order_sn: o.order_sn });
        const inc = esc.order_income || {};
        // Shopee Seller Centre GMV = merchandise value after seller discount (before platform voucher/coins & excluding shipping)
        const escrowGoodsGmv = Number(inc.order_discounted_price) || Number(inc.cost_of_goods_sold) || 0;
        if (escrowGoodsGmv > 0) orderGmv = escrowGoodsGmv;
        if (items.length > 0 && itemsGmv > 0 && Math.abs(orderGmv - itemsGmv) > 1) {
          const ratio = orderGmv / itemsGmv;
          items.forEach(it => { it.gmv = Math.round(it.gmv * ratio); });
        }
        sellerDiscount = Math.round(Number(inc.voucher_from_seller) || 0);
        fixedFee = Number(inc.commission_fee) || 0;
        serviceFee = Number(inc.service_fee) || 0;
        payFee = Number(inc.seller_transaction_fee) || 0;
      } catch (_e) {
        // Shopee không trả phí lần này: giữ số đã lưu, không ghi đè bằng 0
        feeErrors += 1;
        const kept = keepKnownFees(existingShopeeById.get(String(o.order_sn)), items, itemsGmv);
        if (kept) ({ fixedFee, serviceFee, payFee, sellerDiscount, orderGmv } = kept);
      }

      const { dateStr, timeStr } = toVnDateTime(o.create_time || nowSec);
      const status = mapShopeeStatus(o.order_status);
      const paidTimeStr = status === 'Chưa thanh toán'
        ? ''
        : (Number(o.pay_time) > 0 ? toVnDateTime(o.pay_time).timeStr : timeStr);
      const prevOrd = existingShopeeById.get(String(o.order_sn));
      const prevPrepared = prevOrd?.prepared_time || '';
      const preparedTimeStr = status === 'Đã xử lý'
        ? (prevPrepared || (Number(o.update_time) > 0 ? toVnDateTime(o.update_time).timeStr : ''))
        : ((status === 'Đang giao' || status === 'Đã giao' || status === 'Hoàn thành') ? prevPrepared : '');

      orders.push({
        order_id: o.order_sn,
        shop_id: shopSlot,
        time: timeStr,
        paid_time: paidTimeStr,
        prepared_time: preparedTimeStr,
        customer: o.buyer_username || 'Khách Shopee',
        sku_id: items[0]?.sku_id || '-',
        product: items[0]?.product || 'Sản phẩm Shopee',
        qty: totalQty,
        items,
        source: o.payment_method || 'Shopee API',
        status,
        cancel_reason: o.cancel_reason || '',
        gmv: Math.round(orderGmv),
        discount: sellerDiscount,
        seller_discount: sellerDiscount,
        fixed_fee: Math.round(fixedFee),
        pay_fee: Math.round(payFee),
        service_fee: Math.round(serviceFee),
        aff_fee: 0
      });

      dailyMap[dateStr] = true;
    }
  }

  if (feeErrors > 0) console.warn(`[Shopee ${shopSlot}] ${feeErrors}/${orders.length} đơn chưa lấy được phí, giữ số cũ.`);

  // Merge newly fetched orders with existing DB orders for affected dates so partial update_time syncs NEVER overwrite full days
  const mergedOrderMap = new Map();
  for (const oldOrd of existingDb.orders || []) {
    if (oldOrd.shop_id === shopSlot && dailyMap[String(oldOrd.time || '').slice(0, 10)]) {
      mergedOrderMap.set(oldOrd.order_id, oldOrd);
    }
  }
  for (const newOrd of orders) {
    mergedOrderMap.set(newOrd.order_id, newOrd);
  }

  const rebuiltRecords = {};
  for (const dateStr of Object.keys(dailyMap)) {
    const prev = existingRecMap.get(`${shopSlot}_${dateStr}`);
    rebuiltRecords[dateStr] = {
      id: `${shopSlot}_${dateStr}`, shop_id: shopSlot, date: dateStr,
      gmv: 0, fixed_fee: 0, pay_fee: 0, service_fee: 0, platform_fee: 0,
      affiliate_commission: prev ? Number(prev.affiliate_commission) || 0 : 0,
      ad_spend: prev ? Number(prev.ad_spend) || 0 : 0,
      ad_revenue: prev ? Number(prev.ad_revenue) || 0 : 0,
      orders_completed: 0, orders_cancelled_returned: 0, units_sold: 0,
      impressions: prev ? Number(prev.impressions) || 0 : 0,
      clicks: prev ? Number(prev.clicks) || 0 : 0,
      sessions: prev ? Number(prev.sessions) || 0 : 0,
      unique_visitors: prev ? Number(prev.unique_visitors) || 0 : 0,
      repeat_buyers: prev ? Number(prev.repeat_buyers) || 0 : 0,
      sla_on_time_rate: 100
    };
  }
  for (const ord of mergedOrderMap.values()) {
    const ds = String(ord.time || '').slice(0, 10);
    const d = rebuiltRecords[ds];
    if (!d) continue;
    if (ord.status === 'Đã hủy' || ord.status === 'Hoàn trả') {
      d.orders_cancelled_returned += 1;
    } else if (ord.status !== 'Chưa thanh toán') {
      d.orders_completed += 1;
      d.gmv += Math.round(Number(ord.gmv) || 0);
      d.fixed_fee += Math.round(Number(ord.fixed_fee) || 0);
      d.pay_fee += Math.round(Number(ord.pay_fee) || 0);
      d.service_fee += Math.round(Number(ord.service_fee) || 0);
      d.units_sold += Number(ord.qty) || 1;
    }
  }
  Object.values(rebuiltRecords).forEach(d => {
    d.platform_fee = d.fixed_fee + d.pay_fee + d.service_fee;
  });

  return { orders, records: Object.values(rebuiltRecords) };
}

module.exports = {
  syncOrdersAndFees
};
