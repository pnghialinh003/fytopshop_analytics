/**
 * Kết nối TikTok for Business (Marketing API v1.3): ủy quyền, gọi API.
 * OAuth2: /api/v1/oauth/tiktok-ads/start -> /api/v1/oauth/tiktok-ads/callback
 */
const storage = require('../../storage');

const API_BASE = 'https://business-api.tiktok.com/open_api/v1.3';

const DEFAULT_APP_ID = '7722346921679208455';

const DEFAULT_REDIRECT_URI = 'https://fytopshop-analytics.onrender.com/api/v1/oauth/tiktok-ads/callback';

function getConfig() {
  const appId = String(process.env.TIKTOK_ADS_APP_ID || DEFAULT_APP_ID).trim();
  const secret = String(process.env.TIKTOK_ADS_SECRET || '').trim();
  const redirectUri = String(process.env.TIKTOK_ADS_REDIRECT_URI || DEFAULT_REDIRECT_URI).trim();
  return { appId, secret, redirectUri };
}

function getAuthUrl() {
  const { appId, secret, redirectUri } = getConfig();
  if (!appId || !secret) {
    throw new Error('Chưa cấu hình TIKTOK_ADS_APP_ID / TIKTOK_ADS_SECRET trên Render Environment.');
  }
  const params = new URLSearchParams({
    app_id: appId,
    state: 'fyto_ads_oauth',
    redirect_uri: redirectUri
  });
  return `https://business-api.tiktok.com/portal/auth?${params.toString()}`;
}

async function ttAdsFetch(path, { method = 'GET', accessToken, query, body } = {}) {
  let url = `${API_BASE}${path}`;
  if (query && Object.keys(query).length > 0) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    }
    url += `?${qs.toString()}`;
  }
  const headers = { 'Content-Type': 'application/json' };
  if (accessToken) headers['Access-Token'] = accessToken;

  const resp = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  const json = await resp.json().catch(() => ({}));
  if (!resp.ok || (typeof json.code === 'number' && json.code !== 0)) {
    throw new Error(json.message || `TikTok Ads API lỗi (${resp.status}, code=${json.code})`);
  }
  return json.data || {};
}

async function fetchAuthorizedAdvertisers(accessToken) {
  const { appId, secret } = getConfig();
  try {
    const data = await ttAdsFetch('/oauth2/advertiser/get/', {
      accessToken,
      query: { app_id: appId, secret }
    });
    return Array.isArray(data.list) ? data.list : [];
  } catch (_e) {
    return [];
  }
}

async function fetchGmvMaxStores(accessToken, advertiserId) {
  try {
    const data = await ttAdsFetch('/gmv_max/store/list/', {
      accessToken,
      query: { advertiser_id: advertiserId }
    });
    const list = Array.isArray(data.store_list) ? data.store_list : [];
    return list.map((st) => ({
      advertiser_id: String(advertiserId),
      store_id: String(st.store_id || ''),
      store_name: String(st.store_name || st.store_id || '')
    })).filter((s) => s.store_id);
  } catch (_e) {
    return [];
  }
}

async function exchangeAuthCode(authCode) {
  const { appId, secret } = getConfig();
  if (!appId || !secret) {
    throw new Error('Thiếu biến môi trường TIKTOK_ADS_APP_ID hoặc TIKTOK_ADS_SECRET trên server.');
  }
  const data = await ttAdsFetch('/oauth2/access_token/', {
    method: 'POST',
    body: { app_id: appId, secret, auth_code: String(authCode) }
  });

  const accessToken = String(data.access_token || '');
  if (!accessToken) throw new Error('TikTok Ads API không trả về access_token.');

  const rawAdvIds = Array.isArray(data.advertiser_ids) ? data.advertiser_ids.map(String) : [];
  const advList = await fetchAuthorizedAdvertisers(accessToken);
  const advIds = Array.from(new Set([
    ...rawAdvIds,
    ...advList.map((a) => String(a.advertiser_id || '')).filter(Boolean)
  ]));

  const stores = [];
  for (const advId of advIds) {
    const sList = await fetchGmvMaxStores(accessToken, advId);
    stores.push(...sList);
  }

  const meta = {
    advertiser_ids: advIds,
    advertisers: advList.map((a) => ({ id: String(a.advertiser_id), name: String(a.advertiser_name || a.advertiser_id) })),
    stores
  };

  await storage.saveToken('tiktok_ads', {
    external_shop_id: advIds[0] || 'tiktok_ads',
    access_token: accessToken,
    refresh_token: '',
    shop_cipher: JSON.stringify(meta),
    expire_at: 0,
    last_sync_label: `Đã ủy quyền (${advIds.length} TK Ads, ${stores.length} GMV Max Store)`
  });

  return meta;
}

function getVnYmd(offsetDays = 0) {
  const ms = Date.now() + 7 * 3600 * 1000 + offsetDays * 86400 * 1000;
  const d = new Date(ms);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

module.exports = {
  getConfig,
  getAuthUrl,
  ttAdsFetch,
  fetchAuthorizedAdvertisers,
  fetchGmvMaxStores,
  exchangeAuthCode,
  getVnYmd
};
