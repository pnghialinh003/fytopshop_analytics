/**
 * TIKTOK FOR BUSINESS MARKETING API & GMV MAX CLIENT (v1.3)
 * - OAuth2: /api/v1/oauth/tiktok-ads/start -> /api/v1/oauth/tiktok-ads/callback
 * - Pulls daily GMV Max & TikTok Ads spend/revenue/orders into marketing_logs & daily_records (tiktok_api)
 */
const storage = require('../storage');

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

async function syncDailyAds(days = 7, opts = {}) {
  const token = await storage.getToken('tiktok_ads');
  if (!token || !token.access_token) {
    throw new Error('Chưa ủy quyền TikTok Ads. Hãy bấm "Ủy quyền" ở dòng TikTok Ads & GMV Max trước.');
  }
  const accessToken = token.access_token;
  let meta = { advertiser_ids: [], advertisers: [], stores: [] };
  try {
    if (token.shop_cipher) meta = { ...meta, ...JSON.parse(token.shop_cipher) };
  } catch (_e) {}

  let advIds = Array.isArray(meta.advertiser_ids) && meta.advertiser_ids.length > 0
    ? meta.advertiser_ids.map(String)
    : (token.external_shop_id && token.external_shop_id !== 'tiktok_ads' ? [String(token.external_shop_id)] : []);

  if (advIds.length === 0) {
    const advList = await fetchAuthorizedAdvertisers(accessToken);
    advIds = advList.map((a) => String(a.advertiser_id)).filter(Boolean);
  }
  if (advIds.length === 0) {
    throw new Error('Không tìm thấy tài khoản quảng cáo TikTok nào được ủy quyền.');
  }

  // Refresh GMV Max stores list for each advertiser
  const storesByAdv = new Map();
  let totalStores = 0;
  for (const advId of advIds) {
    const liveStores = await fetchGmvMaxStores(accessToken, advId);
    const cachedStores = (meta.stores || []).filter((s) => String(s.advertiser_id) === advId);
    const merged = liveStores.length > 0 ? liveStores : cachedStores;
    storesByAdv.set(advId, merged);
    totalStores += merged.length;
  }

  const endDate = opts.endDate && /^\d{4}-\d{2}-\d{2}$/.test(opts.endDate) ? opts.endDate : getVnYmd(0);
  const startDate = opts.startDate && /^\d{4}-\d{2}-\d{2}$/.test(opts.startDate)
    ? opts.startDate
    : getVnYmd(-(Math.max(1, Number(days) || 7) - 1));

  const gmvMaxByDate = new Map();
  const basicByDate = new Map();
  const warnings = [];

  // Split date range into <= 30-day chunks (TikTok stat_time_day API limit)
  const dateChunks = [];
  {
    let cur = new Date(`${startDate}T00:00:00Z`);
    const endDt = new Date(`${endDate}T00:00:00Z`);
    const fmt = (d) => d.toISOString().slice(0, 10);
    while (cur <= endDt) {
      const chunkEnd = new Date(Math.min(endDt.getTime(), cur.getTime() + 29 * 86400000));
      dateChunks.push([fmt(cur), fmt(chunkEnd)]);
      cur = new Date(chunkEnd.getTime() + 86400000);
    }
  }

  for (const advId of advIds) {
    const advStores = storesByAdv.get(advId) || [];
    for (const [cStart, cEnd] of dateChunks) {
      // 1. GMV Max Report (Official endpoint: GET /open_api/v1.3/gmv_max/report/get/)
      if (advStores.length > 0) {
        const storeIds = advStores.map((s) => s.store_id);
        let gmvRows = [];
        try {
          const rep = await ttAdsFetch('/gmv_max/report/get/', {
            accessToken,
            query: {
              advertiser_id: advId,
              store_ids: JSON.stringify(storeIds),
              start_date: cStart,
              end_date: cEnd,
              dimensions: JSON.stringify(['stat_time_day']),
              metrics: JSON.stringify(['cost', 'orders', 'gross_revenue', 'roi']),
              page_size: 100
            }
          });
          gmvRows = Array.isArray(rep.list) ? rep.list : [];
        } catch (err1) {
          // Fallback: some accounts require campaign_id + stat_time_day dimensions
          try {
            const rep2 = await ttAdsFetch('/gmv_max/report/get/', {
              accessToken,
              query: {
                advertiser_id: advId,
                store_ids: JSON.stringify(storeIds),
                start_date: cStart,
                end_date: cEnd,
                dimensions: JSON.stringify(['campaign_id', 'stat_time_day']),
                metrics: JSON.stringify(['cost', 'orders', 'gross_revenue', 'roi']),
                page_size: 1000
              }
            });
            gmvRows = Array.isArray(rep2.list) ? rep2.list : [];
          } catch (err2) {
            warnings.push(`GMV Max ${advId} (${cStart}..${cEnd}): ${err1.message} | fallback: ${err2.message}`);
            console.warn(`[TikTok GMV Max Report ${advId}]`, err1.message);
          }
        }
        for (const row of gmvRows) {
          const dt = String(row.dimensions?.stat_time_day || '').slice(0, 10);
          if (!/^\d{4}-\d{2}-\d{2}$/.test(dt)) continue;
          const m = row.metrics || {};
          const cur = gmvMaxByDate.get(dt) || { spend: 0, revenue: 0, orders: 0 };
          cur.spend += Number(m.cost) || 0;
          cur.revenue += Number(m.gross_revenue) || 0;
          cur.orders += Number(m.orders) || 0;
          gmvMaxByDate.set(dt, cur);
        }
      }

      // 2. Basic TikTok Ads Report
      try {
        const rep = await ttAdsFetch('/report/integrated/get/', {
          accessToken,
          query: {
            advertiser_id: advId,
            report_type: 'BASIC',
            data_level: 'AUCTION_ADVERTISER',
            dimensions: JSON.stringify(['stat_time_day']),
            metrics: JSON.stringify(['spend', 'impressions', 'clicks', 'conversion', 'total_purchase_value']),
            start_date: cStart,
            end_date: cEnd,
            page_size: 100
          }
        });
        for (const row of rep.list || []) {
          const dt = String(row.dimensions?.stat_time_day || '').slice(0, 10);
          if (!/^\d{4}-\d{2}-\d{2}$/.test(dt)) continue;
          const m = row.metrics || {};
          const cur = basicByDate.get(dt) || { spend: 0, revenue: 0, impressions: 0, clicks: 0, conversions: 0 };
          cur.spend += Number(m.spend) || 0;
          cur.revenue += Number(m.total_purchase_value) || 0;
          cur.impressions += Number(m.impressions) || 0;
          cur.clicks += Number(m.clicks) || 0;
          cur.conversions += Number(m.conversion) || 0;
          basicByDate.set(dt, cur);
        }
      } catch (err) {
        warnings.push(`Basic Ads ${advId} (${cStart}..${cEnd}): ${err.message}`);
        console.warn(`[TikTok Basic Ads Report ${advId}]`, err.message);
      }
    }
  }

  const marketingLogs = [];
  const allDates = new Set([...gmvMaxByDate.keys(), ...basicByDate.keys()]);
  let totalSpend = 0;
  let totalRevenue = 0;

  for (const dt of allDates) {
    const gm = gmvMaxByDate.get(dt);
    if (gm && (gm.spend > 0 || gm.revenue > 0 || gm.orders > 0)) {
      const spend = Math.round(gm.spend);
      const rev = Math.round(gm.revenue);
      totalSpend += spend;
      totalRevenue += rev;
      marketingLogs.push({
        id: `tt_gmvmax_${dt}`,
        date: dt,
        shop_id: 'tiktok_api',
        channel: 'TikTok GMV Max',
        campaign: 'TikTok GMV Max (API)',
        product_id: '',
        status: 'API',
        bid_type: 'GMV Max',
        impressions: 0,
        clicks: 0,
        add_to_cart: 0,
        conversions: Math.round(gm.orders),
        sold_units: Math.round(gm.orders),
        spend,
        revenue: rev,
        direct_revenue: rev,
        note: 'Đồng bộ tự động TikTok Business API'
      });
    }
    const bs = basicByDate.get(dt);
    if (bs && (bs.spend > 0 || bs.revenue > 0)) {
      const spend = Math.round(bs.spend);
      const rev = Math.round(bs.revenue);
      totalSpend += spend;
      totalRevenue += rev;
      marketingLogs.push({
        id: `tt_ads_${dt}`,
        date: dt,
        shop_id: 'tiktok_api',
        channel: 'TikTok GMV Max',
        campaign: 'TikTok Ads Cơ bản (API)',
        product_id: '',
        status: 'API',
        bid_type: 'Auction',
        impressions: Math.round(bs.impressions),
        clicks: Math.round(bs.clicks),
        add_to_cart: 0,
        conversions: Math.round(bs.conversions),
        sold_units: Math.round(bs.conversions),
        spend,
        revenue: rev,
        direct_revenue: rev,
        note: 'Đồng bộ tự động TikTok Business API'
      });
    }
  }

  // Also update ad_spend & ad_revenue on matching daily_records for tiktok_api
  const existingDb = await storage.readDb();
  const recByDate = new Map((existingDb.records || []).filter((r) => r.shop_id === 'tiktok_api').map((r) => [r.date, r]));
  const updatedRecords = [];
  for (const dt of allDates) {
    const gm = gmvMaxByDate.get(dt) || { spend: 0, revenue: 0 };
    const bs = basicByDate.get(dt) || { spend: 0, revenue: 0 };
    const daySpend = Math.round(gm.spend + bs.spend);
    const dayRev = Math.round(gm.revenue + bs.revenue);
    const prev = recByDate.get(dt);
    if (prev) {
      updatedRecords.push({ ...prev, ad_spend: daySpend, ad_revenue: dayRev });
    } else if (daySpend > 0 || dayRev > 0) {
      updatedRecords.push({
        id: `tiktok_api_${dt}`,
        shop_id: 'tiktok_api',
        date: dt,
        gmv: 0,
        fixed_fee: 0,
        pay_fee: 0,
        service_fee: 0,
        platform_fee: 0,
        affiliate_commission: 0,
        ad_spend: daySpend,
        ad_revenue: dayRev,
        orders_completed: 0,
        orders_cancelled_returned: 0,
        units_sold: 0,
        impressions: 0,
        clicks: 0,
        sessions: 0,
        unique_visitors: 0,
        repeat_buyers: 0,
        sla_on_time_rate: 100
      });
    }
  }

  if (marketingLogs.length > 0 || updatedRecords.length > 0) {
    await storage.syncFullState({
      marketingLogs,
      records: updatedRecords
    });
  }

  await storage.saveToken('tiktok_ads', {
    ...token,
    last_sync_label: `Cập nhật ${startDate} → ${endDate}`
  });

  return {
    startDate,
    endDate,
    syncedDays: allDates.size,
    gmvMaxRows: gmvMaxByDate.size,
    basicAdsRows: basicByDate.size,
    totalSpend,
    totalRevenue,
    advertisersCount: advIds.length,
    storesCount: totalStores,
    warnings
  };
}


async function getHourlyAdsPerformance(startDate, endDate) {
  const token = await storage.getToken('tiktok_ads');
  if (!token || !token.access_token) return { ok: false, reason: 'Chưa kết nối TikTok Ads', hours: {} };
  const accessToken = token.access_token;
  let meta = { advertiser_ids: [], stores: [] };
  try {
    if (token.shop_cipher) meta = { ...meta, ...JSON.parse(token.shop_cipher) };
  } catch (_e) {}

  let advIds = Array.isArray(meta.advertiser_ids) && meta.advertiser_ids.length > 0
    ? meta.advertiser_ids.map(String)
    : (token.external_shop_id && token.external_shop_id !== 'tiktok_ads' ? [String(token.external_shop_id)] : []);
  if (advIds.length === 0) return { ok: false, reason: 'Không tìm thấy TK quảng cáo', hours: {} };

  // TikTok stat_time_hour requires max 1-day span per request; fetch up to 7 most recent days in range
  const dates = [];
  {
    let cur = new Date(`${endDate}T00:00:00Z`);
    const minDt = new Date(`${startDate}T00:00:00Z`);
    while (cur >= minDt && dates.length < 7) {
      dates.push(cur.toISOString().slice(0, 10));
      cur = new Date(cur.getTime() - 86400000);
    }
  }
  const qStart = dates[dates.length - 1] || startDate;
  const qEnd = dates[0] || endDate;

  const hours = {};
  for (let h = 0; h < 24; h++) {
    hours[h] = { impressions: 0, clicks: 0, orders: 0, spend: 0, revenue: 0 };
  }
  const warnings = [];
  let gotRows = 0;

  for (const advId of advIds) {
    let advStores = (meta.stores || []).filter((s) => String(s.advertiser_id) === advId);
    if (advStores.length === 0) advStores = await fetchGmvMaxStores(accessToken, advId);

    // 1. GMV Max hourly (1 day per request with campaign_id + stat_time_hour)
    if (advStores.length > 0) {
      const storeIds = advStores.map((s) => s.store_id);
      await Promise.all(dates.map(async (ymd) => {
        try {
          const rep = await ttAdsFetch('/gmv_max/report/get/', {
            accessToken,
            query: {
              advertiser_id: advId,
              store_ids: JSON.stringify(storeIds),
              start_date: ymd,
              end_date: ymd,
              dimensions: JSON.stringify(['campaign_id', 'stat_time_hour']),
              metrics: JSON.stringify(['cost', 'orders', 'gross_revenue']),
              page_size: 1000
            }
          });
          for (const r of rep.list || []) {
            const ts = String(r.dimensions?.stat_time_hour || '');
            const mHr = ts.match(/\s(\d{2}):/);
            if (!mHr) continue;
            const h = Number(mHr[1]);
            if (h < 0 || h > 23) continue;
            const m = r.metrics || {};
            hours[h].spend += Number(m.cost) || 0;
            hours[h].revenue += Number(m.gross_revenue) || 0;
            hours[h].orders += Number(m.orders) || 0;
            gotRows++;
          }
        } catch (err) {
          warnings.push(`GMV Max hourly ${advId} (${ymd}): ${err.message}`);
        }
      }));
    }

    // 1b. GMV Max Product-level impressions & clicks (try hourly first, fallback to daily totals)
    if (advStores.length > 0) {
      const storeIds = advStores.map((s) => s.store_id);
      let gotHourlyClicks = false;
      await Promise.all(dates.map(async (ymd) => {
        for (const dims of [['item_group_id', 'stat_time_hour'], ['campaign_id', 'item_group_id', 'stat_time_hour']]) {
          try {
            const rep = await ttAdsFetch('/gmv_max/report/get/', {
              accessToken,
              query: {
                advertiser_id: advId,
                store_ids: JSON.stringify(storeIds),
                start_date: ymd,
                end_date: ymd,
                dimensions: JSON.stringify(dims),
                metrics: JSON.stringify(['product_impressions', 'product_clicks']),
                page_size: 1000
              }
            });
            for (const r of rep.list || []) {
              const ts = String(r.dimensions?.stat_time_hour || '');
              const mHr = ts.match(/\s(\d{2}):/);
              if (!mHr) continue;
              const h = Number(mHr[1]);
              if (h < 0 || h > 23) continue;
              const m = r.metrics || {};
              hours[h].impressions += Number(m.product_impressions) || 0;
              hours[h].clicks += Number(m.product_clicks) || 0;
              gotHourlyClicks = true;
            }
            break;
          } catch (err) {
            if (ymd === dates[0]) warnings.push(`GMV Max clicks ${dims.join('+')}: ${err.message}`);
          }
        }
      }));

      // If hourly product clicks not supported, pull daily product clicks/impressions so we at least have exact totals
      if (!gotHourlyClicks) {
        try {
          const repDay = await ttAdsFetch('/gmv_max/report/get/', {
            accessToken,
            query: {
              advertiser_id: advId,
              store_ids: JSON.stringify(storeIds),
              start_date: qStart,
              end_date: qEnd,
              dimensions: JSON.stringify(['item_group_id']),
              metrics: JSON.stringify(['product_impressions', 'product_clicks', 'cost', 'orders', 'gross_revenue']),
              page_size: 1000
            }
          });
          let sumImp = 0, sumClk = 0;
          for (const r of repDay.list || []) {
            const m = r.metrics || {};
            sumImp += Number(m.product_impressions) || 0;
            sumClk += Number(m.product_clicks) || 0;
          }
          if (sumImp > 0 || sumClk > 0) {
            warnings.push(`DAILY_PRODUCT_CLICKS_ONLY: imp=${sumImp}, clicks=${sumClk}`);
          }
        } catch (err) {
          warnings.push(`GMV Max daily clicks: ${err.message}`);
        }
      }
    }

    // 2. Basic TikTok Ads hourly (for impressions/clicks/CTR if any)
    try {
      const rep = await ttAdsFetch('/report/integrated/get/', {
        accessToken,
        query: {
          advertiser_id: advId,
          report_type: 'BASIC',
          data_level: 'AUCTION_ADVERTISER',
          dimensions: JSON.stringify(['stat_time_hour']),
          metrics: JSON.stringify(['spend', 'impressions', 'clicks', 'conversion', 'total_purchase_value']),
          start_date: qStart,
          end_date: qEnd,
          page_size: 1000
        }
      });
      for (const r of rep.list || []) {
        const ts = String(r.dimensions?.stat_time_hour || '');
        const mHr = ts.match(/\s(\d{2}):/);
        if (!mHr) continue;
        const h = Number(mHr[1]);
        if (h < 0 || h > 23) continue;
        const m = r.metrics || {};
        hours[h].spend += Number(m.spend) || 0;
        hours[h].revenue += Number(m.total_purchase_value) || 0;
        hours[h].impressions += Number(m.impressions) || 0;
        hours[h].clicks += Number(m.clicks) || 0;
        hours[h].orders += Number(m.conversion) || 0;
        gotRows++;
      }
    } catch (err) {
      warnings.push(`Basic Ads hourly ${advId}: ${err.message}`);
    }
  }

  return { ok: gotRows > 0, rows: gotRows, startDate: qStart, endDate: qEnd, hours, warnings };
}

module.exports = {
  getConfig,
  getAuthUrl,
  exchangeAuthCode,
  syncDailyAds,
  getHourlyAdsPerformance
};
