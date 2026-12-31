/**
 * Nhập / xóa số liệu ngày, đơn hàng; sửa giá vốn SKU.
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
    const db = await storage.upsertDailyRecords(valid);
    return res.json({ ok: true, saved: valid.length, recordsCount: db.records.length });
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
    const db = await storage.upsertOrders(valid);
    return res.json({ ok: true, saved: valid.length, ordersCount: (db.orders || []).length });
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

router.patch('/api/v1/skus/:skuId/cogs', async (req, res) => {
  try {
    const updated = await storage.updateSkuCogs(req.params.skuId, req.body?.cogs);
    if (!updated) return res.status(404).json({ error: 'Không tìm thấy mã SKU.' });
    return res.json({ ok: true, sku: updated });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

module.exports = router;
