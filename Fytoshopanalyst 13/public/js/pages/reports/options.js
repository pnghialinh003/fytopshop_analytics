/**
 * DANH SÁCH LỰA CHỌN của trang Báo cáo: gian hàng, cách gom nhóm, trạng thái, chỉ số, cột đơn hàng, mẫu có sẵn.
 * Muốn thêm / đổi tên chỉ số hoặc mẫu báo cáo: sửa ở đây.
 */

export const SHOP_LIST = [
  { id: 'shopee_api', name: 'Shopee Thường', dot: 'bg-orange-500' },
  { id: 'shopee_manual', name: 'Shopee Mall', dot: 'bg-amber-500' },
  { id: 'tiktok_api', name: 'TikTok Shop', dot: 'bg-slate-900' }
];

export const GROUP_OPTIONS = [
  { id: 'day', label: 'Theo ngày' },
  { id: 'week', label: 'Theo tuần' },
  { id: 'month', label: 'Theo tháng' },
  { id: 'shop', label: 'Theo gian hàng' },
  { id: 'master_product', label: 'Sản phẩm chính' },
  { id: 'status', label: 'Trạng thái đơn' },
  { id: 'order', label: 'Từng đơn hàng' }
];

export const STATUS_FILTERS = [
  { id: 'all', label: 'Tất cả trạng thái' },
  { id: 'valid', label: 'Đơn hợp lệ' },
  { id: 'completed', label: 'Hoàn thành' },
  { id: 'cancel_return', label: 'Hủy & Hoàn' },
  { id: 'cancelled', label: 'Đã hủy' },
  { id: 'returned', label: 'Hoàn trả' },
  { id: 'processing', label: 'Đang xử lý / giao' }
];

export const AGG_METRICS = [
  { id: 'total_orders', group: 'Doanh thu & Đơn', label: 'Tổng đơn', fmt: 'int', color: '#3b82f6' },
  { id: 'valid_orders', group: 'Doanh thu & Đơn', label: 'Đơn hợp lệ', fmt: 'int', color: '#2563eb' },
  { id: 'completed_orders', group: 'Doanh thu & Đơn', label: 'Hoàn thành', fmt: 'int', color: '#10b981' },
  { id: 'gmv', group: 'Doanh thu & Đơn', label: 'GMV', fmt: 'vnd', color: '#2563eb' },
  { id: 'aov', group: 'Doanh thu & Đơn', label: 'AOV', fmt: 'vnd', color: '#6366f1' },
  { id: 'units', group: 'Doanh thu & Đơn', label: 'SL bán', fmt: 'int', color: '#0ea5e9' },
  { id: 'net_revenue', group: 'Doanh thu & Đơn', label: 'Doanh thu ròng', fmt: 'vnd', color: '#059669' },

  { id: 'cancelled_orders', group: 'Hoàn & Hủy', label: 'Đơn hủy', fmt: 'int', color: '#ef4444' },
  { id: 'returned_orders', group: 'Hoàn & Hủy', label: 'Đơn hoàn', fmt: 'int', color: '#f97316' },
  { id: 'cancel_return_orders', group: 'Hoàn & Hủy', label: 'Hoàn + Hủy', fmt: 'int', color: '#dc2626' },
  { id: 'cancel_rate', group: 'Hoàn & Hủy', label: '% Hủy', fmt: 'pct', color: '#ef4444' },
  { id: 'return_rate', group: 'Hoàn & Hủy', label: '% Hoàn', fmt: 'pct', color: '#f97316' },
  { id: 'cancel_return_rate', group: 'Hoàn & Hủy', label: '% Hoàn+Hủy', fmt: 'pct', color: '#b91c1c' },
  { id: 'lost_gmv', group: 'Hoàn & Hủy', label: 'GMV mất', fmt: 'vnd', color: '#e11d48' },

  { id: 'fixed_fee', group: 'Phí & Ads', label: 'Phí cố định', fmt: 'vnd', color: '#f59e0b' },
  { id: 'pay_fee', group: 'Phí & Ads', label: 'Phí TT', fmt: 'vnd', color: '#d97706' },
  { id: 'service_fee', group: 'Phí & Ads', label: 'Phí DV', fmt: 'vnd', color: '#b45309' },
  { id: 'aff_fee', group: 'Phí & Ads', label: 'HH liên kết', fmt: 'vnd', color: '#a16207' },
  { id: 'platform_fee', group: 'Phí & Ads', label: 'Tổng phí sàn', fmt: 'vnd', color: '#d97706' },
  { id: 'fee_rate', group: 'Phí & Ads', label: '% Phí/GMV', fmt: 'pct', color: '#92400e' },
  { id: 'discount', group: 'Phí & Ads', label: 'Giảm giá Shop', fmt: 'vnd', color: '#8b5cf6' },
  { id: 'ad_spend', group: 'Phí & Ads', label: 'CP Ads', fmt: 'vnd', color: '#7c3aed' },
  { id: 'ad_revenue', group: 'Phí & Ads', label: 'DT Ads', fmt: 'vnd', color: '#4f46e5' },
  { id: 'roas', group: 'Phí & Ads', label: 'ROAS', fmt: 'dec', color: '#14b8a6' }
];

export const ORDER_COLUMNS = [
  { id: 'time', label: 'Thời gian', fmt: 'text' },
  { id: 'shop_name', label: 'Gian hàng', fmt: 'text' },
  { id: 'customer', label: 'Khách hàng', fmt: 'text' },
  { id: 'product_summary', label: 'Sản phẩm', fmt: 'text' },
  { id: 'qty', label: 'SL', fmt: 'int' },
  { id: 'status', label: 'Trạng thái', fmt: 'status' },
  { id: 'gmv', label: 'GMV', fmt: 'vnd' },
  { id: 'platform_fee', label: 'Phí sàn', fmt: 'vnd' },
  { id: 'discount', label: 'Giảm giá', fmt: 'vnd' },
  { id: 'net_revenue', label: 'DT ròng', fmt: 'vnd' },
  { id: 'source', label: 'Nguồn', fmt: 'text' },
  { id: 'cancel_reason', label: 'Lý do hủy', fmt: 'text' }
];

export const BUILTIN_PRESETS = [
  { id: 'gmv_daily', name: 'GMV theo ngày', groupBy: 'day', statusFilter: 'all', metrics: ['valid_orders', 'gmv', 'aov', 'units', 'platform_fee', 'net_revenue'] },
  { id: 'cancel_return', name: 'Đơn hoàn & hủy', groupBy: 'day', statusFilter: 'all', metrics: ['total_orders', 'completed_orders', 'cancelled_orders', 'returned_orders', 'cancel_return_rate', 'lost_gmv'] },
  { id: 'gmv_by_order', name: 'GMV theo đơn', groupBy: 'order', statusFilter: 'all', orderCols: ['time', 'shop_name', 'product_summary', 'qty', 'status', 'gmv', 'platform_fee', 'net_revenue'] },
  { id: 'shop_compare', name: '3 Gian hàng', groupBy: 'shop', statusFilter: 'all', metrics: ['valid_orders', 'gmv', 'aov', 'platform_fee', 'fee_rate', 'cancel_return_rate', 'net_revenue'] },
  { id: 'master_prod', name: 'Sản phẩm chính', groupBy: 'master_product', statusFilter: 'all', productFilter: 'all', metrics: ['valid_orders', 'units', 'gmv', 'aov', 'platform_fee', 'fee_rate', 'net_revenue', 'cancel_return_orders', 'cancel_return_rate', 'lost_gmv'] },
  { id: 'per_product_daily', name: 'Từng SP theo ngày', groupBy: 'day', statusFilter: 'all', autoSelectFirstProduct: true, metrics: ['valid_orders', 'units', 'gmv', 'aov', 'platform_fee', 'net_revenue', 'cancel_return_rate'] },
  { id: 'fees_margin', name: 'Phí sàn & Biên ròng', groupBy: 'day', statusFilter: 'valid', metrics: ['gmv', 'fixed_fee', 'pay_fee', 'service_fee', 'aff_fee', 'platform_fee', 'fee_rate', 'net_revenue'] }
];
