/**
 * PAGE 4: SẢN PHẨM & TỒN KHO (Products & Master SKU Inventory)
 * Chia 3 tab con gọn gàng:
 *   - Tab 4a: Sản phẩm chính & Kho chung (quản lý tồn kho gốc gộp 3 shop, tự trừ theo hệ số combo)
 *   - Tab 4b: Danh mục sàn & Quy đổi (gắn mã sàn của 3 shop về SP chính + Hệ số ×1, ×2, ×3...)
 *   - Tab 4c: Top Bán chạy
 */
import { productsLayout } from './layout.js';
import { productsMaster } from './masterTab.js';
import { productsCatalog } from './catalogTab.js';
import { productsTopSellers } from './topSellersTab.js';

// Gộp các phần lại thành một trang; các hàm gọi nhau qua "this." nên tên hàm không được trùng nhau.
export const productsPage = {
  ...productsLayout,
  ...productsMaster,
  ...productsCatalog,
  ...productsTopSellers
};
