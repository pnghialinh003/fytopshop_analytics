/**
 * Khung trang Đơn hàng và các tab con.
 */
export const ordersLayout = {
  render(root) {
    const Store = window.OmniStore;
    const { PAGE_SIZE } = window.OmniConfig;
    const sub = Store.state.subTabs.orders || 'ledger';
    const allOrders = Store.getFilteredOrders();
    const sf = 'all';
    const pendingPrepCount = (Store.state.data.orders || []).filter((o) =>
      (sf === 'all' || o.shop_id === sf) && (o.status === 'Chờ xử lý' || o.status === 'Chờ lấy hàng')
    ).length;

    root.innerHTML = `
      <div class="hidden" id="orders-subtabs">
        <button type="button" data-sub="ledger"></button>
        <button type="button" data-sub="prep"></button>
        <button type="button" data-sub="cancels"></button>
      </div>
      ${sub !== 'prep' ? `<div class="flex flex-wrap items-center justify-between gap-2">
        ${window.OmniApp.renderShopSelectHtml('auto')}
        ${sub === 'ledger' ? `<button type="button" id="btn-export-orders-raw" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-sm transition">
          <i data-lucide="download" class="w-3.5 h-3.5 text-brand-600"></i> Xuất đơn Excel
        </button>` : ''}
      </div>` : ''}
      <div id="orders-sub-body"></div>
    `;

    root.querySelector('#orders-subtabs').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-sub]');
      if (!btn) return;
      Store.state.subTabs.orders = btn.dataset.sub;
      Store.state.pagination.orders = 1;
      window.OmniApp.renderCurrentPage();
    });

    const rawExpBtn = document.getElementById('btn-export-orders-raw');
    if (rawExpBtn) {
      rawExpBtn.addEventListener('click', () => this.openRawOrdersExportModal());
    }

    const body = document.getElementById('orders-sub-body');
    if (sub === 'ledger') {
      this.renderLedger(body, allOrders, PAGE_SIZE);
    } else if (sub === 'prep') {
      this.renderPrepSummary(body);
    } else {
      this.renderCancelSummary(body, allOrders);
    }
  }
};
