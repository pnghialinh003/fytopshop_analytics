/**
 * Cập nhật ngay một đơn khi Shopee báo có thay đổi.
 */
const crypto = require('crypto');
const storage = require('../../storage');
const { safeEqual } = require('../auth');
const { shopGet } = require('./api');
const { toVnDateTime, mapShopeeStatus, keepKnownFees } = require('./helpers');

function verifyPushSignature(fullUrl, rawBody, authHeader) {
  // Shopee có thể cấp khóa riêng cho phần Push; nếu có thì đặt SHOPEE_PUSH_PARTNER_KEY
  const partnerKey = process.env.SHOPEE_PUSH_PARTNER_KEY || process.env.SHOPEE_PARTNER_KEY || '';
  if (!partnerKey || !authHeader) return false;
  const base = `${fullUrl}|${rawBody || ''}`;
  const expected = crypto.createHmac('sha256', partnerKey).update(base).digest('hex');
  return safeEqual(String(authHeader).trim().toLowerCase(), expected);
}

async function resolveSlotByExternalShopId(externalShopId) {
  const ext = String(externalShopId || '');
  const db = await storage.readDb();
  for (const slot of ['shopee_api', 'shopee_manual']) {
    if (db.tokens?.[slot]?.shop_id && String(db.tokens[slot].shop_id) === ext) return slot;
  }
  if (ext === '760725242') return 'shopee_manual';
  return 'shopee_api';
}

async function syncSingleOrderBySn(externalShopId, orderSn) {
  if (!orderSn) return { skipped: true };
  const shopSlot = await resolveSlotByExternalShopId(externalShopId);
  const tok = await storage.getToken(shopSlot);
  if (!tok || !tok.access_token) return { skipped: true, reason: `Chưa có token cho ${shopSlot}` };

  const det = await shopGet(shopSlot, '/api/v2/order/get_order_detail', {
    order_sn_list: String(orderSn),
    response_optional_fields: 'buyer_username,item_list,total_amount,payment_method,cancel_reason,order_status,pay_time'
  });
  const o = (det.order_list || [])[0];
  if (!o) return { skipped: true, reason: 'Không tìm thấy đơn trên Shopee' };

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

  const dbCur = await storage.readDb();
  const prevOrd = (dbCur.orders || []).find(x => String(x.order_id) === String(o.order_sn));
  let fixedFee = 0, serviceFee = 0, payFee = 0, sellerDiscount = 0;
  let orderGmv = itemsGmv > 0 ? itemsGmv : (Number(o.total_amount) || 0);
  try {
    const esc = await shopGet(shopSlot, '/api/v2/payment/get_escrow_detail', { order_sn: o.order_sn });
    const inc = esc.order_income || {};
    const escrowGoodsGmv = Number(inc.order_discounted_price) || Number(inc.cost_of_goods_sold) || 0;
    if (escrowGoodsGmv > 0) orderGmv = escrowGoodsGmv;
    if (items.length > 0 && itemsGmv > 0 && Math.abs(orderGmv - itemsGmv) > 1) {
      const ratio = orderGmv / itemsGmv;
      items.forEach(it => { it.gmv = Math.round(it.gmv * ratio); });
    }
    fixedFee = Number(inc.commission_fee) || 0;
    serviceFee = Number(inc.service_fee) || 0;
    payFee = Number(inc.seller_transaction_fee) || 0;
    sellerDiscount = Math.round(Number(inc.voucher_from_seller) || 0);
  } catch (_e) {
    const kept = keepKnownFees(prevOrd, items, itemsGmv);
    if (kept) ({ fixedFee, serviceFee, payFee, sellerDiscount, orderGmv } = kept);
  }

  const { dateStr, timeStr } = toVnDateTime(o.create_time || Math.floor(Date.now() / 1000));
  const status = mapShopeeStatus(o.order_status);
  const paidTimeStr = status === 'Chưa thanh toán'
    ? ''
    : (Number(o.pay_time) > 0 ? toVnDateTime(o.pay_time).timeStr : timeStr);
  const prevPrepared = prevOrd?.prepared_time || '';
  const preparedTimeStr = status === 'Đã xử lý'
    ? (prevPrepared || (Number(o.update_time) > 0 ? toVnDateTime(o.update_time).timeStr : ''))
    : ((status === 'Đang giao' || status === 'Đã giao' || status === 'Hoàn thành') ? prevPrepared : '');

  const orderObj = {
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
  };

  // Upsert the single order first
  await storage.syncFullState({ orders: [orderObj] });

  // Recompute that single date's daily_record accurately from all stored orders on that date
  const db = await storage.readDb();
  const prev = (db.records || []).find(r => r.shop_id === shopSlot && r.date === dateStr);
  const dayOrders = (db.orders || []).filter(x => x.shop_id === shopSlot && String(x.time || '').slice(0, 10) === dateStr);
  const rec = {
    id: `${shopSlot}_${dateStr}`,
    shop_id: shopSlot,
    date: dateStr,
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
  for (const ord of dayOrders) {
    if (ord.status === 'Đã hủy' || ord.status === 'Hoàn trả') {
      rec.orders_cancelled_returned += 1;
    } else if (ord.status !== 'Chưa thanh toán') {
      rec.orders_completed += 1;
      rec.gmv += Math.round(Number(ord.gmv) || 0);
      rec.fixed_fee += Math.round(Number(ord.fixed_fee) || 0);
      rec.pay_fee += Math.round(Number(ord.pay_fee) || 0);
      rec.service_fee += Math.round(Number(ord.service_fee) || 0);
      rec.units_sold += Number(ord.qty) || 1;
    }
  }
  rec.platform_fee = rec.fixed_fee + rec.pay_fee + rec.service_fee;
  await storage.syncFullState({ records: [rec] });

  return { ok: true, shop_id: shopSlot, order_id: o.order_sn, status, date: dateStr, gmv: orderObj.gmv };
}

module.exports = {
  verifyPushSignature,
  syncSingleOrderBySn
};
