const crypto = require('crypto');
const storage = require('../storage');

const API_HOST = 'https://open-api.tiktokglobalshop.com';
const AUTH_HOST = 'https://auth.tiktok-shops.com';

function getCredentials() {
  const appKey = process.env.TIKTOK_APP_KEY || '';
  const appSecret = process.env.TIKTOK_APP_SECRET || '';
  const serviceId = process.env.TIKTOK_SERVICE_ID || '';
  if (!appKey || !appSecret) {
    throw new Error('Thiếu TIKTOK_APP_KEY hoặc TIKTOK_APP_SECRET trong file .env');
  }
  return { appKey, appSecret, serviceId };
}

/**
 * Ký HMAC-SHA256 theo chuẩn TikTok Shop Partner Center:
 * 1. Sắp xếp các query params theo alphabet (bỏ sign và access_token), ghép key+value
 * 2. Ghép: app_secret + api_path + sortedParams + rawBody + app_secret
 * 3. Băm HMAC-SHA256 bằng app_secret dạng hex
 */
function signRequest(apiPath, queryParams = {}, rawBody = '') {
  const { appSecret } = getCredentials();
  const sortedKeys = Object.keys(queryParams)
    .filter(k => k !== 'sign' && k !== 'access_token' && queryParams[k] !== undefined && queryParams[k] !== null)
    .sort();

  const paramStr = sortedKeys.map(k => `${k}${queryParams[k]}`).join('');
  const signBase = `${appSecret}${apiPath}${paramStr}${rawBody}${appSecret}`;
  return crypto.createHmac('sha256', appSecret).update(signBase).digest('hex');
}

/**
 * Bước 1 OAuth: Link ủy quyền cho gian hàng TikTok Shop (SEA / Global)
 */
function getAuthUrl() {
  const { serviceId } = getCredentials();
  if (!serviceId) {
    throw new Error('Thiếu TIKTOK_SERVICE_ID trong file .env');
  }
  const state = crypto.randomBytes(8).toString('hex');
  return `https://services.tiktokshop.com/open/authorize?service_id=${encodeURIComponent(serviceId)}&state=${state}`;
}

/**
 * Bước 2 OAuth: Đổi auth_code (hết hạn sau 30 phút) lấy access_token (7 ngày) & refresh_token
 */
async function exchangeCodeForToken(authCode) {
  const { appKey, appSecret } = getCredentials();
  const params = new URLSearchParams({
    app_key: appKey,
    app_secret: appSecret,
    auth_code: authCode,
    grant_type: 'authorized_code'
  });

  const res = await fetch(`${AUTH_HOST}/api/v2/token/get?${params.toString()}`);
  const json = await res.json();
  if (json.code !== 0) {
    throw new Error(`TikTok Token Error: ${json.code} - ${json.message}`);
  }

  const data = json.data;
  const shopCipher = await fetchShopCipher(data.access_token);

  return await storage.saveToken('tiktok_api', {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    shop_cipher: shopCipher,
    expire_at: (data.access_token_expire_in || 0) * 1000
  });
}

/**
 * Lấy shop_cipher (bắt buộc cho mọi API cấp shop trên TikTok Shop)
 */
async function fetchShopCipher(accessToken) {
  const { appKey } = getCredentials();
  const apiPath = '/authorization/202309/shops';
  const timestamp = Math.floor(Date.now() / 1000);
  const query = { app_key: appKey, timestamp: String(timestamp) };
  const sign = signRequest(apiPath, query, '');

  const params = new URLSearchParams({ ...query, sign });
  const res = await fetch(`${API_HOST}${apiPath}?${params.toString()}`, {
    headers: { 'x-tts-access-token': accessToken }
  });
  const json = await res.json();
  if (json.code !== 0 || !json.data?.shops?.length) {
    throw new Error(`Không lấy được shop_cipher TikTok: ${json.message}`);
  }
  return json.data.shops[0].cipher;
}

/**
 * Gia hạn access_token TikTok (sống 7 ngày)
 */
async function refreshAccessToken() {
  const current = await storage.getToken('tiktok_api');
  if (!current || !current.refresh_token) {
    throw new Error('TikTok Shop chưa được ủy quyền. Hãy mở /auth/tiktok/login trước.');
  }
  const { appKey, appSecret } = getCredentials();
  const params = new URLSearchParams({
    app_key: appKey,
    app_secret: appSecret,
    refresh_token: current.refresh_token,
    grant_type: 'refresh_token'
  });

  const res = await fetch(`${AUTH_HOST}/api/v2/token/refresh?${params.toString()}`);
  const json = await res.json();
  if (json.code !== 0) {
    throw new Error(`TikTok Refresh Error: ${json.code} - ${json.message}`);
  }

  return await storage.saveToken('tiktok_api', {
    ...current,
    access_token: json.data.access_token,
    refresh_token: json.data.refresh_token,
    expire_at: (json.data.access_token_expire_in || 0) * 1000
  });
}

async function getValidToken() {
  let token = await storage.getToken('tiktok_api');
  if (!token) {
    throw new Error('TikTok Shop chưa ủy quyền OAuth. Mở /auth/tiktok/login để kết nối.');
  }
  if (!token.expire_at || Date.now() > token.expire_at - 3600 * 1000) {
    token = await refreshAccessToken();
  }
  return token;
}

async function callTikTokApi(method, apiPath, extraQuery = {}, bodyObj = null) {
  const { appKey } = getCredentials();
  const token = await getValidToken();
  const timestamp = Math.floor(Date.now() / 1000);
  const rawBody = bodyObj ? JSON.stringify(bodyObj) : '';

  const query = {
    app_key: appKey,
    timestamp: String(timestamp),
    shop_cipher: token.shop_cipher,
    ...extraQuery
  };
  const sign = signRequest(apiPath, query, rawBody);
  const params = new URLSearchParams({ ...query, sign });

  const res = await fetch(`${API_HOST}${apiPath}?${params.toString()}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'x-tts-access-token': token.access_token
    },
    ...(bodyObj ? { body: rawBody } : {})
  });
  const json = await res.json();
  if (json.code !== 0) {
    throw new Error(`TikTok API [${apiPath}] Error: ${json.code} - ${json.message}`);
  }
  return json.data;
}

/**
 * Kéo chi phí quảng cáo GMV Max từ TikTok Marketing API (nếu đã cấu hình trong .env)
 */
async function fetchTikTokAdSpendByDate(startDate, endDate) {
  const token = process.env.TIKTOK_ADS_ACCESS_TOKEN;
  const advertiserId = process.env.TIKTOK_ADVERTISER_ID;
  const storeId = process.env.TIKTOK_STORE_ID;
  if (!token || !advertiserId || !storeId) return {};

  const params = new URLSearchParams({
    advertiser_id: advertiserId,
    store_ids: JSON.stringify([storeId]),
    start_date: startDate,
    end_date: endDate,
    dimensions: JSON.stringify(['stat_time_day']),
    metrics: JSON.stringify(['cost', 'gross_revenue'])
  });

  try {
    const res = await fetch(`https://business-api.tiktok.com/open_api/v1.3/gmv_max/report/get/?${params.toString()}`, {
      headers: { 'Access-Token': token }
    });
    const json = await res.json();
    const map = {};
    for (const row of json?.data?.list || []) {
      const dateStr = (row.dimensions?.stat_time_day || '').slice(0, 10);
      if (dateStr) {
        map[dateStr] = {
          ad_spend: Number(row.metrics?.cost) || 0,
          ad_revenue: Number(row.metrics?.gross_revenue) || 0
        };
      }
    }
    return map;
  } catch (_err) {
    return {};
  }
}

const VN_OFFSET_SEC = 7 * 3600;

function toVnDateTime(unixSec) {
  const vnDate = new Date((Number(unixSec) + VN_OFFSET_SEC) * 1000);
  const iso = vnDate.toISOString();
  return { dateStr: iso.slice(0, 10), timeStr: `${iso.slice(0, 10)} ${iso.slice(11, 16)}` };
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
  const nowVn = new Date(Date.now() + VN_OFFSET_SEC * 1000);
  const midnightVnUtcMs = Date.UTC(nowVn.getUTCFullYear(), nowVn.getUTCMonth(), nowVn.getUTCDate() - Math.max(0, fallbackDays - 1), 0, 0, 0) - VN_OFFSET_SEC * 1000;
  const fromSec = Math.floor(midnightVnUtcMs / 1000);
  return {
    fromSec,
    toSec: nowSec,
    startDate: toVnDateTime(fromSec).dateStr,
    endDate: toVnDateTime(nowSec).dateStr
  };
}

function mapTikTokStatus(raw) {
  const s = String(raw || '').trim().toUpperCase();
  const MAP = {
    UNPAID: 'Chưa thanh toán',
    ON_HOLD: 'Chờ xử lý',
    AWAITING_SHIPMENT: 'Chờ xử lý',
    AWAITING_COLLECTION: 'Đã xử lý',
    PARTIALLY_SHIPPING: 'Đã xử lý',
    IN_TRANSIT: 'Đang giao',
    DELIVERED: 'Đã giao',
    COMPLETED: 'Hoàn thành',
    CANCELLED: 'Đã hủy'
  };
  return MAP[s] || (s || 'Đang giao');
}

function detectPackQty(pname, variant) {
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

async function syncProducts() {
  const existingDb = await storage.readDb();
  const shopExisting = (existingDb.skus || []).filter(s => s.shop_id === 'tiktok_api');
  const bySkuId = new Map(shopExisting.map(s => [String(s.sku_id), s]));
  const byProdId = new Map();
  for (const s of shopExisting) {
    const pid = String(s.product_id || '');
    if (!pid) continue;
    if (!byProdId.has(pid)) byProdId.set(pid, []);
    byProdId.get(pid).push(s);
  }

  const skus = [];
  let pageToken = '';
  for (let p = 0; p < 15; p++) {
    const data = await callTikTokApi(
      'POST',
      '/product/202309/products/search',
      { page_size: '50', ...(pageToken ? { page_token: pageToken } : {}) },
      { status: 'ACTIVATE' }
    );
    for (const prod of data?.products || []) {
      const pid = String(prod.id || '');
      if (!pid) continue;
      const pname = prod.title || 'Sản phẩm TikTok Shop';
      const existingForPid = byProdId.get(pid) || [];
      const prodSkus = Array.isArray(prod.skus) && prod.skus.length > 0 ? prod.skus : [null];

      for (const sk of prodSkus) {
        const sid = sk?.id ? String(sk.id) : pid;
        const variant = Array.isArray(sk?.sales_attributes)
          ? sk.sales_attributes.map(a => a.value_name || a.name || '').filter(Boolean).join(', ')
          : '';
        const prev = bySkuId.get(sid) || (existingForPid.length === 1 && !sk ? existingForPid[0] : existingForPid.find(x => x.model_id === sid || (variant && x.variant === variant)));
        const price = Math.round(Number(sk?.price?.sale_price || sk?.price?.tax_exclusive_price || prev?.price) || 0);
        skus.push({
          sku_id: prev ? String(prev.sku_id) : sid,
          product_id: pid,
          model_id: sk?.id ? String(sk.id) : (prev?.model_id || ''),
          seller_sku: sk?.seller_sku || prev?.seller_sku || '',
          name: pname,
          variant: variant || prev?.variant || '',
          shop_id: 'tiktok_api',
          price,
          master_id: prev?.master_id || '',
          pack_qty: prev?.pack_qty || detectPackQty(name, variant),
          note: prev?.note || ''
        });
      }
    }
    pageToken = data?.next_page_token || '';
    if (!pageToken) break;
  }
  return skus;
}

/**
 * Kéo đơn hàng chi tiết TikTok Shop (lưu đầy đủ orders + order_items + daily_records chuẩn UTC+7)
 */
async function syncDailyMetrics(days = 7, options = {}) {
  const existingDb = await storage.readDb();
  const existingRecMap = new Map((existingDb.records || []).map(r => [`${r.shop_id}_${r.date}`, r]));
  const { fromSec, toSec, startDate, endDate } = parseVnDateRangeSec(options.startDate, options.endDate, days);
  const adMap = await fetchTikTokAdSpendByDate(startDate, endDate);

  const rawOrderMap = new Map();
  const timeFilters = [
    { create_time_ge: fromSec, create_time_lt: toSec + 1 },
    { update_time_ge: fromSec, update_time_lt: toSec + 1 }
  ];
  for (const tf of timeFilters) {
    let pageToken = '';
    for (let p = 0; p < 30; p++) {
      const data = await callTikTokApi(
        'POST',
        '/order/202309/orders/search',
        { page_size: '50', ...(pageToken ? { page_token: pageToken } : {}) },
        tf
      );
      for (const ord of data?.orders || []) {
        if (ord && ord.id) rawOrderMap.set(String(ord.id), ord);
      }
      pageToken = data?.next_page_token || '';
      if (!pageToken) break;
    }
  }

  const existingTtById = new Map((existingDb.orders || []).filter(x => x.shop_id === 'tiktok_api').map(x => [String(x.order_id), x]));
  const orders = [];
  const affectedDates = {};
  for (const order of rawOrderMap.values()) {
      const { dateStr, timeStr } = toVnDateTime(order.create_time || Math.floor(Date.now() / 1000));
      const status = mapTikTokStatus(order.status);
      const paidTimeStr = status === 'Chưa thanh toán'
        ? ''
        : (Number(order.paid_time) > 0 ? toVnDateTime(order.paid_time).timeStr : timeStr);
      const prevTtPrepared = existingTtById.get(String(order.id))?.prepared_time || '';
      const preparedTimeStr = Number(order.rts_time) > 0
        ? toVnDateTime(order.rts_time).timeStr
        : (status === 'Đã xử lý'
          ? (prevTtPrepared || (Number(order.update_time) > 0 ? toVnDateTime(order.update_time).timeStr : ''))
          : ((status === 'Đang giao' || status === 'Đã giao' || status === 'Hoàn thành') ? prevTtPrepared : ''));

      // Group duplicate line_items by sku_id
      const itemMap = new Map();
      for (const li of order.line_items || []) {
        const sid = String(li.sku_id || li.product_id || '');
        const key = `${sid}__${li.sku_name || ''}`;
        const price = Math.round(Number(li.sale_price) || Number(li.original_price) || 0);
        const origPrice = Math.round(Number(li.original_price) || Number(li.sale_price) || 0);
        if (!itemMap.has(key)) {
          itemMap.set(key, {
            sku_id: sid,
            product: li.product_name || 'Sản phẩm TikTok Shop',
            variant: li.sku_name || '',
            qty: 0,
            gmv: 0,
            orig_gmv: 0
          });
        }
        const entry = itemMap.get(key);
        entry.qty += 1;
        entry.gmv += price;
        entry.orig_gmv += origPrice;
      }
      const items = Array.from(itemMap.values());
      const totalQty = items.reduce((s, it) => s + it.qty, 0) || 1;
      const itemsGmv = items.reduce((s, it) => s + it.gmv, 0);
      const itemsOrigGmv = items.reduce((s, it) => s + (Number(it.orig_gmv) || 0), 0);

      const origTotal = Math.round(Number(order.payment?.original_total_product_price) || itemsOrigGmv || 0);
      const subTotal = Number(order.payment?.sub_total) || 0;
      const totalAmount = Number(order.payment?.total_amount) || 0;
      const sellerDiscount = Math.round(Number(order.payment?.seller_discount) || 0);
      const platformDiscount = Math.round(Number(order.payment?.platform_discount) || 0);
      // GMV TikTok Shop = Tổng các mặt hàng trước khi giảm giá - Giảm giá mà người bán chi trả
      const orderGmv = origTotal > 0
        ? Math.max(0, origTotal - sellerDiscount)
        : Math.round(subTotal > 0 ? (subTotal + platformDiscount) : (itemsGmv > 0 ? itemsGmv : totalAmount));

      const buyer = order.recipient_address?.name || order.buyer_email || 'Khách TikTok';
      const source = order.is_sample_order ? 'Sample' : (order.payment_method_name || 'TikTok Shop');

      orders.push({
        order_id: String(order.id),
        shop_id: 'tiktok_api',
        time: timeStr,
        paid_time: paidTimeStr,
        prepared_time: preparedTimeStr,
        customer: buyer,
        sku_id: items[0]?.sku_id || '-',
        product: items[0]?.product || 'Sản phẩm TikTok Shop',
        qty: totalQty,
        items,
        source,
        status,
        cancel_reason: order.cancel_reason || '',
        gmv: orderGmv,
        discount: sellerDiscount,
        seller_discount: sellerDiscount,
        platform_discount: platformDiscount,
        creator: '',
        fixed_fee: 0,
        pay_fee: 0,
        service_fee: 0,
        aff_fee: 0
      });
      affectedDates[dateStr] = true;
  }

  // Kéo phí sàn & tiền quyết toán từ TikTok Finance API cho các đơn đã giao / hoàn thành / hoàn trả
  // Chỉ cập nhật khi fin.settled === true; đơn chưa quyết toán giữ nguyên 0 (hiển thị trống trên web)
  const eligibleSettlementOrders = orders.filter(o => o.status === 'Hoàn thành' || o.status === 'Đã giao' || o.status === 'Hoàn trả' || o.status === 'Đã hủy');
  for (let i = 0; i < eligibleSettlementOrders.length; i += 5) {
    const chunk = eligibleSettlementOrders.slice(i, i + 5);
    await Promise.all(chunk.map(async (ord) => {
      try {
        const fin = await getOrderSettlementDetail(ord.order_id);
        if (fin && fin.settled) {
          const isLost = ord.status === 'Đã hủy' || ord.status === 'Hoàn trả';
          const netDeduct = isLost
            ? Math.abs(fin.settlement_amount < 0 ? fin.settlement_amount : (fin.total_fees || 0))
            : Math.max(0, ord.gmv - fin.settlement_amount);
          const totalAbsFee = netDeduct > 0 ? netDeduct : Math.abs(fin.total_fees || 0);
          if (totalAbsFee > 0) {
            let payFee = 0, affFee = 0, svcFee = 0;
            for (const f of fin.fee_items || []) {
              const absAmt = Math.abs(Number(f.amount) || 0);
              if (f.key === 'transaction_fee') payFee += absAmt;
              else if (f.key === 'affiliate_commission') affFee += absAmt;
              else if (f.key === 'voucher_xtra' || f.key === 'sfp_service_fee' || f.key === 'shipping_cost' || f.key === 'order_processing') svcFee += absAmt;
            }
            const knownSub = payFee + affFee + svcFee;
            let fixedFee = 0;
            if (knownSub <= totalAbsFee) {
              fixedFee = totalAbsFee - knownSub;
            } else {
              const sc = totalAbsFee / knownSub;
              payFee = Math.round(payFee * sc);
              affFee = Math.round(affFee * sc);
              svcFee = Math.max(0, totalAbsFee - payFee - affFee);
            }
            ord.fixed_fee = fixedFee;
            ord.pay_fee = payFee;
            ord.service_fee = svcFee;
            ord.aff_fee = affFee;
          }
        }
      } catch (_e) {
        const prev = existingTtById.get(String(ord.order_id));
        if (prev && ((prev.fixed_fee || 0) + (prev.pay_fee || 0) + (prev.service_fee || 0) + (prev.aff_fee || 0)) > 0) {
          ord.fixed_fee = prev.fixed_fee || 0;
          ord.pay_fee = prev.pay_fee || 0;
          ord.service_fee = prev.service_fee || 0;
          ord.aff_fee = prev.aff_fee || 0;
        }
      }
    }));
  }

  // Merge with existing DB orders on affected dates so partial syncs never overwrite full days
  const mergedOrderMap = new Map();
  for (const oldOrd of existingDb.orders || []) {
    if (oldOrd.shop_id === 'tiktok_api' && affectedDates[String(oldOrd.time || '').slice(0, 10)]) {
      mergedOrderMap.set(oldOrd.order_id, oldOrd);
    }
  }
  for (const newOrd of orders) {
    mergedOrderMap.set(newOrd.order_id, newOrd);
  }

  const rebuiltRecords = {};
  for (const dateStr of Object.keys(affectedDates)) {
    const prev = existingRecMap.get(`tiktok_api_${dateStr}`);
    const ads = adMap[dateStr] || null;
    rebuiltRecords[dateStr] = {
      id: `tiktok_api_${dateStr}`,
      shop_id: 'tiktok_api',
      date: dateStr,
      gmv: 0, fixed_fee: 0, pay_fee: 0, service_fee: 0, platform_fee: 0,
      affiliate_commission: prev ? Number(prev.affiliate_commission) || 0 : 0,
      ad_spend: ads ? ads.ad_spend : (prev ? Number(prev.ad_spend) || 0 : 0),
      ad_revenue: ads ? ads.ad_revenue : (prev ? Number(prev.ad_revenue) || 0 : 0),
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
      d.units_sold += Number(ord.qty) || 1;
    }
  }

  const records = Object.values(rebuiltRecords);
  const payload = { orders, records };
  let productsCount = 0;
  if (options.includeProducts) {
    const skus = await syncProducts().catch(() => []);
    if (skus.length > 0) {
      payload.skus = skus;
      productsCount = skus.length;
    }
  }

  await storage.syncFullState(payload);
  return {
    ordersCount: orders.length,
    daysCount: records.length,
    productsCount
  };
}


/**
 * Lấy bảng Phân tích quyết toán chi tiết theo từng đơn trực tiếp từ TikTok Finance API (202501)
 */
async function getOrderSettlementDetail(orderId) {
  const data = await callTikTokApi('GET', `/finance/202501/orders/${encodeURIComponent(orderId)}/statement_transactions`);
  if (!data) {
    return { settled: false, order_id: String(orderId) };
  }

  const skuTxs = Array.isArray(data.sku_transactions) ? data.sku_transactions : [];
  const revenueAmount = Math.round(Number(data.revenue_amount) || 0);
  const feeAndTaxAmount = Math.round(Number(data.fee_and_tax_amount) || 0);
  const shippingCostAmount = Math.round(Number(data.shipping_cost_amount) || 0);
  const settlementAmount = Math.round(Number(data.settlement_amount) || 0);
  const firstTx = skuTxs[0] || {};
  const statementId = String(firstTx.statement_id || data.statement_id || '').trim();
  const statementTimeSec = Number(firstTx.statement_time || data.statement_time || 0);

  const settled = Boolean(
    statementId ||
    settlementAmount !== 0 ||
    feeAndTaxAmount !== 0 ||
    revenueAmount !== 0
  );

  let subtotalAfterSellerDiscount = 0;
  const feeBuckets = new Map();

  const FEE_LABEL_MAP = {
    transaction_fee_amount: { group: 'transaction_fee', label: 'Phí giao dịch' },
    payment_fee_amount: { group: 'transaction_fee', label: 'Phí giao dịch' },
    platform_commission_amount: { group: 'platform_commission', label: 'Phí hoa hồng của TikTok Shop' },
    referral_fee_amount: { group: 'platform_commission', label: 'Phí hoa hồng của TikTok Shop' },
    affiliate_commission_amount: { group: 'affiliate_commission', label: 'Hoa hồng liên kết' },
    affiliate_partner_commission_amount: { group: 'affiliate_commission', label: 'Hoa hồng liên kết' },
    affiliate_ads_commission_amount: { group: 'affiliate_commission', label: 'Hoa hồng liên kết' },
    affiliate_commission_before_pit: { group: 'affiliate_commission', label: 'Hoa hồng liên kết' },
    voucher_xtra_service_fee_amount: { group: 'voucher_xtra', label: 'Phí dịch vụ Voucher Xtra' },
    sfp_service_fee_amount: { group: 'sfp_service_fee', label: 'Phí dịch vụ Freeship Xtra' },
    flash_sales_service_fee_amount: { group: 'flash_sale_fee', label: 'Phí dịch vụ Flash Sale' },
    bonus_cashback_service_fee_amount: { group: 'bonus_cashback', label: 'Phí dịch vụ Hoàn xu' },
    order_processing_fee_amount: { group: 'order_processing', label: 'Phí xử lý đơn hàng' },
    handling_fee_amount: { group: 'order_processing', label: 'Phí xử lý đơn hàng' },
    vn_fix_infrastructure_fee: { group: 'order_processing', label: 'Phí xử lý đơn hàng' },
    vn_fix_infrastructure_fee_amount: { group: 'order_processing', label: 'Phí xử lý đơn hàng' },
    mall_service_fee_amount: { group: 'mall_service_fee', label: 'Phí dịch vụ Mall' },
    dynamic_commission_amount: { group: 'dynamic_commission', label: 'Phí hoa hồng tăng thêm' },
    cofunded_promotion_service_fee_amount: { group: 'cofunded_promo', label: 'Phí dịch vụ đồng tài trợ' },
    live_specials_fee_amount: { group: 'live_specials', label: 'Phí dịch vụ LIVE' },
    epr_pob_service_fee_amount: { group: 'epr_pob', label: 'Phí dịch vụ vận hành' }
  };

  const addBucket = (group, label, amt) => {
    if (!amt) return;
    if (!feeBuckets.has(group)) feeBuckets.set(group, { key: group, label, amount: 0 });
    feeBuckets.get(group).amount += amt;
  };

  for (const st of skuTxs) {
    const rev = st?.revenue_breakdown || {};
    const subBefore = Number(rev.subtotal_before_discount_amount) || 0;
    const sellerDisc = Number(rev.seller_discount_amount) || 0;
    if (subBefore !== 0) {
      subtotalAfterSellerDiscount += Math.round(subBefore + sellerDisc);
    }

    const feeObj = st?.fee_tax_breakdown?.fee || {};
    for (const [k, v] of Object.entries(feeObj)) {
      const num = Math.round(Number(v) || 0);
      if (num === 0) continue;
      if (FEE_LABEL_MAP[k]) {
        addBucket(FEE_LABEL_MAP[k].group, FEE_LABEL_MAP[k].label, num);
      } else {
        const pretty = k.replace(/_amount$/i, '').replace(/_/g, ' ');
        addBucket(k, pretty.charAt(0).toUpperCase() + pretty.slice(1), num);
      }
    }

    const taxObj = st?.fee_tax_breakdown?.tax || {};
    for (const [k, v] of Object.entries(taxObj)) {
      const num = Math.round(Number(v) || 0);
      if (num === 0) continue;
      addBucket('tax_' + k, k.includes('vat') ? 'Thuế GTGT' : (k.includes('pit') ? 'Thuế TNCN' : 'Thuế sàn khấu trừ'), num);
    }
  }

  // Always include shipping cost row (matching Seller Center)
  const orderedFees = [];
  const preferredOrder = [
    'transaction_fee',
    'platform_commission',
    'shipping_cost',
    'affiliate_commission',
    'voucher_xtra',
    'sfp_service_fee',
    'order_processing'
  ];

  // Put shipping cost bucket explicitly (even if 0)
  feeBuckets.set('shipping_cost', {
    key: 'shipping_cost',
    label: 'Phí vận chuyển của người bán',
    amount: shippingCostAmount
  });

  for (const g of preferredOrder) {
    if (feeBuckets.has(g)) {
      orderedFees.push(feeBuckets.get(g));
      feeBuckets.delete(g);
    }
  }
  for (const item of feeBuckets.values()) {
    orderedFees.push(item);
  }

  const totalFees = feeAndTaxAmount + shippingCostAmount;
  const sumDetailed = orderedFees.reduce((s, f) => s + f.amount, 0);
  if (totalFees !== 0 && Math.abs(totalFees - sumDetailed) >= 1) {
    orderedFees.push({
      key: 'other_fee',
      label: 'Phí / điều chỉnh khác',
      amount: totalFees - sumDetailed
    });
  }

  const fmtVnDate = (sec) => {
    if (!sec) return '';
    const d = new Date((sec + 7 * 3600) * 1000);
    const dd = String(d.getUTCDate()).padStart(2, '0');
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const yyyy = d.getUTCFullYear();
    return `${dd}/${mm}/${yyyy}`;
  };

  return {
    settled,
    order_id: String(data.order_id || orderId),
    statement_id: statementId,
    statement_date: fmtVnDate(statementTimeSec),
    order_create_date: fmtVnDate(Number(data.order_create_time) || 0),
    currency: data.currency || 'VND',
    revenue_amount: revenueAmount,
    subtotal_after_seller_discount: subtotalAfterSellerDiscount || revenueAmount,
    fee_and_tax_amount: feeAndTaxAmount,
    shipping_cost_amount: shippingCostAmount,
    total_fees: totalFees,
    settlement_amount: settlementAmount,
    fee_items: orderedFees
  };
}


/**
 * Kéo đầy đủ chi tiết đơn hàng TikTok Shop trực tiếp từ API (gồm địa chỉ, SĐT, mã vận đơn, giá gốc, chiết khấu)
 * để xuất file Excel đầy đủ cột giống TikTok Seller Center (OrderSKUList)
 */
async function fetchFullOrdersForExport(startDate, endDate) {
  const parseYmd = (s) => {
    const m = String(s || '').match(/^(d{4})-(d{2})-(d{2})$/);
    if (!m) return null;
    return Math.floor(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0) / 1000) - 7 * 3600;
  };
  const nowSec = Math.floor(Date.now() / 1000);
  const startSec = parseYmd(startDate) || (nowSec - 7 * 86400);
  const endSecParsed = parseYmd(endDate);
  const endSec = endSecParsed ? (endSecParsed + 86400 - 1) : nowSec;

  const rawOrders = [];
  let pageToken = '';
  while (true) {
    const data = await callTikTokApi(
      'POST',
      '/order/202309/orders/search',
      { page_size: 100, ...(pageToken ? { page_token: pageToken } : {}) },
      { create_time_ge: startSec, create_time_lt: endSec }
    );
    for (const o of data?.orders || []) {
      rawOrders.push({ ...o, status_vn: mapTikTokStatus(o.status) });
    }
    pageToken = data?.next_page_token || '';
    if (!pageToken) break;
  }

  rawOrders.sort((a, b) => (Number(b.create_time) || 0) - (Number(a.create_time) || 0));
  return rawOrders;
}

module.exports = {


  getAuthUrl,
  exchangeCodeForToken,
  refreshAccessToken,
  syncDailyMetrics,
  getOrderSettlementDetail,
  fetchFullOrdersForExport
};
