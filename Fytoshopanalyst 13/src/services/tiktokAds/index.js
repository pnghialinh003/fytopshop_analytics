/**
 * TIKTOK ADS — cửa vào của phần quảng cáo TikTok.
 */
const { getConfig, getAuthUrl, exchangeAuthCode } = require('./api');
const { syncDailyAds } = require('./dailyAds');
const { getHourlyAdsPerformance } = require('./hourlyAds');

module.exports = {
  getConfig,
  getAuthUrl,
  exchangeAuthCode,
  syncDailyAds,
  getHourlyAdsPerformance
};
