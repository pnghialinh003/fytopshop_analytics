/**
 * Kết nối TikTok Shop: ký yêu cầu, ủy quyền, gia hạn token, gọi API.
 */
const crypto = require('crypto');
const storage = require('../../storage');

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

module.exports = {
  getAuthUrl,
  exchangeCodeForToken,
  refreshAccessToken,
  callTikTokApi
};
