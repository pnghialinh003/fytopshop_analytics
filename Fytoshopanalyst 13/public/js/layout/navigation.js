/**
 * Chuyển trang và vẽ lại trang đang mở.
 */
import { Store } from '../store/index.js';
import { findMenuItem, getActiveSubKey, openGroups, renderSidebar, updateSidebarCounts, closeDrawerOnNavigate } from './sidebar.js';

function syncTimeFilterVisibility() {
  const tf = document.getElementById('global-time-filter');
  const bar = document.getElementById('top-bar');
  const titleEl = document.getElementById('top-bar-title');

  if (titleEl) {
    const parent = findMenuItem(Store.state.activePage);
    const activeSub = getActiveSubKey(parent);
    const child = parent && parent.children ? parent.children.find(c => c.id === activeSub) : null;
    titleEl.innerHTML = child
      ? `<span class="text-slate-400 font-medium truncate">${parent.label}</span><i data-lucide="chevron-right" class="w-3.5 h-3.5 text-slate-300 shrink-0"></i><span class="font-bold text-slate-900 truncate">${child.label}</span>`
      : `<span class="font-bold text-slate-900 truncate">${parent ? parent.label : 'Fyto Ecom'}</span>`;
  }

  const isPrepView = Store.state.activePage === 'orders' && Store.state.subTabs.orders === 'prep';
  const hideTime = Store.state.activePage === 'customers' || Store.state.activePage === 'reports' || isPrepView;
  if (tf) tf.classList.toggle('hidden', hideTime);
  if (bar) bar.classList.remove('lg:hidden');
}

export function renderCurrentPage() {
  Store.destroyCharts();
  const curItem = findMenuItem(Store.state.activePage);
  if (curItem && curItem.children && curItem.children.length > 0) {
    openGroups.add(curItem.id);
  }
  renderSidebar();
  syncTimeFilterVisibility();
  syncTimeUI();
  const root = document.getElementById('page-root');
  const pageModule = window.OmniPages[Store.state.activePage] || window.OmniPages.overview;
  pageModule.render(root);

  root.querySelectorAll('[data-goto-page]').forEach(el => {
    el.addEventListener('click', () => navigateTo(el.dataset.gotoPage, el.dataset.gotoSub));
  });

  root.querySelectorAll('[data-page-shop-pills]').forEach(wrap => {
    wrap.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-shop-btn]');
      if (!btn) return;
      Store.state.filters.shop = btn.dataset.shopBtn;
      resetPagination();
      renderCurrentPage();
    });
  });

  root.querySelectorAll('select[data-page-shop-select]').forEach(sel => {
    sel.addEventListener('change', (e) => {
      Store.state.filters.shop = e.target.value;
      resetPagination();
      renderCurrentPage();
    });
  });

  updateSidebarCounts();
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

export function navigateTo(pageKey, subKey) {
  const isSamePage = Store.state.activePage === pageKey;
  Store.state.activePage = pageKey;

  const item = findMenuItem(pageKey);
  if (item && item.subTabKey) {
    if (subKey) {
      Store.state.subTabs[item.subTabKey] = subKey;
    } else if (!Store.state.subTabs[item.subTabKey] && item.children && item.children.length) {
      Store.state.subTabs[item.subTabKey] = item.children[0].id;
    }
    openGroups.add(pageKey);
  }

  // Reset chọn gian hàng về mặc định chỉ khi chuyển sang trang cha khác (giữ nguyên shop khi chuyển mục con)
  if (!isSamePage) {
    Store.state.filters.shop = 'all';
  }
  resetPagination();

  closeDrawerOnNavigate();
  renderCurrentPage();
}

export function syncTimeUI() {
  if (window.OmniShopeeFilter) window.OmniShopeeFilter.render();
}

// Đưa mọi bảng về trang 1
function resetPagination() {
  Store.state.pagination.orders = 1;
  Store.state.pagination.dailyLog = 1;
  Store.state.pagination.products = 1;
  Store.state.pagination.productAnalytics = 1;
  Store.state.pagination.customers = 1;
  Store.state.pagination.marketing = 1;
}
