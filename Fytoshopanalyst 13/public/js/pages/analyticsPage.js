/**
 * PAGE 3: PHÂN TÍCH BÁN HÀNG (Viết lại chuẩn xác theo từng ngày — hỗ trợ nhiều tháng & 3 sàn)
 *   - Tab 3a: Phễu & Lưu lượng (Hiển thị -> Click -> Truy cập -> Đơn hàng -> Khách quay lại)
 *   - Tab 3b: Nguồn Doanh thu (Tính chính xác từng ngày YYYY-MM-DD, tách 3 sàn + bảng Ngày/Tuần/Tháng/Năm)
 *   - Tab 3c: Nhật ký Ngày (phân trang)
 */
window.OmniPages = window.OmniPages || {};

window.OmniPages.analytics = {
  detectShopFromFile(fileName, fallbackShop) {
    const fn = String(fileName || '').toLowerCase();
    if (fn.includes('shop_performance') || fn.includes('tiktok')) return 'tiktok_api';
    if (fn.includes('fytokeiko') || fn.includes('1148255286')) return 'shopee_api';
    if (fn.includes('fyto.chinhhang') || fn.includes('chinhhang') || fn.includes('760725242')) return 'shopee_manual';
    return fallbackShop && fallbackShop !== 'all' ? fallbackShop : null;
  },

  openImportShopModal(file, defaultShopId) {
    const Store = window.OmniStore;
    const modalRoot = document.getElementById('modal-root');
    if (!modalRoot) return;
    const shops = ['shopee_api', 'shopee_manual', 'tiktok_api'];
    modalRoot.innerHTML = `
      <div class="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
        <div class="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <h3 class="text-sm font-bold text-slate-900">Chọn gian hàng để nạp file</h3>
          <button type="button" data-close-modal class="p-1 rounded-lg hover:bg-slate-200 text-slate-500"><i data-lucide="x" class="w-4 h-4"></i></button>
        </div>
        <div class="p-4 space-y-3 text-xs">
          <div class="text-slate-600">File: <strong class="text-slate-900 break-all">${file.name}</strong></div>
          <div class="space-y-1.5">
            ${shops.map(sid => `
              <label class="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
                <input type="radio" name="imp-stats-shop" value="${sid}" ${sid === defaultShopId ? 'checked' : ''} class="text-brand-600" />
                <span class="font-semibold text-slate-800">${Store.SHOPS[sid].name}</span>
              </label>
            `).join('')}
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button type="button" data-close-modal class="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 font-semibold">Hủy</button>
            <button type="button" id="confirm-imp-stats" class="px-4 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white font-semibold">Nạp dữ liệu</button>
          </div>
        </div>
      </div>
    `;
    modalRoot.classList.remove('hidden');
    if (typeof lucide !== 'undefined') lucide.createIcons();
    const close = () => { modalRoot.classList.add('hidden'); modalRoot.innerHTML = ''; };
    modalRoot.querySelectorAll('[data-close-modal]').forEach(b => b.addEventListener('click', close));
    document.getElementById('confirm-imp-stats').addEventListener('click', () => {
      const picked = modalRoot.querySelector('input[name="imp-stats-shop"]:checked')?.value || 'shopee_manual';
      close();
      this.runImportFile(file, picked);
    });
  },

  runImportFile(file, shopId) {
    const Store = window.OmniStore;
    const rd = new FileReader();
    rd.onload = (ev) => {
      try {
        const days = window.OmniImporters.importStatsXlsx(ev.target.result, shopId, file.name);
        Store.showToast(`Đã nạp chính xác ${days} ngày cho ${Store.SHOPS[shopId].name}!`);
        window.OmniApp.renderCurrentPage();
      } catch (err) {
        Store.showToast(err.message || 'Lỗi đọc file phân tích.', 'error');
      }
    };
    rd.readAsArrayBuffer(file);
  },

  render(root) {
    const Store = window.OmniStore;
    const sub = Store.state.subTabs.analytics || 'funnel';
    const recs = Store.getFilteredRecords();

    root.innerHTML = `
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 class="text-lg sm:text-xl font-bold text-slate-900">Phân tích Bán hàng</h1>
          <p class="text-xs text-slate-500">Tổng hợp chính xác theo từng ngày từ file Phân tích · ${recs.length} dòng ngày</p>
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

  /**
   * Tính chính xác từng ngày một (YYYY-MM-DD) cho từng shop trong khoảng [winStart, winEnd].
   * Không bao giờ bỏ sót ngày ở tháng khác khi 1 tháng đã nạp file còn tháng khác chưa nạp.
   */
  computeChannelMetricsForWindow(winStart, winEnd, targetShops) {
    const Store = window.OmniStore;
    const map = Store.state.data.channelSummary || {};
    const allRecs = Store.state.data.records || [];
    const allOrders = Store.state.data.orders || [];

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
    const coverage = {}; // sid -> { exactDays, orderDays, monthlyFallback }
    let usedExactDaily = false;
    let usedOrderSource = false;
    let usedMonthly = false;

    for (const sid of targetShops) {
      coverage[sid] = { exactDays: 0, orderDays: 0, monthlyFallback: false };
      const recByDate = new Map();
      for (const r of allRecs) {
        if (r.shop_id === sid && r.date >= winStart && r.date <= winEnd) recByDate.set(r.date, r);
      }

      // Gom đơn TikTok theo ngày phòng trường hợp ngày đó chưa nạp Shop_Performance.xlsx
      const ttOrdersByDate = new Map();
      if (sid === 'tiktok_api') {
        for (const o of allOrders) {
          if (o.shop_id !== 'tiktok_api') continue;
          if (o.status === 'Đã hủy' || o.status === 'Hoàn trả' || o.status === 'Chưa thanh toán') continue;
          const d = String(o.time || '').slice(0, 10);
          if (!d || d < winStart || d > winEnd) continue;
          if (!ttOrdersByDate.has(d)) ttOrdersByDate.set(d, []);
          ttOrdersByDate.get(d).push(o);
        }
      }

      const missingMonths = new Set();
      let foundAnyDayForShop = false;

      for (const ymd of daysInWin) {
        const persisted = map[`${sid}__${ymd}`];
        const rec = recByDate.get(ymd);
        const hasRecChan = rec && !rec.ch_estimated && ((Number(rec.ch_product_card) || 0) + (Number(rec.ch_live) || 0) + (Number(rec.ch_video) || 0) + (Number(rec.ch_affiliate) || 0) + (Number(rec.ch_ads) || 0) > 0);

        if (persisted || hasRecChan) {
          const d = persisted || {
            product_card: rec.ch_product_card || 0,
            live: rec.ch_live || 0,
            video: rec.ch_video || 0,
            affiliate: rec.ch_affiliate || 0,
            ads: rec.ch_ads || 0,
            live_aff: rec.ch_live_aff,
            live_seller: rec.ch_live_seller,
            video_aff: rec.ch_video_aff,
            video_seller: rec.ch_video_seller
          };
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
          foundAnyDayForShop = true;
        } else if (sid === 'tiktok_api' && ttOrdersByDate.has(ymd)) {
          for (const o of ttOrdersByDate.get(ymd)) {
            const g = Number(o.gmv) || 0;
            const src = String(o.source || '').toLowerCase();
            if (o.creator || src.includes('affiliate') || src.includes('liên kết')) {
              sum.affiliate += g;
              sum.video_aff += g;
            } else if (/\blive(stream)?\b/.test(src) && !src.includes('delivery')) {
              sum.live += g;
              sum.live_seller += g;
            } else if (/\bvideo\b/.test(src)) {
              sum.video += g;
              sum.video_seller += g;
            } else {
              sum.product_card += g;
            }
          }
          coverage[sid].orderDays += 1;
          usedOrderSource = true;
          foundAnyDayForShop = true;
        } else {
          missingMonths.add(ymd.slice(0, 7));
        }
      }

      // Chỉ fallback theo tháng nếu tháng đó chưa có bất kỳ ngày chi tiết nào cho shop này
      if (!foundAnyDayForShop) {
        for (const ym of missingMonths) {
          const mData = map[`${sid}__${ym}`];
          if (!mData) continue;
          const yNum = Number(ym.slice(0, 4)), mNum = Number(ym.slice(5, 7));
          const mStart = `${ym}-01`;
          const mEnd = `${ym}-${String(new Date(yNum, mNum, 0).getDate()).padStart(2, '0')}`;
          let scale = 1;
          if (winStart > mStart || winEnd < mEnd) {
            const winMonthGmv = Array.from(recByDate.values()).filter(r => r.date.startsWith(ym)).reduce((s, r) => s + (Number(r.gmv) || 0), 0);
            const fullMonthGmv = allRecs.filter(r => r.shop_id === sid && r.date.startsWith(ym)).reduce((s, r) => s + (Number(r.gmv) || 0), 0);
            scale = fullMonthGmv > 0 ? Math.min(1, winMonthGmv / fullMonthGmv) : 0;
          }
          sum.product_card += Math.round((mData.product_card || 0) * scale);
          sum.live += Math.round((mData.live || 0) * scale);
          sum.video += Math.round((mData.video || 0) * scale);
          sum.affiliate += Math.round((mData.affiliate || 0) * scale);
          sum.ads += Math.round((mData.ads || 0) * scale);
          sum.live_aff += Math.round((mData.live_aff || 0) * scale);
          sum.live_seller += Math.round((mData.live_seller ?? mData.live ?? 0) * scale);
          sum.video_aff += Math.round((mData.video_aff ?? mData.affiliate ?? 0) * scale);
          sum.video_seller += Math.round((mData.video_seller ?? mData.video ?? 0) * scale);
          coverage[sid].monthlyFallback = true;
          usedMonthly = true;
        }
      }
    }

    return { sum, coverage, usedExactDaily, usedOrderSource, usedMonthly };
  },

  renderChannels(container, recs) {
    const Store = window.OmniStore;
    const sf = Store.state.filters.shop;
    const win = Store.getActiveTimeWindow();
    const map = Store.state.data.channelSummary || {};
    const targetShops = sf === 'all' ? ['shopee_api', 'shopee_manual', 'tiktok_api'] : [sf];

    const { sum, coverage, usedExactDaily, usedOrderSource, usedMonthly } = this.computeChannelMetricsForWindow(win.start, win.end, targetShops);

    const noteParts = [];
    if (usedExactDaily) noteParts.push('dữ liệu gốc từng ngày từ file Phân tích');
    if (usedOrderSource) noteParts.push('nguồn đơn TikTok Shop cho ngày chưa nạp file');
    if (usedMonthly) noteParts.push('dữ liệu tổng tháng cũ');

    // Badge trạng thái dữ liệu của từng shop trong kỳ đang xem
    const covBadges = targetShops.map(sid => {
      const meta = Store.SHOPS[sid];
      const c = coverage[sid];
      if (c.exactDays > 0) {
        return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200"><span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>${meta.name}: ${c.exactDays} ngày chuẩn</span>`;
      }
      if (c.orderDays > 0) {
        return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-200"><span class="w-1.5 h-1.5 rounded-full bg-amber-500"></span>${meta.name}: ${c.orderDays} ngày từ đơn API</span>`;
      }
      if (c.monthlyFallback) {
        return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200">${meta.name}: tổng tháng cũ</span>`;
      }
      return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-rose-50 text-rose-600 border border-rose-200">${meta.name}: chưa nạp file kỳ này</span>`;
    }).join('');

    // Bảng chi tiết theo Ngày / Tuần / Tháng / Năm (tính từ dữ liệu ngày gốc YYYY-MM-DD)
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
    const monthlyFallback = new Map();
    for (const [rawKey, val] of Object.entries(map)) {
      if (!rawKey.includes('__') || !val) continue;
      const [sid, period] = rawKey.split('__');
      if (sid.endsWith('_split')) continue;
      if (sf !== 'all' && sid !== sf) continue;
      if (/^\d{4}-\d{2}-\d{2}$/.test(period)) {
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
      } else if (/^\d{4}-\d{2}$/.test(period)) {
        const curM = monthlyFallback.get(period) || { period, product_card: 0, affiliate: 0, video: 0, live: 0, ads: 0, live_aff: 0, live_seller: 0, video_aff: 0, video_seller: 0 };
        curM.product_card += Number(val.product_card) || 0;
        curM.affiliate += Number(val.affiliate) || 0;
        curM.video += Number(val.video) || 0;
        curM.live += Number(val.live) || 0;
        curM.ads += Number(val.ads) || 0;
        curM.live_aff += Number(val.live_aff) || 0;
        curM.live_seller += val.live_seller !== undefined ? (Number(val.live_seller) || 0) : (Number(val.live) || 0);
        curM.video_aff += val.video_aff !== undefined ? (Number(val.video_aff) || 0) : (Number(val.affiliate) || 0);
        curM.video_seller += val.video_seller !== undefined ? (Number(val.video_seller) || 0) : (Number(val.video) || 0);
        monthlyFallback.set(period, curM);
      }
    }

    const groupedMap = new Map();
    const hasExactDailyRows = dailyBucket.size > 0;
    const sourceRows = hasExactDailyRows ? Array.from(dailyBucket.values()) : Array.from(monthlyFallback.values());

    for (const r of sourceRows) {
      let gKey = r.period;
      let gLabel = r.period;
      if (hasExactDailyRows) {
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
      } else {
        if (gran === 'year') {
          gKey = r.period.slice(0, 4);
          gLabel = `Năm ${r.period.slice(0, 4)}`;
        } else {
          gKey = r.period;
          gLabel = `Tháng ${r.period.slice(5, 7)}/${r.period.slice(0, 4)}`;
        }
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
            <span class="text-[11px] text-slate-500">${hasExactDailyRows ? 'Cộng dồn trực tiếp từ các ngày đã nạp file' : 'Tổng hợp từ dữ liệu tháng đã nạp'}</span>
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
        <div class="flex flex-wrap gap-1.5 mb-3">${covBadges}</div>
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
            ${noteParts.length > 0 ? `<p class="text-[11px] text-slate-500 pt-1">Nguồn tính kỳ này: ${noteParts.join(' · ')}.</p>` : ''}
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
      <div class="flex flex-wrap gap-1.5 mb-3">${covBadges}</div>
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
          ${noteParts.length > 0 ? `<p class="text-[11px] text-slate-500 pt-1">Nguồn tính kỳ này: ${noteParts.join(' · ')}.</p>` : ''}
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
