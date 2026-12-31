/**
 * Trạng thái chung của web: dữ liệu, trang đang mở, tab con, phân trang, bộ lọc.
 * Muốn đổi bộ lọc mặc định khi mở web: sửa "filters" trong biến state.
 */
import { STORAGE_KEY } from '../config.js';

function emptyState() {
  return {
    records: [],
    orders: [],
    skus: [],
    masterProducts: [],
    marketingLogs: [],
    channelSummary: {}, // { shop_id: { product_card, video, live, affiliate, ads } }
    lastSync: { shopee_api: 'Chưa kết nối', tiktok_api: 'Chưa kết nối' }
  };
}

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.records) && Array.isArray(parsed.skus)) {
        return {
          records: parsed.records,
          orders: Array.isArray(parsed.orders) ? parsed.orders : [],
          skus: parsed.skus,
          masterProducts: Array.isArray(parsed.masterProducts) ? parsed.masterProducts.map(m => ({ ...m, unit: 'Hộp' })) : [],
          marketingLogs: Array.isArray(parsed.marketingLogs) ? parsed.marketingLogs : [],
          channelSummary: parsed.channelSummary || {},
          lastSync: parsed.lastSync || { shopee_api: 'Chưa kết nối', tiktok_api: 'Chưa kết nối' }
        };
      }
    }
  } catch (_e) {
    // Ignore storage errors in sandboxed contexts
  }
  return emptyState();
}

export const state = {
  data: loadData(),
  activePage: 'overview',
  subTabs: {
    orders: 'ledger',
    analytics: 'funnel',
    productAnalytics: 'table',
    customers: 'all',
    marketing: 'ledger',
    products: 'master',
    import: 'excel'
  },
  pagination: {
    orders: 1,
    dailyLog: 1,
    products: 1,
    productAnalytics: 1,
    customers: 1,
    marketing: 1
  },
  filters: (() => {
    const _now = new Date();
    const _pad = (n) => String(n).padStart(2, '0');
    const _today = `${_now.getFullYear()}-${_pad(_now.getMonth() + 1)}-${_pad(_now.getDate())}`;
    return {
    shop: 'all',
    timeMode: 'today',
    orderType: 'placed',
    rangeStart: _today,
    rangeEnd: _today,
    selectedDate: _today,
    selectedMonth: _pad(_now.getMonth() + 1),
    selectedYear: String(_now.getFullYear()),
    orderSearch: '',
    orderStatus: 'all',
    productSearch: '',
    paSearch: '',
    paSort: 'qty',
    paGroupBy: 'master',
    custSearch: '',
    custSeg: 'all',
    custSort: 'gmv',
    mktChannel: 'all'
    };
  })(),
  charts: {}
};
