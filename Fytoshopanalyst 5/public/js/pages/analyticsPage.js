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
    else if (sub === 'channels') this.renderChannels(body, recs);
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

  renderChannels(container, recs) {
    const Store = window.OmniStore;
    const sf = Store.state.filters.shop;
    const win = Store.getActiveTimeWindow();
    const map = Store.state.data.channelSummary || {};
    const targetShops = sf === 'all' ? ['shopee_api', 'shopee_manual', 'tiktok_api'] : [sf];

    // Tạo danh sách các tháng YYYY-MM nằm trong khoảng win.start..win.end
    const monthsInWin = [];
    {
      const [sy, sm] = win.start.slice(0, 7).split('-').map(Number);
      const [ey, em] = win.end.slice(0, 7).split('-').map(Number);
      let y = sy, m = sm;
      for (let guard = 0; guard < 36 && (y < ey || (y === ey && m <= em)); guard++) {
        monthsInWin.push(`${y}-${String(m).padStart(2, '0')}`);
        m += 1;
        if (m > 12) { m = 1; y += 1; }
      }
    }

    const sum = { product_card: 0, video: 0, live: 0, affiliate: 0, ads: 0 };
    let usedEstimated = false;
    let usedExactDaily = false;
    let usedMonthly = false;
    let usedOrderSource = false;

    for (const sid of targetShops) {
      const shopRecs = recs.filter(r => r.shop_id === sid);
      const dailyCard = shopRecs.reduce((s, r) => s + (Number(r.ch_product_card) || 0), 0);
      const dailyVid = shopRecs.reduce((s, r) => s + (Number(r.ch_video) || 0), 0);
      const dailyLive = shopRecs.reduce((s, r) => s + (Number(r.ch_live) || 0), 0);
      const dailyAff = shopRecs.reduce((s, r) => s + (Number(r.ch_affiliate) || 0), 0);
      const dailyAds = shopRecs.reduce((s, r) => s + (Number(r.ad_revenue) || 0), 0);
      const hasDailyChan = (dailyCard + dailyVid + dailyLive + dailyAff) > 0;

      const mktAds = (Store.state.data.marketingLogs || [])
        .filter(m => m.shop_id === sid && m.date >= win.start && m.date <= win.end)
        .reduce((s, m) => s + (Number(m.revenue) || 0), 0);
      const effectiveAds = dailyAds > 0 ? dailyAds : mktAds;

      // Kiểm tra dữ liệu đã lưu theo từng tháng (shop_id__YYYY-MM)
      const matchedMonthEntries = monthsInWin.map(ym => ({ ym, data: map[`${sid}__${ym}`] })).filter(x => x.data);

      if (hasDailyChan) {
        sum.product_card += dailyCard;
        sum.video += dailyVid;
        sum.live += dailyLive;
        sum.affiliate += dailyAff;
        sum.ads += effectiveAds;
        if (shopRecs.some(r => r.ch_estimated)) usedEstimated = true;
        else usedExactDaily = true;
      } else if (matchedMonthEntries.length > 0) {
        usedMonthly = true;
        for (const { ym, data } of matchedMonthEntries) {
          // Nếu đang chọn trọn tháng -> lấy 100%; nếu chọn kỳ con trong tháng -> phân bổ theo tỷ trọng GMV của kỳ con trong tháng đó
          const yNum = Number(ym.slice(0, 4)), mNum = Number(ym.slice(5, 7));
          const mStart = `${ym}-01`;
          const mEnd = `${ym}-${String(new Date(yNum, mNum, 0).getDate()).padStart(2, '0')}`;
          let scale = 1;
          if (win.start > mStart || win.end < mEnd) {
            const winMonthGmv = shopRecs.filter(r => r.date.startsWith(ym)).reduce((s, r) => s + (Number(r.gmv) || 0), 0);
            const fullMonthGmv = (Store.state.data.records || []).filter(r => r.shop_id === sid && r.date.startsWith(ym)).reduce((s, r) => s + (Number(r.gmv) || 0), 0);
            scale = fullMonthGmv > 0 ? Math.min(1, winMonthGmv / fullMonthGmv) : 0;
            if (scale < 0.999) usedEstimated = true;
          }
          sum.product_card += Math.round((data.product_card || 0) * scale);
          sum.video += Math.round((data.video || 0) * scale);
          sum.live += Math.round((data.live || 0) * scale);
          sum.affiliate += Math.round((data.affiliate || 0) * scale);
          sum.ads += effectiveAds > 0 ? 0 : Math.round((data.ads || 0) * scale);
        }
        if (effectiveAds > 0) sum.ads += effectiveAds;
      } else if (sid === 'tiktok_api') {
        const ttOrders = (Store.state.data.orders || []).filter(o => {
          const d = String(o.time || '').slice(0, 10);
          return o.shop_id === 'tiktok_api' && d >= win.start && d <= win.end
            && o.status !== 'Đã hủy' && o.status !== 'Hoàn trả' && o.status !== 'Chưa thanh toán';
        });
        for (const o of ttOrders) {
          const g = Number(o.gmv) || 0;
          const src = String(o.source || '').toLowerCase();
          if (o.creator || src.includes('affiliate') || src.includes('liên kết')) sum.affiliate += g;
          else if (/\blive(stream)?\b/.test(src) && !src.includes('delivery')) sum.live += g;
          else if (/\bvideo\b/.test(src)) sum.video += g;
          else sum.product_card += g;
        }
        if (ttOrders.length > 0) usedOrderSource = true;
        sum.ads += effectiveAds;
      } else if (map[sid]) {
        const winGmv = shopRecs.reduce((s, r) => s + (Number(r.gmv) || 0), 0);
        const cs = map[sid];
        const csTotal = (cs.product_card || 0) + (cs.video || 0) + (cs.live || 0) + (cs.affiliate || 0);
        if (winGmv > 0 && csTotal > 0) {
          const allShopRecs = (Store.state.data.records || []).filter(r => r.shop_id === sid);
          const denomGmv = cs.period_gmv || allShopRecs.reduce((s, r) => s + (Number(r.gmv) || 0), 0) || csTotal;
          const ratio = Math.min(1, winGmv / Math.max(denomGmv, winGmv));
          sum.product_card += Math.round((cs.product_card || 0) * ratio);
          sum.video += Math.round((cs.video || 0) * ratio);
          sum.live += Math.round((cs.live || 0) * ratio);
          sum.affiliate += Math.round((cs.affiliate || 0) * ratio);
          sum.ads += effectiveAds > 0 ? effectiveAds : Math.round((cs.ads || 0) * ratio);
          if (ratio < 0.999) usedEstimated = true;
        } else {
          sum.ads += effectiveAds;
        }
      } else {
        sum.ads += effectiveAds;
      }
    }

    // Tổng hợp bảng so sánh Nguồn Doanh thu theo từng tháng đã lưu
    const monthlyMap = new Map();
    for (const [rawKey, val] of Object.entries(map)) {
      if (!rawKey.includes('__') || !val) continue;
      const [sid, ym] = rawKey.split('__');
      if (sf !== 'all' && sid !== sf) continue;
      if (!/^\d{4}-\d{2}$/.test(ym)) continue;
      const cur = monthlyMap.get(ym) || { ym, product_card: 0, affiliate: 0, video: 0, live: 0, ads: 0 };
      cur.product_card += Number(val.product_card) || 0;
      cur.affiliate += Number(val.affiliate) || 0;
      cur.video += Number(val.video) || 0;
      cur.live += Number(val.live) || 0;
      cur.ads += Number(val.ads) || 0;
      monthlyMap.set(ym, cur);
    }
    const monthlyRows = Array.from(monthlyMap.values()).sort((a, b) => b.ym.localeCompare(a.ym));

    const total = sum.product_card + sum.video + sum.live + sum.affiliate;
    const pct = (v) => total > 0 ? `${((v / total) * 100).toFixed(1)}%` : '0.0%';

    const noteParts = [];
    if (usedExactDaily) noteParts.push('dữ liệu theo ngày từ file Phân tích');
    if (usedMonthly) noteParts.push('dữ liệu đã lưu theo từng tháng');
    if (usedOrderSource) noteParts.push('nguồn đơn thực tế TikTok Shop trong kỳ');
    if (usedEstimated) noteParts.push('phân bổ theo tỷ trọng GMV cho kỳ con');

    container.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-sm font-bold text-slate-900">Doanh thu theo Nguồn</h3>
            <span class="px-2.5 py-0.5 rounded-full bg-brand-50 text-brand-700 text-[11px] font-semibold">${win.label}</span>
          </div>
          <div class="divide-y divide-slate-100 text-xs sm:text-sm">
            <div class="py-2.5 flex justify-between items-center"><span>Thẻ sản phẩm</span><span class="font-bold text-slate-900">${Store.fmtFullVND(sum.product_card)} <span class="text-[11px] font-normal text-slate-400">(${pct(sum.product_card)})</span></span></div>
            <div class="py-2.5 flex justify-between items-center"><span>Đối tác liên kết (Affiliate / KOC)</span><span class="font-bold text-violet-700">${Store.fmtFullVND(sum.affiliate)} <span class="text-[11px] font-normal text-slate-400">(${pct(sum.affiliate)})</span></span></div>
            <div class="py-2.5 flex justify-between items-center"><span>Video của người bán</span><span class="font-bold text-blue-700">${Store.fmtFullVND(sum.video)} <span class="text-[11px] font-normal text-slate-400">(${pct(sum.video)})</span></span></div>
            <div class="py-2.5 flex justify-between items-center"><span>Livestream của người bán</span><span class="font-bold text-slate-700">${Store.fmtFullVND(sum.live)} <span class="text-[11px] font-normal text-slate-400">(${pct(sum.live)})</span></span></div>
            <div class="py-2.5 flex justify-between items-center bg-amber-50/70 px-2 rounded-lg"><span class="font-semibold text-amber-900">Doanh thu có gắn Quảng cáo</span><span class="font-bold text-amber-900">${Store.fmtFullVND(sum.ads)}</span></div>
          </div>
          ${noteParts.length > 0 ? `<p class="text-[11px] text-slate-500 pt-1">Nguồn tính kỳ này: ${noteParts.join(' · ')}.</p>` : ''}
          ${total === 0 ? `<p class="text-xs text-slate-400">Chưa có dữ liệu nguồn doanh thu trong khung <strong>${win.label}</strong>. Bấm <strong>Nạp Excel Phân tích</strong> (file <code>shopee-shop-stats.xlsx</code> hoặc <code>Shop_Performance.xlsx</code>) của tháng này để lưu riêng theo từng tháng.</p>` : ''}
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h3 class="text-sm font-bold text-slate-900 mb-3">Tỷ trọng Nguồn Doanh thu (${win.label})</h3>
          <div class="relative h-64"><canvas id="an-chart-channel"></canvas></div>
        </div>
      </div>

      ${monthlyRows.length > 0 ? `
        <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden mt-5">
          <div class="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h3 class="text-sm font-bold text-slate-900">Bảng Nguồn Doanh thu theo từng Tháng (${monthlyRows.length} tháng đã nạp)</h3>
            <span class="text-[11px] text-slate-500">Nạp file tháng mới sẽ lưu tách riêng, không ghi đè tháng cũ</span>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-xs text-left border-collapse whitespace-nowrap">
              <thead class="bg-slate-50 text-slate-500 text-[11px] uppercase border-b border-slate-200">
                <tr>
                  <th class="py-2.5 px-4 font-semibold">Tháng</th>
                  <th class="py-2.5 px-4 font-semibold text-right">Thẻ sản phẩm</th>
                  <th class="py-2.5 px-4 font-semibold text-right">Affiliate / KOC</th>
                  <th class="py-2.5 px-4 font-semibold text-right">Video Shop</th>
                  <th class="py-2.5 px-4 font-semibold text-right">Livestream</th>
                  <th class="py-2.5 px-4 font-semibold text-right">Có gắn Ads</th>
                  <th class="py-2.5 px-4 font-semibold text-right">Tổng 4 nguồn</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                ${monthlyRows.map(r => {
                  const tot = r.product_card + r.affiliate + r.video + r.live;
                  return `
                    <tr class="hover:bg-slate-50">
                      <td class="py-2.5 px-4 font-bold text-slate-900">Tháng ${r.ym.slice(5, 7)}/${r.ym.slice(0, 4)}</td>
                      <td class="py-2.5 px-4 text-right font-medium text-slate-800">${Store.fmtFullVND(r.product_card)}</td>
                      <td class="py-2.5 px-4 text-right font-medium text-violet-700">${Store.fmtFullVND(r.affiliate)}</td>
                      <td class="py-2.5 px-4 text-right font-medium text-blue-700">${Store.fmtFullVND(r.video)}</td>
                      <td class="py-2.5 px-4 text-right font-medium text-slate-700">${Store.fmtFullVND(r.live)}</td>
                      <td class="py-2.5 px-4 text-right font-semibold text-amber-800">${Store.fmtFullVND(r.ads)}</td>
                      <td class="py-2.5 px-4 text-right font-bold text-slate-900">${Store.fmtFullVND(tot)}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      ` : ''}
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
