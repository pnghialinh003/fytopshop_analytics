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

/**
 * Kéo đơn hàng TikTok Shop (làm Single Source of Truth chống đếm trùng GMV) và gộp với Ad Spend
 */
async function syncDailyMetrics(days = 7) {
  const nowSec = Math.floor(Date.now() / 1000);
  const fromSec = nowSec - days * 86400;
  const startDate = new Date(fromSec * 1000).toISOString().slice(0, 10);
  const endDate = new Date(nowSec * 1000).toISOString().slice(0, 10);

  const db = await storage.readDb();
  const cogsMap = new Map(db.skus.map(s => [s.sku_id, s.cogs]));
  const adMap = await fetchTikTokAdSpendByDate(startDate, endDate);
  const dailyMap = {};

  let pageToken = '';
  let totalOrders = 0;

  do {
    const data = await callTikTokApi(
      'POST',
      '/order/202309/orders/search',
      { page_size: '50', ...(pageToken ? { page_token: pageToken } : {}) },
      { create_time_ge: fromSec, create_time_lt: nowSec }
    );

    for (const order of data?.orders || []) {
      totalOrders += 1;
      const dateStr = new Date(order.create_time * 1000).toISOString().slice(0, 10);
      if (!dailyMap[dateStr]) {
        const ads = adMap[dateStr] || { ad_spend: 0, ad_revenue: 0 };
        dailyMap[dateStr] = {
          id: `tiktok_api_${dateStr}`,
          shop_id: 'tiktok_api',
          date: dateStr,
          gmv: 0,
          discount_and_refund: 0,
          platform_fee: 0,
          affiliate_commission: 0,
          cogs: 0,
          ad_spend: ads.ad_spend,
          ad_revenue: ads.ad_revenue,
          operating_cost: 0,
          orders_completed: 0,
          orders_cancelled_returned: 0,
          units_sold: 0,
          impressions: 0,
          clicks: 0,
          sessions: 0,
          add_to_cart: 0,
          repeat_buyers: 0,
          rating_avg: 4.8,
          sla_on_time_rate: 97.0
        };
      }

      const row = dailyMap[dateStr];
      const totalAmount = Number(order.payment?.total_amount) || 0;
      const sellerDiscount = Number(order.payment?.seller_discount) || 0;
      const isCancelled = order.status === 'CANCELLED';

      if (isCancelled) {
        row.orders_cancelled_returned += 1;
        row.discount_and_refund += totalAmount;
      } else {
        row.orders_completed += 1;
        row.gmv += totalAmount;
        row.discount_and_refund += sellerDiscount;
        for (const item of order.line_items || []) {
          row.units_sold += 1;
          const unitCogs = cogsMap.get(item.seller_sku) || Math.round((Number(item.sale_price) || 0) * 0.42);
          row.cogs += unitCogs;
        }
      }
    }

    pageToken = data?.next_page_token || '';
  } while (pageToken);

  const records = Object.values(dailyMap);
  await storage.upsertDailyRecords(records, 'tiktok_api');
  return { synced_orders: totalOrders, days_updated: records.length, records };
}

module.exports = {
  getAuthUrl,
  exchangeCodeForToken,
  refreshAccessToken,
  syncDailyMetrics
};
