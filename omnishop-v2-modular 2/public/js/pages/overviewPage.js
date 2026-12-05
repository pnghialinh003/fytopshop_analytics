/**
 * PAGE 1: TỔNG QUAN (Overview)
 * Hiển thị cô đọng 6 chỉ số cốt lõi, 4 biểu đồ trực quan và bảng so sánh 3 gian hàng.
 */
window.OmniPages = window.OmniPages || {};

window.OmniPages.overview = {
  render(root) {
    const Store = window.OmniStore;
    const recs = Store.getFilteredRecords();
    const m = Store.aggregateRecords(recs);
    const win = Store.getActiveTimeWindow();

    const cards = [
      { label: 'Tổng GMV', val: Store.fmtVND(m.gmv), sub: 'Tổng số tiền Người mua thanh toán', icon: 'wallet', cls: 'text-brand-600 bg-brand-50' },
      { label: 'Tiền Quyết toán', val: Store.fmtVND(m.settlement), sub: `Tổng phí sàn: ${Store.fmtVND(m.platform_fee)}`, icon: 'landmark', cls: 'text-emerald-600 bg-emerald-50' },
      { label: 'Đơn hợp lệ & AOV', val: m.orders_completed.toLocaleString('vi-VN'), sub: `AOV: ${Store.fmtVND(m.aov)} | UPT: ${m.upt.toFixed(2)} SP`, icon: 'shopping-bag', cls: 'text-indigo-600 bg-indigo-50' },
      { label: 'Lưu lượng & Chuyển đổi', val: Store.fmtPct(m.cvr), sub: `${m.clicks.toLocaleString('vi-VN')} click | CTR ${Store.fmtPct(m.ctr)}`, icon: 'mouse-pointer-click', cls: 'text-violet-600 bg-violet-50' },
      { label: 'Tỷ lệ Hủy & Hoàn hàng', val: Store.fmtPct(m.cancelRate), sub: `${m.orders_cancelled_returned} đơn hủy/hoàn | SLA ${Store.fmtPct(m.slaRate)}`, icon: 'rotate-ccw', cls: 'text-rose-600 bg-rose-50' },
      { label: 'Khách mua lại', val: Store.fmtPct(m.repeatRate), sub: `${m.repeat_buyers.toLocaleString('vi-VN')} lượt mua lại`, icon: 'users', cls: 'text-amber-600 bg-amber-50' }
    ];

    const shopIds = ['shopee_api', 'shopee_manual', 'tiktok_api'];
    const shopAggs = shopIds.map(id => {
      const sr = Store.getFilteredRecords(id);
      return { id, meta: Store.SHOPS[id], empty: sr.length === 0, sm: Store.aggregateRecords(sr) };
    });

    const shopRows = shopAggs.map(({ meta, empty, sm }) => `
      <tr class="hover:bg-slate-50">
        <td class="py-3 px-4 font-semibold text-slate-900 flex items-center gap-2"><span class="w-2.5 h-2.5 rounded-full ${meta.dotColor}"></span>${meta.name}</td>
        <td class="py-3 px-4 text-right font-semibold text-slate-900">${empty ? '—' : Store.fmtVND(sm.gmv)}</td>
        <td class="py-3 px-4 text-right text-emerald-700 font-semibold">${empty ? '—' : Store.fmtVND(sm.settlement)}</td>
        <td class="py-3 px-4 text-right text-slate-700">${empty ? '—' : `${sm.orders_completed} đơn`}</td>
        <td class="py-3 px-4 text-right text-slate-700">${empty ? '—' : Store.fmtPct(sm.cvr)}</td>
        <td class="py-3 px-4 text-right ${sm.cancelRate > 15 ? 'text-rose-600 font-semibold' : 'text-slate-700'}">${empty ? '—' : Store.fmtPct(sm.cancelRate)}</td>
      </tr>
    `).join('');

    root.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 class="text-lg sm:text-xl font-bold text-slate-900">Tổng quan Gian hàng</h1>
          <p class="text-xs text-slate-500">Kỳ báo cáo: <strong>${win.label}</strong></p>
        </div>
        ${window.OmniApp.renderShopSelectHtml()}
      </div>

      <!-- 6 Core KPI Cards -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        ${cards.map(c => `
          <div class="kpi-card bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
            <div class="flex items-start justify-between gap-2">
              <span class="text-xs font-medium text-slate-500">${c.label}</span>
              <div class="p-1.5 rounded-lg ${c.cls}"><i data-lucide="${c.icon}" class="w-4 h-4"></i></div>
            </div>
            <div class="mt-2 text-2xl font-bold text-slate-900">${c.val}</div>
            <p class="mt-1.5 text-xs text-slate-500 truncate">${c.sub}</p>
          </div>
        `).join('')}
      </div>

      <!-- Row 1 Charts: GMV Trend & Fee Structure -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div class="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h2 class="text-sm font-bold text-slate-900">Xu hướng GMV &amp; Tiền Quyết toán theo ngày</h2>
          <p class="text-xs text-slate-500 mb-3">Đơn vị: triệu VNĐ</p>
          <div class="relative h-72"><canvas id="ov-chart-trend"></canvas></div>
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h2 class="text-sm font-bold text-slate-900">Cơ cấu Phí sàn &amp; Tiền Quyết toán</h2>
          <p class="text-xs text-slate-500 mb-3">Phân bổ từ GMV hợp lệ</p>
          <div class="relative h-72"><canvas id="ov-chart-fees"></canvas></div>
        </div>
      </div>

      <!-- Row 2 Charts: 3-Shop Comparison & Daily Orders vs Cancellations -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h2 class="text-sm font-bold text-slate-900">So sánh GMV &amp; Tiền Quyết toán 3 Gian hàng</h2>
          <p class="text-xs text-slate-500 mb-3">Đơn vị: triệu VNĐ</p>
          <div class="relative h-64"><canvas id="ov-chart-shops"></canvas></div>
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h2 class="text-sm font-bold text-slate-900">Đơn hợp lệ &amp; Đơn hủy/hoàn theo ngày</h2>
          <p class="text-xs text-slate-500 mb-3">Theo dõi biến động lượng đơn và ngày phát sinh hủy cao</p>
          <div class="relative h-64"><canvas id="ov-chart-orders"></canvas></div>
        </div>
      </div>

      <!-- 3-Shop Comparison Matrix -->
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="px-5 py-4 border-b border-slate-200">
          <h2 class="text-sm font-bold text-slate-900">So sánh nhanh 3 Gian hàng</h2>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs sm:text-sm border-collapse">
            <thead>
              <tr class="bg-slate-50 text-slate-500 text-[11px] uppercase border-b border-slate-200">
                <th class="py-3 px-4 font-semibold">Gian hàng</th>
                <th class="py-3 px-4 font-semibold text-right">Tổng GMV</th>
                <th class="py-3 px-4 font-semibold text-right">Tiền Quyết toán</th>
                <th class="py-3 px-4 font-semibold text-right">Đơn hợp lệ</th>
                <th class="py-3 px-4 font-semibold text-right">CVR</th>
                <th class="py-3 px-4 font-semibold text-right">Tỷ lệ Hủy/Hoàn</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">${shopRows}</tbody>
          </table>
        </div>
      </div>
    `;

    // Group daily data
    const byDate = {};
    recs.forEach(r => { (byDate[r.date] = byDate[r.date] || []).push(r); });
    const dates = Object.keys(byDate).sort();
    const labels = dates.map(d => d.slice(5).split('-').reverse().join('/'));
    const dayAggs = dates.map(d => Store.aggregateRecords(byDate[d]));

    const gmvData = dayAggs.map(a => +(a.gmv / 1e6).toFixed(2));
    const settleData = dayAggs.map(a => +(a.settlement / 1e6).toFixed(2));
    const okOrdersData = dayAggs.map(a => a.orders_completed);
    const cancelOrdersData = dayAggs.map(a => a.orders_cancelled_returned);

    // Chart 1: Trend
    Store.state.charts.ovTrend = new Chart(document.getElementById('ov-chart-trend'), {
      type: 'bar',
      data: {
        labels,
        datasets: [
          { label: 'GMV', data: gmvData, backgroundColor: 'rgba(37, 99, 235, 0.22)', borderColor: '#2563eb', borderWidth: 1.5, borderRadius: 5, order: 2 },
          { label: 'Tiền Quyết toán', data: settleData, type: 'line', borderColor: '#10b981', backgroundColor: '#10b981', borderWidth: 2.5, tension: 0.3, pointRadius: 2.5, order: 1 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'top', labels: { usePointStyle: true, boxWidth: 8, font: { size: 11 } } } },
        scales: { y: { beginAtZero: true, grid: { color: '#f1f5f9' }, ticks: { callback: v => `${v}tr` } }, x: { grid: { display: false } } }
      }
    });

    // Chart 2: Fee Doughnut
    Store.state.charts.ovFees = new Chart(document.getElementById('ov-chart-fees'), {
      type: 'doughnut',
      data: {
        labels: ['Tiền Quyết toán', 'Phí cố định', 'Phí dịch vụ', 'Phí thanh toán'],
        datasets: [{
          data: [Math.max(0, m.settlement), Math.max(0, m.fixed_fee), Math.max(0, m.service_fee), Math.max(0, m.pay_fee)],
          backgroundColor: ['#10b981', '#f97316', '#f59e0b', '#3b82f6'],
          borderWidth: 2,
          borderColor: '#ffffff'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '62%',
        plugins: {
          legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 8, font: { size: 11 } } },
          tooltip: { callbacks: { label: ctx => ` ${ctx.label}: ${Store.fmtVND(ctx.raw)}` } }
        }
      }
    });

    // Chart 3: 3-Shop Comparison Bar
    Store.state.charts.ovShops = new Chart(document.getElementById('ov-chart-shops'), {
      type: 'bar',
      data: {
        labels: shopAggs.map(s => s.meta.name),
        datasets: [
          { label: 'GMV', data: shopAggs.map(s => +(s.sm.gmv / 1e6).toFixed(2)), backgroundColor: '#2563eb', borderRadius: 6 },
          { label: 'Tiền Quyết toán', data: shopAggs.map(s => +(s.sm.settlement / 1e6).toFixed(2)), backgroundColor: '#10b981', borderRadius: 6 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'top', labels: { usePointStyle: true, boxWidth: 8, font: { size: 11 } } } },
        scales: { y: { beginAtZero: true, grid: { color: '#f1f5f9' }, ticks: { callback: v => `${v}tr` } }, x: { grid: { display: false } } }
      }
    });

    // Chart 4: Daily Valid vs Cancelled Orders
    Store.state.charts.ovOrders = new Chart(document.getElementById('ov-chart-orders'), {
      type: 'bar',
      data: {
        labels,
        datasets: [
          { label: 'Đơn hợp lệ', data: okOrdersData, backgroundColor: '#6366f1', borderRadius: 4 },
          { label: 'Đơn hủy/hoàn', data: cancelOrdersData, backgroundColor: '#f43f5e', borderRadius: 4 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'top', labels: { usePointStyle: true, boxWidth: 8, font: { size: 11 } } } },
        scales: {
          x: { stacked: true, grid: { display: false } },
          y: { stacked: true, beginAtZero: true, grid: { color: '#f1f5f9' } }
        }
      }
    });
  }
};
