/**
 * Khung trang Phân tích sản phẩm.
 */
export const productAnalyticsLayout = {
  render(root) {
    const Store = window.OmniStore;
    const sub = Store.state.subTabs.productAnalytics || 'table';
    const win = Store.getActiveTimeWindow();
    const { list } = this.buildMasterStats();
    const activeProducts = list.filter((p) => p.qty > 0 || p.gmv > 0);

    root.innerHTML = `
      <div class="hidden">
        <div>
          <h1 class="text-lg sm:text-xl font-bold text-slate-900">Phân tích Sản phẩm chính</h1>
        </div>
        <div class="inline-flex bg-slate-200/70 p-1 rounded-xl self-start" id="pa-subtabs">
          <button type="button" data-sub="table" class="subtab-btn ${sub === 'table' ? 'active' : 'text-slate-600'} px-3 py-1.5 rounded-lg text-xs transition">Bảng SL &amp; Doanh số</button>
          <button type="button" data-sub="charts" class="subtab-btn ${sub === 'charts' ? 'active' : 'text-slate-600'} px-3 py-1.5 rounded-lg text-xs transition">Biểu đồ &amp; Xu hướng</button>
        </div>
      </div>
      <div class="flex items-center justify-between gap-2">
        ${window.OmniApp.renderShopSelectHtml('auto')}
      </div>

      <div id="pa-sub-body"></div>
    `;

    root.querySelector('#pa-subtabs').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-sub]');
      if (!btn) return;
      Store.state.subTabs.productAnalytics = btn.dataset.sub;
      Store.state.pagination.productAnalytics = 1;
      window.OmniApp.renderCurrentPage();
    });

    const body = document.getElementById('pa-sub-body');
    if (sub === 'table') this.renderTable(body, list, activeProducts);
    else this.renderCharts(body, activeProducts);
  }
};
