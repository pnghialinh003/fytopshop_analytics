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
  const d = nowVn.getUTCDate() - Math.max(0, daysAgo);
  const midnightVnUtcMs = Date.UTC(y, m, d, 0, 0, 0) - VN_OFFSET_SEC * 1000;
  return Math.floor(midnightVnUtcMs / 1000);
}

function parseVnDateRangeSec(startDate, endDate, fallbackDays = 7) {
  const nowSec = Math.floor(Date.now() / 1000);
  if (startDate && endDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate) && /^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    const [sy, sm, sd] = startDate.split('-').map(Number);
    const [ey, em, ed] = endDate.split('-').map(Number);
    const fromSec = Math.floor((Date.UTC(sy, sm - 1, sd, 0, 0, 0) - VN_OFFSET_SEC * 1000) / 1000);
    const rawToSec = Math.floor((Date.UTC(ey, em - 1, ed, 23, 59, 59) - VN_OFFSET_SEC * 1000) / 1000);
    const toSec = Math.min(rawToSec, nowSec);
    if (fromSec <= toSec) return { fromSec, toSec, startDate, endDate };
  }
  const fromSec = startOfVnDaySec(Math.min(fallbackDays, 14));
  return {
    fromSec,
    toSec: nowSec,
    startDate: toVnDateTime(fromSec).dateStr,
    endDate: toVnDateTime(nowSec).dateStr
  };
}

function mapShopeeStatus(raw) {
  const s = String(raw || '').trim().toUpperCase();
  const STATUS_MAP = {
    UNPAID: 'Chưa thanh toán',
    READY_TO_SHIP: 'Chờ xử lý',
    PROCESSED: 'Đã xử lý',
    RETRY_SHIP: 'Chờ xử lý',
    SHIPPED: 'Đang giao',
    TO_CONFIRM_RECEIVE: 'Đã giao',
    COMPLETED: 'Hoàn thành',
    IN_CANCEL: 'Đang yêu cầu hủy',
    CANCELLED: 'Đã hủy',
    TO_RETURN: 'Hoàn trả'
  };
  return STATUS_MAP[s] || (s || 'Đang giao');
}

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
      for (let page = 0; page < 20; page++) {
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
      } catch (_e) {}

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

function detectPackQty(name, variant) {
  const text = String(`${name || ''} ${variant || ''}`).normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
  const mCombo = text.match(/comb[o]?\s*(\d+)/);
  if (mCombo) return Math.max(1, Math.min(99, parseInt(mCombo[1], 10) || 1));
  const mUnit = text.match(/(?:^|[\s\[\(])(\d+)\s*(?:lọ|hộp|chai|tuýp|gói|túi|set|sản phẩm)\b/);
  if (mUnit) {
    const n = parseInt(mUnit[1], 10);
    if (n >= 2 && n <= 20) return n;
  }
  const mMult = text.match(/(?:^|[\s\[\(])[x×]\s*(\d+)\b/);
  if (mMult) {
    const n = parseInt(mMult[1], 10);
    if (n >= 2 && n <= 20) return n;
  }
  return 1;
}

async function syncProducts(shopSlot) {
  const existingDb = await storage.readDb();
  const shopExisting = (existingDb.skus || []).filter(s => s.shop_id === shopSlot);
  const bySkuId = new Map(shopExisting.map(s => [String(s.sku_id), s]));
  const byProdId = new Map();
  for (const s of shopExisting) {
    const pid = String(s.product_id || '');
    if (!pid) continue;
    if (!byProdId.has(pid)) byProdId.set(pid, []);
    byProdId.get(pid).push(s);
  }

  const itemIds = [];
  let offset = 0;
  for (let p = 0; p < 10; p++) {
    const listResp = await shopGet(shopSlot, '/api/v2/product/get_item_list', {
      offset: String(offset), page_size: '100', item_status: 'NORMAL'
    });
    const batch = (listResp.item || []).map(x => x.item_id);
    itemIds.push(...batch);
    if (!listResp.has_next_page || batch.length === 0) break;
    offset = listResp.next_offset || (offset + batch.length);
  }
  if (!itemIds.length) return [];

  const skus = [];
  for (let i = 0; i < itemIds.length; i += 50) {
    const infoResp = await shopGet(shopSlot, '/api/v2/product/get_item_base_info', {
      item_id_list: itemIds.slice(i, i + 50).join(',')
    });
    for (const it of infoResp.item_list || []) {
      const pid = String(it.item_id);
      const itemName = it.item_name || 'Sản phẩm Shopee';
      const existingForPid = byProdId.get(pid) || [];

      if (it.has_model) {
        try {
          const mResp = await shopGet(shopSlot, '/api/v2/product/get_model_list', { item_id: pid });
          const tiers = mResp.tier_variation || [];
          const models = mResp.model || [];
          if (models.length > 0) {
            for (const m of models) {
              const mid = String(m.model_id);
              const tierIdx = Array.isArray(m.tier_index) ? m.tier_index : [];
              const variant = tierIdx.map((ti, idx) => tiers[idx]?.option_list?.[ti]?.option || '').filter(Boolean).join(', ');
              const prev = bySkuId.get(mid) || existingForPid.find(s => String(s.model_id) === mid || (variant && s.variant === variant));
              skus.push({
                sku_id: prev ? String(prev.sku_id) : mid,
                product_id: pid,
                model_id: mid,
                seller_sku: m.model_sku || prev?.seller_sku || '',
                name: itemName,
                variant: variant || prev?.variant || '',
                shop_id: shopSlot,
                price: Math.round(Number(m.price_info?.[0]?.current_price) || Number(prev?.price) || 0),
                master_id: prev?.master_id || '',
                pack_qty: prev?.pack_qty || detectPackQty(itemName, variant),
                note: prev?.note || ''
              });
            }
            continue;
          }
        } catch (_e) {}
      }

      // Single-variant product: reuse existing mapped row for this product_id so we never create unmapped duplicates
      const prev = bySkuId.get(pid) || (existingForPid.length === 1 ? existingForPid[0] : existingForPid.find(s => s.master_id)) || null;
      skus.push({
        sku_id: prev ? String(prev.sku_id) : pid,
        product_id: pid,
        model_id: prev?.model_id || '',
        seller_sku: it.item_sku || prev?.seller_sku || '',
        name: itemName,
        variant: prev?.variant || '',
        shop_id: shopSlot,
        price: Math.round(Number(it.price_info?.[0]?.current_price) || Number(prev?.price) || 0),
        master_id: prev?.master_id || '',
        pack_qty: prev?.pack_qty || detectPackQty(itemName, prev?.variant || ''),
        note: prev?.note || ''
      });
    }
  }
  return skus;
}

async function syncAdsPerformance(shopSlot, days = 7, options = {}) {
  const { startDate, endDate } = parseVnDateRangeSec(options.startDate, options.endDate, days);
  const toDmy = (ymd) => { const p = ymd.split('-'); return `${p[2]}-${p[1]}-${p[0]}`; };
  try {
    const resp = await shopGet(shopSlot, '/api/v2/ads/get_all_cpc_ads_daily_performance', {
      start_date: toDmy(startDate),
      end_date: toDmy(endDate)
    });
    const rows = Array.isArray(resp) ? resp : (resp.list || []);
    return rows.map((r, i) => {
      const p = String(r.date || '').split('-');
      const ymd = p.length === 3 ? `${p[2]}-${p[1]}-${p[0]}` : new Date().toISOString().slice(0, 10);
      return {
        id: `ads_api_${shopSlot}_${ymd}`,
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

async function syncDailyMetrics(days = 7, shopSlot = 'shopee_api', options = {}) {
  const includeProducts = Boolean(options.includeProducts);
  const { orders, records } = await syncOrdersAndFees(shopSlot, days, options);
  const marketingLogs = await syncAdsPerformance(shopSlot, days, options).catch(() => []);
  const payload = { orders, records, marketingLogs };
  let productsCount = 0;
  if (includeProducts) {
    const skus = await syncProducts(shopSlot).catch(() => []);
    if (skus.length > 0) {
      payload.skus = skus;
      productsCount = skus.length;
    }
  }
  await storage.syncFullState(payload);
  return {
    ordersCount: orders.length,
    daysCount: records.length,
    productsCount,
    adsCount: marketingLogs.length
  };
}


function verifyPushSignature(fullUrl, rawBody, authHeader) {
  const partnerKey = process.env.SHOPEE_PARTNER_KEY || '';
  if (!partnerKey || !authHeader) return true; // allow unsigned test pings if key/header omitted
  const base = `${fullUrl}|${rawBody || ''}`;
  const expected = crypto.createHmac('sha256', partnerKey).update(base).digest('hex');
  return String(authHeader).trim().toLowerCase() === expected.toLowerCase();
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
    const escrowGoodsGmv = Number(inc.order_discounted_price) || Number(inc.cost_of_goods_sold) || 0;
    if (escrowGoodsGmv > 0) orderGmv = escrowGoodsGmv;
    if (items.length > 0 && itemsGmv > 0 && Math.abs(orderGmv - itemsGmv) > 1) {
      const ratio = orderGmv / itemsGmv;
      items.forEach(it => { it.gmv = Math.round(it.gmv * ratio); });
    }
    fixedFee = Number(inc.commission_fee) || 0;
    serviceFee = Number(inc.service_fee) || 0;
    payFee = Number(inc.seller_transaction_fee) || 0;
  } catch (_e) {}

  const { dateStr, timeStr } = toVnDateTime(o.create_time || Math.floor(Date.now() / 1000));
  const status = mapShopeeStatus(o.order_status);
  const paidTimeStr = status === 'Chưa thanh toán'
    ? ''
    : (Number(o.pay_time) > 0 ? toVnDateTime(o.pay_time).timeStr : timeStr);
  let prevPrepared = '';
  try {
    const dbCur = await storage.readDb();
    const prevOrd = (dbCur.orders || []).find(x => String(x.order_id) === String(o.order_sn));
    prevPrepared = prevOrd?.prepared_time || '';
  } catch (_e) {}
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
    discount: 0,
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


async function getHourlyAdsPerformance(shopSlot, startDate, endDate) {
  const token = await storage.getToken(shopSlot);
  if (!token || !token.access_token) return { ok: false, reason: 'Chưa kết nối', hours: {} };
  const toDmy = (ymd) => { const p = ymd.split('-'); return `${p[2]}-${p[1]}-${p[0]}`; };
  // Shopee hourly API takes a single performance_date (DD-MM-YYYY); cap to 7 most recent days in range
  const dates = [];
  let cur = new Date(`${endDate}T00:00:00Z`);
  const minDt = new Date(`${startDate}T00:00:00Z`);
  while (cur >= minDt && dates.length < 7) {
    dates.push(cur.toISOString().slice(0, 10));
    cur = new Date(cur.getTime() - 86400000);
  }
  const hours = {};
  for (let h = 0; h < 24; h++) {
    hours[h] = { impressions: 0, clicks: 0, orders: 0, spend: 0, revenue: 0 };
  }
  let okDays = 0;
  let lastErr = '';
  for (const ymd of dates) {
    try {
      const resp = await shopGet(shopSlot, '/api/v2/ads/get_all_cpc_ads_hourly_performance', {
        performance_date: toDmy(ymd)
      });
      const rows = Array.isArray(resp) ? resp : (resp.list || resp.hourly_performance || []);
      for (const r of rows) {
        const h = Number(r.hour);
        if (!Number.isInteger(h) || h < 0 || h > 23) continue;
        hours[h].impressions += Number(r.impression) || 0;
        hours[h].clicks += Number(r.clicks) || 0;
        hours[h].orders += Number(r.broad_order ?? r.direct_order ?? 0) || 0;
        hours[h].spend += Number(r.expense) || 0;
        hours[h].revenue += Number(r.broad_gmv ?? r.direct_gmv ?? 0) || 0;
      }
      okDays++;
    } catch (err) {
      lastErr = err.message;
    }
  }
  return { ok: okDays > 0, daysFetched: okDays, totalDaysRequested: dates.length, hours, error: okDays === 0 ? lastErr : '' };
}

module.exports = {

  getAuthUrl,
  exchangeCodeForToken,
  refreshAccessToken,
  syncDailyMetrics,
  getHourlyAdsPerformance,
  verifyPushSignature,
  syncSingleOrderBySn,
  fetchFullOrdersForExport
};

