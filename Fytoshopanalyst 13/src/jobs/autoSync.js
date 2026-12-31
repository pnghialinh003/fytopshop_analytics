/**
 * VIỆC CHẠY TỰ ĐỘNG: gia hạn token mỗi 3 giờ, đồng bộ dữ liệu mỗi 15 phút.
 * Muốn đổi tần suất: sửa chuỗi trong cron.schedule(...).
 */
const cron = require('node-cron');
const storage = require('../storage');
const shopeeClient = require('../services/shopee');
const tiktokClient = require('../services/tiktokShop');
const tiktokAdsClient = require('../services/tiktokAds');

module.exports = function startAutoSync() {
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
};
