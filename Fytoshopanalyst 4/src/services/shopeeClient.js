const crypto = require('crypto');
const storage = require('../storage');

const HOSTS = {
  live: 'https://partner.shopeemobile.com',
  sandbox: 'https://openplatform.sandbox.test-stable.shopee.sg'
};

function getHost() {
  return HOSTS[process.env.SHOPEE_ENV === 'sandbox' ? 'sandbox' : 'live'];
}

function getCredentials() {
  const partnerId = Number(process.env.SHOPEE_PARTNER_ID);
  const partnerKey = process.env.SHOPEE_PARTNER_KEY || '';
  const redirectUrl = process.env.SHOPEE_REDIRECT_URL || 'http://localhost:3000/auth/shopee/callback';
  if (!partnerId || !partnerKey) {
    throw new Error('Thiếu SHOPEE_PARTNER_ID hoặc SHOPEE_PARTNER_KEY trong Environment Variables.');
  }
  return { partnerId, partnerKey, redirectUrl };
}

function signPublic(apiPath, timestamp) {
  const { partnerId, partnerKey } = getCredentials();
  return crypto.createHmac('sha256', partnerKey).update(`${partnerId}${apiPath}${timestamp}`).digest('hex');
}

function signShop(apiPath, timestamp, accessToken, externalShopId) {
  const { partnerId, partnerKey } = getCredentials();
  return crypto.createHmac('sha256', partnerKey).update(`${partnerId}${apiPath}${timestamp}${accessToken}${externalShopId}`).digest('hex');
}

function getAuthUrl(shopSlot = 'shopee_api') {
  const { partnerId, redirectUrl } = getCredentials();
  const apiPath = '/api/v2/shop/auth_partner';
  const timestamp = Math.floor(Date.now() / 1000);
  const sign = signPublic(apiPath, timestamp);
  const cb = redirectUrl.includes('?') ? `${redirectUrl}&slot=${shopSlot}` : `${redirectUrl}?slot=${shopSlot}`;
  const params = new URLSearchParams({
    partner_id: String(partnerId),
    timestamp: String(timestamp),
    sign,
    redirect: cb
  });
  return `${getHost()}${apiPath}?${params.toString()}`;
}

async function exchangeCodeForToken(code, externalShopId, shopSlot) {
  const { partnerId } = getCredentials();
  const apiPath = '/api/v2/auth/token/get';
  const timestamp = Math.floor(Date.now() / 1000);
  const sign = signPublic(apiPath, timestamp);

  const res = await fetch(`${getHost()}${apiPath}?partner_id=${partnerId}&timestamp=${timestamp}&sign=${sign}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, shop_id: Number(externalShopId), partner_id: partnerId })
  });
  const json = await res.json();
  if (json.error) throw new Error(`Shopee Token Error: ${json.error} - ${json.message}`);

  // Auto-detect slot by known seller IDs if not specified
  let targetSlot = shopSlot;
  if (!targetSlot) {
    if (String(externalShopId) === '760725242') targetSlot = 'shopee_manual';
    else targetSlot = 'shopee_api';
  }

  return await storage.saveToken(targetSlot, {
    shop_id: Number(externalShopId),
    access_token: json.access_token,
    refresh_token: json.refresh_token,
    expire_at: Date.now() + (json.expire_in || 14400) * 1000
  });
}

async function refreshAccessToken(shopSlot = 'shopee_api') {
  const current = await storage.getToken(shopSlot);
  if (!current || !current.refresh_token) {
    throw new Error(`Gian hàng ${shopSlot} chưa ủy quyền Shopee OAuth.`);
  }
  const { partnerId } = getCredentials();
  const apiPath = '/api/v2/auth/access_token/get';
  const timestamp = Math.floor(Date.now() / 1000);
  const sign = signPublic(apiPath, timestamp);

  const res = await fetch(`${getHost()}${apiPath}?partner_id=${partnerId}&timestamp=${timestamp}&sign=${sign}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      refresh_token: current.refresh_token,
      shop_id: Number(current.shop_id),
      partner_id: partnerId
    })
  });
  const json = await res.json();
  if (json.error) throw new Error(`Shopee Refresh Error: ${json.error} - ${json.message}`);

  return await storage.saveToken(shopSlot, {
    shop_id: Number(current.shop_id),
    access_token: json.access_token,
    refresh_token: json.refresh_token,
    expire_at: Date.now() + (json.expire_in || 14400) * 1000
  });
}

async function getValidToken(shopSlot = 'shopee_api') {
  const tok = await storage.getToken(shopSlot);
  if (!tok || !tok.access_token) throw new Error(`Chưa kết nối API cho ${shopSlot}.`);
  if (Date.now() >= (tok.expire_at || 0) - 300000) {
    return await refreshAccessToken(shopSlot);
  }
  return tok;
}

async function shopGet(shopSlot, apiPath, extraParams = {}) {
  const { partnerId } = getCredentials();
  const tok = await getValidToken(shopSlot);
  const ts = Math.floor(Date.now() / 1000);
  const sign = signShop(apiPath, ts, tok.access_token, tok.shop_id);
  const params = new URLSearchParams({
    partner_id: String(partnerId),
    timestamp: String(ts),
    access_token: tok.access_token,
    shop_id: String(tok.shop_id),
    sign,
    ...extraParams
  });
  const res = await fetch(`${getHost()}${apiPath}?${params.toString()}`);
  const json = await res.json();
  if (json.error) throw new Error(`Shopee ${apiPath}: ${json.error} - ${json.message}`);
  return json.response || {};
}

const VN_OFFSET_SEC = 7 * 3600;

function toVnDateTime(unixSec) {
  const vnDate = new Date((Number(unixSec) + VN_OFFSET_SEC) * 1000);
  const iso = vnDate.toISOString();
  return { dateStr: iso.slice(0, 10), timeStr: `${iso.slice(0, 10)} ${iso.slice(11, 16)}` };
}

function startOfVnDaySec(daysAgo) {
  const nowVn = new Date(Date.now() + VN_OFFSET_SEC * 1000);
  const y = nowVn.getUTCFullYear();
  const m = nowVn.getUTCMonth();
  const d = nowVn.getUTCDate() - Math.max(0, Math.min(daysAgo, 14));
  const midnightVnUtcMs = Date.UTC(y, m, d, 0, 0, 0) - VN_OFFSET_SEC * 1000;
  return Math.floor(midnightVnUtcMs / 1000);
}

function mapShopeeStatus(raw) {
  const s = String(raw || '').toUpperCase();
  if (s === 'COMPLETED') return 'Hoàn thành';
  if (s === 'CANCELLED' || s === 'IN_CANCEL') return 'Đã hủy';
  if (s === 'TO_RETURN') return 'Hoàn trả';
  if (s === 'UNPAID') return 'Chưa thanh toán';
  return 'Đang giao';
}

async function syncOrdersAndFees(shopSlot, days = 7) {
  const existingDb = await storage.readDb();
  const existingRecMap = new Map((existingDb.records || []).map(r => [`${r.shop_id}_${r.date}`, r]));

  const nowSec = Math.floor(Date.now() / 1000);
  const fromSec = startOfVnDaySec(Math.min(days, 14)); // Full VN days, within Shopee 15-day window
  const orderSns = [];
  let cursor = '';

  for (let page = 0; page < 20; page++) {
    const resp = await shopGet(shopSlot, '/api/v2/order/get_order_list', {
      time_range_field: 'create_time',
      time_from: String(fromSec),
      time_to: String(nowSec),
      page_size: '100',
      ...(cursor ? { cursor } : {})
    });
    for (const o of resp.order_list || []) orderSns.push(o.order_sn);
    if (!resp.more || !resp.next_cursor) break;
    cursor = resp.next_cursor;
  }

  const orders = [];
  const dailyMap = {};

  for (let i = 0; i < orderSns.length; i += 50) {
    const chunk = orderSns.slice(i, i + 50);
    const det = await shopGet(shopSlot, '/api/v2/order/get_order_detail', {
      order_sn_list: chunk.join(','),
      response_optional_fields: 'buyer_username,item_list,total_amount,payment_method,cancel_reason,order_status'
    });
    for (const o of det.order_list || []) {
      const items = (o.item_list || []).map(it => {
        const qty = Number(it.model_quantity_purchased) || 1;
        const unitPrice = Number(it.model_discounted_price) || Number(it.model_original_price) || 0;
        return {
          sku_id: String(it.model_id || it.item_id || ''),
          product: it.item_name || 'Sản phẩm Shopee',
          variant: it.model_name || '',
          qty,
          gmv: Math.round(unitPrice * qty)
        };
      });
      const totalQty = items.reduce((s, it) => s + it.qty, 0) || 1;
      const itemsGmv = items.reduce((s, it) => s + it.gmv, 0);

      let fixedFee = 0, serviceFee = 0, payFee = 0;
      let orderGmv = itemsGmv > 0 ? itemsGmv : (Number(o.total_amount) || 0);
      try {
        const esc = await shopGet(shopSlot, '/api/v2/payment/get_escrow_detail', { order_sn: o.order_sn });
        const inc = esc.order_income || {};
        // Shopee Seller Centre GMV = merchandise value after seller discount (before platform voucher/coins & excluding shipping)
        const escrowGoodsGmv = Number(inc.order_discounted_price) || Number(inc.cost_of_goods_sold) || 0;
        if (escrowGoodsGmv > 0) orderGmv = escrowGoodsGmv;
        fixedFee = Number(inc.commission_fee) || 0;
        serviceFee = Number(inc.service_fee) || 0;
        payFee = Number(inc.seller_transaction_fee) || 0;
      } catch (_e) {}

      const { dateStr, timeStr } = toVnDateTime(o.create_time || nowSec);
      const status = mapShopeeStatus(o.order_status);

      orders.push({
        order_id: o.order_sn,
        shop_id: shopSlot,
        time: timeStr,
        customer: o.buyer_username || 'Khách Shopee',
        sku_id: items[0]?.sku_id || '-',
        product: items[0]?.product || 'Sản phẩm Shopee',
        qty: totalQty,
        items,
        source: o.payment_method || 'Shopee API',
        status,
        cancel_reason: o.cancel_reason || '',
        gmv: Math.round(orderGmv),
        discount: 0,
        fixed_fee: Math.round(fixedFee),
        pay_fee: Math.round(payFee),
        service_fee: Math.round(serviceFee),
        aff_fee: 0
      });

      if (!dailyMap[dateStr]) {
        const prev = existingRecMap.get(`${shopSlot}_${dateStr}`);
        dailyMap[dateStr] = {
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
      const d = dailyMap[dateStr];
      if (status === 'Đã hủy' || status === 'Hoàn trả') {
        d.orders_cancelled_returned += 1;
      } else if (status !== 'Chưa thanh toán') {
        d.orders_completed += 1;
        d.gmv += Math.round(orderGmv);
        d.fixed_fee += Math.round(fixedFee);
        d.pay_fee += Math.round(payFee);
        d.service_fee += Math.round(serviceFee);
        d.platform_fee = d.fixed_fee + d.pay_fee + d.service_fee;
        d.units_sold += totalQty;
      }
    }
  }

  return { orders, records: Object.values(dailyMap) };
}

async function syncProducts(shopSlot) {
  const existingDb = await storage.readDb();
  const existingMap = new Map((existingDb.skus || []).map(s => [String(s.sku_id), s]));
  const listResp = await shopGet(shopSlot, '/api/v2/product/get_item_list', {
    offset: '0', page_size: '100', item_status: 'NORMAL'
  });
  const itemIds = (listResp.item || []).map(x => x.item_id);
  if (!itemIds.length) return [];

  const skus = [];
  for (let i = 0; i < itemIds.length; i += 50) {
    const infoResp = await shopGet(shopSlot, '/api/v2/product/get_item_base_info', {
      item_id_list: itemIds.slice(i, i + 50).join(',')
    });
    for (const it of infoResp.item_list || []) {
      const pid = String(it.item_id);
      const prev = existingMap.get(pid);
      skus.push({
        sku_id: pid,
        product_id: pid,
        model_id: '',
        name: it.item_name || 'Sản phẩm Shopee',
        variant: '',
        shop_id: shopSlot,
        price: Math.round(Number(it.price_info?.[0]?.current_price) || 0),
        master_id: prev?.master_id || '',
        pack_qty: prev?.pack_qty || 1,
        note: prev?.note || ''
      });
    }
  }
  return skus;
}

async function syncAdsPerformance(shopSlot, days = 7) {
  const end = new Date();
  const start = new Date(Date.now() - days * 86400000);
  const fmt = (d) => `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
  try {
    const resp = await shopGet(shopSlot, '/api/v2/ads/get_all_cpc_ads_daily_performance', {
      start_date: fmt(start),
      end_date: fmt(end)
    });
    const rows = Array.isArray(resp) ? resp : (resp.list || []);
    return rows.map((r, i) => {
      const p = String(r.date || '').split('-');
      const ymd = p.length === 3 ? `${p[2]}-${p[1]}-${p[0]}` : new Date().toISOString().slice(0, 10);
      return {
        id: `ads_api_${shopSlot}_${ymd}_${i}`,
        date: ymd,
        shop_id: shopSlot,
        channel: 'Shopee Ads',
        campaign: 'Tổng Shopee Ads theo ngày (API)',
        impressions: Math.round(Number(r.impression) || 0),
        clicks: Math.round(Number(r.clicks) || 0),
        conversions: Math.round(Number(r.broad_order) || 0),
        sold_units: Math.round(Number(r.broad_item_sold) || 0),
        spend: Math.round(Number(r.expense) || 0),
        revenue: Math.round(Number(r.broad_gmv) || 0),
        direct_revenue: Math.round(Number(r.direct_gmv) || 0),
        note: 'Đồng bộ tự động Shopee Ads API'
      };
    });
  } catch (_e) {
    return [];
  }
}

async function syncDailyMetrics(days = 7, shopSlot = 'shopee_api') {
  const { orders, records } = await syncOrdersAndFees(shopSlot, days);
  const skus = await syncProducts(shopSlot).catch(() => []);
  const marketingLogs = await syncAdsPerformance(shopSlot, days).catch(() => []);
  await storage.syncFullState({ orders, records, skus, marketingLogs });
  return {
    ordersCount: orders.length,
    daysCount: records.length,
    productsCount: skus.length,
    adsCount: marketingLogs.length
  };
}

module.exports = {
  getAuthUrl,
  exchangeCodeForToken,
  refreshAccessToken,
  syncDailyMetrics
};
