/**
 * Dữ liệu cho giao diện web và kiểm tra máy chủ còn sống.
 */
const express = require('express');
const storage = require('../storage');
const webhookStatus = require('../services/webhookStatus');

const router = express.Router();

router.get('/api/v1/health', (_req, res) => {
  res.json({ ok: true, storageMode: storage.isUsingSupabase() ? 'supabase' : 'local_json', lastWebhook: webhookStatus.last });
});

router.post('/api/v1/state/sync', async (req, res) => {
  try {
    const { orders: _ignoredOrders, ...safePayload } = req.body || {};
    const result = await storage.syncFullState(safePayload);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/api/v1/dashboard', async (_req, res) => {
  try {
    const db = await storage.readDb();
    res.json({
      storageMode: storage.isUsingSupabase() ? 'supabase' : 'local_json',
      records: db.records,
      orders: db.orders || [],
      masterProducts: db.masterProducts || [],
      skus: db.skus || [],
      channelSummary: db.channelSummary || {},
      marketingLogs: db.marketingLogs || [],
      lastSync: db.lastSync,
      connected: {
        shopee_api: Boolean(db.tokens.shopee_api),
        shopee_manual: Boolean(db.tokens.shopee_manual),
        tiktok_api: Boolean(db.tokens.tiktok_api),
        tiktok_ads: Boolean(db.tokens.tiktok_ads)
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
