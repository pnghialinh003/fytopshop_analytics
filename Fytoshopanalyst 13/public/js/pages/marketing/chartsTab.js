/**
 * Tab Biểu đồ hiệu quả.
 */
export const marketingCharts = {
  renderCharts(container, logs, breakEvenRoas = 2.5) {
    const Store = window.OmniStore;
    const topCamps = [...logs].sort((a, b) => (Number(b.spend) || 0) - (Number(a.spend) || 0)).slice(0, 8);
    const shortName = (s) => (s && s.length > 30 ? `${s.slice(0, 30)}…` : (s || 'Chiến dịch'));

    const withSpend = logs.filter(l => (Number(l.spend) || 0) > 0);
    const bestRoasCamp = [...withSpend].sort((a, b) => (b.revenue / b.spend) - (a.revenue / a.spend))[0];
    const topSpendCamp = topCamps[0];
    const totSpend = logs.reduce((s, l) => s + (Number(l.spend) || 0), 0);
    const totRev = logs.reduce((s, l) => s + (Number(l.revenue) || 0), 0);
    const avgRoas = totSpend > 0 ? totRev / totSpend : 0;
    const deltaRoas = avgRoas - breakEvenRoas;

    container.innerHTML = `
      <div class="grid grid-cols-1 md:grid-cols-3 gap-3.5 mb-4">
        <div class="bg-white rounded-2xl border border-slate-200/80 border-t-2 border-t-emerald-500 p-4 shadow-sm">
          <div class="text-[11px] font-bold text-emerald-700 uppercase tracking-wide">Hiệu quả nhất kỳ</div>
          <div class="text-sm font-bold text-slate-900 mt-1 truncate">${bestRoasCamp ? Store.esc(shortName(bestRoasCamp.campaign)) : '—'}</div>
          <div class="text-xs text-slate-500 mt-0.5 tabular-nums">${bestRoasCamp ? `ROAS <strong>${(bestRoasCamp.revenue / bestRoasCamp.spend).toFixed(2)}x</strong> · ${Store.fmtVND(bestRoasCamp.revenue)}` : 'Chưa có dữ liệu'}</div>
        </div>
        <div class="bg-white rounded-2xl border border-slate-200/80 border-t-2 border-t-rose-500 p-4 shadow-sm">
          <div class="text-[11px] font-bold text-rose-700 uppercase tracking-wide">Chi tiêu lớn nhất</div>
          <div class="text-sm font-bold text-slate-900 mt-1 truncate">${topSpendCamp ? Store.esc(shortName(topSpendCamp.campaign)) : '—'}</div>
          <div class="text-xs text-slate-500 mt-0.5 tabular-nums">${topSpendCamp ? `Chi phí <strong>${Store.fmtVND(topSpendCamp.spend)}</strong> · ROAS ${(topSpendCamp.spend > 0 ? topSpendCamp.revenue / topSpendCamp.spend : 0).toFixed(2)}x` : 'Chưa có dữ liệu'}</div>
        </div>
        <div class="bg-white rounded-2xl border border-slate-200/80 border-t-2 border-t-brand-500 p-4 shadow-sm">
          <div class="text-[11px] font-bold text-brand-700 uppercase tracking-wide">Biên an toàn ROAS</div>
          <div class="text-sm font-bold ${deltaRoas >= 0 ? 'text-emerald-700' : 'text-rose-600'} mt-1 tabular-nums">${avgRoas > 0 ? `${deltaRoas >= 0 ? '+' : ''}${deltaRoas.toFixed(2)}x so với hòa vốn` : '—'}</div>
          <div class="text-xs text-slate-500 mt-0.5 tabular-nums">Thực tế ${avgRoas.toFixed(2)}x · Ngưỡng hòa vốn ${breakEvenRoas}x</div>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div class="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <h3 class="text-sm font-bold text-slate-900 mb-3">Chi phí &amp; Doanh số theo Chiến dịch</h3>
          <div class="relative h-80"><canvas id="mkt-chart-camp"></canvas></div>
        </div>
        <div class="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <h3 class="text-sm font-bold text-slate-900 mb-3">ROAS theo Chiến dịch</h3>
          <div class="relative h-80"><canvas id="mkt-chart-roas"></canvas></div>
        </div>
      </div>
    `;

    Store.state.charts.mktCamp = new Chart(document.getElementById('mkt-chart-camp'), {
      type: 'bar',
      data: {
        labels: topCamps.map(c => shortName(c.campaign)),
        datasets: [
          { label: 'Chi phí', data: topCamps.map(c => Math.round((c.spend || 0) / 1000)), backgroundColor: '#e11d48', borderRadius: 5 },
          { label: 'Doanh số', data: topCamps.map(c => Math.round((c.revenue || 0) / 1000)), backgroundColor: '#059669', borderRadius: 5 }
        ]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'top', labels: { usePointStyle: true, boxWidth: 8, font: { size: 11 } } } },
        scales: { x: { beginAtZero: true, grid: { color: '#f1f5f9' }, ticks: { callback: v => `${v}k` } }, y: { grid: { display: false }, ticks: { font: { size: 11 } } } }
      }
    });

    Store.state.charts.mktRoas = new Chart(document.getElementById('mkt-chart-roas'), {
      type: 'bar',
      data: {
        labels: topCamps.map(c => shortName(c.campaign)),
        datasets: [{
          label: 'ROAS',
          data: topCamps.map(c => c.spend > 0 ? +(c.revenue / c.spend).toFixed(2) : 0),
          backgroundColor: '#1d4ed8',
          borderRadius: 5
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { x: { beginAtZero: true, grid: { color: '#f1f5f9' }, ticks: { callback: v => `${v}x` } }, y: { grid: { display: false }, ticks: { font: { size: 11 } } } }
      }
    });
  }
};
