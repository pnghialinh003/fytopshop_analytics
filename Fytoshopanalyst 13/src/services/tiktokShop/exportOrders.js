/**
 * Lấy đầy đủ đơn TikTok để xuất Excel.
 */
const { callTikTokApi } = require('./api');
const { mapTikTokStatus } = require('./helpers');

/**
 * Kéo đầy đủ chi tiết đơn hàng TikTok Shop trực tiếp từ API (gồm địa chỉ, SĐT, mã vận đơn, giá gốc, chiết khấu)
 * để xuất file Excel đầy đủ cột giống TikTok Seller Center (OrderSKUList)
 */
async function fetchFullOrdersForExport(startDate, endDate) {
  const parseYmd = (s) => {
    const m = String(s || '').match(/^(d{4})-(d{2})-(d{2})$/);
    if (!m) return null;
    return Math.floor(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0) / 1000) - 7 * 3600;
  };
  const nowSec = Math.floor(Date.now() / 1000);
  const startSec = parseYmd(startDate) || (nowSec - 7 * 86400);
  const endSecParsed = parseYmd(endDate);
  const endSec = endSecParsed ? (endSecParsed + 86400 - 1) : nowSec;

  const rawOrders = [];
  let pageToken = '';
  while (true) {
    const data = await callTikTokApi(
      'POST',
      '/order/202309/orders/search',
      { page_size: 100, ...(pageToken ? { page_token: pageToken } : {}) },
      { create_time_ge: startSec, create_time_lt: endSec }
    );
    for (const o of data?.orders || []) {
      rawOrders.push({ ...o, status_vn: mapTikTokStatus(o.status) });
    }
    pageToken = data?.next_page_token || '';
    if (!pageToken) break;
  }

  rawOrders.sort((a, b) => (Number(b.create_time) || 0) - (Number(a.create_time) || 0));
  return rawOrders;
}

module.exports = {
  fetchFullOrdersForExport
};
