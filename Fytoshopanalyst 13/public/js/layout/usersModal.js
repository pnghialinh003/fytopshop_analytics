/**
 * Cửa sổ "Quản Lý Tài Khoản".
 */
import { Store } from '../store/index.js';
import { openModal, closeModal } from './modal.js';

export async function openUsersModal() {
  if (window.OmniAuth && window.OmniAuth.role !== 'admin') return;
  const esc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  async function renderModalContent() {
    let users = [];
    let loadErr = '';
    try {
      const res = await fetch('/api/v1/users');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không tải được danh sách tài khoản.');
      users = Array.isArray(data.users) ? data.users : [];
    } catch (e) {
      loadErr = e.message || 'Lỗi tải tài khoản.';
    }

    const curUser = (window.OmniAuth && window.OmniAuth.username) || '';
    const rowsHtml = users.map((u) => {
      const isSelf = u.username === curUser;
      const isAdmin = u.role === 'admin';
      const isActive = u.active !== false;
      return `
          <div class="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl border border-slate-200/90 bg-slate-50/50">
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <span class="font-mono text-xs font-bold text-slate-900">${esc(u.username)}</span>
                <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${isAdmin ? 'bg-[#faf4f9] text-[#6E3264] border border-[#e5cbe1]' : 'bg-slate-200/70 text-slate-600'}">${isAdmin ? 'Toàn quyền' : 'Chỉ xem'}</span>
                ${!isActive ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-100 text-rose-700">Đã khóa</span>' : ''}
                ${isSelf ? '<span class="text-[10px] text-emerald-600 font-semibold">(Đang dùng)</span>' : ''}
              </div>
              <div class="text-[11px] text-slate-500 mt-0.5">${esc(u.name || u.username)}</div>
            </div>
            <div class="flex items-center gap-1.5 text-xs">
              <button type="button" data-u-pw="${esc(u.username)}" class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold transition">Đổi MK</button>
              ${!isSelf ? `
                <button type="button" data-u-role="${esc(u.username)}" data-next-role="${isAdmin ? 'viewer' : 'admin'}" class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold transition">${isAdmin ? 'Hạ Chỉ xem' : 'Lên Admin'}</button>
                <button type="button" data-u-toggle="${esc(u.username)}" data-next-active="${isActive ? '0' : '1'}" class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-amber-50 text-amber-700 font-semibold transition">${isActive ? 'Khóa' : 'Mở'}</button>
                <button type="button" data-u-del="${esc(u.username)}" class="px-2 py-1 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 font-semibold transition">Xóa</button>
              ` : ''}
            </div>
          </div>
        `;
    }).join('');

    openModal(`
        <div class="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-xl overflow-hidden">
          <div class="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div class="flex items-center gap-2">
              <i data-lucide="users" class="w-4 h-4 text-[#6E3264]"></i>
              <h3 class="text-sm font-bold text-slate-900">Quản Lý Tài Khoản</h3>
            </div>
            <button type="button" id="close-users-modal" class="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"><i data-lucide="x" class="w-4 h-4"></i></button>
          </div>
          <div class="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
            ${loadErr ? `<div class="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">${esc(loadErr)}</div>` : ''}
            <div class="space-y-2">${rowsHtml || '<div class="text-xs text-slate-400 text-center py-4">Chưa có tài khoản nào.</div>'}</div>

            <form id="form-add-user" autocomplete="off" class="pt-4 border-t border-slate-100 space-y-3">
              <div class="text-xs font-bold text-slate-800">Thêm tài khoản mới</div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input id="new-u-username" type="text" autocomplete="off" placeholder="Tên đăng nhập (vd: ketoan)" required class="px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#6E3264]/25 focus:border-[#6E3264]" />
                <input id="new-u-name" type="text" placeholder="Tên hiển thị (vd: Kế toán)" class="px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#6E3264]/25 focus:border-[#6E3264]" />
                <input id="new-u-password" type="password" autocomplete="new-password" placeholder="Mật khẩu (tối thiểu 8 ký tự)" required class="px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#6E3264]/25 focus:border-[#6E3264]" />
                <select id="new-u-role" class="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#6E3264]/25 focus:border-[#6E3264]">
                  <option value="viewer">Xem báo cáo (Chỉ xem)</option>
                  <option value="admin">Quản trị viên (Toàn quyền)</option>
                </select>
              </div>
              <div id="user-modal-msg" class="hidden text-xs font-medium px-3 py-2 rounded-xl"></div>
              <button type="submit" class="px-4 py-2 rounded-xl bg-[#6E3264] hover:bg-[#592651] text-white text-xs font-semibold shadow-sm transition">+ Tạo tài khoản</button>
            </form>
          </div>
        </div>
      `);

    const modalRoot = document.getElementById('modal-root');
    const msgEl = document.getElementById('user-modal-msg');
    const showMsg = (txt, isErr = false) => {
      if (!msgEl) return;
      msgEl.textContent = txt;
      msgEl.className = isErr
        ? 'text-xs font-medium px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700'
        : 'text-xs font-medium px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700';
    };

    const closeBtn = document.getElementById('close-users-modal');
    if (closeBtn) closeBtn.addEventListener('click', closeModal);

    const addForm = document.getElementById('form-add-user');
    if (addForm) {
      addForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const username = document.getElementById('new-u-username').value.trim();
        const name = document.getElementById('new-u-name').value.trim();
        const password = document.getElementById('new-u-password').value;
        const role = document.getElementById('new-u-role').value;
        try {
          const res = await fetch('/api/v1/users', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, name, password, role })
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Không tạo được tài khoản.');
          Store.showToast(`Đã tạo tài khoản ${username}`);
          await renderModalContent();
        } catch (err) {
          showMsg(err.message, true);
        }
      });
    }

    modalRoot.querySelectorAll('button[data-u-pw]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const uname = btn.dataset.uPw;
        const pw = window.prompt(`Nhập mật khẩu mới cho tài khoản "${uname}" (tối thiểu 8 ký tự):`);
        if (!pw) return;
        try {
          const res = await fetch(`/api/v1/users/${encodeURIComponent(uname)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password: pw })
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Không đổi được mật khẩu.');
          Store.showToast(`Đã đổi mật khẩu cho ${uname}`);
        } catch (err) {
          showMsg(err.message, true);
        }
      });
    });

    modalRoot.querySelectorAll('button[data-u-role]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const uname = btn.dataset.uRole;
        const nextRole = btn.dataset.nextRole;
        try {
          const res = await fetch(`/api/v1/users/${encodeURIComponent(uname)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ role: nextRole })
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Không cập nhật được quyền.');
          Store.showToast(`Đã cập nhật quyền cho ${uname}`);
          await renderModalContent();
        } catch (err) {
          showMsg(err.message, true);
        }
      });
    });

    modalRoot.querySelectorAll('button[data-u-toggle]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const uname = btn.dataset.uToggle;
        const active = btn.dataset.nextActive === '1';
        try {
          const res = await fetch(`/api/v1/users/${encodeURIComponent(uname)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ active })
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Không cập nhật được trạng thái.');
          Store.showToast(`Đã ${active ? 'mở khóa' : 'khóa'} tài khoản ${uname}`);
          await renderModalContent();
        } catch (err) {
          showMsg(err.message, true);
        }
      });
    });

    modalRoot.querySelectorAll('button[data-u-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const uname = btn.dataset.uDel;
        if (!window.confirm(`Xóa vĩnh viễn tài khoản "${uname}"?`)) return;
        try {
          const res = await fetch(`/api/v1/users/${encodeURIComponent(uname)}`, { method: 'DELETE' });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Không xóa được tài khoản.');
          Store.showToast(`Đã xóa tài khoản ${uname}`);
          await renderModalContent();
        } catch (err) {
          showMsg(err.message, true);
        }
      });
    });
  }

  await renderModalContent();
}
