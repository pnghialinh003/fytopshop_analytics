/**
 * Các bước chạy khi vừa mở web: kiểm tra đăng nhập, gắn nút bấm, tải dữ liệu.
 */
import { Store } from '../store/index.js';
import { openGroups, findMenuItem, renderSidebar, getActiveSubKey, toggleSidebar, SIDEBAR_KEY, isDesktop, syncSidebarToggleIcon, closeMobileSidebar } from './sidebar.js';
import { navigateTo, syncTimeUI, renderCurrentPage } from './navigation.js';
import { openApiModal } from './connectionsModal.js';
import { openUsersModal } from './usersModal.js';
import { closeModal } from './modal.js';

async function loadAuthSession() {
  try {
    const res = await fetch('/api/v1/auth/me');
    if (res.status === 401) {
      window.location.href = '/login';
      return false;
    }
    if (res.ok) {
      const data = await res.json();
      if (data && data.authenticated && data.user) {
        window.OmniAuth = {
          username: data.user.username,
          role: data.user.role,
          name: data.user.name || data.user.username,
          isAdmin: data.user.role === 'admin'
        };
        if (!window.OmniAuth.isAdmin) {
          document.body.classList.add('role-viewer');
        } else {
          document.body.classList.remove('role-viewer');
        }
        const nameEl = document.getElementById('sidebar-user-name');
        const roleEl = document.getElementById('sidebar-user-role');
        if (nameEl) nameEl.textContent = window.OmniAuth.name;
        if (roleEl) roleEl.textContent = window.OmniAuth.isAdmin ? 'Toàn quyền' : 'Chỉ xem báo cáo';
      }
    }
  } catch (_e) {}
  return true;
}

export async function init() {
  const authed = await loadAuthSession();
  if (!authed) return;
  const logoutBtn = document.getElementById('btn-logout');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      try { await fetch('/api/v1/auth/logout', { method: 'POST' }); } catch (_e) {}
      window.location.href = '/login';
    });
  }
  const sidebarNav = document.getElementById('sidebar-nav');
  if (sidebarNav) {
    sidebarNav.addEventListener('click', (e) => {
      const subBtn = e.target.closest('button[data-sub]');
      if (subBtn) {
        openGroups.add(subBtn.dataset.page);
        navigateTo(subBtn.dataset.page, subBtn.dataset.sub);
        return;
      }
      const parentBtn = e.target.closest('button[data-parent]');
      if (parentBtn) {
        const pid = parentBtn.dataset.parent;
        const item = findMenuItem(pid);
        if (item && item.children && item.children.length > 0) {
          if (openGroups.has(pid) && Store.state.activePage === pid) {
            openGroups.delete(pid);
            renderSidebar();
          } else {
            openGroups.add(pid);
            if (Store.state.activePage !== pid) {
              navigateTo(pid, getActiveSubKey(item));
            } else {
              renderSidebar();
            }
          }
        } else {
          navigateTo(pid);
        }
      }
    });
  }

  document.getElementById('btn-open-sidebar').addEventListener('click', toggleSidebar);
  try { if (localStorage.getItem(SIDEBAR_KEY) === '1' && isDesktop()) document.getElementById('left-sidebar').classList.add('sidebar-desktop-collapsed'); } catch (_e) {}
  syncSidebarToggleIcon();
  window.addEventListener('resize', syncSidebarToggleIcon);
  const apiBtn = document.getElementById('btn-open-api-modal');
  if (apiBtn) apiBtn.addEventListener('click', openApiModal);
  const usersBtn = document.getElementById('btn-open-users-modal');
  if (usersBtn) usersBtn.addEventListener('click', openUsersModal);
  document.getElementById('btn-close-sidebar').addEventListener('click', closeMobileSidebar);
  document.getElementById('sidebar-backdrop').addEventListener('click', closeMobileSidebar);

  document.getElementById('modal-root').addEventListener('click', (e) => {
    if (e.target.id === 'modal-root') closeModal();
  });

  syncTimeUI();
  renderCurrentPage();
  if (new URLSearchParams(window.location.search).get('tiktok_ads_connected') === '1') {
    Store.showToast('Kết nối TikTok Ads & GMV Max thành công! Mở Kết Nối → Cập nhật để kéo dữ liệu chi phí Ads.');
    try { window.history.replaceState({}, '', window.location.pathname); } catch (_e) {}
  }
  if (Store.initCloudSync) Store.initCloudSync(() => renderCurrentPage());
  if (Store.startLivePolling) Store.startLivePolling(() => renderCurrentPage(), 60000);
}
