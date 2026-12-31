/**
 * Khung trang Phân tích bán hàng và 3 tab con.
 */
export const analyticsLayout = {
  render(root) {
    const Store = window.OmniStore;
    const sub = Store.state.subTabs.analytics || 'funnel';
    const recs = this.getExcelAnalyticsRecords();

    root.innerHTML = `
      <div class="hidden">
        <div>
          <h1 class="text-lg sm:text-xl font-bold text-slate-900">Phân tích Bán hàng</h1>
        </div>
        <div class="inline-flex bg-slate-200/70 p-1 rounded-xl self-start" id="an-subtabs">
          <button type="button" data-sub="funnel" class="subtab-btn ${sub === 'funnel' ? 'active' : 'text-slate-600'} px-3 py-1.5 rounded-lg text-xs transition">Phễu &amp; Lưu lượng</button>
          <button type="button" data-sub="channels" class="subtab-btn ${sub === 'channels' ? 'active' : 'text-slate-600'} px-3 py-1.5 rounded-lg text-xs transition">Nguồn Doanh thu</button>
          <button type="button" data-sub="daily" class="subtab-btn ${sub === 'daily' ? 'active' : 'text-slate-600'} px-3 py-1.5 rounded-lg text-xs transition">Nhật ký Ngày</button>
        </div>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2">
        ${window.OmniApp.renderShopSelectHtml('auto')}
        <label class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-violet-200 bg-violet-50 hover:bg-violet-100 text-violet-700 text-xs font-semibold cursor-pointer transition">
          <i data-lucide="upload" class="w-3.5 h-3.5"></i> Nạp Excel Phân tích
          <input type="file" id="btn-imp-stats-inline" accept=".xlsx,.xls" class="hidden" />
        </label>
      </div>
      <div id="an-sub-body"></div>
    `;

    root.querySelector('#an-subtabs').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-sub]');
      if (!btn) return;
      Store.state.subTabs.analytics = btn.dataset.sub;
      Store.state.pagination.dailyLog = 1;
      window.OmniApp.renderCurrentPage();
    });

    const inpStats = document.getElementById('btn-imp-stats-inline');
    if (inpStats) {
      inpStats.addEventListener('change', (e) => {
        const f = e.target.files[0];
        if (!f) return;
        e.target.value = '';
        const detected = this.detectShopFromFile(f.name, Store.state.filters.shop);
        if (detected) {
          this.runImportFile(f, detected);
        } else {
          this.openImportShopModal(f, 'shopee_api');
        }
      });
    }

    const body = document.getElementById('an-sub-body');
    if (sub === 'funnel') this.renderFunnel(body, recs);
    else if (sub === 'channels') this.renderChannels(body, recs);
    else this.renderDailyLog(body, recs);
  }
};
