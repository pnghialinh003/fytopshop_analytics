/**
 * PAGE 4: SẢN PHẨM & TỒN KHO (Products & Master SKU Inventory)
 * Chia 3 tab con gọn gàng:
 *   - Tab 4a: Sản phẩm chính & Kho chung (quản lý tồn kho gốc gộp 3 shop, tự trừ theo hệ số combo)
 *   - Tab 4b: Danh mục sàn & Quy đổi (gắn mã sàn của 3 shop về SP chính + Hệ số ×1, ×2, ×3...)
 *   - Tab 4c: Top Bán chạy
 */
window.OmniPages = window.OmniPages || {};

window.OmniPages.products = {
  render(root) {
    const Store = window.OmniStore;
    const sub = Store.state.subTabs.products || 'master';

    root.innerHTML = `
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 class="text-lg sm:text-xl font-bold text-slate-900">Quản lý Sản phẩm &amp; Tồn kho</h1>
          <p class="text-xs text-slate-500">Quản lý kho chung theo Sản phẩm chính và gắn hệ số quy đổi combo cho 3 gian hàng</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          ${sub !== 'master' ? window.OmniApp.renderShopSelectHtml('compact') : ''}
          <div class="inline-flex bg-slate-200/70 p-1 rounded-xl" id="prod-subtabs">
            <button type="button" data-sub="master" class="subtab-btn ${sub === 'master' ? 'active' : 'text-slate-600'} px-3 py-1.5 rounded-lg text-xs transition">Sản phẩm chính</button>
            <button type="button" data-sub="catalog" class="subtab-btn ${sub === 'catalog' ? 'active' : 'text-slate-600'} px-3 py-1.5 rounded-lg text-xs transition">Danh mục sàn &amp; Quy đổi</button>
            <button type="button" data-sub="top" class="subtab-btn ${sub === 'top' ? 'active' : 'text-slate-600'} px-3 py-1.5 rounded-lg text-xs transition">Top Bán chạy</button>
          </div>
          ${sub === 'master'
            ? `<button type="button" id="btn-new-master" class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold shadow-sm"><i data-lucide="plus" class="w-3.5 h-3.5"></i> Thêm SP chính</button>`
            : `<button type="button" id="btn-new-product" class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold shadow-sm"><i data-lucide="plus" class="w-3.5 h-3.5"></i> Thêm SP sàn</button>`}
        </div>
      </div>
      <div id="prod-sub-body"></div>
    `;

    root.querySelector('#prod-subtabs').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-sub]');
      if (!btn) return;
      Store.state.subTabs.products = btn.dataset.sub;
      Store.state.pagination.products = 1;
      window.OmniApp.renderCurrentPage();
    });

    const btnMaster = document.getElementById('btn-new-master');
    if (btnMaster) btnMaster.addEventListener('click', () => this.openMasterModal(-1));
    const btnProd = document.getElementById('btn-new-product');
    if (btnProd) btnProd.addEventListener('click', () => this.openCrudModal(-1));

    const body = document.getElementById('prod-sub-body');
    if (sub === 'master') this.renderMasterCatalog(body);
    else if (sub === 'catalog') this.renderCatalog(body);
    else this.renderTopSellers(body);
  },

  renderMasterCatalog(container) {
    const Store = window.OmniStore;
    const masters = Store.state.data.masterProducts || [];

    let sumInit = 0, sumSold = 0, sumRem = 0, lowCount = 0;
    const enriched = masters.map(m => {
      const st = Store.getMasterStockStats(m);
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
                    <td class="py-3 px-4 font-mono text-xs font-semibold text-slate-900 whitespace-nowrap">${m.code}</td>
                    <td class="py-3 px-4 font-medium text-slate-900">${m.name}</td>
                    <td class="py-3 px-4 text-center text-xs text-slate-600">${m.unit || 'Hộp'}</td>
                    <td class="py-3 px-4 text-center"><span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">${linkedCount} mã</span></td>
                    <td class="py-3 px-4 text-right whitespace-nowrap">
                      <input type="number" min="0" step="1" data-mstock-idx="${origIdx}" value="${initial}" class="w-20 text-right text-xs font-semibold border border-slate-200 rounded-lg px-2 py-1 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500" />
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
      if (!inp) return;
      const idx = Number(inp.dataset.mstockIdx);
      const val = Math.max(0, Math.round(Number(inp.value) || 0));
      if (Store.state.data.masterProducts[idx]) {
        Store.state.data.masterProducts[idx].stock_initial = val;
        Store.saveData(Store.state.data);
        Store.showToast(`Đã cập nhật tồn kho ban đầu cho ${Store.state.data.masterProducts[idx].name}`);
        this.renderMasterCatalog(container);
      }
    });

    tbody.addEventListener('click', (e) => {
      const ed = e.target.closest('button[data-medit]');
      if (ed) return this.openMasterModal(Number(ed.dataset.medit));
      const dl = e.target.closest('button[data-mdel]');
      if (dl) {
        const idx = Number(dl.dataset.mdel);
        const removed = Store.state.data.masterProducts.splice(idx, 1)[0];
        if (removed) {
          Store.state.data.skus.forEach(s => { if (s.master_id === removed.id) s.master_id = ''; });
        }
        Store.saveData(Store.state.data);
        Store.showToast(`Đã xóa sản phẩm chính ${removed?.name || ''}`, 'info');
        this.renderMasterCatalog(container);
      }
    });
  },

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

    const enriched = filtered.map(s => ({ sku: s, ...Store.getProductStockStats(s) }));
    const totalPages = Math.max(1, Math.ceil(enriched.length / PAGE_SIZE));
    const page = Math.min(Store.state.pagination.products, totalPages);
    Store.state.pagination.products = page;
    const slice = enriched.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    container.innerHTML = `
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <input id="prod-search" type="text" value="${Store.state.filters.productSearch}" placeholder="Tìm ID SP, Model ID, tên hoặc phân loại..." class="text-xs border border-slate-200 rounded-lg px-3 py-1.5 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 w-72" />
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
                <th class="py-3 px-3 font-semibold text-right">Đã bán</th>
                <th class="py-3 px-3 font-semibold text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody id="prod-tbody" class="divide-y divide-slate-100">
              ${slice.length === 0 ? `<tr><td colspan="6" class="py-10 text-center text-slate-400">Chưa có sản phẩm sàn nào. Bấm <strong>+ Thêm SP sàn</strong> hoặc bấm <strong>Nạp Excel SP</strong>.</td></tr>` : slice.map(({ sku: s, initial, sold }) => {
                const origIdx = Store.state.data.skus.indexOf(s);
                const meta = Store.SHOPS[s.shop_id] || Store.SHOPS.shopee_manual;
                const pack = Math.max(1, Math.round(Number(s.pack_qty) || 1));
                const prodIdDisp = s.product_id || s.sku_id;
                const varBadge = s.variant ? `<span class="inline-block px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium ml-1">${s.variant}</span>` : '';
                const masterOpts = `<option value="">— Chưa gắn —</option>` + masters.map(m => `<option value="${m.id}" ${s.master_id === m.id ? 'selected' : ''}>${m.name}</option>`).join('');
                return `
                  <tr class="hover:bg-slate-50">
                    <td class="py-2.5 px-4 text-slate-800 max-w-xs">
                      <div class="font-medium line-clamp-2">${s.name}</div>
                      <div class="text-[10px] text-slate-400 font-mono mt-0.5">${prodIdDisp}${varBadge}</div>
                    </td>
                    <td class="py-2.5 px-3 whitespace-nowrap"><span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${meta.badgeBg} ${meta.badgeText}">${meta.name}</span></td>
                    <td class="py-2.5 px-3 whitespace-nowrap">
                      <select data-link-master="${origIdx}" class="text-xs border ${s.master_id ? 'border-emerald-300 bg-emerald-50/40 text-slate-800' : 'border-slate-200 bg-slate-50 text-slate-500'} rounded-lg px-2 py-1 max-w-[190px] focus:outline-none focus:ring-2 focus:ring-brand-500">
                        ${masterOpts}
                      </select>
                    </td>
                    <td class="py-2.5 px-3 text-center whitespace-nowrap">
                      <div class="inline-flex items-center gap-1">
                        <span class="text-xs text-slate-400">×</span>
                        <input type="number" min="1" max="99" step="1" data-pack-idx="${origIdx}" value="${pack}" class="w-14 text-center text-xs font-bold border ${pack > 1 ? 'border-orange-300 bg-orange-50 text-orange-700' : 'border-slate-200 bg-slate-50 text-slate-700'} rounded-lg px-1.5 py-1 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500" />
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

    tbody.addEventListener('click', (e) => {
      const ed = e.target.closest('button[data-edit]');
      if (ed) return this.openCrudModal(Number(ed.dataset.edit));
      const dl = e.target.closest('button[data-del]');
      if (dl) {
        const idx = Number(dl.dataset.del);
        const removed = Store.state.data.skus.splice(idx, 1)[0];
        Store.saveData(Store.state.data);
        Store.showToast(`Đã xóa sản phẩm ${removed?.sku_id || ''}`, 'info');
        this.renderCatalog(container);
      }
    });
  },

  getTopSellersDateWindow(Store) {
    const pad = (n) => String(n).padStart(2, '0');
    const toYmd = (dt) => `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
    const fmtVi = (ymd) => ymd ? `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}/${ymd.slice(0, 4)}` : '';
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const todayStr = toYmd(today);

    const preset = Store.state.filters.topSellersRange || 'all';
    if (preset === 'all') {
      return { preset, start: '', end: '', label: 'Toàn thời gian' };
    }
    if (preset === 'today') {
      return { preset, start: todayStr, end: todayStr, label: `Hôm nay (${fmtVi(todayStr)})` };
    }
    if (preset === 'yesterday') {
      const y = new Date(today.getTime() - 86400000);
      const yStr = toYmd(y);
      return { preset, start: yStr, end: yStr, label: `Hôm qua (${fmtVi(yStr)})` };
    }
    if (preset === '7d' || preset === '30d') {
      const days = preset === '7d' ? 7 : 30;
      const s = new Date(today.getTime() - (days - 1) * 86400000);
      const sStr = toYmd(s);
      return { preset, start: sStr, end: todayStr, label: `${fmtVi(sStr)} – ${fmtVi(todayStr)}` };
    }
    if (preset === 'this_month') {
      const sStr = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-01`;
      return { preset, start: sStr, end: todayStr, label: `Tháng này (${fmtVi(sStr)} – ${fmtVi(todayStr)})` };
    }
    if (preset === 'last_month') {
      const firstLast = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const lastLast = new Date(today.getFullYear(), today.getMonth(), 0);
      const sStr = toYmd(firstLast);
      const eStr = toYmd(lastLast);
      return { preset, start: sStr, end: eStr, label: `Tháng trước (${fmtVi(sStr)} – ${fmtVi(eStr)})` };
    }
    // custom
    const defStart = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-01`;
    let start = Store.state.filters.topSellersStart || defStart;
    let end = Store.state.filters.topSellersEnd || todayStr;
    if (start && end && start > end) { const tmp = start; start = end; end = tmp; }
    Store.state.filters.topSellersStart = start;
    Store.state.filters.topSellersEnd = end;
    return { preset: 'custom', start, end, label: `${fmtVi(start)} – ${fmtVi(end)}` };
  },

  renderTopSellers(container) {
    const Store = window.OmniStore;
    const sf = Store.state.filters.shop;
    const win = this.getTopSellersDateWindow(Store);

    const orders = (Store.state.data.orders || []).filter(o => {
      if (sf !== 'all' && o.shop_id !== sf) return false;
      if (o.status === 'Đã hủy' || o.status === 'Hoàn trả') return false;
      if (win.start || win.end) {
        const d = String(o.time || '').slice(0, 10);
        if (!d) return false;
        if (win.start && d < win.start) return false;
        if (win.end && d > win.end) return false;
      }
      return true;
    });

    const byProd = {};
    orders.forEach(o => {
      if (Array.isArray(o.items) && o.items.length > 0) {
        const orderQtyTotal = o.items.reduce((s, it) => s + (Number(it.qty) || 1), 0) || 1;
        const hasExact = o.items.some(it => typeof it.gmv === 'number');
        o.items.forEach(it => {
          const k = `${o.shop_id}||${it.product}||${it.variant || ''}`;
          if (!byProd[k]) byProd[k] = { shop_id: o.shop_id, name: it.product, variant: it.variant || '', orders: 0, qty: 0, gmv: 0 };
          byProd[k].orders += 1;
          byProd[k].qty += Number(it.qty) || 1;
          byProd[k].gmv += hasExact ? (Number(it.gmv) || 0) : Math.round((o.gmv || 0) * ((Number(it.qty) || 1) / orderQtyTotal));
        });
      } else {
        const k = `${o.shop_id}||${o.product}`;
        if (!byProd[k]) byProd[k] = { shop_id: o.shop_id, name: o.product, variant: '', orders: 0, qty: 0, gmv: 0 };
        byProd[k].orders += 1;
        byProd[k].qty += o.qty || 1;
        byProd[k].gmv += o.gmv || 0;
      }
    });
    const ranked = Object.values(byProd).sort((a, b) => b.qty - a.qty || b.gmv - a.gmv).slice(0, 15);

    container.innerHTML = `
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 class="text-sm font-bold text-slate-900">Top 15 Sản phẩm bán chạy</h3>
            <p class="text-[11px] text-slate-500 mt-0.5">${win.label} · <strong>${orders.length}</strong> đơn hợp lệ (không tính hủy/hoàn)</p>
          </div>
          <div class="flex flex-wrap items-center gap-2 text-xs">
            <select id="top-range-preset" class="border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-brand-500">
              <option value="all" ${win.preset === 'all' ? 'selected' : ''}>Toàn thời gian</option>
              <option value="today" ${win.preset === 'today' ? 'selected' : ''}>Hôm nay</option>
              <option value="yesterday" ${win.preset === 'yesterday' ? 'selected' : ''}>Hôm qua</option>
              <option value="7d" ${win.preset === '7d' ? 'selected' : ''}>7 ngày qua</option>
              <option value="30d" ${win.preset === '30d' ? 'selected' : ''}>30 ngày qua</option>
              <option value="this_month" ${win.preset === 'this_month' ? 'selected' : ''}>Tháng này</option>
              <option value="last_month" ${win.preset === 'last_month' ? 'selected' : ''}>Tháng trước</option>
              <option value="custom" ${win.preset === 'custom' ? 'selected' : ''}>Tùy chọn ngày...</option>
            </select>
            ${win.preset === 'custom' ? `
              <div class="inline-flex items-center gap-1.5">
                <input type="date" id="top-range-start" value="${win.start}" class="border border-slate-200 rounded-lg px-2 py-1.5 bg-slate-50 text-slate-700 font-medium" />
                <span class="text-slate-400">→</span>
                <input type="date" id="top-range-end" value="${win.end}" class="border border-slate-200 rounded-lg px-2 py-1.5 bg-slate-50 text-slate-700 font-medium" />
              </div>
            ` : ''}
          </div>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs sm:text-sm border-collapse">
            <thead>
              <tr class="bg-slate-50 text-slate-500 text-[11px] uppercase border-b border-slate-200">
                <th class="py-3 px-4 font-semibold">#</th>
                <th class="py-3 px-4 font-semibold">Tên Sản phẩm</th>
                <th class="py-3 px-4 font-semibold">Gian hàng</th>
                <th class="py-3 px-4 font-semibold text-right">Số đơn</th>
                <th class="py-3 px-4 font-semibold text-right">SL bán</th>
                <th class="py-3 px-4 font-semibold text-right">Tổng GMV</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              ${ranked.length === 0 ? `<tr><td colspan="6" class="py-10 text-center text-slate-400">Chưa có dữ liệu đơn hàng hợp lệ trong khung thời gian đã chọn.</td></tr>` : ranked.map((p, idx) => {
                const meta = Store.SHOPS[p.shop_id] || Store.SHOPS.shopee_manual;
                return `
                  <tr class="hover:bg-slate-50">
                    <td class="py-3 px-4 font-bold text-slate-400">${idx + 1}</td>
                    <td class="py-3 px-4 font-medium text-slate-900">${p.name}${p.variant ? ` <span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">${p.variant}</span>` : ''}</td>
                    <td class="py-3 px-4"><span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${meta.badgeBg} ${meta.badgeText}">${meta.name}</span></td>
                    <td class="py-3 px-4 text-right">${p.orders}</td>
                    <td class="py-3 px-4 text-right font-semibold">${p.qty}</td>
                    <td class="py-3 px-4 text-right font-bold text-brand-700">${Store.fmtFullVND(p.gmv)}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const presetEl = document.getElementById('top-range-preset');
    if (presetEl) {
      presetEl.addEventListener('change', (e) => {
        Store.state.filters.topSellersRange = e.target.value;
        this.renderTopSellers(container);
      });
    }
    const startEl = document.getElementById('top-range-start');
    const endEl = document.getElementById('top-range-end');
    if (startEl) {
      startEl.addEventListener('change', (e) => {
        Store.state.filters.topSellersStart = e.target.value;
        this.renderTopSellers(container);
      });
    }
    if (endEl) {
      endEl.addEventListener('change', (e) => {
        Store.state.filters.topSellersEnd = e.target.value;
        this.renderTopSellers(container);
      });
    }
  },

  openMasterModal(editIdx) {
    const Store = window.OmniStore;
    const isEdit = editIdx >= 0 && Store.state.data.masterProducts[editIdx];
    const item = isEdit ? Store.state.data.masterProducts[editIdx] : { id: '', code: '', name: '', unit: 'Lọ', stock_initial: 0 };

    window.OmniApp.openModal(`
      <div class="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
        <div class="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <h3 class="text-sm font-bold text-slate-900">${isEdit ? 'Sửa Sản phẩm chính' : 'Thêm Sản phẩm chính mới'}</h3>
          <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500"><i data-lucide="x" class="w-4 h-4"></i></button>
        </div>
        <form id="modal-master-form" class="p-5 space-y-3.5 text-sm">
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Mã SP chính *</label>
            <input type="text" id="mm-code" required value="${item.code || ''}" placeholder="VD: BRONCHOKID-100ML" class="w-full text-xs sm:text-sm border border-slate-200 rounded-lg px-3 py-2 uppercase" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Tên Sản phẩm chính *</label>
            <input type="text" id="mm-name" required value="${item.name || ''}" placeholder="VD: Siro Ho Bronchokid 100ml" class="w-full text-xs sm:text-sm border border-slate-200 rounded-lg px-3 py-2" />
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Đơn vị tính</label>
              <input type="text" id="mm-unit" value="${item.unit || 'Lọ'}" placeholder="Lọ / Hộp / Chai" class="w-full text-xs sm:text-sm border border-slate-200 rounded-lg px-3 py-2" />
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
        unit: document.getElementById('mm-unit').value.trim() || 'Hộp',
        stock_initial: Math.max(0, Math.round(Number(document.getElementById('mm-stock').value) || 0))
      };
      if (isEdit) Store.state.data.masterProducts[editIdx] = rec;
      else Store.state.data.masterProducts.unshift(rec);
      Store.saveData(Store.state.data);
      window.OmniApp.closeModal();
      Store.showToast(isEdit ? 'Đã cập nhật Sản phẩm chính!' : 'Đã thêm Sản phẩm chính mới!');
      window.OmniApp.renderCurrentPage();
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
              <input type="text" id="mp-id" required value="${item.product_id || item.sku_id || ''}" placeholder="VD: 45809231315" class="w-full text-xs sm:text-sm border border-slate-200 rounded-lg px-3 py-2" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Model ID</label>
              <input type="text" id="mp-model" value="${item.model_id || ''}" placeholder="VD: 400615697965" class="w-full text-xs sm:text-sm border border-slate-200 rounded-lg px-3 py-2" />
            </div>
          </div>
          <div>
            <label class="block text-xs font-semibold text-slate-700 mb-1">Tên Sản phẩm *</label>
            <input type="text" id="mp-name" required value="${item.name || ''}" placeholder="Nhập tên sản phẩm..." class="w-full text-xs sm:text-sm border border-slate-200 rounded-lg px-3 py-2" />
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-semibold text-slate-700 mb-1">Phân loại hàng</label>
              <input type="text" id="mp-variant" value="${item.variant || ''}" placeholder="VD: 1 Hộp / Combo3" class="w-full text-xs sm:text-sm border border-slate-200 rounded-lg px-3 py-2" />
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
                ${masters.map(m => `<option value="${m.id}" ${item.master_id === m.id ? 'selected' : ''}>${m.name}</option>`).join('')}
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

    document.getElementById('modal-prod-form').addEventListener('submit', (e) => {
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
      if (isEdit) Store.state.data.skus[editIdx] = rec;
      else Store.state.data.skus.unshift(rec);
      Store.saveData(Store.state.data);
      window.OmniApp.closeModal();
      Store.showToast(isEdit ? 'Đã cập nhật sản phẩm!' : 'Đã thêm sản phẩm mới!');
      window.OmniApp.renderCurrentPage();
    });
  }
};
