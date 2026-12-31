/**
 * Cửa sổ xuất đơn hàng gốc ra Excel.
 */
export const ordersExportModal = {
  openRawOrdersExportModal() {
    const Store = window.OmniStore;
    const { defStart, defEnd } = this.getDefaultDateRange(Store);
    const curShop = Store.state.filters.shop && Store.state.filters.shop !== 'all'
      ? Store.state.filters.shop
      : 'shopee_manual';

    window.OmniApp.openModal(`
      <div class="bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-w-md w-full mx-auto">
        <div class="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div class="flex items-center gap-2">
            <i data-lucide="download" class="w-4 h-4 text-brand-600"></i>
            <h3 class="text-sm font-bold text-slate-900">Xuất Excel đơn hàng đầy đủ cột</h3>
          </div>
          <button type="button" data-close-modal class="p-1 rounded-lg hover:bg-slate-200/70 text-slate-500">✕</button>
        </div>
        <div class="p-5 space-y-4 text-xs">
          <p class="text-slate-600 leading-relaxed">Kéo trực tiếp dữ liệu đầy đủ từ API sàn (gồm mã đơn, SKU, giá gốc, giảm giá, phí sàn, quyết toán, mã vận đơn, đơn vị vận chuyển, người nhận, SĐT, địa chỉ) theo đúng cấu trúc file xuất <strong>Order.all</strong> (Shopee) hoặc <strong>OrderSKUList</strong> (TikTok Shop).</p>
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Chọn gian hàng</label>
            <select id="raw-exp-shop" class="w-full border border-slate-200 rounded-lg px-3 py-2 bg-slate-50 font-semibold text-slate-800">
              <option value="shopee_manual" ${curShop === 'shopee_manual' ? 'selected' : ''}>Shopee Mall (chuẩn Order.all)</option>
              <option value="shopee_api" ${curShop === 'shopee_api' ? 'selected' : ''}>Shopee Thường (chuẩn Order.all)</option>
              <option value="tiktok_api" ${curShop === 'tiktok_api' ? 'selected' : ''}>TikTok Shop (chuẩn OrderSKUList)</option>
            </select>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Từ ngày</label>
              <input type="date" id="raw-exp-start" value="${defStart}" class="w-full border border-slate-200 rounded-lg px-2.5 py-2 bg-slate-50 font-medium" />
            </div>
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Đến ngày</label>
              <input type="date" id="raw-exp-end" value="${defEnd}" class="w-full border border-slate-200 rounded-lg px-2.5 py-2 bg-slate-50 font-medium" />
            </div>
          </div>
          <div id="raw-exp-err" class="hidden text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 text-[11px] font-medium"></div>
          <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" data-close-modal class="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 font-medium hover:bg-slate-50">Đóng</button>
            <button type="button" id="btn-raw-exp-dl" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white font-semibold shadow-sm transition">
              <i data-lucide="download" class="w-3.5 h-3.5"></i> Tải file Excel
            </button>
          </div>
        </div>
      </div>
    `);

    const dlBtn = document.getElementById('btn-raw-exp-dl');
    const errBox = document.getElementById('raw-exp-err');
    if (!dlBtn) return;

    dlBtn.addEventListener('click', async () => {
      const shopId = document.getElementById('raw-exp-shop').value;
      const startDate = document.getElementById('raw-exp-start').value;
      const endDate = document.getElementById('raw-exp-end').value;

      errBox.classList.add('hidden');
      if (startDate && endDate && startDate > endDate) {
        errBox.textContent = 'Ngày bắt đầu không được lớn hơn ngày kết thúc.';
        errBox.classList.remove('hidden');
        return;
      }

      const origHtml = dlBtn.innerHTML;
      dlBtn.disabled = true;
      dlBtn.textContent = 'Đang kéo dữ liệu & tạo file...';

      try {
        const resp = await fetch('/api/v1/export/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ shopId, startDate, endDate })
        });
        if (!resp.ok) {
          const j = await resp.json().catch(() => ({}));
          throw new Error(j.error || `Lỗi xuất file (${resp.status})`);
        }
        const blob = await resp.blob();
        const fname = resp.headers.get('X-Export-Filename') || `Order_${shopId}_${startDate || 'all'}.xlsx`;
        const ordCnt = resp.headers.get('X-Export-Orders') || '';
        const rowCnt = resp.headers.get('X-Export-Rows') || '';

        this.triggerBlobDownload(blob, fname);
        window.OmniApp.closeModal();
        Store.showToast(`Đã xuất ${ordCnt} đơn hàng (${rowCnt} dòng)!`);
      } catch (err) {
        errBox.textContent = err.message || 'Không thể xuất file Excel đơn hàng.';
        errBox.classList.remove('hidden');
      } finally {
        dlBtn.disabled = false;
        dlBtn.innerHTML = origHtml;
        if (window.lucide) window.lucide.createIcons();
      }
    });
  }
};
