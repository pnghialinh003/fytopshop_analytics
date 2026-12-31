/**
 * PAGE: QUẢNG CÁO & KOC (Shopee Ads + TikTok GMV Max + Booking KOC / Affiliate)
 * - Header Strip gọn 1 dòng (không lặp KPI giữa 3 subtab)
 * - Tab 1: Chiến dịch & Chi phí (kiểm soát ngân sách & tỷ lệ đạt hòa vốn)
 * - Tab 2: Khung giờ vàng & Tối ưu (Top 3 xếp dọc + Bản đồ nhiệt ROAS 24h + Biểu đồ đường nổi trên cột + Bảng 6 ca giờ)
 * - Tab 3: Biểu đồ Hiệu quả (3 thẻ chẩn đoán nhanh + 2 biểu đồ chiến dịch)
 */
import { marketingLayout } from './layout.js';
import { marketingLedger } from './ledgerTab.js';
import { marketingGoldenHours } from './goldenHoursTab.js';
import { marketingCharts } from './chartsTab.js';
import { marketingModals } from './modals.js';

// Gộp các phần lại thành một trang; các hàm gọi nhau qua "this." nên tên hàm không được trùng nhau.
export const marketingPage = {
  ...marketingLayout,
  ...marketingLedger,
  ...marketingGoldenHours,
  ...marketingCharts,
  ...marketingModals
};
