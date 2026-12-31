/**
 * Tab Nguồn doanh thu.
 */
export const analyticsChannels = {
  /**
   * Tính chính xác từng ngày một (YYYY-MM-DD) cho từng shop trong khoảng [winStart, winEnd].
   * CHỈ lấy dữ liệu gốc từng ngày từ file Excel Phân tích đã nạp trong channelSummary (shop_id__YYYY-MM-DD).
   * Không lấy từ API, không fallback từ tổng tháng cũ hay records — ngày chưa nạp file sẽ tính bằng 0.
   */
  computeChannelMetricsForWindow(winStart, winEnd, targetShops) {
    const Store = window.OmniStore;
    const map = Store.state.data.channelSummary || {};

    const enumerateDays = (sYmd, eYmd) => {
      const out = [];
      let cur = new Date(`${sYmd}T00:00:00`);
      const end = new Date(`${eYmd}T00:00:00`);
      const pad = (n) => String(n).padStart(2, '0');
      for (let g = 0; g < 730 && cur <= end; g++) {
        out.push(`${cur.getFullYear()}-${pad(cur.getMonth() + 1)}-${pad(cur.getDate())}`);
        cur = new Date(cur.getTime() + 86400000);
      }
      return out;
    };

    const daysInWin = enumerateDays(winStart, winEnd);
    const sum = {
      product_card: 0, video: 0, live: 0, affiliate: 0, ads: 0,
      live_aff: 0, live_seller: 0, video_aff: 0, video_seller: 0
    };
    const coverage = {}; // sid -> { exactDays }
    let usedExactDaily = false;

    for (const sid of targetShops) {
      coverage[sid] = { exactDays: 0 };

      for (const ymd of daysInWin) {
        const d = map[`${sid}__${ymd}`];
        if (!d) continue;

        const lAff = Number(d.live_aff) || 0;
        const lSel = d.live_seller !== undefined ? (Number(d.live_seller) || 0) : (Number(d.live) || 0);
        const vAff = d.video_aff !== undefined ? (Number(d.video_aff) || 0) : (Number(d.affiliate) || 0);
        const vSel = d.video_seller !== undefined ? (Number(d.video_seller) || 0) : (Number(d.video) || 0);
        sum.product_card += Number(d.product_card) || 0;
        sum.live += Number(d.live) || 0;
        sum.video += Number(d.video) || 0;
        sum.affiliate += Number(d.affiliate) || 0;
        sum.ads += Number(d.ads) || 0;
        sum.live_aff += lAff;
        sum.live_seller += lSel;
        sum.video_aff += vAff;
        sum.video_seller += vSel;
        coverage[sid].exactDays += 1;
        usedExactDaily = true;
      }
    }

    return { sum, coverage, usedExactDaily };
  },

  renderChannels(container, recs) {
    const Store = window.OmniStore;
    const sf = Store.state.filters.shop;
    const win = Store.getActiveTimeWindow();
    const map = Store.state.data.channelSummary || {};
    const targetShops = sf === 'all' ? ['shopee_api', 'shopee_manual', 'tiktok_api'] : [sf];

    const { sum, coverage, usedExactDaily } = this.computeChannelMetricsForWindow(win.start, win.end, targetShops);

    const noteParts = usedExactDaily ? ['chỉ lấy từ file Excel Phân tích đã nạp (ngày chưa nạp = 0đ)'] : [];

    // Bảng chi tiết theo Ngày / Tuần / Tháng / Năm (chỉ tính từ dữ liệu ngày gốc YYYY-MM-DD đã nạp Excel)
    const gran = Store.state.filters.chGranularity || 'day';
    const isoWeekKey = (ymd) => {
      const dt = new Date(`${ymd}T00:00:00`);
      const day = (dt.getDay() + 6) % 7;
      const mon = new Date(dt.getTime() - day * 86400000);
      const sun = new Date(mon.getTime() + 6 * 86400000);
      const pad = (n) => String(n).padStart(2, '0');
      const f = (d) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
      return {
        key: `${mon.getFullYear()}-${pad(mon.getMonth() + 1)}-${pad(mon.getDate())}`,
        label: `Tuần ${f(mon)} – ${f(sun)}/${sun.getFullYear()}`
      };
    };

    const dailyBucket = new Map();
    for (const [rawKey, val] of Object.entries(map)) {
      if (!rawKey.includes('__') || !val) continue;
      const [sid, period] = rawKey.split('__');
      if (sid.endsWith('_split')) continue;
      if (sf !== 'all' && sid !== sf) continue;
      if (/^\d{4}-\d{2}-\d{2}$/.test(period)) {
        if (period < win.start || period > win.end) continue;
        const cur = dailyBucket.get(period) || { period, product_card: 0, affiliate: 0, video: 0, live: 0, ads: 0, live_aff: 0, live_seller: 0, video_aff: 0, video_seller: 0 };
        cur.product_card += Number(val.product_card) || 0;
        cur.affiliate += Number(val.affiliate) || 0;
        cur.video += Number(val.video) || 0;
        cur.live += Number(val.live) || 0;
        cur.ads += Number(val.ads) || 0;
        cur.live_aff += Number(val.live_aff) || 0;
        cur.live_seller += val.live_seller !== undefined ? (Number(val.live_seller) || 0) : (Number(val.live) || 0);
        cur.video_aff += val.video_aff !== undefined ? (Number(val.video_aff) || 0) : (Number(val.affiliate) || 0);
        cur.video_seller += val.video_seller !== undefined ? (Number(val.video_seller) || 0) : (Number(val.video) || 0);
        dailyBucket.set(period, cur);
      }
    }

    const groupedMap = new Map();
    const hasExactDailyRows = dailyBucket.size > 0;
    const sourceRows = Array.from(dailyBucket.values());

    for (const r of sourceRows) {
      let gKey = r.period;
      let gLabel = r.period;
      if (gran === 'day') {
        gKey = r.period;
        gLabel = `${r.period.slice(8, 10)}/${r.period.slice(5, 7)}/${r.period.slice(0, 4)}`;
      } else if (gran === 'week') {
        const w = isoWeekKey(r.period);
        gKey = w.key;
        gLabel = w.label;
      } else if (gran === 'month') {
        gKey = r.period.slice(0, 7);
        gLabel = `Tháng ${r.period.slice(5, 7)}/${r.period.slice(0, 4)}`;
      } else if (gran === 'year') {
        gKey = r.period.slice(0, 4);
        gLabel = `Năm ${r.period.slice(0, 4)}`;
      }
      const b = groupedMap.get(gKey) || { key: gKey, label: gLabel, product_card: 0, affiliate: 0, video: 0, live: 0, ads: 0, live_aff: 0, live_seller: 0, video_aff: 0, video_seller: 0 };
      b.product_card += r.product_card;
      b.affiliate += r.affiliate;
      b.video += r.video;
      b.live += r.live;
      b.ads += r.ads;
      b.live_aff += r.live_aff;
      b.live_seller += r.live_seller;
      b.video_aff += r.video_aff;
      b.video_seller += r.video_seller;
      groupedMap.set(gKey, b);
    }

    const breakdownRows = Array.from(groupedMap.values()).sort((a, b) => b.key.localeCompare(a.key));
    const granLabelMap = { day: 'Ngày', week: 'Tuần', month: 'Tháng', year: 'Năm' };
    const isTT = sf === 'tiktok_api';

    const tblTotals = breakdownRows.reduce((acc, r) => {
      acc.product_card += r.product_card;
      acc.affiliate += r.affiliate;
      acc.video += r.video;
      acc.live += r.live;
      acc.ads += r.ads;
      acc.live_aff += r.live_aff;
      acc.live_seller += r.live_seller;
      acc.video_aff += r.video_aff;
      acc.video_seller += r.video_seller;
      return acc;
    }, { product_card: 0, affiliate: 0, video: 0, live: 0, ads: 0, live_aff: 0, live_seller: 0, video_aff: 0, video_seller: 0 });

    const monthlyTableHtml = breakdownRows.length > 0 ? `
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden mt-5">
        <div class="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="text-sm font-bold text-slate-900">Chi tiết Nguồn Doanh thu theo ${granLabelMap[gran]} (${breakdownRows.length} kỳ)</h3>
          </div>
          <div class="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs">
            ${['day', 'week', 'month', 'year'].map(g => `
              <button type="button" data-ch-gran="${g}" class="px-3 py-1 rounded-lg font-semibold transition ${gran === g ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}">${granLabelMap[g]}</button>
            `).join('')}
          </div>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-xs text-left border-collapse whitespace-nowrap">
            <thead class="bg-slate-50 text-slate-500 text-[11px] uppercase border-b border-slate-200">
              ${isTT ? `
                <tr>
                  <th class="py-2.5 px-4 font-semibold">${granLabelMap[gran]}</th>
                  <th class="py-2.5 px-4 font-semibold text-right">Tổng GMV</th>
                  <th class="py-2.5 px-4 font-semibold text-right">LIVE Liên kết</th>
                  <th class="py-2.5 px-4 font-semibold text-right">LIVE Người bán</th>
                  <th class="py-2.5 px-4 font-semibold text-right">Video Liên kết</th>
                  <th class="py-2.5 px-4 font-semibold text-right">Video Người bán</th>
                  <th class="py-2.5 px-4 font-semibold text-right">Thẻ sản phẩm</th>
                </tr>
              ` : `
                <tr>
                  <th class="py-2.5 px-4 font-semibold">${granLabelMap[gran]}</th>
                  <th class="py-2.5 px-4 font-semibold text-right">Tổng doanh số</th>
                  <th class="py-2.5 px-4 font-semibold text-right">Thẻ sản phẩm</th>
                  <th class="py-2.5 px-4 font-semibold text-right">Live</th>
                  <th class="py-2.5 px-4 font-semibold text-right">Video</th>
                  <th class="py-2.5 px-4 font-semibold text-right">Tiếp thị liên kết</th>
                  <th class="py-2.5 px-4 font-semibold text-right">Dịch vụ Hiển thị Shopee</th>
                </tr>
              `}
            </thead>
            <tbody class="divide-y divide-slate-100">
              ${breakdownRows.map(r => {
                if (isTT) {
                  const tot = r.live_aff + r.live_seller + r.video_aff + r.video_seller + r.product_card;
                  return `
                    <tr class="hover:bg-slate-50">
                      <td class="py-2.5 px-4 font-bold text-slate-900">${r.label}</td>
                      <td class="py-2.5 px-4 text-right font-bold text-slate-900 tabular-nums">${Store.fmtFullVND(tot)}</td>
                      <td class="py-2.5 px-4 text-right font-medium text-teal-700 tabular-nums">${Store.fmtFullVND(r.live_aff)}</td>
                      <td class="py-2.5 px-4 text-right font-medium text-teal-700 tabular-nums">${Store.fmtFullVND(r.live_seller)}</td>
                      <td class="py-2.5 px-4 text-right font-medium text-amber-700 tabular-nums">${Store.fmtFullVND(r.video_aff)}</td>
                      <td class="py-2.5 px-4 text-right font-medium text-amber-700 tabular-nums">${Store.fmtFullVND(r.video_seller)}</td>
                      <td class="py-2.5 px-4 text-right font-medium text-blue-700 tabular-nums">${Store.fmtFullVND(r.product_card)}</td>
                    </tr>
                  `;
                }
                const tot = r.product_card + r.live + r.video + r.affiliate;
                return `
                  <tr class="hover:bg-slate-50">
                    <td class="py-2.5 px-4 font-bold text-slate-900">${r.label}</td>
                    <td class="py-2.5 px-4 text-right font-bold text-slate-900 tabular-nums">${Store.fmtFullVND(tot)}</td>
                    <td class="py-2.5 px-4 text-right font-medium text-slate-800 tabular-nums">${Store.fmtFullVND(r.product_card)}</td>
                    <td class="py-2.5 px-4 text-right font-medium text-teal-700 tabular-nums">${Store.fmtFullVND(r.live)}</td>
                    <td class="py-2.5 px-4 text-right font-medium text-blue-700 tabular-nums">${Store.fmtFullVND(r.video)}</td>
                    <td class="py-2.5 px-4 text-right font-medium text-violet-700 tabular-nums">${Store.fmtFullVND(r.affiliate)}</td>
                    <td class="py-2.5 px-4 text-right font-semibold text-amber-800 tabular-nums">${Store.fmtFullVND(r.ads)}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
            <tfoot class="bg-slate-50 border-t-2 border-slate-200 font-bold text-slate-900">
              ${isTT ? `
                <tr>
                  <td class="py-2.5 px-4">Tổng cộng</td>
                  <td class="py-2.5 px-4 text-right tabular-nums">${Store.fmtFullVND(tblTotals.live_aff + tblTotals.live_seller + tblTotals.video_aff + tblTotals.video_seller + tblTotals.product_card)}</td>
                  <td class="py-2.5 px-4 text-right tabular-nums">${Store.fmtFullVND(tblTotals.live_aff)}</td>
                  <td class="py-2.5 px-4 text-right tabular-nums">${Store.fmtFullVND(tblTotals.live_seller)}</td>
                  <td class="py-2.5 px-4 text-right tabular-nums">${Store.fmtFullVND(tblTotals.video_aff)}</td>
                  <td class="py-2.5 px-4 text-right tabular-nums">${Store.fmtFullVND(tblTotals.video_seller)}</td>
                  <td class="py-2.5 px-4 text-right tabular-nums">${Store.fmtFullVND(tblTotals.product_card)}</td>
                </tr>
              ` : `
                <tr>
                  <td class="py-2.5 px-4">Tổng cộng</td>
                  <td class="py-2.5 px-4 text-right tabular-nums">${Store.fmtFullVND(tblTotals.product_card + tblTotals.live + tblTotals.video + tblTotals.affiliate)}</td>
                  <td class="py-2.5 px-4 text-right tabular-nums">${Store.fmtFullVND(tblTotals.product_card)}</td>
                  <td class="py-2.5 px-4 text-right tabular-nums">${Store.fmtFullVND(tblTotals.live)}</td>
                  <td class="py-2.5 px-4 text-right tabular-nums">${Store.fmtFullVND(tblTotals.video)}</td>
                  <td class="py-2.5 px-4 text-right tabular-nums">${Store.fmtFullVND(tblTotals.affiliate)}</td>
                  <td class="py-2.5 px-4 text-right tabular-nums">${Store.fmtFullVND(tblTotals.ads)}</td>
                </tr>
              `}
            </tfoot>
          </table>
        </div>
      </div>
    ` : '';

    if (sf === 'tiktok_api') {
      const liveTotal = sum.live_aff + sum.live_seller;
      const videoTotal = sum.video_aff + sum.video_seller;
      const cardTotal = sum.product_card;
      const gmvTotal = liveTotal + videoTotal + cardTotal;
      const pct = (v) => gmvTotal > 0 ? `${((v / gmvTotal) * 100).toFixed(1)}%` : '0.0%';

      container.innerHTML = `
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h3 class="text-sm font-bold text-slate-900">Phân tích GMV — TikTok Shop</h3>
              <span class="px-2.5 py-0.5 rounded-full bg-brand-50 text-brand-700 text-[11px] font-semibold">${win.label}</span>
            </div>
            <div class="divide-y divide-slate-100 text-xs sm:text-sm">
              <div class="py-2 flex justify-between items-center bg-slate-50/80 px-2 rounded-lg">
                <span class="font-bold text-slate-900">Tổng GMV</span>
                <span class="font-bold text-slate-900 tabular-nums">${Store.fmtFullVND(gmvTotal)}</span>
              </div>
              <div class="py-2.5 space-y-1">
                <div class="flex justify-between items-center">
                  <span class="font-semibold text-teal-700">LIVE</span>
                  <span class="font-bold text-slate-900 tabular-nums">${Store.fmtFullVND(liveTotal)} <span class="text-[11px] font-normal text-slate-400">(${pct(liveTotal)})</span></span>
                </div>
                <div class="pl-4 flex justify-between items-center text-xs text-slate-600">
                  <span>↳ Liên kết <span class="text-slate-400">(${pct(sum.live_aff)})</span></span>
                  <span class="font-semibold text-slate-800 tabular-nums">${Store.fmtFullVND(sum.live_aff)}</span>
                </div>
                <div class="pl-4 flex justify-between items-center text-xs text-slate-600">
                  <span>↳ Người bán <span class="text-slate-400">(${pct(sum.live_seller)})</span></span>
                  <span class="font-semibold text-slate-800 tabular-nums">${Store.fmtFullVND(sum.live_seller)}</span>
                </div>
              </div>
              <div class="py-2.5 space-y-1">
                <div class="flex justify-between items-center">
                  <span class="font-semibold text-amber-600">Video</span>
                  <span class="font-bold text-slate-900 tabular-nums">${Store.fmtFullVND(videoTotal)} <span class="text-[11px] font-normal text-slate-400">(${pct(videoTotal)})</span></span>
                </div>
                <div class="pl-4 flex justify-between items-center text-xs text-slate-600">
                  <span>↳ Liên kết <span class="text-slate-400">(${pct(sum.video_aff)})</span></span>
                  <span class="font-semibold text-slate-800 tabular-nums">${Store.fmtFullVND(sum.video_aff)}</span>
                </div>
                <div class="pl-4 flex justify-between items-center text-xs text-slate-600">
                  <span>↳ Người bán <span class="text-slate-400">(${pct(sum.video_seller)})</span></span>
                  <span class="font-semibold text-slate-800 tabular-nums">${Store.fmtFullVND(sum.video_seller)}</span>
                </div>
              </div>
              <div class="py-2.5 flex justify-between items-center">
                <span class="font-semibold text-blue-700">Thẻ sản phẩm</span>
                <span class="font-bold text-slate-900 tabular-nums">${Store.fmtFullVND(cardTotal)} <span class="text-[11px] font-normal text-slate-400">(${pct(cardTotal)})</span></span>
              </div>
            </div>
            ${gmvTotal === 0 ? `<p class="text-xs text-slate-400">Chưa có dữ liệu nguồn doanh thu trong khung <strong>${win.label}</strong>. Bấm <strong>Nạp Excel Phân tích</strong> và chọn file <code>Shop_Performance_*.xlsx</code>.</p>` : ''}
          </div>
          <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <h3 class="text-sm font-bold text-slate-900 mb-3">Tỷ trọng Nguồn Doanh thu (${win.label})</h3>
            <div class="relative h-64"><canvas id="an-chart-channel"></canvas></div>
          </div>
        </div>
        ${monthlyTableHtml}
      `;

      container.querySelectorAll('button[data-ch-gran]').forEach(btn => {
        btn.addEventListener('click', () => {
          Store.state.filters.chGranularity = btn.dataset.chGran;
          this.renderChannels(container, recs);
        });
      });

      Store.state.charts.anChan = new Chart(document.getElementById('an-chart-channel'), {
        type: 'doughnut',
        data: {
          labels: ['LIVE', 'Video', 'Thẻ sản phẩm'],
          datasets: [{ data: [liveTotal, videoTotal, cardTotal], backgroundColor: ['#14b8a6', '#fbbf24', '#2563eb'], borderWidth: 2, borderColor: '#ffffff' }]
        },
        options: { responsive: true, maintainAspectRatio: false, cutout: '60%', plugins: { legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 8, font: { size: 11 } } } } }
      });
      return;
    }

    // Shopee & Tất cả 3 Shop
    const total = sum.product_card + sum.live + sum.video + sum.affiliate;
    const pct = (v) => total > 0 ? `${((v / total) * 100).toFixed(1)}%` : '0.0%';

    container.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-sm font-bold text-slate-900">Doanh số theo từng nguồn</h3>
            <span class="px-2.5 py-0.5 rounded-full bg-brand-50 text-brand-700 text-[11px] font-semibold">${win.label}</span>
          </div>
          <div class="divide-y divide-slate-100 text-xs sm:text-sm">
            <div class="py-2 flex justify-between items-center bg-slate-50/80 px-2 rounded-lg">
              <span class="font-bold text-slate-900">Tổng doanh số (100%)</span>
              <span class="font-bold text-slate-900 tabular-nums">${Store.fmtFullVND(total)}</span>
            </div>
            <div class="py-2.5 flex justify-between items-center">
              <span>Thẻ sản phẩm</span>
              <span class="font-bold text-slate-900 tabular-nums">${Store.fmtFullVND(sum.product_card)} <span class="text-[11px] font-normal text-slate-400">(${pct(sum.product_card)})</span></span>
            </div>
            <div class="py-2.5 flex justify-between items-center">
              <span>Live</span>
              <span class="font-bold text-teal-700 tabular-nums">${Store.fmtFullVND(sum.live)} <span class="text-[11px] font-normal text-slate-400">(${pct(sum.live)})</span></span>
            </div>
            <div class="py-2.5 flex justify-between items-center">
              <span>Video</span>
              <span class="font-bold text-blue-700 tabular-nums">${Store.fmtFullVND(sum.video)} <span class="text-[11px] font-normal text-slate-400">(${pct(sum.video)})</span></span>
            </div>
            <div class="py-2.5 flex justify-between items-center">
              <span>Tiếp thị liên kết</span>
              <span class="font-bold text-violet-700 tabular-nums">${Store.fmtFullVND(sum.affiliate)} <span class="text-[11px] font-normal text-slate-400">(${pct(sum.affiliate)})</span></span>
            </div>
            <div class="py-2.5 flex justify-between items-center bg-amber-50/70 px-2 rounded-lg">
              <span class="font-semibold text-amber-900">Dịch vụ Hiển thị Shopee</span>
              <span class="font-bold text-amber-900 tabular-nums">${Store.fmtFullVND(sum.ads)} <span class="text-[11px] font-normal text-amber-700/80">(${pct(sum.ads)})</span></span>
            </div>
          </div>
          ${total === 0 ? `<p class="text-xs text-slate-400">Chưa có dữ liệu nguồn doanh thu trong khung <strong>${win.label}</strong>. Bấm <strong>Nạp Excel Phân tích</strong> để nạp file từng shop.</p>` : ''}
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h3 class="text-sm font-bold text-slate-900 mb-3">Tỷ trọng Nguồn Doanh thu (${win.label})</h3>
          <div class="relative h-64"><canvas id="an-chart-channel"></canvas></div>
        </div>
      </div>
      ${monthlyTableHtml}
    `;

    container.querySelectorAll('button[data-ch-gran]').forEach(btn => {
      btn.addEventListener('click', () => {
        Store.state.filters.chGranularity = btn.dataset.chGran;
        this.renderChannels(container, recs);
      });
    });

    Store.state.charts.anChan = new Chart(document.getElementById('an-chart-channel'), {
      type: 'doughnut',
      data: {
        labels: ['Thẻ sản phẩm', 'Live', 'Video', 'Tiếp thị liên kết'],
        datasets: [{ data: [sum.product_card, sum.live, sum.video, sum.affiliate], backgroundColor: ['#2563eb', '#14b8a6', '#fbbf24', '#8b5cf6'], borderWidth: 2, borderColor: '#ffffff' }]
      },
      options: { responsive: true, maintainAspectRatio: false, cutout: '60%', plugins: { legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 8, font: { size: 11 } } } } }
    });
  }
};
