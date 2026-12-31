/**
 * Vẽ menu bên trái, mở / thu gọn menu.
 */
import { Store } from '../store/index.js';
import { SIDEBAR_MENU } from './menuConfig.js';

export const openGroups = new Set();

export function findMenuItem(pageKey) {
  for (const sec of SIDEBAR_MENU) {
    for (const it of sec.items) {
      if (it.id === pageKey) return it;
    }
  }
  return null;
}

export function getActiveSubKey(item) {
  if (!item || !item.children || !item.children.length) return '';
  const stKey = item.subTabKey;
  const val = stKey && Store.state.subTabs ? Store.state.subTabs[stKey] : '';
  if (val && item.children.some(c => c.id === val)) return val;
  return item.children[0].id;
}

export function renderSidebar() {
  const nav = document.getElementById('sidebar-nav');
  if (!nav) return;
  const activePage = Store.state.activePage || 'overview';

  nav.innerHTML = SIDEBAR_MENU.map((sec, sIdx) => `
      <p class="px-3 ${sIdx === 0 ? 'pt-1' : 'pt-4'} pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">${sec.section}</p>
      ${sec.items.map(it => {
      const hasKids = it.children && it.children.length > 0;
      const isOpen = openGroups.has(it.id);
      const isAct = activePage === it.id;
      const curSub = hasKids ? getActiveSubKey(it) : '';
      return `
          <div>
            <button type="button" data-parent="${it.id}" class="nav-parent ${isAct && !hasKids ? 'active-parent' : ''} ${isAct && hasKids ? 'text-brand-700 font-semibold bg-brand-50/60' : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'} w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl transition">
              <span class="flex items-center gap-2.5 min-w-0">
                <i data-lucide="${it.icon}" class="w-4 h-4 shrink-0 ${isAct ? 'text-brand-600' : 'text-slate-400'}"></i>
                <span class="truncate">${it.label}</span>
              </span>
              ${hasKids ? `<i data-lucide="chevron-down" class="w-3.5 h-3.5 text-slate-400 shrink-0 nav-chevron ${isOpen ? 'open' : ''}"></i>` : ''}
            </button>
            ${hasKids ? `
              <div class="submenu-wrap ${isOpen ? 'max-h-60 opacity-100 mt-1' : 'max-h-0 opacity-0'}">
                <div class="pl-7 space-y-0.5 py-0.5">
                  ${it.children.map(ch => {
                  const actCh = isAct && curSub === ch.id;
                  return `
                      <button type="button" data-page="${it.id}" data-sub="${ch.id}" class="nav-child ${actCh ? 'active-child' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100/70'} w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition text-left">
                        <span class="truncate">${ch.label}</span>
                      </button>
                    `;
                }).join('')}
                </div>
              </div>
            ` : ''}
          </div>
        `;
    }).join('')}
    `).join('');

  if (typeof lucide !== 'undefined') lucide.createIcons();
}

export function updateSidebarCounts() {
  const badge = document.getElementById('sidebar-conn-badge');
  if (!badge) return;
  const conn = Store.state.connected || {};
  const total = 4;
  const active = ['shopee_api', 'shopee_manual', 'tiktok_api', 'tiktok_ads'].filter(k => !!conn[k]).length;
  badge.textContent = `${active}/${total}`;
  badge.className = active === total
    ? 'text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700'
    : active > 0
      ? 'text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700'
      : 'text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-500';
}

export const SIDEBAR_KEY = 'fyto_sidebar_collapsed';

export function isDesktop() {
  return window.innerWidth >= 1024;
}

function triggerChartResize() {
  setTimeout(() => {
    window.dispatchEvent(new Event('resize'));
    Object.values(Store.state.charts || {}).forEach(ch => {
      try { if (ch && typeof ch.resize === 'function') ch.resize(); } catch (_e) {}
    });
  }, 240);
}

export function syncSidebarToggleIcon() {
  const sb = document.getElementById('left-sidebar');
  const icOpen = document.getElementById('icon-sb-open');
  const icClose = document.getElementById('icon-sb-close');
  const btn = document.getElementById('btn-open-sidebar');
  if (!sb || !icOpen || !icClose) return;
  const isSidebarVisible = isDesktop()
    ? !sb.classList.contains('sidebar-desktop-collapsed')
    : !sb.classList.contains('-translate-x-full');
  icClose.classList.toggle('hidden', !isSidebarVisible);
  icOpen.classList.toggle('hidden', isSidebarVisible);
  if (btn) btn.title = isSidebarVisible ? 'Thu gọn thanh menu' : 'Mở thanh menu';
}

export function toggleSidebar() {
  const sb = document.getElementById('left-sidebar');
  const bd = document.getElementById('sidebar-backdrop');
  if (isDesktop()) {
    const collapsed = sb.classList.toggle('sidebar-desktop-collapsed');
    try { localStorage.setItem(SIDEBAR_KEY, collapsed ? '1' : '0'); } catch (_e) {}
    triggerChartResize();
  } else {
    const isClosed = sb.classList.contains('-translate-x-full');
    sb.classList.toggle('-translate-x-full', !isClosed);
    bd.classList.toggle('hidden', !isClosed);
  }
  syncSidebarToggleIcon();
}

export function closeMobileSidebar() {
  const sb = document.getElementById('left-sidebar');
  const bd = document.getElementById('sidebar-backdrop');
  if (isDesktop()) {
    sb.classList.add('sidebar-desktop-collapsed');
    try { localStorage.setItem(SIDEBAR_KEY, '1'); } catch (_e) {}
    triggerChartResize();
  } else {
    sb.classList.add('-translate-x-full');
    bd.classList.add('hidden');
  }
  syncSidebarToggleIcon();
}

export function closeDrawerOnNavigate() {
  if (!isDesktop()) {
    document.getElementById('left-sidebar').classList.add('-translate-x-full');
    document.getElementById('sidebar-backdrop').classList.add('hidden');
    syncSidebarToggleIcon();
  }
}
