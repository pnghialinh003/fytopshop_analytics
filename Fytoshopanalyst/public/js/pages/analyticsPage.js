/**
 * PAGE 3: PHÂN TÍCH BÁN HÀNG (Business Insights — shopee-shop-stats.xlsx)
 * Chia thành 3 tab con gọn gàng:
 *   - Tab 3a: Phễu & Lưu lượng (Impressions -> Clicks -> Sessions -> Orders)
 *   - Tab 3b: Nguồn Doanh thu (Thẻ sản phẩm, Video, Livestream, Affiliate, Ads Shopee)
 *   - Tab 3c: Nhật ký theo Ngày (phân trang 12 dòng/trang)
 */
window.OmniPages = window.OmniPages || {};

window.OmniPages.analytics = {
  render(root) {
    const Store = window.OmniStore;
    const sub = Store.state.subTabs.analytics || 'funnel';
    const recs = Store.getFilteredRecords();

    root.innerHTML = `
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 class="text-lg sm:text-xl font-bold text-slate-900">Phân tích Bán hàng</h1>
          <p class="text-xs text-slate-500">Số liệu từ báo cáo Phân tích bán hàng Shopee · ${recs.length} ngày có dữ liệu</p>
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
        const shopId = Store.state.filters.shop !== 'all' ? Store.state.filters.shop : 'shopee_manual';
        const rd = new FileReader();
        rd.onload = (ev) => {
          try {
            const days = window.OmniImporters.importStatsXlsx(ev.target.result, shopId);
            Store.showToast(`Đã nạp dữ liệu phân tích ${days} ngày cho ${Store.SHOPS[shopId].name}!`);
            window.OmniApp.renderCurrentPage();
          } catch (err) {
            Store.showToast(err.message || 'Lỗi đọc file phân tích.', 'error');
          }
        };
        rd.readAsArrayBuffer(f);
      });
    }

    const body = document.getElementById('an-sub-body');
    if (sub === 'funnel') this.renderFunnel(body, recs);
    else if (sub === 'channels') this.renderChannels(body);
    else this.renderDailyLog(body, recs);
  },

  renderFunnel(container, recs) {
    const Store = window.OmniStore;
    const m = Store.aggregateRecords(recs);
    container.innerHTML = `
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
        <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm"><div class="text-xs text-slate-500">Hiển thị</div><div class="text-xl font-bold text-slate-900 mt-1">${m.impressions.toLocaleString('vi-VN')}</div></div>
        <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm"><div class="text-xs text-slate-500">Lượt nhấp</div><div class="text-xl font-bold text-brand-700 mt-1">${m.clicks.toLocaleString('vi-VN')} <span class="text-xs font-semibold text-slate-500">· ${Store.fmtPct(m.ctr)}</span></div></div>
        <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm"><div class="text-xs text-slate-500">Lượt truy cập</div><div class="text-xl font-bold text-slate-900 mt-1">${m.sessions.toLocaleString('vi-VN')}</div></div>
        <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm"><div class="text-xs text-slate-500">Chuyển đổi</div><div class="text-xl font-bold text-emerald-700 mt-1">${Store.fmtPct(m.cvr)} <span class="text-xs font-semibold text-slate-500">/ ${Store.fmtPct(m.ctor)}</span></div></div>
      </div>
      <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
        <h3 class="text-sm font-bold text-slate-900 mb-3">Biểu đồ Phễu Chuyển đổi Khách hàng</h3>
        <div class="relative h-72"><canvas id="an-chart-funnel"></canvas></div>
      </div>
    `;

    Store.state.charts.anFunnel = new Chart(document.getElementById('an-chart-funnel'), {
      type: 'bar',
      data: {
        labels: ['Lượt nhấp', 'Lượt truy cập', 'Đơn hàng hợp lệ', 'Khách mua lại'],
        datasets: [{ data: [m.clicks, m.sessions, m.orders_completed, m.repeat_buyers], backgroundColor: ['#6366f1', '#3b82f6', '#10b981', '#f59e0b'], borderRadius: 8 }]
      },
      options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true, grid: { color: '#f1f5f9' } }, y: { grid: { display: false } } } }
    });
  },

  renderChannels(container) {
    const Store = window.OmniStore;
    const sf = Store.state.filters.shop;
    const map = Store.state.data.channelSummary || {};
    const keys = sf === 'all' ? Object.keys(map) : (map[sf] ? [sf] : []);
    const sum = keys.reduce((acc, k) => {
      acc.product_card += map[k].product_card || 0;
      acc.video += map[k].video || 0;
      acc.live += map[k].live || 0;
      acc.affiliate += map[k].affiliate || 0;
      acc.ads += map[k].ads || 0;
      return acc;
    }, { product_card: 0, video: 0, live: 0, affiliate: 0, ads: 0 });

    const total = sum.product_card + sum.video + sum.live + sum.affiliate;
    container.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
          <h3 class="text-sm font-bold text-slate-900">Doanh thu theo Nguồn</h3>
          <div class="divide-y divide-slate-100 text-xs sm:text-sm">
            <div class="py-2.5 flex justify-between"><span>Thẻ sản phẩm</span><span class="font-bold text-slate-900">${Store.fmtFullVND(sum.product_card)}</span></div>
            <div class="py-2.5 flex justify-between"><span>Đối tác liên kết</span><span class="font-bold text-violet-700">${Store.fmtFullVND(sum.affiliate)}</span></div>
            <div class="py-2.5 flex justify-between"><span>Video của người bán</span><span class="font-bold text-blue-700">${Store.fmtFullVND(sum.video)}</span></div>
            <div class="py-2.5 flex justify-between"><span>Livestream của người bán</span><span class="font-bold text-slate-700">${Store.fmtFullVND(sum.live)}</span></div>
            <div class="py-2.5 flex justify-between bg-amber-50/70 px-2 rounded-lg"><span class="font-semibold text-amber-900">Doanh thu có gắn Quảng cáo Shopee</span><span class="font-bold text-amber-900">${Store.fmtFullVND(sum.ads)}</span></div>
          </div>
          ${total === 0 ? `<p class="text-xs text-slate-400">Nạp file <strong>shopee-shop-stats.xlsx</strong> ở mục Nhập dữ liệu để xem cơ cấu nguồn.</p>` : ''}
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h3 class="text-sm font-bold text-slate-900 mb-3">Tỷ trọng Nguồn Doanh thu</h3>
          <div class="relative h-64"><canvas id="an-chart-channel"></canvas></div>
        </div>
      </div>
    `;

    Store.state.charts.anChan = new Chart(document.getElementById('an-chart-channel'), {
      type: 'doughnut',
      data: {
        labels: ['Thẻ sản phẩm', 'Affiliate', 'Video Shop', 'Livestream'],
        datasets: [{ data: [sum.product_card, sum.affiliate, sum.video, sum.live], backgroundColor: ['#2563eb', '#8b5cf6', '#0ea5e9', '#f97316'], borderWidth: 2, borderColor: '#ffffff' }]
      },
      options: { responsive: true, maintainAspectRatio: false, cutout: '60%', plugins: { legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 8, font: { size: 11 } } } } }
    });
  },

  renderDailyLog(container, recs) {
    const Store = window.OmniStore;
    const { PAGE_SIZE } = window.OmniConfig;
    const sorted = recs.slice().sort((a, b) => b.date.localeCompare(a.date));
    const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
    const page = Math.min(Store.state.pagination.dailyLog, totalPages);
    Store.state.pagination.dailyLog = page;
    const slice = sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    container.innerHTML = `
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs border-collapse whitespace-nowrap">
            <thead>
              <tr class="bg-slate-50 text-slate-500 text-[11px] uppercase border-b border-slate-200">
                <th class="py-3 px-3 font-semibold">Ngày</th>
                <th class="py-3 px-3 font-semibold">Gian hàng</th>
                <th class="py-3 px-3 font-semibold text-right">Hiển thị</th>
                <th class="py-3 px-3 font-semibold text-right">Click · CTR</th>
                <th class="py-3 px-3 font-semibold text-right">Truy cập</th>
                <th class="py-3 px-3 font-semibold text-right">Đơn · CVR</th>
                <th class="py-3 px-3 font-semibold text-right">GMV</th>
                <th class="py-3 px-3 font-semibold text-right">Phí sàn</th>
                <th class="py-3 px-3 font-semibold text-right">Quyết toán</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              ${slice.length === 0 ? `<tr><td colspan="9" class="py-10 text-center text-slate-400">Chưa có nhật ký ngày nào trong kỳ đã chọn.</td></tr>` : slice.map(r => {
                const m = Store.aggregateRecords([r]);
                const meta = Store.SHOPS[r.shop_id] || Store.SHOPS.shopee_manual;
                return `
                  <tr class="hover:bg-slate-50">
                    <td class="py-2.5 px-3 font-medium text-slate-900">${r.date}</td>
                    <td class="py-2.5 px-3"><span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${meta.badgeBg} ${meta.badgeText}">${meta.name}</span></td>
                    <td class="py-2.5 px-3 text-right">${(r.impressions || 0).toLocaleString('vi-VN')}</td>
                    <td class="py-2.5 px-3 text-right">${(r.clicks || 0).toLocaleString('vi-VN')} <span class="text-slate-400">· ${Store.fmtPct(m.ctr)}</span></td>
                    <td class="py-2.5 px-3 text-right">${(r.sessions || 0).toLocaleString('vi-VN')}</td>
                    <td class="py-2.5 px-3 text-right font-medium">${r.orders_completed} <span class="text-brand-600">· ${Store.fmtPct(m.cvr)}</span></td>
                    <td class="py-2.5 px-3 text-right font-semibold">${Store.fmtVND(r.gmv)}</td>
                    <td class="py-2.5 px-3 text-right text-slate-600">${Store.fmtVND(r.platform_fee)}</td>
                    <td class="py-2.5 px-3 text-right font-semibold text-emerald-700">${Store.fmtVND(m.settlement)}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
        <div class="px-4 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs">
          <span class="text-slate-500">Trang ${page} / ${totalPages} · ${sorted.length} dòng</span>
          <div class="flex gap-1.5">
            <button type="button" id="dl-prev" ${page <= 1 ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40">Trước</button>
            <button type="button" id="dl-next" ${page >= totalPages ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40">Sau</button>
          </div>
        </div>
      </div>
    `;
    document.getElementById('dl-prev').addEventListener('click', () => {
      if (Store.state.pagination.dailyLog > 1) { Store.state.pagination.dailyLog--; this.renderDailyLog(container, recs); }
    });
    document.getElementById('dl-next').addEventListener('click', () => {
      if (Store.state.pagination.dailyLog < totalPages) { Store.state.pagination.dailyLog++; this.renderDailyLog(container, recs); }
    });
  }
};
