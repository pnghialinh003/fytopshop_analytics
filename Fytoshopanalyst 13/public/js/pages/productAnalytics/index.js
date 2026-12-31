/**
 * PAGE: PHÂN TÍCH SẢN PHẨM (Chỉ phân tích theo Sản phẩm chính)
 * Gom toàn bộ đơn hàng của 3 shop theo Sản phẩm chính và tự quy đổi hệ số Combo (×1, ×2, ×3...).
 * Chia 2 tab con:
 *   - Tab 1: Bảng SL & Doanh số (kèm biểu đồ trực quan Doanh số & Số đơn hợp lệ theo SP)
 *   - Tab 2: Biểu đồ & Xu hướng (Doanh số & Số đơn SP, Sản lượng qua từng tháng, Doanh số theo tuần trong tháng)
 */
import { productAnalyticsLayout } from './layout.js';
import { productAnalyticsData } from './data.js';
import { productAnalyticsTable } from './tableTab.js';
import { productAnalyticsCharts } from './chartsTab.js';

// Gộp các phần lại thành một trang; các hàm gọi nhau qua "this." nên tên hàm không được trùng nhau.
export const productAnalyticsPage = {
  ...productAnalyticsLayout,
  ...productAnalyticsData,
  ...productAnalyticsTable,
  ...productAnalyticsCharts
};
