/**
 * PAGE 3: PHÂN TÍCH BÁN HÀNG (Viết lại chuẩn xác theo từng ngày — hỗ trợ nhiều tháng & 3 sàn)
 *   - Tab 3a: Phễu & Lưu lượng (Hiển thị -> Click -> Truy cập -> Đơn hàng -> Khách quay lại)
 *   - Tab 3b: Nguồn Doanh thu (Tính chính xác từng ngày YYYY-MM-DD, tách 3 sàn + bảng Ngày/Tuần/Tháng/Năm)
 *   - Tab 3c: Nhật ký Ngày (phân trang)
 */
import { analyticsLayout } from './layout.js';
import { analyticsImport } from './importFile.js';
import { analyticsFunnel } from './funnelTab.js';
import { analyticsChannels } from './channelsTab.js';
import { analyticsDaily } from './dailyTab.js';

// Gộp các phần lại thành một trang; các hàm gọi nhau qua "this." nên tên hàm không được trùng nhau.
export const analyticsPage = {
  ...analyticsLayout,
  ...analyticsImport,
  ...analyticsFunnel,
  ...analyticsChannels,
  ...analyticsDaily
};
