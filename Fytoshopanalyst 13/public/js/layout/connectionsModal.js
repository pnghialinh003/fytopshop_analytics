/**
 * Cửa sổ "Kết Nối": ủy quyền Shopee / TikTok và kéo dữ liệu.
 */
import { Store } from '../store/index.js';
import { openModal, closeModal } from './modal.js';
import { renderCurrentPage } from './navigation.js';

export function openApiModal() {
  if (window.OmniAuth && window.OmniAuth.role !== 'admin') return;
  const conn = Store.state.connected || {};
  const rows = [
    { id: 'shopee_api', name: 'Shopee Thường', dot: 'bg-orange-500', authUrl: '/auth/shopee/login?slot=shopee_api', ok: !!conn.shopee_api },
    { id: 'shopee_manual', name: 'Shopee Mall', dot: 'bg-amber-500', authUrl: '/auth/shopee/login?slot=shopee_manual', ok: !!conn.shopee_manual },
    { id: 'tiktok_api', name: 'TikTok Shop', dot: 'bg-slate-900', authUrl: '/auth/tiktok/login', ok: !!conn.tiktok_api },
    { id: 'tiktok_ads', name: 'TikTok Ads & GMV Max', dot: 'bg-pink-600', authUrl: '/api/v1/oauth/tiktok-ads/start', ok: !!conn.tiktok_ads, isAds: true }
  ];

  const pad = (n) => String(n).padStart(2, '0');
  const fmtYmd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = new Date();
  const defTo = fmtYmd(today);
  const defFrom = fmtYmd(new Date(today.getTime() - 6 * 86400000));

  openModal(`
      <div class="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden">
        <div class="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <h3 class="text-sm font-bold text-slate-900">Kết Nối</h3>
          <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500"><i data-lucide="x" class="w-4 h-4"></i></button>
        </div>
        <div class="p-5 space-y-3 text-xs">
          <div class="p-3 rounded-xl border border-brand-200 bg-brand-50/40 space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="font-bold text-slate-800">Khoảng thời gian đồng bộ</span>
              <div class="flex flex-wrap gap-1" id="api-range-presets">
                <button type="button" data-preset="7" class="px-2 py-0.5 rounded-md bg-white border border-slate-200 hover:border-brand-400 text-[11px] font-medium text-slate-700">7 ngày</button>
                <button type="button" data-preset="15" class="px-2 py-0.5 rounded-md bg-white border border-slate-200 hover:border-brand-400 text-[11px] font-medium text-slate-700">15 ngày</button>
                <button type="button" data-preset="30" class="px-2 py-0.5 rounded-md bg-white border border-slate-200 hover:border-brand-400 text-[11px] font-medium text-slate-700">30 ngày</button>
                <button type="button" data-preset="thisMonth" class="px-2 py-0.5 rounded-md bg-white border border-slate-200 hover:border-brand-400 text-[11px] font-medium text-slate-700">Tháng này</button>
                <button type="button" data-preset="lastMonth" class="px-2 py-0.5 rounded-md bg-white border border-slate-200 hover:border-brand-400 text-[11px] font-medium text-slate-700">Tháng trước</button>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-2.5">
              <div>
                <label class="block text-[11px] text-slate-500 mb-1">Từ ngày</label>
                <input type="date" id="api-sync-from" value="${defFrom}" max="${defTo}" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800" />
              </div>
              <div>
                <label class="block text-[11px] text-slate-500 mb-1">Đến ngày</label>
                <input type="date" id="api-sync-to" value="${defTo}" max="${defTo}" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800" />
              </div>
            </div>
            <div class="text-[10px] text-slate-500">Hỗ trợ tự chia nhỏ từng đợt 14 ngày nếu bạn chọn khoảng dài hơn 15 ngày.</div>
          </div>

          ${rows.map(r => `
            <div class="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <span class="w-2.5 h-2.5 rounded-full ${r.dot}"></span>
                <div>
                  <div class="font-bold text-slate-900">${r.name}</div>
                  <div class="text-[11px] ${r.ok ? 'text-emerald-600 font-semibold' : 'text-slate-500'}">${r.ok ? 'Đã kết nối API' : 'Chưa ủy quyền'}</div>
                </div>
              </div>
              <div class="flex items-center gap-1.5">
                <a href="${r.authUrl}" class="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 font-semibold text-slate-700">Ủy quyền</a>
                ${r.isAds ? '' : `<button type="button" data-sync-products="${r.id}" class="px-2.5 py-1.5 rounded-lg border border-brand-200 bg-brand-50 hover:bg-brand-100 text-brand-700 font-semibold">Kéo SP</button>`}
                <button type="button" data-sync-shop="${r.id}" class="px-2.5 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white font-semibold">Cập nhật</button>
              </div>
            </div>
          `).join('')}

        </div>
      </div>
    `);

  const inpFrom = document.getElementById('api-sync-from');
  const inpTo = document.getElementById('api-sync-to');
  const presets = document.getElementById('api-range-presets');
  if (presets && inpFrom && inpTo) {
    presets.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-preset]');
      if (!b) return;
      const p = b.dataset.preset;
      const now = new Date();
      if (p === 'thisMonth') {
        inpFrom.value = fmtYmd(new Date(now.getFullYear(), now.getMonth(), 1));
        inpTo.value = fmtYmd(now);
      } else if (p === 'lastMonth') {
        const firstLast = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const lastLast = new Date(now.getFullYear(), now.getMonth(), 0);
        inpFrom.value = fmtYmd(firstLast);
        inpTo.value = fmtYmd(lastLast);
      } else {
        const n = Math.max(1, Number(p) || 7);
        inpFrom.value = fmtYmd(new Date(now.getTime() - (n - 1) * 86400000));
        inpTo.value = fmtYmd(now);
      }
    });
  }

  document.querySelectorAll('button[data-sync-shop]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const sid = btn.dataset.syncShop;
      const startDate = inpFrom?.value || defFrom;
      const endDate = inpTo?.value || defTo;
      if (startDate > endDate) {
        Store.showToast('Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.', 'error');
        return;
      }
      const diffDays = Math.round((new Date(endDate) - new Date(startDate)) / 86400000) + 1;
      if (diffDays > 95) {
        Store.showToast('Mỗi lần đồng bộ tối đa 95 ngày (khoảng 3 tháng). Hãy chia làm 2 lần nếu dài hơn.', 'error');
        return;
      }
      btn.disabled = true;
      btn.textContent = 'Đang kéo...';
      try {
        const res = await fetch(`/api/v1/sync/${sid}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ days: diffDays, startDate, endDate })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Đồng bộ thất bại');
        const fmtShort = (ymd) => ymd.split('-').reverse().slice(0, 2).join('/');
        if (sid === 'tiktok_ads') {
          const spendFmt = Store.fmtVND ? Store.fmtVND(data.totalSpend || 0) : `${Math.round(data.totalSpend || 0).toLocaleString('vi-VN')}đ`;
          Store.showToast(`Đồng bộ xong TikTok Ads & GMV Max (${fmtShort(startDate)} → ${fmtShort(endDate)}): ${data.syncedDays || 0} ngày · Chi phí ${spendFmt}!`);
        } else {
          const shopLabel = (Store.SHOPS[sid] && Store.SHOPS[sid].name) || sid;
          Store.showToast(`Đồng bộ xong ${shopLabel} (${fmtShort(startDate)} → ${fmtShort(endDate)}): ${data.ordersCount || 0} đơn!`);
        }
        if (Store.initCloudSync) await Store.initCloudSync(() => renderCurrentPage());
        closeModal();
      } catch (err) {
        Store.showToast(err.message, 'error');
        btn.disabled = false;
        btn.textContent = 'Cập nhật';
      }
    });
  });

  document.querySelectorAll('button[data-sync-products]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const sid = btn.dataset.syncProducts;
      btn.disabled = true;
      btn.textContent = 'Đang kéo...';
      try {
        const res = await fetch(`/api/v1/sync/${sid}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ days: 1, includeProducts: true })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Kéo sản phẩm thất bại');
        if (data.productsError) throw new Error(`Kéo sản phẩm thất bại: ${data.productsError}`);
        Store.showToast(`Đã cập nhật ${data.productsCount || 0} sản phẩm từ ${Store.SHOPS[sid].name} (giữ nguyên liên kết SP chính)!`);
        if (Store.initCloudSync) await Store.initCloudSync(() => renderCurrentPage());
        closeModal();
      } catch (err) {
        Store.showToast(err.message, 'error');
        btn.disabled = false;
        btn.textContent = 'Kéo SP';
      }
    });
  });
}
