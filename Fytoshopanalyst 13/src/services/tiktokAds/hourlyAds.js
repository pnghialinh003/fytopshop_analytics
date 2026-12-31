/**
 * Số liệu quảng cáo TikTok theo khung giờ.
 */
const storage = require('../../storage');
const { fetchGmvMaxStores, ttAdsFetch } = require('./api');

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

    // 1. GMV Max hourly (1 day per request with campaign_id + stat_time_hour, spaced to avoid TikTok rate limits)
    if (advStores.length > 0) {
      const storeIds = advStores.map((s) => s.store_id);
      for (const ymd of dates) {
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
        await new Promise((r) => setTimeout(r, 150));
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
  getHourlyAdsPerformance
};
