/**
 * Tab Biểu đồ & Xu hướng.
 */
export const productAnalyticsCharts = {
  destroyLocalCharts(keys) {
    const Store = window.OmniStore;
    if (!Store || !Store.state || !Store.state.charts) return;
    keys.forEach((k) => {
      if (Store.state.charts[k]) {
        try { Store.state.charts[k].destroy(); } catch (_e) {}
        delete Store.state.charts[k];
      }
    });
  },

  renderProductGmvOrdersChart(canvasId, chartKey, activeProducts) {
    const Store = window.OmniStore;
    this.destroyLocalCharts([chartKey]);
    const el = document.getElementById(canvasId);
    if (!el || !activeProducts.length) return;

    const top = [...activeProducts].sort((a, b) => b.gmv - a.gmv || b.orders - a.orders).slice(0, 10);

    Store.state.charts[chartKey] = new Chart(el, {
      type: 'bar',
      data: {
        labels: top.map((p) => this.shortProductLabel(p.name)),
        datasets: [
          {
            label: 'Doanh số GMV (tr)',
            data: top.map((p) => +(p.gmv / 1e6).toFixed(2)),
            backgroundColor: '#10b981',
            borderRadius: 6,
            yAxisID: 'yGmv'
          },
          {
            label: 'Số đơn hợp lệ',
            data: top.map((p) => p.orders),
            backgroundColor: '#2563eb',
            borderRadius: 6,
            yAxisID: 'yOrders'
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { position: 'top', labels: { boxWidth: 12, font: { size: 11 } } },
          tooltip: {
            callbacks: {
              title: (items) => {
                const p = top[items[0]?.dataIndex];
                return p ? `${p.name} (${p.code})` : '';
              },
              afterBody: (items) => {
                const idx = items[0]?.dataIndex;
                const p = top[idx];
                return p ? `Sản lượng quy đổi: ${p.qty.toLocaleString('vi-VN')} ${p.unit} (${p.gmvShare.toFixed(1)}% GMV)` : '';
              }
            }
          }
        },
        scales: {
          x: { grid: { display: false }, ticks: { font: { size: 11 }, maxRotation: 0, minRotation: 0, autoSkip: false } },
          yGmv: {
            type: 'linear',
            position: 'left',
            beginAtZero: true,
            grid: { color: '#f1f5f9' },
            ticks: { callback: (v) => `${v}tr`, font: { size: 11 } }
          },
          yOrders: {
            type: 'linear',
            position: 'right',
            beginAtZero: true,
            grid: { drawOnChartArea: false },
            ticks: { precision: 0, callback: (v) => `${v} đơn`, font: { size: 11 } }
          }
        }
      }
    });
  },

  renderCharts(container, activeProducts) {
    const Store = window.OmniStore;
    const win = Store.getActiveTimeWindow();
    const masters = Store.state.data.masterProducts || [];
    const availMonths = this.getAvailableMonths();
    const defaultYm = String(win.end || win.start || '').slice(0, 7);
    const selectedYm = Store.state.filters.paWeeklyMonth && availMonths.includes(Store.state.filters.paWeeklyMonth)
      ? Store.state.filters.paWeeklyMonth
      : (availMonths.includes(defaultYm) ? defaultYm : (availMonths[0] || defaultYm));
    Store.state.filters.paWeeklyMonth = selectedYm;

    const monthlyMasterId = Store.state.filters.paMonthlyMasterId || 'all';
    const monthlyData = this.buildMonthlyTrend(monthlyMasterId);
    const weeklyData = this.buildWeeklyInMonth(selectedYm);

    const fmtYmLabel = (ym) => {
      const [y, m] = String(ym || '').split('-');
      return m && y ? `Tháng ${Number(m)}/${y}` : ym;
    };

    container.innerHTML = `
      <div class="space-y-5">
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <div class="flex flex-wrap items-start justify-between gap-2 mb-3">
              <div>
                <h3 class="text-sm font-bold text-slate-900">1. Tổng sản lượng bán qua từng tháng</h3>
              </div>
              <select id="pa-monthly-master" class="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 font-medium text-slate-700 max-w-[200px]">
                <option value="all" ${monthlyMasterId === 'all' ? 'selected' : ''}>Tất cả Sản phẩm chính</option>
                ${masters.map((m) => `<option value="${Store.esc(m.id)}" title="${Store.esc(m.name)}" ${monthlyMasterId === m.id ? 'selected' : ''}>${Store.esc(this.shortProductLabel(m.name))}</option>`).join('')}
              </select>
            </div>
            ${monthlyData.length === 0
              ? `<div class="py-12 text-center text-xs text-slate-400">Chưa có dữ liệu đơn hàng hợp lệ theo tháng.</div>`
              : `<div class="relative h-72"><canvas id="pa-chart-monthly-qty"></canvas></div>`}
          </div>

          <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <div class="flex flex-wrap items-start justify-between gap-2 mb-3">
              <div>
                <h3 class="text-sm font-bold text-slate-900">2. Doanh số theo từng tuần trong tháng</h3>
                <p class="text-xs text-slate-500">
                  ${weeklyData.peak
                    ? `Cao nhất: <strong class="text-emerald-700">${weeklyData.peak.label}</strong> (${Store.fmtVND(weeklyData.peak.gmv)} · ${weeklyData.peak.gmvShare.toFixed(1)}% tháng)`
                    : 'So sánh doanh số &amp; số đơn theo từng tuần'}
                </p>
              </div>
              <select id="pa-weekly-month" class="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 font-medium text-slate-700">
                ${availMonths.map((ym) => `<option value="${ym}" ${ym === selectedYm ? 'selected' : ''}>${fmtYmLabel(ym)}</option>`).join('')}
              </select>
            </div>
            ${weeklyData.totalOrders === 0
              ? `<div class="py-12 text-center text-xs text-slate-400">Chưa có đơn hàng hợp lệ trong ${fmtYmLabel(selectedYm)}.</div>`
              : `<div class="relative h-72"><canvas id="pa-chart-weekly-gmv"></canvas></div>`}
          </div>
        </div>
      </div>
    `;

    // Chart 2: Monthly Sold Quantity & GMV Trend
    this.destroyLocalCharts(['paMonthlyQty']);
    const mCanvas = document.getElementById('pa-chart-monthly-qty');
    if (mCanvas && monthlyData.length > 0) {
      Store.state.charts.paMonthlyQty = new Chart(mCanvas, {
        type: 'bar',
        data: {
          labels: monthlyData.map((m) => m.label),
          datasets: [
            {
              type: 'bar',
              label: 'Tổng sản lượng quy đổi',
              data: monthlyData.map((m) => m.qty),
              backgroundColor: 'rgba(79,70,229,0.78)',
              borderRadius: 6,
              order: 2,
              yAxisID: 'yQty'
            },
            {
              type: 'line',
              label: 'Doanh số GMV (tr)',
              data: monthlyData.map((m) => +(m.gmv / 1e6).toFixed(2)),
              borderColor: '#10b981',
              backgroundColor: 'rgba(16,185,129,0.12)',
              pointBackgroundColor: '#ffffff',
              pointBorderColor: '#10b981',
              pointBorderWidth: 2,
              tension: 0.3,
              pointRadius: 4.5,
              borderWidth: 2.5,
              order: 1,
              yAxisID: 'yGmv'
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: { position: 'top', labels: { boxWidth: 12, font: { size: 11 } } },
            tooltip: {
              callbacks: {
                afterBody: (items) => {
                  const m = monthlyData[items[0]?.dataIndex];
                  if (!m) return '';
                  const lines = [`Số đơn hợp lệ: ${m.orders.toLocaleString('vi-VN')} đơn`];
                  if (m.qtyChangePct !== null) {
                    const sign = m.qtyChangePct >= 0 ? '+' : '';
                    lines.push(`So với tháng trước: ${sign}${m.qtyChangePct.toFixed(1)}% sản lượng`);
                  }
                  return lines;
                }
              }
            }
          },
          scales: {
            x: { grid: { display: false }, ticks: { font: { size: 11 } } },
            yQty: {
              type: 'linear',
              position: 'left',
              beginAtZero: true,
              grid: { color: '#f1f5f9' },
              ticks: { precision: 0, font: { size: 11 } }
            },
            yGmv: {
              type: 'linear',
              position: 'right',
              beginAtZero: true,
              grid: { drawOnChartArea: false },
              ticks: { callback: (v) => `${v}tr`, font: { size: 11 } }
            }
          }
        }
      });
    }

    // Chart 3: Weekly GMV & Valid Orders within Selected Month
    this.destroyLocalCharts(['paWeeklyGmv']);
    const wCanvas = document.getElementById('pa-chart-weekly-gmv');
    if (wCanvas && weeklyData.totalOrders > 0) {
      const peakIdx = weeklyData.peak ? weeklyData.peak.idx : -1;
      Store.state.charts.paWeeklyGmv = new Chart(wCanvas, {
        type: 'bar',
        data: {
          labels: weeklyData.buckets.map((b) => {
            const m = b.label.match(/^(.+?)\s*\((.+)\)$/);
            return m ? [m[1], m[2]] : b.label;
          }),
          datasets: [
            {
              type: 'bar',
              label: 'Doanh số GMV (tr)',
              data: weeklyData.buckets.map((b) => +(b.gmv / 1e6).toFixed(2)),
              backgroundColor: weeklyData.buckets.map((b) => (b.idx === peakIdx ? 'rgba(16,185,129,0.78)' : 'rgba(96,165,250,0.78)')),
              borderRadius: 6,
              order: 2,
              yAxisID: 'yGmv'
            },
            {
              type: 'line',
              label: 'Số đơn hợp lệ',
              data: weeklyData.buckets.map((b) => b.orders),
              borderColor: '#f59e0b',
              backgroundColor: 'rgba(245,158,11,0.12)',
              pointBackgroundColor: '#ffffff',
              pointBorderColor: '#f59e0b',
              pointBorderWidth: 2,
              tension: 0.3,
              pointRadius: 4.5,
              borderWidth: 2.5,
              order: 1,
              yAxisID: 'yOrders'
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: { position: 'top', labels: { boxWidth: 12, font: { size: 11 } } },
            tooltip: {
              callbacks: {
                title: (items) => {
                  const b = weeklyData.buckets[items[0]?.dataIndex];
                  return b ? b.label : '';
                },
                afterBody: (items) => {
                  const b = weeklyData.buckets[items[0]?.dataIndex];
                  if (!b) return '';
                  return [
                    `Sản lượng quy đổi: ${b.qty.toLocaleString('vi-VN')}`,
                    `Tỷ trọng tháng: ${b.gmvShare.toFixed(1)}%`
                  ];
                }
              }
            }
          },
          scales: {
            x: { grid: { display: false }, ticks: { font: { size: 11 } } },
            yGmv: {
              type: 'linear',
              position: 'left',
              beginAtZero: true,
              grid: { color: '#f1f5f9' },
              ticks: { callback: (v) => `${v}tr`, font: { size: 11 } }
            },
            yOrders: {
              type: 'linear',
              position: 'right',
              beginAtZero: true,
              grid: { drawOnChartArea: false },
              ticks: { precision: 0, callback: (v) => `${v} đơn`, font: { size: 11 } }
            }
          }
        }
      });
    }

    const monthlySel = document.getElementById('pa-monthly-master');
    if (monthlySel) {
      monthlySel.addEventListener('change', (e) => {
        Store.state.filters.paMonthlyMasterId = e.target.value;
        this.renderCharts(container, activeProducts);
      });
    }
    const weeklySel = document.getElementById('pa-weekly-month');
    if (weeklySel) {
      weeklySel.addEventListener('change', (e) => {
        Store.state.filters.paWeeklyMonth = e.target.value;
        this.renderCharts(container, activeProducts);
      });
    }
  }
};
