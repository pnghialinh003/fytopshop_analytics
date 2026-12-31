/**
 * STORAGE — cửa vào của phần lưu trữ. Các file khác chỉ dùng những hàm liệt kê ở đây.
 */
const { isUsingSupabase } = require('./supabase');
const { readDb } = require('./readState');
const { syncFullState, upsertDailyRecords, upsertOrders, deleteRecordById, deleteOrderById, deleteMasterProductById, deleteSkuById, deleteMarketingLogById } = require('./writeState');
const { saveToken, getToken } = require('./tokens');
const { getUsers, saveUsers } = require('./users');

module.exports = {
  isUsingSupabase,
  readDb,
  syncFullState,
  upsertDailyRecords,
  upsertOrders,
  deleteRecordById,
  deleteOrderById,
  deleteMasterProductById,
  deleteSkuById,
  deleteMarketingLogById,
  saveToken,
  getToken,
  getUsers,
  saveUsers
};
