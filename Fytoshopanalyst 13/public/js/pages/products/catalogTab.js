/**
 * Tab Danh mục sàn & Quy đổi và cửa sổ thêm / sửa.
 */
export const productsCatalog = {
  renderCatalog(container) {
    const Store = window.OmniStore;
    const { PAGE_SIZE } = window.OmniConfig;
    const sf = Store.state.filters.shop;
    const q = Store.state.filters.productSearch.trim().toLowerCase();
    const masters = Store.state.data.masterProducts || [];

    const filtered = Store.state.data.skus.filter(s => {
      const mShop = sf === 'all' || s.shop_id === sf;
      const mQ = !q
        || String(s.sku_id || '').toLowerCase().includes(q)
        || String(s.product_id || '').toLowerCase().includes(q)
        || String(s.model_id || '').toLowerCase().includes(q)
        || String(s.name || '').toLowerCase().includes(q)
        || String(s.variant || '').toLowerCase().includes(q);
      return mShop && mQ;
    });

    const win = Store.getActiveTimeWindow();
    const readOnly = Store.isViewer() ? 'disabled' : '';
    const enriched = filtered.map(s => ({ sku: s, ...Store.getProductStockStats(s, win) }));
    const totalPages = Math.max(1, Math.ceil(enriched.length / PAGE_SIZE));
    const page = Math.min(Store.state.pagination.products, totalPages);
    Store.state.pagination.products = page;
    const slice = enriched.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    container.innerHTML = `
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <input id="prod-search" type="text" value="${Store.esc(Store.state.filters.productSearch)}" placeholder="Tìm ID SP, Model ID, tên hoặc phân loại..." class="text-xs border border-slate-200 rounded-lg px-3 py-1.5 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 w-72" />
          <div class="flex items-center gap-2">
            <label class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer transition">
              <i data-lucide="upload" class="w-3.5 h-3.5"></i> Nạp Excel SP
              <input type="file" id="btn-imp-prod-inline" accept=".xlsx,.xls" class="hidden" />
            </label>
            <button type="button" id="btn-auto-combo" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-orange-200 bg-orange-50 hover:bg-orange-100 text-orange-700 text-xs font-semibold transition">
              <i data-lucide="sparkles" class="w-3.5 h-3.5"></i> Tự nhận diện hệ số Combo
            </button>
          </div>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs sm:text-sm border-collapse">
            <thead>
              <tr class="bg-slate-50 text-slate-500 text-[11px] uppercase border-b border-slate-200">
                <th class="py-3 px-4 font-semibold">Tên Sản phẩm &amp; Phân loại</th>
                <th class="py-3 px-3 font-semibold">Gian hàng</th>
                <th class="py-3 px-3 font-semibold">Thuộc Sản phẩm chính</th>
                <th class="py-3 px-3 font-semibold text-center">Hệ số</th>
                <th class="py-3 px-3 font-semibold text-right" title="${win.label}">Đã bán (${win.label})</th>
                <th class="py-3 px-3 font-semibold text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody id="prod-tbody" class="divide-y divide-slate-100">
              ${slice.length === 0 ? `<tr><td colspan="6" class="py-10 text-center text-slate-400">Chưa có sản phẩm sàn nào. Bấm <strong>+ Thêm SP sàn</strong> hoặc bấm <strong>Nạp Excel SP</strong>.</td></tr>` : slice.map(({ sku: s, initial, sold }) => {
                const origIdx = Store.state.data.skus.indexOf(s);
                const meta = Store.SHOPS[s.shop_id] || Store.SHOPS.shopee_manual;
                const pack = Math.max(1, Math.round(Number(s.pack_qty) || 1));
                const prodIdDisp = s.product_id || s.sku_id;
                const varBadge = s.variant ? `<span class="inline-block px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium ml-1">${Store.esc(s.variant)}</span>` : '';
                const masterOpts = `<option value="">— Chưa gắn —</option>` + masters.map(m => `<option value="${Store.esc(m.id)}" ${s.master_id === m.id ? 'selected' : ''}>${Store.esc(m.name)}</option>`).join('');
                return `
                  <tr class="hover:bg-slate-50">
                    <td class="py-2.5 px-4 text-slate-800 max-w-xs">
                      <div class="font-medium line-clamp-2">${Store.esc(s.name)}</div>
                      <div class="text-[10px] text-slate-400 font-mono mt-0.5">${Store.esc(prodIdDisp)}${varBadge}</div>
                    </td>
                    <td class="py-2.5 px-3 whitespace-nowrap"><span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${meta.badgeBg} ${meta.badgeText}">${meta.name}</span></td>
                    <td class="py-2.5 px-3 whitespace-nowrap">
                      <select data-link-master="${origIdx}" ${readOnly} class="text-xs border ${s.master_id ? 'border-emerald-300 bg-emerald-50/40 text-slate-800' : 'border-slate-200 bg-slate-50 text-slate-500'} rounded-lg px-2 py-1 max-w-[190px] focus:outline-none focus:ring-2 focus:ring-brand-500">
                        ${masterOpts}
                      </select>
                    </td>
                    <td class="py-2.5 px-3 text-center whitespace-nowrap">
                      <div class="inline-flex items-center gap-1">
                        <span class="text-xs text-slate-400">×</span>
                        <input type="number" min="1" max="99" step="1" data-pack-idx="${origIdx}" ${readOnly} value="${pack}" class="w-14 text-center text-xs font-bold border ${pack > 1 ? 'border-orange-300 bg-orange-50 text-orange-700' : 'border-slate-200 bg-slate-50 text-slate-700'} rounded-lg px-1.5 py-1 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500" />
                      </div>
                    </td>
                    <td class="py-2.5 px-3 text-right whitespace-nowrap text-xs font-medium text-slate-600">${sold > 0 ? `${sold}${pack > 1 ? ` · =${sold * pack}` : ''}` : '0'}</td>
                    <td class="py-2.5 px-3 text-center whitespace-nowrap">
                      <button type="button" data-edit="${origIdx}" class="text-brand-600 hover:bg-brand-50 px-2 py-1 rounded text-xs font-semibold">Sửa</button>
                      <button type="button" data-del="${origIdx}" class="text-rose-600 hover:bg-rose-50 px-2 py-1 rounded text-xs font-semibold">Xóa</button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
        <div class="px-4 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs">
          <span class="text-slate-500">Trang ${page} / ${totalPages} · ${enriched.length} mã sàn</span>
          <div class="flex gap-1.5">
            <button type="button" id="pr-prev" ${page <= 1 ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40">Trước</button>
            <button type="button" id="pr-next" ${page >= totalPages ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40">Sau</button>
          </div>
        </div>
      </div>
    `;

    document.getElementById('prod-search').addEventListener('input', (e) => {
      Store.state.filters.productSearch = e.target.value;
      Store.state.pagination.products = 1;
      this.renderCatalog(container);
    });
    const inpProd = document.getElementById('btn-imp-prod-inline');
    if (inpProd) {
      inpProd.addEventListener('change', (e) => {
        const f = e.target.files[0];
        if (!f) return;
        const shopId = Store.state.filters.shop !== 'all' ? Store.state.filters.shop : 'shopee_manual';
        const rd = new FileReader();
        rd.onload = (ev) => {
          try {
            const cnt = window.OmniImporters.importProductsXlsx(ev.target.result, shopId);
            Store.showToast(`Đã nạp ${cnt} sản phẩm sàn cho ${Store.SHOPS[shopId].name}!`);
            this.renderCatalog(container);
          } catch (err) {
            Store.showToast(err.message || 'Lỗi đọc file sản phẩm.', 'error');
          }
        };
        rd.readAsArrayBuffer(f);
      });
    }
    document.getElementById('btn-auto-combo').addEventListener('click', () => {
      let updated = 0;
      Store.state.data.skus.forEach(s => {
        const detected = Store.detectPackQty(s.name, s.variant);
        if (detected !== (Number(s.pack_qty) || 1)) {
          s.pack_qty = detected;
          updated++;
        }
      });
      Store.saveData(Store.state.data);
      Store.showToast(updated > 0 ? `Đã tự nhận diện hệ số cho ${updated} mã combo!` : 'Tất cả hệ số combo đã đúng.');
      this.renderCatalog(container);
    });
    document.getElementById('pr-prev').addEventListener('click', () => {
      if (Store.state.pagination.products > 1) { Store.state.pagination.products--; this.renderCatalog(container); }
    });
    document.getElementById('pr-next').addEventListener('click', () => {
      if (Store.state.pagination.products < totalPages) { Store.state.pagination.products++; this.renderCatalog(container); }
    });

    const tbody = document.getElementById('prod-tbody');
    tbody.addEventListener('change', (e) => {
      if (Store.isViewer()) return;
      const sel = e.target.closest('select[data-link-master]');
      if (sel) {
        const idx = Number(sel.dataset.linkMaster);
        if (Store.state.data.skus[idx]) {
          Store.state.data.skus[idx].master_id = sel.value;
          Store.saveData(Store.state.data);
          Store.showToast('Đã cập nhật liên kết Sản phẩm chính!');
          this.renderCatalog(container);
        }
        return;
      }
      const pk = e.target.closest('input[data-pack-idx]');
      if (pk) {
        const idx = Number(pk.dataset.packIdx);
        const val = Math.max(1, Math.min(99, Math.round(Number(pk.value) || 1)));
        if (Store.state.data.skus[idx]) {
          Store.state.data.skus[idx].pack_qty = val;
          Store.saveData(Store.state.data);
          Store.showToast(`Đã cập nhật hệ số quy đổi ×${val}`);
          this.renderCatalog(container);
        }
        return;
      }
    });

    tbody.addEventListener('click', async (e) => {
      const ed = e.target.closest('button[data-edit]');
      if (ed) return this.openCrudModal(Number(ed.dataset.edit));
      const dl = e.target.closest('button[data-del]');
      if (dl) {
        const idx = Number(dl.dataset.del);
        const target = Store.state.data.skus[idx];
        if (!target) return;
        if (!window.confirm(`Xóa mã sàn "${target.name}" (${target.sku_id})? Nếu sản phẩm vẫn đang bán trên sàn, lần "Kéo SP" sau sẽ thêm lại.`)) return;
        if (!(await Store.deleteOnServer('skus', target.sku_id))) return;
        Store.state.data.skus = Store.state.data.skus.filter(s => s.sku_id !== target.sku_id);
        Store.saveData(Store.state.data);
        Store.showToast(`Đã xóa sản phẩm ${target.sku_id}`, 'info');
        this.renderCatalog(container);
      }
    });
  },

  openCrudModal(editIdx) {
    const Store = window.OmniStore;
    const isEdit = editIdx >= 0 && Store.state.data.skus[editIdx];
    const masters = Store.state.data.masterProducts || [];
    const item = isEdit
      ? Store.state.data.skus[editIdx]
      : { product_id: '', model_id: '', sku_id: '', name: '', variant: 'Mặc định', price: 0, shop_id: Store.state.filters.shop !== 'all' ? Store.state.filters.shop : 'shopee_manual', stock_initial: 0, master_id: '', pack_qty: 1, note: '' };
    const initStock = Math.max(0, Math.round(Number(item.stock_initial ?? item.stock ?? 0) || 0));
    const pack = Math.max(1, Math.round(Number(item.pack_qty) || 1));

    window.OmniApp.openModal(`
      <div class="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden">
        <div class="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <h3 class="text-sm font-bold text-slate-900">${isEdit ? 'Chỉnh sửa sản phẩm sàn' : 'Thêm sản phẩm sàn mới'}</h3>
          <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500"><i data-lucide="x" class="w-4 h-4"></i></button>
        </div>
        <form id="modal-prod-form" class="p-5 space-y-3.5 text-sm">
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">ID Sản phẩm *</label>
              <input type="text" id="mp-id" required value="${Store.esc(item.product_id || item.sku_id || '')}" placeholder="VD: 45809231315" class="w-full text-xs sm:text-sm border border-slate-200 rounded-lg px-3 py-2" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Model ID</label>
              <input type="text" id="mp-model" value="${Store.esc(item.model_id || '')}" placeholder="VD: 400615697965" class="w-full text-xs sm:text-sm border border-slate-200 rounded-lg px-3 py-2" />
            </div>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Tên Sản phẩm *</label>
            <input type="text" id="mp-name" required value="${Store.esc(item.name || '')}" placeholder="Nhập tên sản phẩm..." class="w-full text-xs sm:text-sm border border-slate-200 rounded-lg px-3 py-2" />
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Phân loại hàng</label>
              <input type="text" id="mp-variant" value="${Store.esc(item.variant || '')}" placeholder="VD: 1 Hộp / Combo3" class="w-full text-xs sm:text-sm border border-slate-200 rounded-lg px-3 py-2" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Giá bán</label>
              <input type="number" min="0" step="1000" id="mp-price" value="${Math.round(Number(item.price) || 0)}" placeholder="297000" class="w-full text-xs sm:text-sm border border-slate-200 rounded-lg px-3 py-2" />
            </div>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Thuộc Sản phẩm chính</label>
              <select id="mp-master" class="w-full text-xs sm:text-sm border border-slate-200 rounded-lg px-3 py-2 bg-slate-50">
                <option value="">— Chưa gắn —</option>
                ${masters.map(m => `<option value="${Store.esc(m.id)}" ${item.master_id === m.id ? 'selected' : ''}>${Store.esc(m.name)}</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Hệ số quy đổi *</label>
              <input type="number" min="1" max="99" step="1" id="mp-pack" required value="${pack}" placeholder="1, 2, 3..." class="w-full text-xs sm:text-sm border border-slate-200 rounded-lg px-3 py-2" />
            </div>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Gian hàng *</label>
              <select id="mp-shop" class="w-full text-xs sm:text-sm border border-slate-200 rounded-lg px-3 py-2 bg-slate-50">
                <option value="shopee_api" ${item.shop_id === 'shopee_api' ? 'selected' : ''}>Shopee Thường</option>
                <option value="shopee_manual" ${item.shop_id === 'shopee_manual' ? 'selected' : ''}>Shopee Mall</option>
                <option value="tiktok_api" ${item.shop_id === 'tiktok_api' ? 'selected' : ''}>TikTok Shop</option>
              </select>
          </div>
          <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" data-close-modal class="px-4 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-600">Hủy</button>
            <button type="submit" class="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold">Lưu sản phẩm</button>
          </div>
        </form>
      </div>
    `);

    document.getElementById('modal-prod-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const pid = document.getElementById('mp-id').value.trim();
      const mid = document.getElementById('mp-model').value.trim();
      const rec = {
        sku_id: mid || pid,
        product_id: pid,
        model_id: mid,
        name: document.getElementById('mp-name').value.trim(),
        variant: document.getElementById('mp-variant').value.trim(),
        price: Math.max(0, Math.round(Number(document.getElementById('mp-price').value) || 0)),
        shop_id: document.getElementById('mp-shop').value,
        stock_initial: item.stock_initial || 0,
        master_id: document.getElementById('mp-master').value,
        pack_qty: Math.max(1, Math.min(99, Math.round(Number(document.getElementById('mp-pack').value) || 1))),
        note: item.note || '',
        sold: 0
      };
      // Đổi mã sản phẩm: phải xóa mã cũ, nếu không sẽ thành hai sản phẩm
      if (isEdit && String(item.sku_id) !== rec.sku_id && !(await Store.deleteOnServer('skus', item.sku_id))) return;
      if (isEdit) Store.state.data.skus = Store.state.data.skus.map(s => (s.sku_id === item.sku_id ? rec : s));
      else Store.state.data.skus.unshift(rec);
      Store.saveData(Store.state.data);
      window.OmniApp.closeModal();
      Store.showToast(isEdit ? 'Đã cập nhật sản phẩm!' : 'Đã thêm sản phẩm mới!');
      window.OmniApp.renderCurrentPage();
    });
  }
};
