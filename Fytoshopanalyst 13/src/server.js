require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const cron = require('node-cron');

const storage = require('./storage');
const shopeeClient = require('./services/shopeeClient');
const tiktokClient = require('./services/tiktokClient');
const tiktokAdsClient = require('./services/tiktokAdsClient');
const orderExporter = require('./services/orderExporter');
const misaExporter = require('./services/misaExporter');
const auth = require('./services/auth');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(cors({ origin: process.env.CORS_ORIGIN || '*' }));
app.use(express.json({ limit: '15mb', verify: (req, _res, buf) => { req.rawBody = buf.toString('utf8'); } }));
app.set('trust proxy', 1);

// ==============================================================================
// 0. ĐĂNG NHẬP & PHÂN QUYỀN (ADMIN TOÀN QUYỀN / VIEWER CHỈ XEM BÁO CÁO)
// ==============================================================================
app.get('/login', (req, res) => {
  if (auth.getSessionUser(req)) return res.redirect('/');
  return res.sendFile(path.join(__dirname, '..', 'public', 'login.html'));
});

app.get(['/', '/index.html'], (req, res) => {
  if (!auth.getSessionUser(req)) return res.redirect('/login');
  return res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

app.post('/api/v1/auth/login', async (req, res) => {
  try {
    const { username, password, remember } = req.body || {};
    const user = await auth.authenticate(username, password);
    if (!user) {
      return res.status(401).json({ ok: false, error: 'Sai tên đăng nhập hoặc mật khẩu.' });
    }
    const token = auth.createSessionToken(user, remember !== false);
    auth.setSessionCookie(res, req, token, remember !== false);
    return res.json({ ok: true, user });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message || 'Lỗi xác thực.' });
  }
});

app.post('/api/v1/auth/logout', (req, res) => {
  auth.clearSessionCookie(res, req);
  return res.json({ ok: true });
});

app.get('/api/v1/auth/me', (req, res) => {
  const user = auth.getSessionUser(req);
  if (!user) return res.status(401).json({ authenticated: false });
  return res.json({ authenticated: true, user });
});

app.use(express.static(path.join(__dirname, '..', 'public')));

// Chặn truy cập API trái phép và khóa mọi thao tác ghi/nhập/xóa với tài khoản chỉ xem
app.use((req, res, next) => {
  const reqPath = req.path || '';
  if (
    reqPath === '/api/v1/health' ||
    reqPath === '/api/v1/cron/sync' ||
    reqPath.startsWith('/api/v1/auth/') ||
    reqPath.startsWith('/webhooks/') ||
    reqPath === '/auth/shopee/callback' ||
    reqPath === '/auth/tiktok/callback' ||
    reqPath === '/api/v1/oauth/tiktok-ads/callback'
  ) {
    return next();
  }

  const isAdminOnly =
    reqPath === '/auth/shopee/login' ||
    reqPath === '/auth/tiktok/login' ||
    reqPath === '/api/v1/oauth/tiktok-ads/start' ||
    reqPath === '/api/v1/state/sync' ||
    reqPath.startsWith('/api/v1/sync/') ||
    reqPath.startsWith('/api/v1/manual/') ||
    reqPath.startsWith('/api/v1/orders') ||
    reqPath.startsWith('/api/v1/skus/') ||
    reqPath.startsWith('/api/v1/users');

  if (isAdminOnly) {
    return auth.requireAdmin(req, res, next);
  }
  if (reqPath.startsWith('/api/v1/')) {
    return auth.requireAuth(req, res, next);
  }
  return next();
});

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

app.get('/api/v1/oauth/tiktok-ads/start', (_req, res) => {
  try {
    res.redirect(tiktokAdsClient.getAuthUrl());
  } catch (err) {
    res.status(400).send(`<h3>Chưa cấu hình TikTok Ads API</h3><p>${err.message}</p><a href="/">Quay lại Fyto Ecom</a>`);
  }
});

app.get('/api/v1/oauth/tiktok-ads/callback', async (req, res) => {
  try {
    const authCode = req.query.auth_code || req.query.code;
    if (!authCode) return res.status(400).send('Thiếu tham số auth_code từ TikTok for Business.');
    await tiktokAdsClient.exchangeAuthCode(String(authCode));
    try { await tiktokAdsClient.syncDailyAds(14); } catch (e) { console.warn('[TikTok Ads Initial Sync]', e.message); }
    res.redirect('/?tiktok_ads_connected=1');
  } catch (err) {
    res.status(500).send(`<h3>Lỗi đổi token TikTok Ads</h3><p>${err.message}</p><a href="/">Quay lại Fyto Ecom</a>`);
  }
});

// ==============================================================================
// 2. REST API CHO GIAO DIỆN WEB OMNISHOP (SUPABASE-BACKED)
// ==============================================================================

// Quản lý tài khoản đăng nhập (Admin-only, lưu vào Supabase)
app.get('/api/v1/users', async (_req, res) => {
  try {
    const users = await auth.listUsers();
    res.json({ users, storageMode: storage.isUsingSupabase() ? 'supabase' : 'local_json' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/v1/users', async (req, res) => {
  try {
    const created = await auth.createUser(req.body || {});
    res.status(201).json({ ok: true, user: created });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.patch('/api/v1/users/:username', async (req, res) => {
  try {
    const updated = await auth.updateUser(req.params.username, req.body || {}, req.user?.username || '');
    res.json({ ok: true, user: updated });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/v1/users/:username', async (req, res) => {
  try {
    const result = await auth.deleteUser(req.params.username, req.user?.username || '');
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/v1/health', (_req, res) => {
  res.json({ ok: true, storageMode: storage.isUsingSupabase() ? 'supabase' : 'local_json', lastWebhook: lastWebhookInfo });
});

app.post('/api/v1/state/sync', async (req, res) => {
  try {
    const { orders: _ignoredOrders, ...safePayload } = req.body || {};
    const result = await storage.syncFullState(safePayload);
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
        tiktok_api: Boolean(db.tokens.tiktok_api),
        tiktok_ads: Boolean(db.tokens.tiktok_ads)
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


const hourlyAdsCache = new Map();
app.get('/api/v1/ads/hourly', async (req, res) => {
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
// 2B. REALTIME WEBHOOKS (SHOPEE PUSH MECHANISM & TIKTOK) + FREE CRON ENDPOINT
// ==============================================================================
let lastWebhookInfo = { at: null, source: null, order_sn: null, status: null };

app.post('/webhooks/shopee', (req, res) => {
  const payload = req.body || {};
  const fullUrl = `${req.headers['x-forwarded-proto'] || req.protocol}://${req.get('host')}${req.originalUrl}`;
  const sig = req.headers['authorization'] || '';

  // Respond 200 OK immediately so Shopee Push Mechanism never times out or disables
  res.status(200).json({ code: 0, msg: 'ok' });

  if (sig && !shopeeClient.verifyPushSignature(fullUrl, req.rawBody || '', sig)) {
    console.warn('[Webhook Shopee] Chữ ký Authorization không khớp, bỏ qua sự kiện.');
    return;
  }

  // code 3 = order_status_push (đơn mới, hủy, hoàn thành, đổi trạng thái)
  const code = Number(payload.code);
  const shopId = payload.shop_id;
  const ordersn = payload.data?.ordersn || payload.data?.order_sn;
  if (code === 3 && shopId && ordersn) {
    lastWebhookInfo = { at: new Date().toISOString(), source: 'shopee', order_sn: ordersn, status: payload.data?.status || '' };
    shopeeClient.syncSingleOrderBySn(shopId, ordersn)
      .then(r => console.log('[Webhook Shopee] Đã cập nhật đơn realtime:', r))
      .catch(err => console.error('[Webhook Shopee] Lỗi đồng bộ đơn:', err.message));
  }
});

app.post('/webhooks/tiktok', (req, res) => {
  res.status(200).json({ code: 0, msg: 'ok' });
  const payload = req.body || {};
  if (payload.type === 1 && payload.data?.order_id) {
    lastWebhookInfo = { at: new Date().toISOString(), source: 'tiktok', order_sn: payload.data.order_id, status: payload.data.order_status || '' };
    tiktokClient.syncDailyMetrics(2).catch(err => console.error('[Webhook TikTok]', err.message));
  }
});

// Dùng cho dịch vụ cron miễn phí (cron-job.org) gọi mỗi 10-15 phút để giữ Render thức & đồng bộ tự động


app.get('/api/v1/tiktok/orders/:orderId/settlement', async (req, res) => {
  try {
    const orderId = String(req.params.orderId || '').trim();
    if (!orderId) return res.status(400).json({ ok: false, error: 'Thiếu mã đơn hàng.' });
    const detail = await tiktokClient.getOrderSettlementDetail(orderId);
    return res.json({ ok: true, ...detail });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message || 'Không lấy được dữ liệu quyết toán TikTok.' });
  }
});


app.post('/api/v1/export/orders', async (req, res) => {
  try {
    const { shopId, startDate, endDate } = req.body || {};
    if (!shopId || !['shopee_manual', 'shopee_api', 'tiktok_api'].includes(shopId)) {
      return res.status(400).json({ ok: false, error: 'Vui lòng chọn gian hàng hợp lệ (Shopee Mall, Shopee Thường hoặc TikTok Shop).' });
    }
    let result;
    if (shopId === 'tiktok_api') {
      const rawOrders = await tiktokClient.fetchFullOrdersForExport(startDate, endDate);
      if (!rawOrders.length) return res.status(404).json({ ok: false, error: 'Không có đơn hàng TikTok Shop nào trong khoảng ngày đã chọn.' });
      result = await orderExporter.buildTikTokOrdersWorkbook(rawOrders, startDate, endDate);
    } else {
      const rawOrders = await shopeeClient.fetchFullOrdersForExport(shopId, startDate, endDate);
      if (!rawOrders.length) return res.status(404).json({ ok: false, error: 'Không có đơn hàng Shopee nào trong khoảng ngày đã chọn.' });
      result = await orderExporter.buildShopeeOrdersWorkbook(rawOrders, shopId, startDate, endDate);
    }

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
    res.setHeader('X-Export-Filename', result.filename);
    res.setHeader('X-Export-Orders', String(result.orderCount));
    res.setHeader('X-Export-Rows', String(result.rowCount));
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, X-Export-Filename, X-Export-Orders, X-Export-Rows');
    return res.send(result.buffer);
  } catch (err) {
    console.error('[Export Orders]', err);
    return res.status(500).json({ ok: false, error: err.message || 'Lỗi xuất file Excel đơn hàng.' });
  }
});

app.post('/api/v1/export/misa-packed-day', async (req, res) => {
  try {
    const date = String(req.body?.date || '').trim();
    const shopId = String(req.body?.shopId || 'all').trim();
    const db = await storage.readDb();
    const result = await misaExporter.buildMisaPackedDayWorkbook(db.orders || [], date, shopId, { skus: db.skus || [], masterProducts: db.masterProducts || [] });
    const encodedName = encodeURIComponent(result.filename);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="Mau_Ban_hang_Misa_${date}.xlsx"; filename*=UTF-8''${encodedName}`);
    res.setHeader('X-Export-Filename-Encoded', encodedName);
    res.setHeader('X-Export-Orders', String(result.orderCount));
    res.setHeader('X-Export-Rows', String(result.rowCount));
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition, X-Export-Filename-Encoded, X-Export-Orders, X-Export-Rows');
    return res.send(Buffer.from(result.buffer));
  } catch (err) {
    console.error('[Export MISA Packed Day]', err);
    return res.status(400).json({ ok: false, error: err.message || 'Không thể xuất file MISA.' });
  }
});

app.get('/api/v1/cron/sync', async (req, res) => {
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
  return res.json({ ok: true, at: new Date().toISOString(), lastWebhook: lastWebhookInfo, synced });
});

// ==============================================================================
// 3. CRON JOBS TỰ ĐỘNG GIA HẠN TOKEN & ĐỒNG BỘ DỮ LIỆU
// ==============================================================================
cron.schedule('0 */3 * * *', async () => {
  for (const slot of ['shopee_api', 'shopee_manual']) {
    try {
      if (!(await storage.getToken(slot))) continue;
      await shopeeClient.refreshAccessToken(slot);
      console.log(`[CRON] Đã tự động gia hạn ${slot} access_token`);
    } catch (err) {
      console.error(`[CRON] Lỗi gia hạn ${slot} token:`, err.message);
    }
  }
});

cron.schedule('*/15 * * * *', async () => {
  await Promise.all([
    ...['shopee_api', 'shopee_manual'].map(async (slot) => {
      try {
        if (await storage.getToken(slot)) await shopeeClient.syncDailyMetrics(2, slot);
      } catch (err) {
        console.error(`[CRON Sync ${slot}]`, err.message);
      }
    }),
    (async () => {
      try {
        if (await storage.getToken('tiktok_api')) await tiktokClient.syncDailyMetrics(2);
      } catch (err) {
        console.error('[CRON Sync tiktok_api]', err.message);
      }
    })(),
    (async () => {
      try {
        if (await storage.getToken('tiktok_ads')) await tiktokAdsClient.syncDailyAds(2);
      } catch (err) {
        console.error('[CRON Sync tiktok_ads]', err.message);
      }
    })()
  ]);
});

app.listen(PORT, () => {
  const mode = storage.isUsingSupabase()
    ? 'Supabase PostgreSQL (Cloud)'
    : 'Local JSON (data/db.json - điền SUPABASE_URL vào .env để bật Cloud)';
  console.log(`Fyto Ecom đang chạy tại: http://localhost:${PORT}`);
  console.log(`[Database] ${mode}`);
});
