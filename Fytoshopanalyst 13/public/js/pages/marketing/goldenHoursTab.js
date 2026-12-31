/**
 * Tab Khung giờ vàng & Tối ưu.
 */
export const marketingGoldenHours = {
  _hourlyCache: {},

  _hourlyMode: 'roas',

  renderGoldenHours(container, breakEvenRoas = 2.5) {
    const Store = window.OmniStore;
    const win = Store.getActiveTimeWindow();
    const sf = Store.state.filters.shop || 'all';
    const isTikTok = sf === 'tiktok_api';

    container.innerHTML = `
      <div class="space-y-4">
        <!-- 3 Vertical-Ranked Decision Cards (No Duplicate Summary KPIs) -->
        <div id="gh-ads-insights" class="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div class="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm animate-pulse h-36"></div>
          <div class="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm animate-pulse h-36"></div>
          <div class="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm animate-pulse h-36"></div>
        </div>

        <!-- 24-Hour Heatmap Strip + Chart -->
        <div class="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 class="text-sm font-bold text-slate-900">Phân bổ hiệu quả theo 24 khung giờ (0h – 23h)</h3>
              <p class="text-xs text-slate-500 mt-0.5" id="gh-ads-subtitle">Đang tải dữ liệu quảng cáo theo giờ từ API...</p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <div class="inline-flex bg-slate-100 p-0.5 rounded-xl text-xs" id="gh-ads-mode"></div>
              <button type="button" id="btn-refresh-hourly-ads" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition">
                <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i> Tải lại
              </button>
            </div>
          </div>

          <div class="space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <span class="font-medium text-slate-600">Bản đồ nhiệt ROAS theo giờ</span>
              <div class="flex items-center gap-3">
                <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded bg-emerald-500"></span>Rất tốt (≥6x)</span>
                <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded bg-emerald-200"></span>Có lãi (${breakEvenRoas}–6x)</span>
                <span class="inline-flex items-center gap-1"><span class="w-2.5 h-2.5 rounded bg-rose-200"></span>Dưới hòa vốn (&lt;${breakEvenRoas}x)</span>
              </div>
            </div>
            <div class="grid grid-cols-6 sm:grid-cols-12 gap-1.5" id="gh-heatmap-strip"></div>
          </div>

          <div class="relative h-72 pt-1"><canvas id="gh-chart-ads-hourly"></canvas></div>
        </div>

        <!-- 6 Time-Slot Action Table -->
        <div class="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div class="px-5 py-4 border-b border-slate-100">
            <h3 class="text-sm font-bold text-slate-900">Tối ưu ngân sách theo 6 Ca giờ trong ngày</h3>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs sm:text-sm border-collapse tabular-nums">
              <thead id="gh-slot-thead"></thead>
              <tbody id="gh-slot-tbody" class="divide-y divide-slate-100"></tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    const renderModeTabs = () => {
      const modes = isTikTok
        ? [{ id: 'roas', label: 'ROAS & Chi phí' }, { id: 'rev', label: 'Doanh số & Đơn' }]
        : [{ id: 'roas', label: 'ROAS & Chi phí' }, { id: 'ctr', label: 'CTR & Click' }, { id: 'cvr', label: 'Đơn & CVR' }];
      if (!modes.some(m => m.id === this._hourlyMode)) this._hourlyMode = 'roas';
      const el = document.getElementById('gh-ads-mode');
      if (el) {
        el.innerHTML = modes.map(m => `
          <button type="button" data-mode="${m.id}" class="px-3 py-1 rounded-lg font-semibold transition ${this._hourlyMode === m.id ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}">${m.label}</button>
        `).join('');
      }
    };
    renderModeTabs();

    const renderRankList = (items, pillCls, valFn, subFn, emptyMsg) => {
      if (!items.length) return `<div class="text-xs text-slate-400 py-2">${emptyMsg}</div>`;
      return `<div class="mt-2.5 space-y-1.5">${items.map((h, i) => `
        <div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-slate-50/90 border border-slate-100">
          <div class="flex items-center gap-2">
            <span class="w-5 h-5 rounded-md text-[10px] font-bold inline-flex items-center justify-center ${pillCls}">#${i + 1}</span>
            <span class="text-xs font-bold text-slate-900 tabular-nums">${h.label} – ${String((h.hour + 1) % 24).padStart(2, '0')}h</span>
          </div>
          <div class="text-right tabular-nums">
            <span class="text-xs font-bold text-slate-900">${valFn(h)}</span>
            <span class="text-[10px] text-slate-400 ml-1">${subFn(h)}</span>
          </div>
        </div>
      `).join('')}</div>`;
    };

    const drawHourlyAds = (payload) => {
      const hours = (payload && Array.isArray(payload.hours)) ? payload.hours : [];
      const subEl = document.getElementById('gh-ads-subtitle');
      const insEl = document.getElementById('gh-ads-insights');
      const heatEl = document.getElementById('gh-heatmap-strip');
      const canvas = document.getElementById('gh-chart-ads-hourly');
      const thead = document.getElementById('gh-slot-thead');
      const tbody = document.getElementById('gh-slot-tbody');
      if (!subEl || !insEl || !canvas) return;

      const src = payload?.sources || {};
      const activeSources = [];
      if (src.shopee_api?.ok) activeSources.push(`Shopee Thường (${src.shopee_api.daysFetched} ngày)`);
      if (src.shopee_manual?.ok) activeSources.push(`Shopee Mall (${src.shopee_manual.daysFetched} ngày)`);
      if (src.tiktok_api?.ok) activeSources.push('TikTok GMV Max');

      const fmtShort = (ymd) => ymd ? ymd.split('-').reverse().slice(0, 2).join('/') : '';
      subEl.innerHTML = activeSources.length
        ? `Nguồn theo giờ: <strong class="text-slate-700">${activeSources.join(' · ')}</strong> (${fmtShort(payload.startDate)} → ${fmtShort(payload.endDate)})`
        : 'Chưa có dữ liệu Ads theo giờ trong kỳ này (hãy thử chọn kỳ rộng hơn như 7 ngày gần nhất).';

      const totSpend = hours.reduce((s, h) => s + (h.spend || 0), 0);
      const withSpend = hours.filter(h => h.spend > 0);
      const topRoas = [...withSpend].filter(h => h.revenue > 0).sort((a, b) => b.roas - a.roas || b.revenue - a.revenue).slice(0, 3);
      const topCtr = [...hours].filter(h => h.clicks > 0).sort((a, b) => b.ctr - a.ctr || b.clicks - a.clicks).slice(0, 3);
      const topRev = [...hours].filter(h => h.revenue > 0).sort((a, b) => b.revenue - a.revenue).slice(0, 3);
      const lowRoas = [...withSpend].filter(h => h.roas < breakEvenRoas).sort((a, b) => b.spend - a.spend).slice(0, 3);

      const midCard = isTikTok ? `
        <div class="bg-white rounded-2xl border border-slate-200/80 border-t-2 border-t-brand-500 p-4 shadow-sm">
          <div class="text-[11px] font-bold text-brand-700 uppercase tracking-wide">Top 3 Giờ Doanh số cao nhất</div>
          <div class="text-[11px] text-slate-500 mt-0.5">Khung giờ GMV Max tạo doanh thu lớn nhất</div>
          ${renderRankList(topRev, 'bg-blue-100 text-blue-700', h => Store.fmtVND(h.revenue), h => `ROAS ${h.roas.toFixed(1)}x`, 'Chưa đủ dữ liệu')}
        </div>
      ` : `
        <div class="bg-white rounded-2xl border border-slate-200/80 border-t-2 border-t-brand-500 p-4 shadow-sm">
          <div class="text-[11px] font-bold text-brand-700 uppercase tracking-wide">Top 3 Giờ Click &amp; CTR tốt nhất</div>
          <div class="text-[11px] text-slate-500 mt-0.5">Khung giờ khách nhấp quảng cáo hiệu quả nhất</div>
          ${renderRankList(topCtr, 'bg-blue-100 text-blue-700', h => `${h.ctr.toFixed(2)}%`, h => `${h.clicks} click`, 'Chưa có dữ liệu Click')}
        </div>
      `;

      insEl.innerHTML = `
        <div class="bg-white rounded-2xl border border-slate-200/80 border-t-2 border-t-emerald-500 p-4 shadow-sm">
          <div class="text-[11px] font-bold text-emerald-700 uppercase tracking-wide">Top 3 Khung giờ vàng (ROAS cao)</div>
          <div class="text-[11px] text-slate-500 mt-0.5">Ưu tiên dồn ngân sách &amp; đẩy giá thầu</div>
          ${renderRankList(topRoas, 'bg-emerald-100 text-emerald-700', h => `${h.roas.toFixed(2)}x`, h => Store.fmtVND(h.revenue), 'Chưa đủ dữ liệu')}
        </div>
        ${midCard}
        <div class="bg-white rounded-2xl border border-slate-200/80 border-t-2 border-t-rose-500 p-4 shadow-sm">
          <div class="text-[11px] font-bold text-rose-700 uppercase tracking-wide">Top 3 Giờ cần hạ thầu / tối ưu</div>
          <div class="text-[11px] text-slate-500 mt-0.5">Chi phí cao nhưng ROAS dưới ngưỡng ${breakEvenRoas}x</div>
          ${renderRankList(lowRoas, 'bg-rose-100 text-rose-700', h => `${h.roas.toFixed(2)}x`, h => `CP ${Store.fmtVND(h.spend)}`, 'Không có giờ nào dưới hòa vốn!')}
        </div>
      `;

      if (heatEl) {
        heatEl.innerHTML = hours.map(h => {
          let cls = 'bg-slate-50 text-slate-400 border-slate-100';
          if (h.spend > 0) {
            if (h.roas >= 6) cls = 'bg-emerald-500 text-white border-emerald-600 shadow-sm';
            else if (h.roas >= breakEvenRoas) cls = 'bg-emerald-100 text-emerald-900 border-emerald-200';
            else cls = 'bg-rose-100 text-rose-900 border-rose-200';
          }
          return `
            <div class="rounded-xl border px-2 py-2 text-center transition hover:-translate-y-0.5 cursor-default ${cls}" title="${h.label}: Chi phí ${Store.fmtVND(h.spend)} · Doanh số ${Store.fmtVND(h.revenue)} · ROAS ${h.roas}x">
              <div class="text-[10px] font-semibold opacity-85">${h.label}</div>
              <div class="text-xs font-bold tabular-nums mt-0.5">${h.spend > 0 ? h.roas.toFixed(1) + 'x' : '—'}</div>
            </div>
          `;
        }).join('');
      }

      if (Store.state.charts.ghAds) {
        try { Store.state.charts.ghAds.destroy(); } catch (_e) {}
      }
      const mode = this._hourlyMode || 'roas';
      const topSet = new Set(topRoas.map(x => x.hour));
      let ds = [], yTick = v => `${v}k`, y1Tick = v => `${v}x`;
      if (mode === 'ctr') {
        ds = [
          { label: 'CTR (%)', type: 'line', order: 1, data: hours.map(h => h.ctr), borderColor: '#6d28d9', backgroundColor: '#6d28d9', pointBackgroundColor: '#ffffff', pointBorderColor: '#6d28d9', pointBorderWidth: 2.5, borderWidth: 3, pointRadius: 4.2, pointHoverRadius: 6, tension: 0.3, yAxisID: 'y1' },
          { label: 'Lượt Click', type: 'bar', order: 2, data: hours.map(h => h.clicks), backgroundColor: 'rgba(37, 99, 235, 0.72)', hoverBackgroundColor: 'rgba(29, 78, 216, 0.9)', borderRadius: 6, maxBarThickness: 26, yAxisID: 'y' }
        ];
        yTick = v => `${v}`; y1Tick = v => `${v}%`;
      } else if (mode === 'cvr') {
        ds = [
          { label: 'CVR (%)', type: 'line', order: 1, data: hours.map(h => h.cvr), borderColor: '#c2410c', backgroundColor: '#c2410c', pointBackgroundColor: '#ffffff', pointBorderColor: '#c2410c', pointBorderWidth: 2.5, borderWidth: 3, pointRadius: 4.2, pointHoverRadius: 6, tension: 0.3, yAxisID: 'y1' },
          { label: 'Đơn từ Ads', type: 'bar', order: 2, data: hours.map(h => h.orders), backgroundColor: 'rgba(5, 150, 105, 0.72)', hoverBackgroundColor: 'rgba(4, 120, 87, 0.9)', borderRadius: 6, maxBarThickness: 26, yAxisID: 'y' }
        ];
        yTick = v => `${v}`; y1Tick = v => `${v}%`;
      } else if (mode === 'rev') {
        ds = [
          { label: 'Số đơn', type: 'line', order: 1, data: hours.map(h => h.orders), borderColor: '#1d4ed8', backgroundColor: '#1d4ed8', pointBackgroundColor: '#ffffff', pointBorderColor: '#1d4ed8', pointBorderWidth: 2.5, borderWidth: 3, pointRadius: 4.2, pointHoverRadius: 6, tension: 0.3, yAxisID: 'y1' },
          { label: 'Doanh số GMV Max (nghìn đ)', type: 'bar', order: 2, data: hours.map(h => Math.round(h.revenue / 1000)), backgroundColor: 'rgba(5, 150, 105, 0.72)', hoverBackgroundColor: 'rgba(4, 120, 87, 0.9)', borderRadius: 6, maxBarThickness: 26, yAxisID: 'y' }
        ];
        yTick = v => `${v}k`; y1Tick = v => `${v}`;
      } else {
        ds = [
          { label: 'ROAS (x)', type: 'line', order: 1, data: hours.map(h => h.roas), borderColor: '#1d4ed8', backgroundColor: '#1d4ed8', pointBackgroundColor: '#ffffff', pointBorderColor: '#1d4ed8', pointBorderWidth: 2.5, borderWidth: 3, pointRadius: 4.2, pointHoverRadius: 6, tension: 0.3, yAxisID: 'y1' },
          { label: 'Chi phí Ads (nghìn đ)', type: 'bar', order: 2, data: hours.map(h => Math.round(h.spend / 1000)), backgroundColor: hours.map(h => topSet.has(h.hour) ? 'rgba(5, 150, 105, 0.78)' : 'rgba(100, 116, 139, 0.55)'), hoverBackgroundColor: hours.map(h => topSet.has(h.hour) ? 'rgba(4, 120, 87, 0.95)' : 'rgba(71, 85, 105, 0.78)'), borderRadius: 6, maxBarThickness: 26, yAxisID: 'y' }
        ];
      }

      Store.state.charts.ghAds = new Chart(canvas, {
        type: 'bar',
        data: { labels: hours.map(h => h.label), datasets: ds },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: { legend: { position: 'top', align: 'end', labels: { usePointStyle: true, boxWidth: 8, font: { size: 11 } } } },
          scales: {
            x: { grid: { display: false }, ticks: { font: { size: 11 }, color: '#64748b' } },
            y: { beginAtZero: true, grid: { color: '#f1f5f9' }, ticks: { callback: yTick, font: { size: 11 }, color: '#64748b' } },
            y1: { beginAtZero: true, position: 'right', grid: { drawOnChartArea: false }, ticks: { callback: y1Tick, font: { size: 11 }, color: '#64748b' } }
          }
        }
      });

      if (thead && tbody) {
        thead.innerHTML = isTikTok ? `
          <tr class="bg-slate-50/90 text-slate-500 text-[11px] uppercase border-b border-slate-200/80">
            <th class="py-3 px-5 font-semibold">Ca giờ</th>
            <th class="py-3 px-3 font-semibold text-right">Chi phí Ads</th>
            <th class="py-3 px-3 font-semibold text-right">Tỷ trọng CP</th>
            <th class="py-3 px-3 font-semibold text-right">Doanh số Ads</th>
            <th class="py-3 px-3 font-semibold text-right">ROAS</th>
            <th class="py-3 px-3 font-semibold text-right">Đơn Ads</th>
            <th class="py-3 px-3 font-semibold text-right">CPO</th>
            <th class="py-3 px-5 font-semibold text-center">Gợi ý tối ưu</th>
          </tr>
        ` : `
          <tr class="bg-slate-50/90 text-slate-500 text-[11px] uppercase border-b border-slate-200/80">
            <th class="py-3 px-5 font-semibold">Ca giờ</th>
            <th class="py-3 px-3 font-semibold text-right">Chi phí Ads</th>
            <th class="py-3 px-3 font-semibold text-right">Doanh số Ads</th>
            <th class="py-3 px-3 font-semibold text-right">ROAS</th>
            <th class="py-3 px-3 font-semibold text-right">Click</th>
            <th class="py-3 px-3 font-semibold text-right">CTR</th>
            <th class="py-3 px-3 font-semibold text-right">Đơn Ads</th>
            <th class="py-3 px-5 font-semibold text-center">Gợi ý tối ưu</th>
          </tr>
        `;

        const slots = [
          { name: '00h – 04h', sub: 'Đêm khuya', f: 0, t: 3 },
          { name: '04h – 08h', sub: 'Sáng sớm', f: 4, t: 7 },
          { name: '08h – 12h', sub: 'Buổi sáng', f: 8, t: 11 },
          { name: '12h – 16h', sub: 'Buổi chiều', f: 12, t: 15 },
          { name: '16h – 20h', sub: 'Chiều tối', f: 16, t: 19 },
          { name: '20h – 24h', sub: 'Tối vàng', f: 20, t: 23 }
        ];
        tbody.innerHTML = slots.map(sl => {
          let sp = 0, rv = 0, imp = 0, cl = 0, ord = 0;
          for (let h = sl.f; h <= sl.t; h++) {
            const x = hours[h] || {};
            sp += x.spend || 0; rv += x.revenue || 0; imp += x.impressions || 0; cl += x.clicks || 0; ord += x.orders || 0;
          }
          const r = sp > 0 ? rv / sp : 0;
          const c = imp > 0 ? (cl / imp * 100) : 0;
          const spShare = totSpend > 0 ? (sp / totSpend * 100) : 0;
          const slotCpo = ord > 0 ? sp / ord : 0;
          let badge = '<span class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600">Theo dõi thêm</span>';
          if (sp > 0 && r >= breakEvenRoas * 1.6) badge = '<span class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700">Đẩy thầu / Tăng NS</span>';
          else if (sp > 0 && r < breakEvenRoas) badge = '<span class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700">Hạ thầu / Cắt lỗ</span>';
          else if (sp > 0) badge = '<span class="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700">Giữ ổn định</span>';

          if (isTikTok) {
            return `
              <tr class="hover:bg-slate-50/70 transition">
                <td class="py-3 px-5"><span class="font-bold text-slate-900">${sl.name}</span> <span class="text-xs text-slate-400 ml-1">${sl.sub}</span></td>
                <td class="py-3 px-3 text-right font-semibold text-rose-600">${Store.fmtVND(sp)}</td>
                <td class="py-3 px-3 text-right text-slate-600">${spShare.toFixed(1)}%</td>
                <td class="py-3 px-3 text-right font-semibold text-emerald-700">${Store.fmtVND(rv)}</td>
                <td class="py-3 px-3 text-right font-bold ${r >= breakEvenRoas ? 'text-emerald-700' : sp > 0 ? 'text-rose-600' : 'text-slate-400'}">${sp > 0 ? r.toFixed(2) + 'x' : '—'}</td>
                <td class="py-3 px-3 text-right font-semibold text-slate-800">${ord}</td>
                <td class="py-3 px-3 text-right text-slate-600">${slotCpo > 0 ? Store.fmtVND(slotCpo) : '—'}</td>
                <td class="py-3 px-5 text-center">${badge}</td>
              </tr>
            `;
          }
          return `
            <tr class="hover:bg-slate-50/70 transition">
              <td class="py-3 px-5"><span class="font-bold text-slate-900">${sl.name}</span> <span class="text-xs text-slate-400 ml-1">${sl.sub}</span></td>
              <td class="py-3 px-3 text-right font-semibold text-rose-600">${Store.fmtVND(sp)}</td>
              <td class="py-3 px-3 text-right font-semibold text-emerald-700">${Store.fmtVND(rv)}</td>
              <td class="py-3 px-3 text-right font-bold ${r >= breakEvenRoas ? 'text-emerald-700' : sp > 0 ? 'text-rose-600' : 'text-slate-400'}">${sp > 0 ? r.toFixed(2) + 'x' : '—'}</td>
              <td class="py-3 px-3 text-right text-slate-700">${cl.toLocaleString('vi-VN')}</td>
              <td class="py-3 px-3 text-right text-slate-600">${imp > 0 ? c.toFixed(2) + '%' : '—'}</td>
              <td class="py-3 px-3 text-right font-semibold text-slate-800">${ord}</td>
              <td class="py-3 px-5 text-center">${badge}</td>
            </tr>
          `;
        }).join('');
      }
    };

    const loadHourly = async (force = false) => {
      const key = `${sf}|${win.start}|${win.end}`;
      if (!force && this._hourlyCache[key]) {
        drawHourlyAds(this._hourlyCache[key]);
        return;
      }
      const btn = document.getElementById('btn-refresh-hourly-ads');
      if (btn) { btn.disabled = true; btn.textContent = 'Đang tải...'; }
      try {
        const resp = await fetch(`/api/v1/ads/hourly?shop=${encodeURIComponent(sf)}&startDate=${encodeURIComponent(win.start)}&endDate=${encodeURIComponent(win.end)}${force ? '&force=1' : ''}`);
        const data = await resp.json();
        if (!resp.ok || !data.ok) throw new Error(data.error || 'Không tải được dữ liệu theo giờ');
        this._hourlyCache[key] = data;
        drawHourlyAds(data);
      } catch (err) {
        const subEl = document.getElementById('gh-ads-subtitle');
        if (subEl) subEl.textContent = `Lỗi tải dữ liệu theo giờ: ${err.message}`;
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.innerHTML = '<i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i> Tải lại';
          if (typeof lucide !== 'undefined') lucide.createIcons();
        }
      }
    };

    document.getElementById('gh-ads-mode')?.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-mode]');
      if (!b) return;
      this._hourlyMode = b.dataset.mode;
      renderModeTabs();
      const key = `${sf}|${win.start}|${win.end}`;
      if (this._hourlyCache[key]) drawHourlyAds(this._hourlyCache[key]);
    });

    document.getElementById('btn-refresh-hourly-ads')?.addEventListener('click', () => loadHourly(true));
    loadHourly(false);
  }
};
