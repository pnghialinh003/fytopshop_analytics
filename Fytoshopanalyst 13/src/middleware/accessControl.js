/**
 * PHÂN QUYỀN: chặn truy cập API trái phép và khóa mọi thao tác ghi/nhập/xóa với tài khoản chỉ xem.
 * Thêm đường dẫn API mới thì xem lại danh sách ở đây.
 */
const auth = require('../services/auth');

module.exports = function accessControl(req, res, next) {
  // Express không phân biệt hoa/thường và dấu / cuối, nên phải chuẩn hóa trước khi so sánh
  const reqPath = String(req.path || '').toLowerCase().replace(/\/+$/, '') || '/';
  if (
    reqPath === '/api/v1/health' ||
    reqPath === '/api/v1/cron/sync' ||
    reqPath.startsWith('/api/v1/auth/') ||
    reqPath.startsWith('/webhooks/') ||
    reqPath === '/auth/shopee/callback' ||
    reqPath === '/auth/tiktok/callback' ||
    reqPath === '/api/v1/oauth/tiktok-ads/callback'
  ) {
    return next();
  }

  const isAdminOnly =
    reqPath === '/auth/shopee/login' ||
    reqPath === '/auth/tiktok/login' ||
    reqPath === '/api/v1/oauth/tiktok-ads/start' ||
    reqPath === '/api/v1/state/sync' ||
    reqPath.startsWith('/api/v1/sync/') ||
    reqPath.startsWith('/api/v1/manual/') ||
    reqPath.startsWith('/api/v1/orders') ||
    reqPath.startsWith('/api/v1/skus/') ||
    reqPath.startsWith('/api/v1/master-products/') ||
    reqPath.startsWith('/api/v1/marketing-logs/') ||
    reqPath === '/api/v1/export/orders' || // có tên, SĐT, địa chỉ khách
    reqPath.startsWith('/api/v1/users');

  if (isAdminOnly) {
    return auth.requireAdmin(req, res, next);
  }
  if (reqPath.startsWith('/api/v1/')) {
    return auth.requireAuth(req, res, next);
  }
  return next();
};
