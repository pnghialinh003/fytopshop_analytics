/**
 * Nhập / xóa số liệu ngày, đơn hàng; xóa sản phẩm, chi phí marketing.
 */
const express = require('express');
const storage = require('../storage');

const router = express.Router();

router.post('/api/v1/manual/daily', async (req, res) => {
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
    await storage.upsertDailyRecords(valid);
    return res.json({ ok: true, saved: valid.length });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/api/v1/manual/daily/:id', async (req, res) => {
  try {
    await storage.deleteRecordById(req.params.id);
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.post('/api/v1/orders', async (req, res) => {
  try {
    const payload = Array.isArray(req.body) ? req.body : [req.body];
    const valid = payload.filter(o => o && o.order_id);
    if (!valid.length) return res.status(400).json({ error: 'Thiếu order_id hợp lệ.' });
    await storage.upsertOrders(valid);
    return res.json({ ok: true, saved: valid.length });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/api/v1/orders/:orderId', async (req, res) => {
  try {
    await storage.deleteOrderById(req.params.orderId);
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/api/v1/skus/:skuId', async (req, res) => {
  try {
    await storage.deleteSkuById(req.params.skuId);
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/api/v1/master-products/:id', async (req, res) => {
  try {
    await storage.deleteMasterProductById(req.params.id);
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/api/v1/marketing-logs/:id', async (req, res) => {
  try {
    await storage.deleteMarketingLogById(req.params.id);
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;
