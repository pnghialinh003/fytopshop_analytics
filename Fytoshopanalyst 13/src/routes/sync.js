/**
 * Kéo dữ liệu từ sàn: bấm tay trong cửa sổ Kết Nối, hoặc dịch vụ cron miễn phí
 * (cron-job.org) gọi mỗi 10-15 phút để giữ Render thức & đồng bộ tự động.
 */
const express = require('express');
const storage = require('../storage');
const shopeeClient = require('../services/shopee');
const tiktokClient = require('../services/tiktokShop');
const tiktokAdsClient = require('../services/tiktokAds');
const webhookStatus = require('../services/webhookStatus');

const router = express.Router();

router.post('/api/v1/sync/:shopId', async (req, res) => {
  const { shopId } = req.params;
  const days = Number(req.body?.days) || 7;
  try {
    if (shopId === 'shopee_api' || shopId === 'shopee_manual') {
      const includeProducts = Boolean(req.body?.includeProducts);
      const startDate = req.body?.startDate ? String(req.body.startDate).trim() : undefined;
      const endDate = req.body?.endDate ? String(req.body.endDate).trim() : undefined;
      const result = await shopeeClient.syncDailyMetrics(days, shopId, { includeProducts, startDate, endDate });
      return res.json({ ok: true, shop_id: shopId, ...result });
    }
    if (shopId === 'tiktok_api') {
      const includeProducts = Boolean(req.body?.includeProducts);
      const startDate = req.body?.startDate ? String(req.body.startDate).trim() : undefined;
      const endDate = req.body?.endDate ? String(req.body.endDate).trim() : undefined;
      const result = await tiktokClient.syncDailyMetrics(days, { includeProducts, startDate, endDate });
      return res.json({ ok: true, shop_id: shopId, ...result });
    }
    if (shopId === 'tiktok_ads') {
      const startDate = req.body?.startDate ? String(req.body.startDate).trim() : undefined;
      const endDate = req.body?.endDate ? String(req.body.endDate).trim() : undefined;
      const result = await tiktokAdsClient.syncDailyAds(days, { startDate, endDate });
      return res.json({ ok: true, shop_id: shopId, ...result });
    }
    return res.status(400).json({ error: 'shopId không hợp lệ (chỉ hỗ trợ shopee_api hoặc tiktok_api).' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.get('/api/v1/cron/sync', async (req, res) => {
  const secret = (process.env.CRON_SECRET || '').trim();
  if (secret) {
    const provided = String(req.query.key || req.headers['x-cron-secret'] || '').trim();
    if (provided !== secret) return res.status(401).json({ error: 'Sai mã CRON_SECRET.' });
  }
  const days = Math.min(Math.max(Number(req.query.days) || 2, 1), 14);
  const tasks = [
    ...['shopee_api', 'shopee_manual'].map(async (slot) => {
      try {
        if (!(await storage.getToken(slot))) return null;
        const r = await shopeeClient.syncDailyMetrics(days, slot);
        return { shop_id: slot, ok: true, ...r };
      } catch (err) {
        return { shop_id: slot, ok: false, error: err.message };
      }
    }),
    (async () => {
      try {
        if (!(await storage.getToken('tiktok_api'))) return null;
        const r = await tiktokClient.syncDailyMetrics(days);
        return { shop_id: 'tiktok_api', ok: true, ...r };
      } catch (err) {
        return { shop_id: 'tiktok_api', ok: false, error: err.message };
      }
    })(),
    (async () => {
      try {
        if (!(await storage.getToken('tiktok_ads'))) return null;
        const r = await tiktokAdsClient.syncDailyAds(days);
        return { shop_id: 'tiktok_ads', ok: true, ...r };
      } catch (err) {
        return { shop_id: 'tiktok_ads', ok: false, error: err.message };
      }
    })()
  ];
  const synced = (await Promise.all(tasks)).filter(Boolean);
  return res.json({ ok: true, at: new Date().toISOString(), lastWebhook: webhookStatus.last, synced });
});

module.exports = router;
