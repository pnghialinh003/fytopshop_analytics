/**
 * SHOPEE — cửa vào của phần kết nối Shopee.
 */
const { getAuthUrl, exchangeCodeForToken, refreshAccessToken } = require('./api');
const { syncDailyMetrics } = require('./sync');
const { getHourlyAdsPerformance } = require('./ads');
const { verifyPushSignature, syncSingleOrderBySn } = require('./webhook');
const { fetchFullOrdersForExport } = require('./exportOrders');

module.exports = {
  getAuthUrl,
  exchangeCodeForToken,
  refreshAccessToken,
  syncDailyMetrics,
  getHourlyAdsPerformance,
  verifyPushSignature,
  syncSingleOrderBySn,
  fetchFullOrdersForExport
};
