/**
 * Cách hiển thị tiền và phần trăm.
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
