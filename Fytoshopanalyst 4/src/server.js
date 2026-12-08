require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const cron = require('node-cron');

const storage = require('./storage');
const shopeeClient = require('./services/shopeeClient');
const tiktokClient = require('./services/tiktokClient');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(cors({ origin: process.env.CORS_ORIGIN || '*' }));
app.use(express.json({ limit: '15mb' }));
app.use(express.static(path.join(__dirname, '..', 'public')));

// ==============================================================================
// 1. OAUTH ROUTES (ỦY QUYỀN GIAN HÀNG SHOPEE 1 & TIKTOK SHOP)
// ==============================================================================
app.get('/auth/shopee/login', (req, res) => {
  try {
    res.redirect(shopeeClient.getAuthUrl(String(req.query.slot || 'shopee_api')));
  } catch (err) {
    res.status(400).send(`Lỗi cấu hình Shopee: ${err.message}`);
  }
});

app.get('/auth/shopee/callback', async (req, res) => {
  try {
    const { code, shop_id, slot } = req.query;
    if (!code || !shop_id) return res.status(400).send('Thiếu tham số code hoặc shop_id từ Shopee.');
    await shopeeClient.exchangeCodeForToken(String(code), String(shop_id), slot ? String(slot) : undefined);
    const shopLabel = (slot === 'shopee_manual' || String(shop_id) === '760725242') ? 'Shopee Mall' : 'Shopee Thường';
    res.send(`<h3>Kết nối ${shopLabel} thành công và đã lưu Token vào Database!</h3><a href="/">Mở Fyto Ecom</a>`);
  } catch (err) {
    res.status(500).send(`Lỗi đổi token Shopee: ${err.message}`);
  }
});

app.get('/auth/tiktok/login', (_req, res) => {
  try {
    res.redirect(tiktokClient.getAuthUrl());
  } catch (err) {
    res.status(400).send(`Lỗi cấu hình TikTok Shop: ${err.message}`);
  }
});

app.get('/auth/tiktok/callback', async (req, res) => {
  try {
    const { code } = req.query;
    if (!code) return res.status(400).send('Thiếu tham số code từ TikTok Shop.');
    await tiktokClient.exchangeCodeForToken(String(code));
    res.send('<h3>Kết nối TikTok Shop thành công và đã lưu Token vào Database!</h3><a href="/">Mở Fyto Ecom</a>');
  } catch (err) {
    res.status(500).send(`Lỗi đổi token TikTok Shop: ${err.message}`);
  }
});

// ==============================================================================
// 2. REST API CHO GIAO DIỆN WEB OMNISHOP (SUPABASE-BACKED)
// ==============================================================================

app.get('/api/v1/health', (_req, res) => {
  res.json({ ok: true, storageMode: storage.isUsingSupabase() ? 'supabase' : 'local_json' });
});

app.post('/api/v1/state/sync', async (req, res) => {
  try {
    const result = await storage.syncFullState(req.body || {});
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/v1/dashboard', async (_req, res) => {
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
        tiktok_api: Boolean(db.tokens.tiktok_api)
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/v1/sync/:shopId', async (req, res) => {
  const { shopId } = req.params;
  const days = Number(req.body?.days) || 7;
  try {
    if (shopId === 'shopee_api' || shopId === 'shopee_manual') {
      const result = await shopeeClient.syncDailyMetrics(days, shopId);
      return res.json({ ok: true, shop_id: shopId, ...result });
    }
    if (shopId === 'tiktok_api') {
      const result = await tiktokClient.syncDailyMetrics(days);
      return res.json({ ok: true, shop_id: shopId, ...result });
    }
    return res.status(400).json({ error: 'shopId không hợp lệ (chỉ hỗ trợ shopee_api hoặc tiktok_api).' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/v1/manual/daily', async (req, res) => {
  try {
    const payload = Array.isArray(req.body) ? req.body : [req.body];
    const allowedShops = new Set(['shopee_api', 'shopee_manual', 'tiktok_api']);
    const valid = payload
      .filter(r => r && r.date)
      .map(r => {
        const sid = allowedShops.has(r.shop_id) ? r.shop_id : 'shopee_manual';
        return { ...r, id: `${sid}_${r.date}`, shop_id: sid };
      });

    if (!valid.length) return res.status(400).json({ error: 'Thiếu dữ liệu ngày hợp lệ.' });
    const db = await storage.upsertDailyRecords(valid);
    return res.json({ ok: true, saved: valid.length, recordsCount: db.records.length });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.delete('/api/v1/manual/daily/:id', async (req, res) => {
  try {
    await storage.deleteRecordById(req.params.id);
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/v1/orders', async (req, res) => {
  try {
    const payload = Array.isArray(req.body) ? req.body : [req.body];
    const valid = payload.filter(o => o && o.order_id);
    if (!valid.length) return res.status(400).json({ error: 'Thiếu order_id hợp lệ.' });
    const db = await storage.upsertOrders(valid);
    return res.json({ ok: true, saved: valid.length, ordersCount: (db.orders || []).length });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.delete('/api/v1/orders/:orderId', async (req, res) => {
  try {
    await storage.deleteOrderById(req.params.orderId);
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.patch('/api/v1/skus/:skuId/cogs', async (req, res) => {
  try {
    const updated = await storage.updateSkuCogs(req.params.skuId, req.body?.cogs);
    if (!updated) return res.status(404).json({ error: 'Không tìm thấy mã SKU.' });
    return res.json({ ok: true, sku: updated });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// ==============================================================================
// 3. CRON JOBS TỰ ĐỘNG GIA HẠN TOKEN & ĐỒNG BỘ DỮ LIỆU
// ==============================================================================
cron.schedule('0 */3 * * *', async () => {
  try {
    if (!(await storage.getToken('shopee_api'))) return;
    await shopeeClient.refreshAccessToken();
    console.log('[CRON] Đã tự động gia hạn Shopee access_token');
  } catch (err) {
    console.error('[CRON] Lỗi gia hạn Shopee token:', err.message);
  }
});

cron.schedule('15 * * * *', async () => {
  try {
    if (await storage.getToken('shopee_api')) {
      await shopeeClient.syncDailyMetrics(3);
    }
    if (await storage.getToken('tiktok_api')) {
      await tiktokClient.syncDailyMetrics(3);
    }
  } catch (err) {
    console.error('[CRON Sync]', err.message);
  }
});

app.listen(PORT, () => {
  const mode = storage.isUsingSupabase()
    ? 'Supabase PostgreSQL (Cloud)'
    : 'Local JSON (data/db.json - điền SUPABASE_URL vào .env để bật Cloud)';
  console.log(`Fyto Ecom đang chạy tại: http://localhost:${PORT}`);
  console.log(`[Database] ${mode}`);
});
