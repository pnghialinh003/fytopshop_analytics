/**
 * Cách hiển thị ngày, số và chữ trong báo cáo.
 */
import { Store } from '../../store/index.js';

export const pad = (n) => String(n).padStart(2, '0');

export const toYmd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const fmtDateVN = (ymd) => (ymd && ymd.length >= 10) ? ymd.slice(0, 10).split('-').reverse().join('/') : '-';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function formatCell(val, fmt) {
  if (fmt === 'vnd') return Store.fmtFullVND(val);
  if (fmt === 'int') return Math.round(Number(val) || 0).toLocaleString('vi-VN');
  if (fmt === 'pct') return `${(Number(val) || 0).toFixed(1)}%`;
  if (fmt === 'dec') return `${(Number(val) || 0).toFixed(2)}x`;
  if (fmt === 'status') {
    const s = String(val || '');
    const cls = s === 'Hoàn thành' ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : (s === 'Đã hủy' || s === 'Hoàn trả') ? 'bg-rose-50 text-rose-700 border-rose-200'
      : (s === 'Đang giao' || s === 'Đã giao') ? 'bg-sky-50 text-sky-700 border-sky-200'
      : 'bg-amber-50 text-amber-700 border-amber-200';
    return `<span class="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${cls}">${esc(s)}</span>`;
  }
  return esc(val ?? '-');
}

export function formatKpiVal(val, fmt) {
  if (fmt === 'vnd') return Store.fmtVND(val);
  if (fmt === 'int') return Math.round(Number(val) || 0).toLocaleString('vi-VN');
  if (fmt === 'pct') return `${(Number(val) || 0).toFixed(1)}%`;
  if (fmt === 'dec') return `${(Number(val) || 0).toFixed(2)}x`;
  return String(val ?? '-');
}
