/**
 * Kéo số liệu Shopee Ads theo ngày và theo giờ.
 */
const storage = require('../../storage');
const { parseVnDateRangeSec } = require('./helpers');
const { shopGet } = require('./api');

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
  syncAdsPerformance,
  getHourlyAdsPerformance
};
