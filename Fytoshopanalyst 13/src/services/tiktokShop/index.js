/**
 * TIKTOK SHOP — cửa vào của phần kết nối TikTok Shop.
 */
const { getAuthUrl, exchangeCodeForToken, refreshAccessToken } = require('./api');
const { syncDailyMetrics } = require('./sync');
const { getOrderSettlementDetail } = require('./settlement');
const { fetchFullOrdersForExport } = require('./exportOrders');
const { verifyWebhookSignature } = require('./webhook');

module.exports = {
  getAuthUrl,
  exchangeCodeForToken,
  refreshAccessToken,
  syncDailyMetrics,
  getOrderSettlementDetail,
  fetchFullOrdersForExport,
  verifyWebhookSignature
};
