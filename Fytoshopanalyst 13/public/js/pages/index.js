/**
 * DANH SÁCH TRANG. Tên bên trái phải trùng với "id" của mục menu trong layout/menuConfig.js.
 */
import { overviewPage } from './overview.js';
import { ordersPage } from './orders/index.js';
import { analyticsPage } from './analytics/index.js';
import { productAnalyticsPage } from './productAnalytics/index.js';
import { productsPage } from './products/index.js';
import { customersPage } from './customers.js';
import { marketingPage } from './marketing/index.js';
import { render as renderReports } from './reports/index.js';

window.OmniPages = {
  overview: overviewPage,
  orders: ordersPage,
  analytics: analyticsPage,
  product_analytics: productAnalyticsPage,
  products: productsPage,
  customers: customersPage,
  marketing: marketingPage,
  reports: { render: renderReports }
};
