/**
 * CONFIG — Cấu hình danh sách gian hàng & khóa lưu trữ
 * Lưu ý: Giữ nguyên STORAGE_KEY để không bao giờ xóa dữ liệu người dùng khi nâng cấp giao diện.
 */
export const CONFIG = {
  USE_MOCK_DATA: true,
  API_BASE_URL: '/api/v1',
  STORAGE_KEY: 'omnishop_analytics_v6_clean',
  PAGE_SIZE: 12,
  SHOPS: {
    shopee_api: {
      id: 'shopee_api',
      name: 'Shopee Thường',
      platform: 'Shopee',
      color: '#ee4d2d',
      badgeBg: 'bg-orange-100',
      badgeText: 'text-orange-700',
      dotColor: 'bg-orange-500'
    },
    shopee_manual: {
      id: 'shopee_manual',
      name: 'Shopee Mall',
      platform: 'Shopee',
      color: '#f59e0b',
      badgeBg: 'bg-amber-100',
      badgeText: 'text-amber-800',
      dotColor: 'bg-amber-500'
    },
    tiktok_api: {
      id: 'tiktok_api',
      name: 'TikTok Shop',
      platform: 'TikTok Shop',
      color: '#0f172a',
      badgeBg: 'bg-slate-900',
      badgeText: 'text-white',
      dotColor: 'bg-slate-900'
    }
  }
};

export const { STORAGE_KEY, SHOPS } = CONFIG;

window.OmniConfig = CONFIG;
