/**
 * DANH SÁCH MENU BÊN TRÁI. Muốn đổi tên, đổi thứ tự, thêm bớt mục menu: sửa ở đây.
 */

export const SIDEBAR_MENU = [
  {
    section: 'BÁO CÁO & PHÂN TÍCH',
    items: [
      { id: 'overview', label: 'Tổng Quan', icon: 'layout-dashboard', children: [] },
      {
        id: 'orders',
        label: 'Đơn Hàng',
        icon: 'receipt',
        subTabKey: 'orders',
        children: [
          { id: 'ledger', label: 'Số Đơn Hàng' },
          { id: 'prep', label: 'Chuẩn Bị Hàng' },
          { id: 'cancels', label: 'Hủy / Hoàn & Chi Phí Đơn' }
        ]
      },
      {
        id: 'analytics',
        label: 'Phân Tích Bán Hàng',
        icon: 'trending-up',
        subTabKey: 'analytics',
        children: [
          { id: 'funnel', label: 'Phễu & Lưu Lượng' },
          { id: 'channels', label: 'Nguồn Doanh Thu' },
          { id: 'daily', label: 'Nhật Ký Ngày' }
        ]
      },
      {
        id: 'product_analytics',
        label: 'Phân Tích Sản Phẩm',
        icon: 'package-search',
        subTabKey: 'productAnalytics',
        children: [
          { id: 'table', label: 'Bảng SL & Doanh Số' },
          { id: 'charts', label: 'Biểu Đồ & Xu Hướng' }
        ]
      },
      {
        id: 'marketing',
        label: 'Quảng Cáo & KOC',
        icon: 'megaphone',
        subTabKey: 'marketing',
        children: [
          { id: 'ledger', label: 'Chiến Dịch & Chi Phí' },
          { id: 'golden_hours', label: 'Khung Giờ Vàng & Tối Ưu' },
          { id: 'charts', label: 'Biểu Đồ Hiệu Quả' }
        ]
      }
    ]
  },
  {
    section: 'QUẢN LÝ & DỮ LIỆU',
    items: [
      {
        id: 'products',
        label: 'Sản Phẩm',
        icon: 'package',
        subTabKey: 'products',
        children: [
          { id: 'master', label: 'Sản Phẩm Chính' },
          { id: 'catalog', label: 'Danh Mục Sàn & Quy Đổi' },
          { id: 'top', label: 'Top Bán Chạy' }
        ]
      },
      {
        id: 'customers',
        label: 'Khách Hàng & Mua Lại',
        icon: 'users',
        subTabKey: 'customers',
        children: [
          { id: 'all', label: 'Danh Sách Khách Hàng' },
          { id: 'care', label: 'Cần Chăm Sóc' }
        ]
      },
      { id: 'reports', label: 'Báo Cáo', icon: 'file-bar-chart-2', children: [] }
    ]
  }
];
