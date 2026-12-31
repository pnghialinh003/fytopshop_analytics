/**
 * Một lần đồng bộ Shopee: đơn hàng + quảng cáo + (tùy chọn) sản phẩm.
 */
const storage = require('../../storage');
const { syncOrdersAndFees } = require('./orders');
const { syncAdsPerformance } = require('./ads');
const { syncProducts } = require('./products');

async function syncDailyMetrics(days = 7, shopSlot = 'shopee_api', options = {}) {
  const includeProducts = Boolean(options.includeProducts);
  const { orders, records } = await syncOrdersAndFees(shopSlot, days, options);
  const marketingLogs = await syncAdsPerformance(shopSlot, days, options).catch(() => []);
  const payload = { orders, records, marketingLogs };
  let productsCount = 0;
  let productsError = '';
  if (includeProducts) {
    const skus = await syncProducts(shopSlot).catch((err) => {
      console.error('[Kéo sản phẩm]', err.message);
      productsError = err.message;
      return [];
    });
    if (skus.length > 0) {
      payload.skus = skus;
      productsCount = skus.length;
    }
  }
  await storage.syncFullState(payload);
  return {
    ordersCount: orders.length,
    daysCount: records.length,
    productsCount,
    ...(productsError ? { productsError } : {}),
    adsCount: marketingLogs.length
  };
}

module.exports = {
  syncDailyMetrics
};
