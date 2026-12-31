/**
 * STORE — cửa vào của phần dữ liệu & tính chỉ số. Các trang chỉ dùng những hàm liệt kê ở đây.
 */
import { SHOPS } from '../config.js';
import { state } from './state.js';
import { saveData, initCloudSync, startLivePolling } from './cloudSync.js';
import { getActiveTimeWindow } from './timeWindow.js';
import { getFilteredRecords, getRecordsForRange, getFilteredOrders, getOrdersInWindow, aggregateRecords } from './metrics.js';
import { upsertRecord, upsertOrder } from './mutations.js';
import { detectPackQty, isGiftItem, findMatchingSku } from './skuMatching.js';
import { getProductSoldQty, getProductStockStats, getMasterStockStats } from './stock.js';
import { destroyCharts, showToast, bindSearchDebounce } from './ui.js';
import { fmtVND, fmtFullVND, fmtPct } from './format.js';

export const Store = {
  state,
  SHOPS,
  saveData, initCloudSync, startLivePolling,
  getActiveTimeWindow,
  getFilteredRecords, getRecordsForRange, getFilteredOrders, getOrdersInWindow, aggregateRecords,
  upsertRecord, upsertOrder,
  detectPackQty, isGiftItem, findMatchingSku,
  getProductSoldQty, getProductStockStats, getMasterStockStats,
  destroyCharts, showToast, bindSearchDebounce,
  fmtVND, fmtFullVND, fmtPct
};

window.OmniStore = Store;
