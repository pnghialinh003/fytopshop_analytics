/**
 * Quyết toán đơn TikTok và xuất file Excel (đơn hàng gốc, MISA).
 */
const express = require('express');
const storage = require('../storage');
const shopeeClient = require('../services/shopee');
const tiktokClient = require('../services/tiktokShop');
const orderExporter = require('../services/orderExporter');
const misaExporter = require('../services/misaExporter');

const router = express.Router();

router.get('/api/v1/tiktok/orders/:orderId/settlement', async (req, res) => {
  try {
    const orderId = String(req.params.orderId || '').trim();
    if (!orderId) return res.status(400).json({ ok: false, error: 'Thiếu mã đơn hàng.' });
    const detail = await tiktokClient.getOrderSettlementDetail(orderId);
    return res.json({ ok: true, ...detail });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message || 'Không lấy được dữ liệu quyết toán TikTok.' });
  }
});

router.post('/api/v1/export/orders', async (req, res) => {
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

router.post('/api/v1/export/misa-packed-day', async (req, res) => {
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

module.exports = router;
