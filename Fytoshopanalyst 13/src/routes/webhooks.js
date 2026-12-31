/**
 * Nhận thông báo đơn hàng tức thì từ Shopee và TikTok.
 */
const express = require('express');
const shopeeClient = require('../services/shopee');
const tiktokClient = require('../services/tiktokShop');
const webhookStatus = require('../services/webhookStatus');

const router = express.Router();

router.post('/webhooks/shopee', (req, res) => {
  const payload = req.body || {};
  const fullUrl = `${String(req.headers['x-forwarded-proto'] || req.protocol).split(',')[0].trim()}://${req.get('host')}${req.originalUrl}`;
  const sig = req.headers['authorization'] || '';

  // Respond 200 OK immediately so Shopee Push Mechanism never times out or disables
  res.status(200).json({ code: 0, msg: 'ok' });

  if (!shopeeClient.verifyPushSignature(fullUrl, req.rawBody || '', sig)) {
    console.warn('[Webhook Shopee] Thiếu chữ ký hoặc chữ ký không khớp, bỏ qua sự kiện.');
    return;
  }

  // code 3 = order_status_push (đơn mới, hủy, hoàn thành, đổi trạng thái)
  const code = Number(payload.code);
  const shopId = payload.shop_id;
  const ordersn = payload.data?.ordersn || payload.data?.order_sn;
  if (code === 3 && shopId && ordersn) {
    webhookStatus.last = { at: new Date().toISOString(), source: 'shopee', order_sn: ordersn, status: payload.data?.status || '' };
    shopeeClient.syncSingleOrderBySn(shopId, ordersn)
      .then(r => console.log('[Webhook Shopee] Đã cập nhật đơn realtime:', r))
      .catch(err => console.error('[Webhook Shopee] Lỗi đồng bộ đơn:', err.message));
  }
});

router.post('/webhooks/tiktok', (req, res) => {
  res.status(200).json({ code: 0, msg: 'ok' });
  if (!tiktokClient.verifyWebhookSignature(req.rawBody || '', req.headers['authorization'] || '')) {
    console.warn('[Webhook TikTok] Thiếu chữ ký hoặc chữ ký không khớp, bỏ qua sự kiện.');
    return;
  }
  const payload = req.body || {};
  if (payload.type === 1 && payload.data?.order_id) {
    webhookStatus.last = { at: new Date().toISOString(), source: 'tiktok', order_sn: payload.data.order_id, status: payload.data.order_status || '' };
    tiktokClient.syncDailyMetrics(2).catch(err => console.error('[Webhook TikTok]', err.message));
  }
});

module.exports = router;
