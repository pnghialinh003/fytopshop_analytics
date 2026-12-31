/**
 * Tab Sản phẩm chính và cửa sổ thêm / sửa.
 */
export const productsMaster = {
  renderMasterCatalog(container) {
    const Store = window.OmniStore;
    const masters = Store.state.data.masterProducts || [];
    const win = Store.getActiveTimeWindow();
    const readOnly = Store.isViewer() ? 'disabled' : '';

    let sumInit = 0, sumSold = 0, sumRem = 0, lowCount = 0;
    const enriched = masters.map(m => {
      const st = Store.getMasterStockStats(m, win);
      sumInit += st.initial;
      sumSold += st.sold;
      sumRem += st.remaining;
      if (st.remaining <= 10) lowCount += 1;
      return { master: m, ...st };
    });

    const unmappedCount = Store.state.data.skus.filter(s => !s.master_id).length;

    container.innerHTML = `
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div class="text-xs text-slate-500">Tổng sản phẩm chính</div>
          <div class="text-xl font-bold text-slate-900 mt-1">${masters.length.toLocaleString('vi-VN')}</div>
          ${unmappedCount > 0 ? `<div class="text-[11px] text-amber-600 mt-0.5">${unmappedCount} mã sàn chưa gắn SP chính</div>` : ''}
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div class="text-xs text-slate-500">Tổng tồn ban đầu</div>
          <div class="text-xl font-bold text-slate-900 mt-1">${sumInit.toLocaleString('vi-VN')}</div>
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div class="text-xs text-slate-500">Đã bán quy đổi 3 shop</div>
          <div class="text-xl font-bold text-brand-700 mt-1">${sumSold.toLocaleString('vi-VN')}</div>
          <div class="text-[11px] text-slate-400 mt-0.5">${win.label}</div>
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div class="text-xs text-slate-500">Tồn kho chung còn lại</div>
          <div class="text-xl font-bold ${sumRem <= 0 ? 'text-rose-600' : 'text-emerald-700'} mt-1">${sumRem.toLocaleString('vi-VN')}</div>
          ${lowCount > 0 ? `<div class="text-[11px] text-amber-600 mt-0.5">${lowCount} SP tồn thấp ≤10</div>` : ''}
        </div>
      </div>

      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div class="text-xs text-slate-600">Tạo Sản phẩm chính ở đây, sau đó sang tab <strong>Danh mục sàn &amp; Quy đổi</strong> để gắn các mã sàn và hệ số combo vào từng sản phẩm chính.</div>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs sm:text-sm border-collapse">
            <thead>
              <tr class="bg-slate-50 text-slate-500 text-[11px] uppercase border-b border-slate-200">
                <th class="py-3 px-4 font-semibold">Mã SP chính</th>
                <th class="py-3 px-4 font-semibold">Tên Sản phẩm chính</th>
                <th class="py-3 px-4 font-semibold text-center">Đơn vị</th>
                <th class="py-3 px-4 font-semibold text-center">Mã sàn đã gắn</th>
                <th class="py-3 px-4 font-semibold text-right">Tồn ban đầu</th>
                <th class="py-3 px-4 font-semibold text-right">Đã bán quy đổi</th>
                <th class="py-3 px-4 font-semibold text-right">Tồn hiện tại</th>
                <th class="py-3 px-4 font-semibold text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody id="master-tbody" class="divide-y divide-slate-100">
              ${enriched.length === 0 ? `<tr><td colspan="8" class="py-10 text-center text-slate-400">Chưa có Sản phẩm chính nào. Bấm <strong>+ Thêm SP chính</strong> để bắt đầu gom kho chung cho 3 shop.</td></tr>` : enriched.map(({ master: m, initial, sold, remaining, linkedCount }) => {
                const origIdx = masters.indexOf(m);
                const badge = remaining <= 0 ? 'bg-rose-100 text-rose-700' : remaining <= 10 ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700';
                return `
                  <tr class="hover:bg-slate-50">
                    <td class="py-3 px-4 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">${Store.esc(m.code)}</td>
                    <td class="py-3 px-4 font-medium text-slate-900">${Store.esc(m.name)}</td>
                    <td class="py-3 px-4 text-center text-xs text-slate-600">Hộp</td>
                    <td class="py-3 px-4 text-center"><span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">${linkedCount} mã</span></td>
                    <td class="py-3 px-4 text-right whitespace-nowrap">
                      <input type="number" min="0" step="1" data-mstock-idx="${origIdx}" ${readOnly} value="${initial}" class="w-20 text-right text-xs font-semibold border border-slate-200 rounded-lg px-2 py-1 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500" />
                    </td>
                    <td class="py-3 px-4 text-right whitespace-nowrap font-medium text-slate-600">${sold.toLocaleString('vi-VN')}</td>
                    <td class="py-3 px-4 text-right whitespace-nowrap"><span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${badge}">${remaining.toLocaleString('vi-VN')}</span></td>
                    <td class="py-3 px-4 text-center whitespace-nowrap">
                      <button type="button" data-medit="${origIdx}" class="text-brand-600 hover:bg-brand-50 px-2 py-1 rounded text-xs font-semibold">Sửa</button>
                      <button type="button" data-mdel="${origIdx}" class="text-rose-600 hover:bg-rose-50 px-2 py-1 rounded text-xs font-semibold">Xóa</button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const tbody = document.getElementById('master-tbody');
    tbody.addEventListener('change', (e) => {
      const inp = e.target.closest('input[data-mstock-idx]');
      if (!inp || Store.isViewer()) return;
      const idx = Number(inp.dataset.mstockIdx);
      const val = Math.max(0, Math.round(Number(inp.value) || 0));
      if (Store.state.data.masterProducts[idx]) {
        Store.state.data.masterProducts[idx].stock_initial = val;
        Store.saveData(Store.state.data);
        Store.showToast(`Đã cập nhật tồn kho ban đầu cho ${Store.state.data.masterProducts[idx].name}`);
        this.renderMasterCatalog(container);
      }
    });

    tbody.addEventListener('click', async (e) => {
      const ed = e.target.closest('button[data-medit]');
      if (ed) return this.openMasterModal(Number(ed.dataset.medit));
      const dl = e.target.closest('button[data-mdel]');
      if (dl) {
        const idx = Number(dl.dataset.mdel);
        const target = Store.state.data.masterProducts[idx];
        if (!target) return;
        if (!window.confirm(`Xóa sản phẩm chính "${target.name}"? Các mã sàn đang gắn sẽ về "Chưa gắn". Không thể hoàn tác.`)) return;
        if (!(await Store.deleteOnServer('master-products', target.id))) return;
        Store.state.data.masterProducts = Store.state.data.masterProducts.filter(m => m.id !== target.id);
        Store.state.data.skus.forEach(s => { if (s.master_id === target.id) s.master_id = ''; });
        Store.saveData(Store.state.data);
        Store.showToast(`Đã xóa sản phẩm chính ${target.name}`, 'info');
        this.renderMasterCatalog(container);
      }
    });
  },

  openMasterModal(editIdx) {
    const Store = window.OmniStore;
    const isEdit = editIdx >= 0 && Store.state.data.masterProducts[editIdx];
    const item = isEdit ? Store.state.data.masterProducts[editIdx] : { id: '', code: '', name: '', unit: 'Hộp', stock_initial: 0 };

    window.OmniApp.openModal(`
      <div class="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
        <div class="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <h3 class="text-sm font-bold text-slate-900">${isEdit ? 'Sửa Sản phẩm chính' : 'Thêm Sản phẩm chính mới'}</h3>
          <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500"><i data-lucide="x" class="w-4 h-4"></i></button>
        </div>
        <form id="modal-master-form" class="p-5 space-y-3.5 text-sm">
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Mã SP chính *</label>
            <input type="text" id="mm-code" required value="${Store.esc(item.code || '')}" placeholder="VD: BRONCHOKID-100ML" class="w-full text-xs sm:text-sm border border-slate-200 rounded-lg px-3 py-2 uppercase" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Tên Sản phẩm chính *</label>
            <input type="text" id="mm-name" required value="${Store.esc(item.name || '')}" placeholder="VD: Siro Ho Bronchokid 100ml" class="w-full text-xs sm:text-sm border border-slate-200 rounded-lg px-3 py-2" />
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Đơn vị tính</label>
              <input type="text" id="mm-unit" value="Hộp" placeholder="Hộp" class="w-full text-xs sm:text-sm border border-slate-200 rounded-lg px-3 py-2" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Tồn kho ban đầu *</label>
              <input type="number" min="0" step="1" id="mm-stock" required value="${Math.max(0, Math.round(Number(item.stock_initial) || 0))}" placeholder="VD: 500" class="w-full text-xs sm:text-sm border border-slate-200 rounded-lg px-3 py-2" />
            </div>
          </div>
          <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" data-close-modal class="px-4 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-600">Hủy</button>
            <button type="submit" class="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold">Lưu SP chính</button>
          </div>
        </form>
      </div>
    `);

    document.getElementById('modal-master-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const rec = {
        id: isEdit ? item.id : `mp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        code: document.getElementById('mm-code').value.trim().toUpperCase(),
        name: document.getElementById('mm-name').value.trim(),
        unit: 'Hộp',
        stock_initial: Math.max(0, Math.round(Number(document.getElementById('mm-stock').value) || 0))
      };
      if (isEdit) Store.state.data.masterProducts[editIdx] = rec;
      else Store.state.data.masterProducts.unshift(rec);
      Store.saveData(Store.state.data);
      window.OmniApp.closeModal();
      Store.showToast(isEdit ? 'Đã cập nhật Sản phẩm chính!' : 'Đã thêm Sản phẩm chính mới!');
      window.OmniApp.renderCurrentPage();
    });
  }
};
