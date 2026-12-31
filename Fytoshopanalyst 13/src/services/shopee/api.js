/**
 * Kết nối Shopee: ký yêu cầu, ủy quyền, gia hạn token, gọi API.
 */
const crypto = require('crypto');
const storage = require('../../storage');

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

module.exports = {
  getAuthUrl,
  exchangeCodeForToken,
  refreshAccessToken,
  shopGet
};
