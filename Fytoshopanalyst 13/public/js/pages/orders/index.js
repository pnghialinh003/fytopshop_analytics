/**
 * PAGE 2: ĐƠN HÀNG & PHÍ SÀN (Orders)
 * Chia nhỏ làm 2 tab con + phân trang 12 dòng/trang để không bao giờ quá tải dữ liệu trên 1 màn hình:
 *   - Tab 2a: Sổ Đơn hàng chi tiết (bấm từng đơn xem modal bóc tách phí sàn & quyết toán)
 *   - Tab 2b: Thống kê Hủy / Hoàn & Chi phí đơn
 */
import { ordersLayout } from './layout.js';
import { ordersHelpers } from './helpers.js';
import { ordersLedger } from './ledgerTab.js';
import { ordersDetailModal } from './orderDetailModal.js';
import { ordersPrep } from './prepTab.js';
import { ordersCancels } from './cancelsTab.js';
import { ordersExportModal } from './exportModal.js';

// Gộp các phần lại thành một trang; các hàm gọi nhau qua "this." nên tên hàm không được trùng nhau.
export const ordersPage = {
  ...ordersLayout,
  ...ordersHelpers,
  ...ordersLedger,
  ...ordersDetailModal,
  ...ordersPrep,
  ...ordersCancels,
  ...ordersExportModal
};
