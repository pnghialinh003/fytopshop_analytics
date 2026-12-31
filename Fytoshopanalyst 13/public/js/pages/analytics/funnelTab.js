/**
 * Tab Phễu & Lưu lượng.
 */
export const analyticsFunnel = {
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
  }
};
