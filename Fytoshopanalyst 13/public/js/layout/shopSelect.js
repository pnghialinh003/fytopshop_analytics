/**
 * Nút chọn gian hàng ở đầu mỗi trang.
 */
import { Store } from '../store/index.js';

export function renderShopSelectHtml(mode = 'auto') {
  const cur = Store.state.filters.shop || 'all';
  const shops = [
    { id: 'all', label: 'Tất Cả 3 Shop', dot: '' },
    { id: 'shopee_api', label: 'Shopee Thường', dot: 'bg-orange-500' },
    { id: 'shopee_manual', label: 'Shopee Mall', dot: 'bg-amber-500' },
    { id: 'tiktok_api', label: 'TikTok Shop', dot: 'bg-slate-900' }
  ];

  const selectHtml = `
      <select data-page-shop-select class="${mode === 'auto' ? 'md:hidden' : ''} text-xs font-semibold border border-slate-200 rounded-lg px-3 py-1.5 bg-white text-slate-700 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-brand-500">
        ${shops.map(s => `<option value="${s.id}" ${cur === s.id ? 'selected' : ''}>${s.label}</option>`).join('')}
      </select>
    `;

  if (mode === 'compact') return selectHtml;

  const segHtml = `
      <div class="hidden md:inline-flex flex-wrap items-center bg-slate-200/70 p-1 rounded-xl gap-0.5" data-page-shop-pills>
        ${shops.map(s => {
        const act = cur === s.id;
        const cls = act
          ? 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-slate-900 shadow-sm transition inline-flex items-center gap-1.5'
          : 'px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 transition inline-flex items-center gap-1.5';
        const dot = s.dot ? `<span class="w-2 h-2 rounded-full ${s.dot}"></span>` : '';
        return `<button type="button" data-shop-btn="${s.id}" class="${cls}">${dot}${s.label}</button>`;
      }).join('')}
      </div>
    `;

  return `${segHtml}${selectHtml}`;
}
