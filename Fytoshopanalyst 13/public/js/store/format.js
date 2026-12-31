/**
 * Cách hiển thị tiền, phần trăm và chữ.
 */

export const fmtVND = (val) => {
  const abs = Math.abs(Number(val) || 0);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(2)} tỷ`;
  if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(1)} tr`;
  return `${sign}${Math.round(abs).toLocaleString('vi-VN')}đ`;
};

export const fmtFullVND = (val) => `${Math.round(Number(val) || 0).toLocaleString('vi-VN')}đ`;

export const fmtPct = (val) => `${(Number(val) || 0).toFixed(1)}%`;

/** Bắt buộc dùng cho mọi chữ lấy từ sàn, file Excel hoặc người dùng nhập trước khi đưa vào trang. */
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Ngày dạng YYYY-MM-DD theo giờ máy. Không dùng toISOString: hàm đó đổi sang giờ quốc tế nên bị lùi một ngày. */
export const toYmd = (d) => {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
