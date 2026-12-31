/**
 * Thêm hoặc cập nhật một đơn hàng / một ngày số liệu rồi lưu lại.
 */
import { state } from './state.js';
import { saveData } from './cloudSync.js';

export function upsertRecord(rec) {
  const idx = state.data.records.findIndex(r => r.shop_id === rec.shop_id && r.date === rec.date);
  if (idx >= 0) state.data.records[idx] = { ...state.data.records[idx], ...rec };
  else state.data.records.push(rec);
  saveData(state.data);
}

export function upsertOrder(ord) {
  const idx = state.data.orders.findIndex(o => o.order_id === ord.order_id);
  if (idx >= 0) state.data.orders[idx] = ord;
  else state.data.orders.unshift(ord);
  saveData(state.data);
}
