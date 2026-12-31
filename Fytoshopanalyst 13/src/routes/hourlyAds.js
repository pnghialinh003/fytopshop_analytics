/**
 * Số liệu quảng cáo theo khung giờ (nhớ kết quả trong 10 phút).
 */
const express = require('express');
const shopeeClient = require('../services/shopee');
const tiktokAdsClient = require('../services/tiktokAds');

const router = express.Router();

const hourlyAdsCache = new Map();

router.get('/api/v1/ads/hourly', async (req, res) => {
  try {
    const shop = String(req.query.shop || 'all');
    const force = req.query.force === '1';
    const nowVn = new Date(Date.now() + 7 * 3600 * 1000);
    const pad = (n) => String(n).padStart(2, '0');
    const todayYmd = `${nowVn.getUTCFullYear()}-${pad(nowVn.getUTCMonth() + 1)}-${pad(nowVn.getUTCDate())}`;
    const defStart = new Date(nowVn.getTime() - 6 * 86400000);
    const defStartYmd = `${defStart.getUTCFullYear()}-${pad(defStart.getUTCMonth() + 1)}-${pad(defStart.getUTCDate())}`;

    const startDate = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.startDate || '')) ? String(req.query.startDate) : defStartYmd;
    const endDate = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.endDate || '')) ? String(req.query.endDate) : todayYmd;

    const cacheKey = `${shop}|${startDate}|${endDate}`;
    const cached = hourlyAdsCache.get(cacheKey);
    if (!force && cached && (Date.now() - cached.ts) < 10 * 60 * 1000) {
      return res.json({ ...cached.payload, cached: true });
    }

    const targets = shop === 'all' ? ['shopee_api', 'shopee_manual', 'tiktok_api'] : [shop];
    const results = {};
    await Promise.all(targets.map(async (sid) => {
      try {
        if (sid === 'shopee_api' || sid === 'shopee_manual') {
          results[sid] = await shopeeClient.getHourlyAdsPerformance(sid, startDate, endDate);
        } else if (sid === 'tiktok_api') {
          results[sid] = await tiktokAdsClient.getHourlyAdsPerformance(startDate, endDate);
        }
      } catch (err) {
        results[sid] = { ok: false, error: err.message, hours: {} };
      }
    }));

    const hours = [];
    for (let h = 0; h < 24; h++) {
      let impressions = 0, clicks = 0, orders = 0, spend = 0, revenue = 0;
      for (const sid of targets) {
        const hr = results[sid]?.hours?.[h];
        if (!hr) continue;
        impressions += Number(hr.impressions) || 0;
        clicks += Number(hr.clicks) || 0;
        orders += Number(hr.orders) || 0;
        spend += Number(hr.spend) || 0;
        revenue += Number(hr.revenue) || 0;
      }
      hours.push({
        hour: h,
        label: `${String(h).padStart(2, '0')}h`,
        impressions: Math.round(impressions),
        clicks: Math.round(clicks),
        orders: Math.round(orders),
        spend: Math.round(spend),
        revenue: Math.round(revenue),
        ctr: impressions > 0 ? +(clicks / impressions * 100).toFixed(2) : 0,
        cvr: clicks > 0 ? +(orders / clicks * 100).toFixed(2) : 0,
        roas: spend > 0 ? +(revenue / spend).toFixed(2) : 0
      });
    }

    const payload = {
      ok: true,
      shop,
      startDate,
      endDate,
      hours,
      sources: Object.fromEntries(Object.entries(results).map(([k, v]) => [k, {
        ok: Boolean(v?.ok),
        daysFetched: v?.daysFetched || 0,
        rows: v?.rows || 0,
        error: v?.error || (v?.warnings?.[0] || ''),
        warnings: v?.warnings || []
      }]))
    };
    hourlyAdsCache.set(cacheKey, { ts: Date.now(), payload });
    return res.json(payload);
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

module.exports = router;
