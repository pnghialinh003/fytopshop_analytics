/**
 * Ủy quyền gian hàng: Shopee, TikTok Shop, TikTok Ads.
 */
const express = require('express');
const shopeeClient = require('../services/shopee');
const tiktokClient = require('../services/tiktokShop');
const tiktokAdsClient = require('../services/tiktokAds');

const router = express.Router();

router.get('/auth/shopee/login', (req, res) => {
  try {
    res.redirect(shopeeClient.getAuthUrl(String(req.query.slot || 'shopee_api')));
  } catch (err) {
    res.status(400).send(`Lỗi cấu hình Shopee: ${err.message}`);
  }
});

router.get('/auth/shopee/callback', async (req, res) => {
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

router.get('/auth/tiktok/login', (_req, res) => {
  try {
    res.redirect(tiktokClient.getAuthUrl());
  } catch (err) {
    res.status(400).send(`Lỗi cấu hình TikTok Shop: ${err.message}`);
  }
});

router.get('/auth/tiktok/callback', async (req, res) => {
  try {
    const { code } = req.query;
    if (!code) return res.status(400).send('Thiếu tham số code từ TikTok Shop.');
    await tiktokClient.exchangeCodeForToken(String(code));
    res.send('<h3>Kết nối TikTok Shop thành công và đã lưu Token vào Database!</h3><a href="/">Mở Fyto Ecom</a>');
  } catch (err) {
    res.status(500).send(`Lỗi đổi token TikTok Shop: ${err.message}`);
  }
});

router.get('/api/v1/oauth/tiktok-ads/start', (_req, res) => {
  try {
    res.redirect(tiktokAdsClient.getAuthUrl());
  } catch (err) {
    res.status(400).send(`<h3>Chưa cấu hình TikTok Ads API</h3><p>${err.message}</p><a href="/">Quay lại Fyto Ecom</a>`);
  }
});

router.get('/api/v1/oauth/tiktok-ads/callback', async (req, res) => {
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

module.exports = router;
