/**
 * Khung trang Sản phẩm & Tồn kho.
 */
export const productsLayout = {
  render(root) {
    const Store = window.OmniStore;
    const sub = Store.state.subTabs.products || 'master';

    root.innerHTML = `
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 class="text-lg sm:text-xl font-bold text-slate-900">Quản lý Sản phẩm &amp; Tồn kho</h1>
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
  }
};
