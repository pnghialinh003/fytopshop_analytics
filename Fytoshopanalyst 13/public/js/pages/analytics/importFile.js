/**
 * Nhập file số liệu Excel vào trang Phân tích bán hàng.
 */
export const analyticsImport = {
  detectShopFromFile(fileName, fallbackShop) {
    const fn = String(fileName || '').toLowerCase();
    if (fn.includes('shop_performance') || fn.includes('tiktok')) return 'tiktok_api';
    if (fn.includes('fytokeiko') || fn.includes('1148255286')) return 'shopee_api';
    if (fn.includes('fyto.chinhhang') || fn.includes('chinhhang') || fn.includes('760725242')) return 'shopee_manual';
    return fallbackShop && fallbackShop !== 'all' ? fallbackShop : null;
  },

  openImportShopModal(file, defaultShopId) {
    const Store = window.OmniStore;
    const modalRoot = document.getElementById('modal-root');
    if (!modalRoot) return;
    const shops = ['shopee_api', 'shopee_manual', 'tiktok_api'];
    modalRoot.innerHTML = `
      <div class="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
        <div class="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <h3 class="text-sm font-bold text-slate-900">Chọn gian hàng để nạp file</h3>
          <button type="button" data-close-modal class="p-1 rounded-lg hover:bg-slate-200 text-slate-500"><i data-lucide="x" class="w-4 h-4"></i></button>
        </div>
        <div class="p-4 space-y-3 text-xs">
          <div class="text-slate-600">File: <strong class="text-slate-900 break-all">${Store.esc(file.name)}</strong></div>
          <div class="space-y-1.5">
            ${shops.map(sid => `
              <label class="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
                <input type="radio" name="imp-stats-shop" value="${sid}" ${sid === defaultShopId ? 'checked' : ''} class="text-brand-600" />
                <span class="font-semibold text-slate-800">${Store.SHOPS[sid].name}</span>
              </label>
            `).join('')}
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button type="button" data-close-modal class="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 font-semibold">Hủy</button>
            <button type="button" id="confirm-imp-stats" class="px-4 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white font-semibold">Nạp dữ liệu</button>
          </div>
        </div>
      </div>
    `;
    modalRoot.classList.remove('hidden');
    if (typeof lucide !== 'undefined') lucide.createIcons();
    const close = () => { modalRoot.classList.add('hidden'); modalRoot.innerHTML = ''; };
    modalRoot.querySelectorAll('[data-close-modal]').forEach(b => b.addEventListener('click', close));
    document.getElementById('confirm-imp-stats').addEventListener('click', () => {
      const picked = modalRoot.querySelector('input[name="imp-stats-shop"]:checked')?.value || 'shopee_manual';
      close();
      this.runImportFile(file, picked);
    });
  },

  runImportFile(file, shopId) {
    const Store = window.OmniStore;
    const rd = new FileReader();
    rd.onload = (ev) => {
      try {
        const days = window.OmniImporters.importStatsXlsx(ev.target.result, shopId, file.name);
        Store.showToast(`Đã nạp chính xác ${days} ngày cho ${Store.SHOPS[shopId].name}!`);
        window.OmniApp.renderCurrentPage();
      } catch (err) {
        Store.showToast(err.message || 'Lỗi đọc file phân tích.', 'error');
      }
    };
    rd.readAsArrayBuffer(file);
  },

  getExcelAnalyticsRecords() {
    const Store = window.OmniStore;
    const map = Store.state.data.channelSummary || {};
    return Store.getFilteredRecords().filter(r => {
      if (!r || !r.shop_id || !r.date) return false;
      if (map[`${r.shop_id}__${r.date}`]) return true;
      if (r.ch_estimated === false) return true;
      return (Number(r.impressions) || 0) > 0 || (Number(r.clicks) || 0) > 0 || (Number(r.sessions) || 0) > 0;
    });
  }
};
