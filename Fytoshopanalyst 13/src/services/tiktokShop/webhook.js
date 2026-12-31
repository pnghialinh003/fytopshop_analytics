/**
 * Kiểm tra thông báo có đúng do TikTok Shop gửi không (chữ ký = HMAC-SHA256 của app_key + nội dung).
 */
const crypto = require('crypto');
const { safeEqual } = require('../auth');

function verifyWebhookSignature(rawBody, authHeader) {
  const appKey = process.env.TIKTOK_APP_KEY || '';
  const appSecret = process.env.TIKTOK_APP_SECRET || '';
  if (!appKey || !appSecret || !authHeader) return false;
  const expected = crypto.createHmac('sha256', appSecret).update(`${appKey}${rawBody || ''}`).digest('hex');
  return safeEqual(String(authHeader).trim().toLowerCase(), expected);
}

module.exports = {
  verifyWebhookSignature
};
