/**
 * PAGE 1: TỔNG QUAN (Overview)
 * Chỉ hiển thị các chỉ số và biểu đồ chung mà cả Shopee lẫn TikTok Shop đều có đầy đủ dữ liệu:
 *   GMV, Đơn hợp lệ, Hủy/Hoàn, AOV, UPT, Hiển thị, Click, CTR, Khách truy cập, CVR, Chi phí Ads & CIR.
 */
window.OmniPages = window.OmniPages || {};

window.OmniPages.overview = {
  getPrevWindow(win) {
    if (!win || !win.start || !win.end || win.key === 'all') return null;
    const startDt = new Date(`${win.start}T00:00:00`);
    const endDt = new Date(`${win.end}T00:00:00`);
    if (isNaN(startDt.getTime()) || isNaN(endDt.getTime())) return null;
    const spanDays = Math.max(1, Math.round((endDt - startDt) / 86400000) + 1);
    const prevEnd = new Date(startDt.getTime() - 86400000);
    const prevStart = new Date(prevEnd.getTime() - (spanDays - 1) * 86400000);
    const pad = (n) => String(n).padStart(2, '0');
    const toYmd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const fmtShort = (d) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
    return {
      start: toYmd(prevStart),
      end: toYmd(prevEnd),
      spanDays,
      shortLabel: spanDays === 1 ? fmtShort(prevStart) : `${fmtShort(prevStart)} – ${fmtShort(prevEnd)}`
    };
  },

  renderDeltaPill(curVal, prevVal, opts = {}) {
    const { isRate = false, higherIsBetter = true, neutral = false, prevText = '', prevRange = '' } = opts;
    const tip = prevRange ? `Kỳ trước (${prevRange}): ${prevText}` : `Kỳ trước: ${prevText}`;
    if (!prevRange || (prevVal === 0 && !isRate)) {
      if (curVal > 0 && prevVal === 0 && !isRate) {
        return `<span title="${tip}" class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[11px] font-semibold whitespace-nowrap">Mới</span>`;
      }
      return `<span title="${tip}" class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-400 text-[11px] font-semibold whitespace-nowrap">—</span>`;
    }
    let diff = 0;
    let label = '';
    if (isRate) {
      diff = (Number(curVal) || 0) - (Number(prevVal) || 0);
      if (Math.abs(diff) < 0.05) {
        return `<span title="${tip}" class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[11px] font-semibold tabular-nums whitespace-nowrap">0.0%</span>`;
      }
      const arrow = diff > 0 ? '▲' : '▼';
      label = `${arrow} ${diff > 0 ? '+' : ''}${diff.toFixed(1)}%`;
    } else {
      diff = ((curVal - prevVal) / Math.abs(prevVal)) * 100;
      if (!isFinite(diff) || Math.abs(diff) < 0.05) {
        return `<span title="${tip}" class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 text-[11px] font-semibold tabular-nums whitespace-nowrap">0.0%</span>`;
      }
      const arrow = diff > 0 ? '▲' : '▼';
      const capped = Math.abs(diff) > 999 ? (diff > 0 ? '>999%' : '<-999%') : `${diff > 0 ? '+' : ''}${diff.toFixed(1)}%`;
      label = `${arrow} ${capped}`;
    }
    let colorCls = 'bg-slate-100 text-slate-700';
    if (!neutral) {
      const isGood = higherIsBetter ? diff > 0 : diff < 0;
      colorCls = isGood ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700';
    }
    return `<span title="${tip}" class="px-2 py-0.5 rounded-full ${colorCls} text-[11px] font-semibold tabular-nums whitespace-nowrap">${label}</span>`;
  },

  getAdsSummary(shopOverride, winOverride) {
    const Store = window.OmniStore;
    const shop = shopOverride !== undefined ? shopOverride : Store.state.filters.shop;
    const win = winOverride || Store.getActiveTimeWindow();
    const rawLogs = Store.state.data.marketingLogs || [];
    const apiBest = new Map();
    const others = [];
    for (const l of rawLogs) {
      if (!l) continue;
      const inTime = l.date ? (l.date >= win.start && l.date <= win.end) : (win.key === 'all');
      const inShop = shop === 'all' || l.shop_id === shop;
      if (!inTime || !inShop) continue;
      const isApiDaily = String(l.id || '').startsWith('ads_api_') || String(l.campaign || '') === 'Tổng Shopee Ads theo ngày (API)';
      if (isApiDaily && l.shop_id && l.date) {
        const k = `${l.shop_id}_${l.date}`;
        const prev = apiBest.get(k);
        const curScore = (Number(l.spend) || 0) + (Number(l.revenue) || 0) * 0.001;
        const prevScore = prev ? ((Number(prev.spend) || 0) + (Number(prev.revenue) || 0) * 0.001) : -1;
        if (!prev || curScore > prevScore) apiBest.set(k, l);
      } else {
        others.push(l);
      }
    }
    const logs = [...apiBest.values(), ...others];
    const spend = logs.reduce((s, l) => s + (Number(l.spend) || 0), 0);
    const revenue = logs.reduce((s, l) => s + (Number(l.revenue) || 0), 0);
    return { spend, revenue, roas: spend > 0 ? revenue / spend : 0 };
  },

  render(root) {
    const Store = window.OmniStore;
    const recs = Store.getFilteredRecords();
    const m = Store.aggregateRecords(recs);
    const ads = this.getAdsSummary();
    const cir = m.gmv > 0 ? (ads.spend / m.gmv) * 100 : 0;
    const win = Store.getActiveTimeWindow();
    const prevWin = this.getPrevWindow(win);
    const prevRecs = prevWin && Store.getRecordsForRange ? Store.getRecordsForRange(prevWin.start, prevWin.end) : [];
    const pm = Store.aggregateRecords(prevRecs);
    const prevAds = prevWin ? this.getAdsSummary(undefined, prevWin) : { spend: 0, revenue: 0, roas: 0 };
    const pRange = prevWin ? prevWin.shortLabel : '';

    const cards = [
      {
        label: 'Tổng GMV',
        val: Store.fmtVND(m.gmv),
        delta: this.renderDeltaPill(m.gmv, pm.gmv, { higherIsBetter: true, prevText: Store.fmtVND(pm.gmv), prevRange: pRange }),
        sub: `AOV: ${Store.fmtVND(m.aov)} · ${m.units_sold.toLocaleString('vi-VN')} SP bán`,
        icon: 'wallet', cls: 'text-brand-600 bg-brand-50'
      },
      {
        label: 'Đơn hàng hợp lệ',
        val: m.orders_completed.toLocaleString('vi-VN'),
        delta: this.renderDeltaPill(m.orders_completed, pm.orders_completed, { higherIsBetter: true, prevText: `${pm.orders_completed.toLocaleString('vi-VN')} đơn`, prevRange: pRange }),
        sub: `UPT: ${m.upt.toFixed(2)} SP/đơn · Tổng ${m.totalOrders} đơn`,
        icon: 'shopping-bag', cls: 'text-indigo-600 bg-indigo-50'
      },
      {
        label: 'Tỷ lệ Hủy & Hoàn',
        val: Store.fmtPct(m.cancelRate),
        delta: this.renderDeltaPill(m.cancelRate, pm.cancelRate, { isRate: true, higherIsBetter: false, prevText: Store.fmtPct(pm.cancelRate), prevRange: pRange }),
        sub: `${m.orders_cancelled_returned.toLocaleString('vi-VN')} đơn hủy/hoàn trong kỳ`,
        icon: 'rotate-ccw', cls: 'text-rose-600 bg-rose-50'
      },
      {
        label: 'Hiển thị & Lượt click',
        val: m.impressions.toLocaleString('vi-VN'),
        delta: this.renderDeltaPill(m.impressions, pm.impressions, { higherIsBetter: true, prevText: pm.impressions.toLocaleString('vi-VN'), prevRange: pRange }),
        sub: `${m.clicks.toLocaleString('vi-VN')} click · CTR ${Store.fmtPct(m.ctr)}`,
        icon: 'eye', cls: 'text-violet-600 bg-violet-50'
      },
      {
        label: 'Truy cập & Chuyển đổi',
        val: Store.fmtPct(m.cvr),
        delta: this.renderDeltaPill(m.cvr, pm.cvr, { isRate: true, higherIsBetter: true, prevText: Store.fmtPct(pm.cvr), prevRange: pRange }),
        sub: `${m.sessions.toLocaleString('vi-VN')} lượt truy cập`,
        icon: 'mouse-pointer-click', cls: 'text-emerald-600 bg-emerald-50'
      },
      {
        label: 'Chi phí Quảng cáo',
        val: Store.fmtVND(ads.spend),
        delta: this.renderDeltaPill(ads.spend, prevAds.spend, { neutral: true, prevText: Store.fmtVND(prevAds.spend), prevRange: pRange }),
        sub: `CIR ${cir.toFixed(1)}% · ROAS ${ads.roas.toFixed(2)}x`,
        icon: 'megaphone', cls: 'text-amber-600 bg-amber-50'
      }
    ];

    const shopIds = ['shopee_api', 'shopee_manual', 'tiktok_api'];
    const shopAggs = shopIds.map(id => {
      const sr = Store.getFilteredRecords(id);
      const sm = Store.aggregateRecords(sr);
      const sa = this.getAdsSummary(id);
      return { id, meta: Store.SHOPS[id], empty: sr.length === 0 && sa.spend === 0, sm, sa };
    });

    const shopRows = shopAggs.map(({ meta, empty, sm, sa }) => `
      <tr class="hover:bg-slate-50">
        <td class="py-3 px-4 font-semibold text-slate-900 flex items-center gap-2"><span class="w-2.5 h-2.5 rounded-full ${meta.dotColor}"></span>${meta.name}</td>
        <td class="py-3 px-4 text-right font-semibold text-slate-900">${empty ? '—' : Store.fmtVND(sm.gmv)}</td>
        <td class="py-3 px-4 text-right text-slate-700">${empty ? '—' : `${sm.orders_completed} đơn`}</td>
        <td class="py-3 px-4 text-right text-slate-700">${empty ? '—' : Store.fmtVND(sm.aov)}</td>
        <td class="py-3 px-4 text-right text-slate-600">${empty ? '—' : `${sm.clicks.toLocaleString('vi-VN')} · ${Store.fmtPct(sm.ctr)}`}</td>
        <td class="py-3 px-4 text-right text-emerald-700 font-semibold">${empty ? '—' : Store.fmtPct(sm.cvr)}</td>
        <td class="py-3 px-4 text-right ${sm.cancelRate > 15 ? 'text-rose-600 font-semibold' : 'text-slate-700'}">${empty ? '—' : Store.fmtPct(sm.cancelRate)}</td>
        <td class="py-3 px-4 text-right text-rose-600 font-semibold">${sa.spend > 0 ? Store.fmtVND(sa.spend) : '—'}</td>
      </tr>
    `).join('');

    root.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 class="text-lg sm:text-xl font-bold text-slate-900">Tổng quan Gian hàng</h1>
          <p class="text-xs text-slate-500">Kỳ báo cáo: <strong>${win.label}</strong>${prevWin ? ` · So với kỳ trước: <strong>${prevWin.shortLabel}</strong>` : ''}</p>
        </div>
        ${window.OmniApp.renderShopSelectHtml()}
      </div>

      <!-- 6 Shared KPI Cards -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        ${cards.map(c => `
          <div class="kpi-card bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
            <div class="flex items-start justify-between gap-2">
              <span class="text-xs font-medium text-slate-500">${c.label}</span>
              <div class="p-1.5 rounded-lg ${c.cls}"><i data-lucide="${c.icon}" class="w-4 h-4"></i></div>
            </div>
            <div class="mt-2 flex items-baseline justify-between gap-2">
              <div class="text-2xl font-bold text-slate-900 tabular-nums">${c.val}</div>
              ${c.delta || ''}
            </div>
            <p class="mt-1.5 text-xs text-slate-500 truncate">${c.sub}</p>
          </div>
        `).join('')}
      </div>

      <!-- Row 1 Charts: GMV & Orders Trend + 3-Shop GMV Share -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div class="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h2 class="text-sm font-bold text-slate-900">Xu hướng GMV &amp; Số đơn hợp lệ theo ngày</h2>
          <p class="text-xs text-slate-500 mb-3">GMV tính bằng triệu VNĐ · Đơn hàng theo trục bên phải</p>
          <div class="relative h-72"><canvas id="ov-chart-trend"></canvas></div>
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h2 class="text-sm font-bold text-slate-900">Tỷ trọng GMV 3 Gian hàng</h2>
          <p class="text-xs text-slate-500 mb-3">Đóng góp doanh số giữa các sàn</p>
          <div class="relative h-72"><canvas id="ov-chart-share"></canvas></div>
        </div>
      </div>

      <!-- Row 2 Charts: GMV vs Ads Spend by Shop + Daily Valid vs Cancelled Orders -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h2 class="text-sm font-bold text-slate-900">So sánh GMV &amp; Chi phí Quảng cáo 3 Gian hàng</h2>
          <p class="text-xs text-slate-500 mb-3">Đơn vị: triệu VNĐ</p>
          <div class="relative h-64"><canvas id="ov-chart-shops"></canvas></div>
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h2 class="text-sm font-bold text-slate-900">Đơn hợp lệ &amp; Đơn hủy/hoàn theo ngày</h2>
          <p class="text-xs text-slate-500 mb-3">Theo dõi biến động đơn và ngày phát sinh hủy cao</p>
          <div class="relative h-64"><canvas id="ov-chart-orders"></canvas></div>
        </div>
      </div>

      <!-- 3-Shop Shared Comparison Table -->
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
                <th class="py-3 px-4 font-semibold text-right">Đơn hợp lệ</th>
                <th class="py-3 px-4 font-semibold text-right">AOV</th>
                <th class="py-3 px-4 font-semibold text-right">Click · CTR</th>
                <th class="py-3 px-4 font-semibold text-right">CVR</th>
                <th class="py-3 px-4 font-semibold text-right">Hủy/Hoàn</th>
                <th class="py-3 px-4 font-semibold text-right">Chi phí Ads</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">${shopRows}</tbody>
          </table>
        </div>
      </div>
    `;

    // Daily grouped series
    const byDate = {};
    recs.forEach(r => { (byDate[r.date] = byDate[r.date] || []).push(r); });
    const dates = Object.keys(byDate).sort();
    const labels = dates.map(d => d.slice(5).split('-').reverse().join('/'));
    const dayAggs = dates.map(d => Store.aggregateRecords(byDate[d]));

    const gmvData = dayAggs.map(a => +(a.gmv / 1e6).toFixed(2));
    const okOrdersData = dayAggs.map(a => a.orders_completed);
    const cancelOrdersData = dayAggs.map(a => a.orders_cancelled_returned);

    // Chart 1: GMV (bar, left axis) + Valid Orders (line, right axis)
    Store.state.charts.ovTrend = new Chart(document.getElementById('ov-chart-trend'), {
      type: 'bar',
      data: {
        labels,
        datasets: [
          { label: 'GMV', data: gmvData, yAxisID: 'y', backgroundColor: 'rgba(37, 99, 235, 0.22)', borderColor: '#2563eb', borderWidth: 1.5, borderRadius: 5, order: 2 },
          { label: 'Đơn hợp lệ', data: okOrdersData, type: 'line', yAxisID: 'y1', borderColor: '#f97316', backgroundColor: '#f97316', borderWidth: 2.5, tension: 0.3, pointRadius: 3, order: 1 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'top', labels: { usePointStyle: true, boxWidth: 8, font: { size: 11 } } } },
        scales: {
          y: { type: 'linear', position: 'left', beginAtZero: true, grid: { color: '#f1f5f9' }, ticks: { callback: v => `${v}tr` } },
          y1: { type: 'linear', position: 'right', beginAtZero: true, grid: { drawOnChartArea: false }, ticks: { precision: 0 } },
          x: { grid: { display: false } }
        }
      }
    });

    // Chart 2: 3-Shop GMV Share Doughnut
    Store.state.charts.ovShare = new Chart(document.getElementById('ov-chart-share'), {
      type: 'doughnut',
      data: {
        labels: shopAggs.map(s => s.meta.name),
        datasets: [{
          data: shopAggs.map(s => Math.max(0, s.sm.gmv)),
          backgroundColor: ['#f97316', '#f59e0b', '#0f172a'],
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

    // Chart 3: GMV vs Ads Spend across 3 Shops
    Store.state.charts.ovShops = new Chart(document.getElementById('ov-chart-shops'), {
      type: 'bar',
      data: {
        labels: shopAggs.map(s => s.meta.name),
        datasets: [
          { label: 'GMV', data: shopAggs.map(s => +(s.sm.gmv / 1e6).toFixed(2)), backgroundColor: '#2563eb', borderRadius: 6 },
          { label: 'Chi phí Quảng cáo', data: shopAggs.map(s => +(s.sa.spend / 1e6).toFixed(2)), backgroundColor: '#f43f5e', borderRadius: 6 }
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
