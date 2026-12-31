/**
 * Tiện ích giao diện dùng chung: thông báo góc màn hình, dọn biểu đồ, ô tìm kiếm.
 */
import { state } from './state.js';

export function destroyCharts() {
  Object.keys(state.charts).forEach(k => {
    try { state.charts[k].destroy(); } catch (_e) {}
    delete state.charts[k];
  });
}

/** Tài khoản "Chỉ xem": khóa mọi ô nhập liệu. */
export function isViewer() {
  return Boolean(window.OmniAuth && window.OmniAuth.role !== 'admin');
}

export function showToast(msg, type = 'success') {
  const box = document.getElementById('toast-container');
  const el = document.createElement('div');
  const cls = type === 'error' ? 'bg-rose-600 text-white' : type === 'info' ? 'bg-slate-900 text-white' : 'bg-emerald-600 text-white';
  el.className = `toast-enter px-4 py-2.5 rounded-xl shadow-lg text-xs sm:text-sm font-medium ${cls}`;
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

const _searchTimers = new Map();

export function bindSearchDebounce(inputEl, onApply, delay = 180) {
  if (!inputEl) return;
  const id = inputEl.id || 'search';
  inputEl.addEventListener('input', (e) => {
    const val = e.target.value;
    const pos = e.target.selectionStart ?? val.length;
    if (_searchTimers.has(id)) clearTimeout(_searchTimers.get(id));
    _searchTimers.set(id, setTimeout(() => {
      _searchTimers.delete(id);
      onApply(val);
      const nextEl = id ? document.getElementById(id) : null;
      if (nextEl && document.activeElement !== nextEl) {
        nextEl.focus();
        try { nextEl.setSelectionRange(pos, pos); } catch (_e) {}
      }
    }, delay));
  });
}
