/**
 * PAGE: QUẢNG CÁO & KOC (Shopee Ads + TikTok GMV Max + Booking KOC / Affiliate)
 * - Header Strip gọn 1 dòng (không lặp KPI giữa 3 subtab)
 * - Tab 1: Chiến dịch & Chi phí (kiểm soát ngân sách & tỷ lệ đạt hòa vốn)
 * - Tab 2: Khung giờ vàng & Tối ưu (Top 3 xếp dọc + Bản đồ nhiệt ROAS 24h + Biểu đồ đường nổi trên cột + Bảng 6 ca giờ)
 * - Tab 3: Biểu đồ Hiệu quả (3 thẻ chẩn đoán nhanh + 2 biểu đồ chiến dịch)
 */
window.OmniPages = window.OmniPages || {};

window.OmniPages.marketing = {
  CHANNELS: ['Shopee Ads', 'TikTok GMV Max', 'Booking KOC', 'Affiliate'],
  _hourlyCache: {},
  _hourlyMode: 'roas',

  getFilteredLogs() {
    const Store = window.OmniStore;
    const sf = Store.state.filters.shop;
    const win = Store.getActiveTimeWindow();
    const logs = Store.state.data.marketingLogs || [];
    const apiBest = new Map();
    const out = [];
    for (const l of logs) {
      if (!l) continue;
      const inTime = !l.date || (l.date >= win.start && l.date <= win.end);
      const inShop = sf === 'all' || l.shop_id === sf;
      if (!inTime || !inShop) continue;
      const isApiDaily = String(l.id || '').startsWith('ads_api_') || String(l.campaign || '') === 'Tổng Shopee Ads theo ngày (API)';
      if (isApiDaily && l.shop_id && l.date) {
        const k = `${l.shop_id}_${l.date}`;
        const prev = apiBest.get(k);
        const curScore = (Number(l.spend) || 0) + (Number(l.revenue) || 0) * 0.001;
        const prevScore = prev ? ((Number(prev.spend) || 0) + (Number(prev.revenue) || 0) * 0.001) : -1;
        if (!prev || curScore > prevScore) apiBest.set(k, l);
      } else {
        out.push(l);
      }
    }
    return [...apiBest.values(), ...out];
  },

  computeBreakEvenRoas() {
    const Store = window.OmniStore;
    const isCancelled = (st) => st === 'Đã hủy' || st === 'Trả hàng/Hoàn tiền';
    const allOrders = Store.getFilteredOrders ? Store.getFilteredOrders() : [];
    const validOrders = allOrders.filter(o => !isCancelled(o.status));
    const shopRecs = Store.getFilteredRecords();
    const totalShopGmv = Store.aggregateRecords(shopRecs).gmv || validOrders.reduce((s, o) => s + (Number(o.gmv) || 0), 0);
    const totalPlatformFee = validOrders.reduce((s, o) => s + (Number(o.fixed_fee) || 0) + (Number(o.pay_fee) || 0) + (Number(o.service_fee) || 0) + (Number(o.aff_fee) || 0), 0);

    const masterById = new Map((Store.state.data.masterProducts || []).map(m => [m.id, m]));
    let totalCogs = 0;
    let cogsCoveredGmv = 0;
    for (const o of validOrders) {
      const items = Array.isArray(o.items) && o.items.length ? o.items : [{ sku_id: o.sku_id, product: o.product, variant: '', qty: o.qty || 1, gmv: o.gmv || 0 }];
      let ordCogs = 0;
      for (const it of items) {
        if (Store.isGiftItem && Store.isGiftItem(it.product, it.variant)) continue;
        const skuObj = Store.findMatchingSku ? Store.findMatchingSku(o.shop_id, it.sku_id, it.product, it.variant) : null;
        const master = skuObj && skuObj.master_id ? masterById.get(skuObj.master_id) : null;
        const unitCogs = Number(master?.cogs ?? skuObj?.cogs ?? 0) || 0;
        const packQty = Number(skuObj?.pack_qty) || (Store.detectPackQty ? Store.detectPackQty(it.product, it.variant) : 1) || 1;
        if (unitCogs > 0) ordCogs += unitCogs * (Number(it.qty) || 1) * packQty;
      }
      if (ordCogs > 0) {
        totalCogs += ordCogs;
        cogsCoveredGmv += Number(o.gmv) || 0;
      }
    }
    const feeRate = totalShopGmv > 0 ? (totalPlatformFee / totalShopGmv) : 0.14;
    const cogsRate = cogsCoveredGmv > 0 ? (totalCogs / cogsCoveredGmv) : 0.45;
    const contribMargin = Math.max(0.15, Math.min(0.85, 1 - feeRate - cogsRate));
    return {
      breakEvenRoas: +(1 / contribMargin).toFixed(2),
      totalShopGmv,
      contribMargin
    };
  },

  render(root) {
    const Store = window.OmniStore;
    const sub = Store.state.subTabs.marketing || 'ledger';
    const sf = Store.state.filters.shop || 'all';
    const isTikTok = sf === 'tiktok_api';
    const win = Store.getActiveTimeWindow();
    const logs = this.getFilteredLogs();

    const totalSpend = logs.reduce((s, l) => s + (Number(l.spend) || 0), 0);
    const totalRev = logs.reduce((s, l) => s + (Number(l.revenue) || 0), 0);
    const totalImp = logs.reduce((s, l) => s + (Number(l.impressions) || 0), 0);
    const totalClicks = logs.reduce((s, l) => s + (Number(l.clicks) || 0), 0);
    const totalConv = logs.reduce((s, l) => s + (Number(l.conversions) || 0), 0);
    const totalSold = logs.reduce((s, l) => s + (Number(l.sold_units) || 0), 0);

    const roas = totalSpend > 0 ? totalRev / totalSpend : 0;
    const acos = totalRev > 0 ? (totalSpend / totalRev) * 100 : 0;
    const ctr = totalImp > 0 ? (totalClicks / totalImp) * 100 : 0;
    const cpo = totalConv > 0 ? totalSpend / totalConv : 0;
    const aovAds = totalConv > 0 ? totalRev / totalConv : 0;

    const { breakEvenRoas, totalShopGmv } = this.computeBreakEvenRoas();
    const cir = totalShopGmv > 0 ? (totalSpend / totalShopGmv) * 100 : 0;

    const strip4 = isTikTok ? `
      <div class="px-4 py-3">
        <div class="text-[11px] font-medium text-slate-500">Chi phí / Đơn (CPO)</div>
        <div class="text-base font-bold text-slate-900 mt-0.5 tabular-nums">${cpo > 0 ? Store.fmtVND(cpo) : '—'}</div>
        <div class="text-[11px] text-slate-400">AOV Ads: ${aovAds > 0 ? Store.fmtVND(aovAds) : '—'}</div>
      </div>
    ` : `
      <div class="px-4 py-3">
        <div class="text-[11px] font-medium text-slate-500">Click · CTR · CPO</div>
        <div class="text-base font-bold text-slate-900 mt-0.5 tabular-nums">${totalClicks.toLocaleString('vi-VN')} <span class="text-xs font-semibold text-brand-700">· ${ctr.toFixed(2)}%</span></div>
        <div class="text-[11px] text-slate-400">CPO: ${cpo > 0 ? Store.fmtVND(cpo) : '—'} / đơn</div>
      </div>
    `;

    root.innerHTML = `
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 class="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">Quảng cáo &amp; KOC</h1>
          <p class="text-xs text-slate-500">Kỳ báo cáo: <strong>${win.label}</strong> · Đồng bộ tự động Shopee Ads &amp; TikTok GMV Max</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <div class="inline-flex bg-slate-200/70 p-1 rounded-xl" id="mkt-subtabs">
            <button type="button" data-sub="ledger" class="subtab-btn ${sub === 'ledger' ? 'active' : 'text-slate-600'} px-3 py-1.5 rounded-lg text-xs transition">Chiến dịch &amp; Chi phí</button>
            <button type="button" data-sub="golden_hours" class="subtab-btn ${sub === 'golden_hours' ? 'active' : 'text-slate-600'} px-3 py-1.5 rounded-lg text-xs transition">Khung giờ vàng &amp; Tối ưu</button>
            <button type="button" data-sub="charts" class="subtab-btn ${sub === 'charts' ? 'active' : 'text-slate-600'} px-3 py-1.5 rounded-lg text-xs transition">Biểu đồ Hiệu quả</button>
          </div>
          <div class="relative" id="add-mkt-wrap">
            <button type="button" id="btn-add-mkt-menu" class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold shadow-sm transition">
              <i data-lucide="plus" class="w-3.5 h-3.5"></i> Thêm chi phí
              <i data-lucide="chevron-down" class="w-3.5 h-3.5"></i>
            </button>
            <div id="add-mkt-dropdown" class="hidden absolute right-0 mt-1.5 z-40 w-52 bg-white rounded-xl border border-slate-200 shadow-xl py-1.5 text-xs">
              <button type="button" id="opt-mkt-csv" class="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 flex items-center gap-2 text-slate-800 font-medium">
                <i data-lucide="file-spreadsheet" class="w-3.5 h-3.5 text-orange-600"></i> Nhập file Ads Shopee / TikTok
              </button>
              <button type="button" id="opt-mkt-manual" class="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 flex items-center gap-2 text-slate-800 font-medium">
                <i data-lucide="edit-3" class="w-3.5 h-3.5 text-brand-600"></i> Nhập thủ công Ads / KOC
              </button>
            </div>
          </div>
        </div>
      </div>

      <div class="flex items-center justify-between gap-2">
        ${window.OmniApp.renderShopSelectHtml('auto')}
      </div>

      <!-- Compact Single Header Strip (No Duplicate KPI Cards across Tabs) -->
      <div class="bg-white rounded-2xl border border-slate-200/80 shadow-sm grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
        <div class="px-4 py-3">
          <div class="text-[11px] font-medium text-slate-500">Chi phí Ads &amp; KOC</div>
          <div class="text-base font-bold text-rose-600 mt-0.5 tabular-nums">${Store.fmtFullVND(totalSpend)}</div>
          <div class="text-[11px] text-slate-400">CIR / TACOS: <strong class="text-slate-600">${cir.toFixed(1)}%</strong> GMV</div>
        </div>
        <div class="px-4 py-3">
          <div class="text-[11px] font-medium text-slate-500">Doanh số Quảng cáo</div>
          <div class="text-base font-bold text-emerald-700 mt-0.5 tabular-nums">${Store.fmtFullVND(totalRev)}</div>
          <div class="text-[11px] text-slate-400">${totalConv.toLocaleString('vi-VN')} đơn · ${totalSold.toLocaleString('vi-VN')} SP</div>
        </div>
        <div class="px-4 py-3">
          <div class="flex items-center justify-between gap-1">
            <span class="text-[11px] font-medium text-slate-500">ROAS · ACOS</span>
            ${roas > 0 ? `<span class="px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${roas >= breakEvenRoas ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}">${roas >= breakEvenRoas ? 'Vượt lãi' : 'Dưới hòa vốn'}</span>` : ''}
          </div>
          <div class="text-base font-bold text-brand-700 mt-0.5 tabular-nums">${roas.toFixed(2)}x <span class="text-[11px] font-normal text-slate-400">/ hòa vốn ${breakEvenRoas}x</span></div>
          <div class="text-[11px] text-slate-400">ACOS: ${acos.toFixed(1)}%</div>
        </div>
        ${strip4}
      </div>

      <div id="mkt-sub-body"></div>
    `;

    root.querySelector('#mkt-subtabs').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-sub]');
      if (!btn) return;
      Store.state.subTabs.marketing = btn.dataset.sub;
      Store.state.pagination.marketing = 1;
      window.OmniApp.renderCurrentPage();
    });

    const ddBtn = document.getElementById('btn-add-mkt-menu');
    const ddMenu = document.getElementById('add-mkt-dropdown');
    if (ddBtn && ddMenu) {
      ddBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        ddMenu.classList.toggle('hidden');
      });
      document.addEventListener('click', () => ddMenu.classList.add('hidden'));
      document.getElementById('opt-mkt-csv').addEventListener('click', () => {
        ddMenu.classList.add('hidden');
        this.openCsvModal();
      });
      document.getElementById('opt-mkt-manual').addEventListener('click', () => {
        ddMenu.classList.add('hidden');
        this.openModal(-1);
      });
    }

    const body = document.getElementById('mkt-sub-body');
    if (sub === 'golden_hours') this.renderGoldenHours(body, breakEvenRoas);
    else if (sub === 'charts') this.renderCharts(body, logs, breakEvenRoas);
    else this.renderLedger(body, logs, breakEvenRoas);
  },

  renderLedger(container, logs, breakEvenRoas = 2.5) {
    const Store = window.OmniStore;
    const { PAGE_SIZE } = window.OmniConfig;
    const chFilter = Store.state.filters.mktChannel || 'all';
    const q = (Store.state.filters.mktSearch || '').trim().toLowerCase();

    const filtered = logs
      .filter(l => (chFilter === 'all' || l.channel === chFilter) && (!q || String(l.campaign || '').toLowerCase().includes(q)))
      .sort((a, b) => (Number(b.spend) || 0) - (Number(a.spend) || 0) || String(b.date || '').localeCompare(String(a.date || '')));

    const withSpend = filtered.filter(l => (Number(l.spend) || 0) > 0);
    const profitableCount = withSpend.filter(l => ((Number(l.revenue) || 0) / Number(l.spend)) >= breakEvenRoas).length;
    const profitablePct = withSpend.length > 0 ? Math.round((profitableCount / withSpend.length) * 100) : 0;

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const page = Math.min(Store.state.pagination.marketing || 1, totalPages);
    Store.state.pagination.marketing = page;
    const slice = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    container.innerHTML = `
      <div class="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div class="p-4 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <input id="mkt-search" type="text" value="${Store.state.filters.mktSearch || ''}" placeholder="Tìm tên chiến dịch hoặc KOC..." class="text-xs border border-slate-200 rounded-lg px-3 py-1.5 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 w-60" />
            <select id="mkt-ch-filter" class="text-xs border border-slate-200 rounded-lg px-3 py-1.5 bg-slate-50 font-medium text-slate-700">
              <option value="all" ${chFilter === 'all' ? 'selected' : ''}>Tất cả kênh</option>
              ${this.CHANNELS.map(c => `<option value="${c}" ${chFilter === c ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
          </div>
          <div class="flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <span><strong>${filtered.length}</strong> dòng chi phí</span>
            ${withSpend.length > 0 ? `<span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold">${profitableCount}/${withSpend.length} đạt hòa vốn (${profitablePct}%)</span>` : ''}
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs sm:text-sm border-collapse tabular-nums">
            <thead>
              <tr class="bg-slate-50 text-slate-500 text-[11px] uppercase border-b border-slate-200">
                <th class="py-3 px-4 font-semibold">Ngày</th>
                <th class="py-3 px-3 font-semibold">Gian hàng</th>
                <th class="py-3 px-3 font-semibold">Tên Chiến dịch / KOC</th>
                <th class="py-3 px-3 font-semibold text-right">Xem · Click · CTR</th>
                <th class="py-3 px-3 font-semibold text-right">Đơn · SL</th>
                <th class="py-3 px-3 font-semibold text-right">Chi phí</th>
                <th class="py-3 px-3 font-semibold text-right">Doanh số</th>
                <th class="py-3 px-3 font-semibold text-right">ROAS · ACOS</th>
                <th class="py-3 px-3 font-semibold text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody id="mkt-tbody" class="divide-y divide-slate-100">
              ${slice.length === 0 ? `<tr><td colspan="9" class="py-10 text-center text-slate-400">Chưa có dữ liệu quảng cáo trong kỳ này. Bấm <strong>+ Thêm chi phí</strong> hoặc đồng bộ ở mục <strong>Kết nối</strong>.</td></tr>` : slice.map(l => {
                const origIdx = (Store.state.data.marketingLogs || []).indexOf(l);
                const meta = Store.SHOPS[l.shop_id] || Store.SHOPS.shopee_manual;
                const roas = l.spend > 0 ? l.revenue / l.spend : 0;
                const acos = l.revenue > 0 ? (l.spend / l.revenue) * 100 : 0;
                const ctr = l.impressions > 0 ? (l.clicks / l.impressions) * 100 : 0;
                return `
                  <tr class="hover:bg-slate-50">
                    <td class="py-2.5 px-4 whitespace-nowrap text-xs text-slate-600">${l.date ? l.date.split('-').reverse().join('/') : '—'}</td>
                    <td class="py-2.5 px-3 whitespace-nowrap">
                      <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${meta.badgeBg} ${meta.badgeText}">${meta.name}</span>
                      <div class="text-[10px] text-violet-700 font-semibold mt-0.5">${l.channel}</div>
                    </td>
                    <td class="py-2.5 px-3 font-medium text-slate-900 max-w-xs">
                      <div class="line-clamp-2">${l.campaign || '—'}</div>
                      ${l.bid_type ? `<div class="text-[10px] text-slate-400 mt-0.5">${l.bid_type}</div>` : ''}
                    </td>
                    <td class="py-2.5 px-3 text-right whitespace-nowrap text-xs text-slate-600">
                      ${l.impressions > 0 ? `${l.impressions.toLocaleString('vi-VN')} · ${l.clicks} <div class="text-[10px] text-slate-400">CTR ${ctr.toFixed(2)}%</div>` : '—'}
                    </td>
                    <td class="py-2.5 px-3 text-right whitespace-nowrap text-xs font-semibold text-slate-700">
                      ${l.conversions > 0 ? `${l.conversions} đơn<div class="text-[10px] text-slate-400 font-normal">${l.sold_units || l.conversions} SP</div>` : '0'}
                    </td>
                    <td class="py-2.5 px-3 text-right whitespace-nowrap font-semibold text-rose-600">${Store.fmtFullVND(l.spend)}</td>
                    <td class="py-2.5 px-3 text-right whitespace-nowrap font-semibold text-emerald-700">${Store.fmtFullVND(l.revenue)}</td>
                    <td class="py-2.5 px-3 text-right whitespace-nowrap">
                      <div class="font-bold ${roas >= breakEvenRoas ? 'text-emerald-700' : roas > 0 ? 'text-rose-600' : 'text-slate-400'}">${roas.toFixed(2)}x</div>
                      <div class="text-[10px] text-slate-400">ACOS ${acos.toFixed(1)}%</div>
                    </td>
                    <td class="py-2.5 px-3 text-center whitespace-nowrap">
                      <button type="button" data-medit="${origIdx}" class="text-brand-600 hover:bg-brand-50 px-2 py-1 rounded text-xs font-semibold">Sửa</button>
                      <button type="button" data-mdel="${origIdx}" class="text-rose-600 hover:bg-rose-50 px-2 py-1 rounded text-xs font-semibold">Xóa</button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>

        <div class="px-4 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs">
          <span class="text-slate-500">Trang ${page} / ${totalPages}</span>
          <div class="flex gap-1.5">
            <button type="button" id="mk-prev" ${page <= 1 ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40">Trước</button>
            <button type="button" id="mk-next" ${page >= totalPages ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40">Sau</button>
          </div>
        </div>
      </div>
    `;

    Store.bindSearchDebounce(document.getElementById('mkt-search'), (val) => {
      Store.state.filters.mktSearch = val;
      Store.state.pagination.marketing = 1;
      this.renderLedger(container, logs, breakEvenRoas);
    });
    document.getElementById('mkt-ch-filter').addEventListener('change', (e) => {
      Store.state.filters.mktChannel = e.target.value;
      Store.state.pagination.marketing = 1;
      this.renderLedger(container, logs, breakEvenRoas);
    });
    document.getElementById('mk-prev').addEventListener('click', () => {
      if ((Store.state.pagination.marketing || 1) > 1) { Store.state.pagination.marketing--; this.renderLedger(container, logs, breakEvenRoas); }
    });
    document.getElementById('mk-next').addEventListener('click', () => {
      if ((Store.state.pagination.marketing || 1) < totalPages) { Store.state.pagination.marketing++; this.renderLedger(container, logs, breakEvenRoas); }
    });

    document.getElementById('mkt-tbody').addEventListener('click', (e) => {
      const ed = e.target.closest('button[data-medit]');
      if (ed) return this.openModal(Number(ed.dataset.medit));
      const dl = e.target.closest('button[data-mdel]');
      if (dl) {
        const idx = Number(dl.dataset.mdel);
        Store.state.data.marketingLogs.splice(idx, 1);
        Store.saveData(Store.state.data);
        Store.showToast('Đã xóa khoản chi phí Marketing!', 'info');
        window.OmniApp.renderCurrentPage();
      }
    });
  },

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
            <p class="text-xs text-slate-500 mt-0.5">Phân loại ca giờ nên đẩy thầu, giữ ổn định hay hạ thầu (ngưỡng hòa vốn ước tính ${breakEvenRoas}x)</p>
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
  },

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
          <div class="text-sm font-bold text-slate-900 mt-1 truncate">${bestRoasCamp ? shortName(bestRoasCamp.campaign) : '—'}</div>
          <div class="text-xs text-slate-500 mt-0.5 tabular-nums">${bestRoasCamp ? `ROAS <strong>${(bestRoasCamp.revenue / bestRoasCamp.spend).toFixed(2)}x</strong> · ${Store.fmtVND(bestRoasCamp.revenue)}` : 'Chưa có dữ liệu'}</div>
        </div>
        <div class="bg-white rounded-2xl border border-slate-200/80 border-t-2 border-t-rose-500 p-4 shadow-sm">
          <div class="text-[11px] font-bold text-rose-700 uppercase tracking-wide">Chi tiêu lớn nhất</div>
          <div class="text-sm font-bold text-slate-900 mt-1 truncate">${topSpendCamp ? shortName(topSpendCamp.campaign) : '—'}</div>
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
          <h3 class="text-sm font-bold text-slate-900">Chi phí &amp; Doanh số theo Chiến dịch</h3>
          <p class="text-xs text-slate-500 mb-3">Đơn vị: nghìn VNĐ</p>
          <div class="relative h-80"><canvas id="mkt-chart-camp"></canvas></div>
        </div>
        <div class="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <h3 class="text-sm font-bold text-slate-900">ROAS theo Chiến dịch</h3>
          <p class="text-xs text-slate-500 mb-3">Tỷ suất hoàn vốn quảng cáo từng chiến dịch</p>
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
  },

  openCsvModal() {
    const Store = window.OmniStore;
    const Imp = window.OmniImporters;

    window.OmniApp.openModal(`
      <div class="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
        <div class="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <h3 class="text-sm font-bold text-slate-900">Nhập báo cáo Quảng cáo Shopee &amp; TikTok</h3>
          <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500"><i data-lucide="x" class="w-4 h-4"></i></button>
        </div>
        <div class="p-5 space-y-4 text-xs">
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Gian hàng</label>
            <select id="ads-csv-shop" class="w-full border border-slate-200 rounded-lg px-3 py-2 bg-slate-50 font-semibold">
              <option value="">Tự nhận diện theo Mã Người bán trong file</option>
              <option value="shopee_api">Shopee Thường</option>
              <option value="shopee_manual">Shopee Mall</option>
              <option value="tiktok_api">TikTok Shop</option>
            </select>
          </div>
          <label class="block border-2 border-dashed border-orange-300 hover:border-orange-500 rounded-xl p-6 text-center cursor-pointer transition bg-orange-50/40">
            <i data-lucide="upload" class="w-6 h-6 text-orange-600 mx-auto mb-2"></i>
            <div class="font-semibold text-slate-800">Chọn file CSV hoặc Excel Quảng cáo Shopee</div>
            <div class="text-[11px] text-slate-500 mt-1">Hỗ trợ CSV Dịch vụ Hiển thị Shopee và Excel Campaign overview data TikTok</div>
            <input type="file" id="ads-csv-file" accept=".csv,.xlsx,.xls" class="hidden" />
          </label>
          <div class="flex justify-end pt-2 border-t border-slate-100">
            <button type="button" data-close-modal class="px-4 py-1.5 rounded-lg border border-slate-200 text-slate-600 font-medium">Đóng</button>
          </div>
        </div>
      </div>
    `);

    document.getElementById('ads-csv-file').addEventListener('change', (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const shopOverride = document.getElementById('ads-csv-shop').value;
      const isCsv = f.name.toLowerCase().endsWith('.csv');
      const rd = new FileReader();
      rd.onload = (ev) => {
        try {
          const res = Imp.importShopeeAdsFile(ev.target.result, isCsv, shopOverride);
          window.OmniApp.closeModal();
          Store.showToast(`Đã nạp ${res.count} chiến dịch quảng cáo ngày ${res.date.split('-').reverse().join('/')}!`);
          window.OmniApp.syncTimeUI();
          window.OmniApp.renderCurrentPage();
        } catch (err) {
          Store.showToast(err.message || 'Không đọc được file quảng cáo.', 'error');
        }
      };
      if (isCsv) rd.readAsText(f, 'UTF-8');
      else rd.readAsArrayBuffer(f);
    });
  },

  openModal(editIdx) {
    const Store = window.OmniStore;
    const isEdit = editIdx >= 0 && Store.state.data.marketingLogs[editIdx];
    const today = new Date().toISOString().slice(0, 10);
    const defaultShop = Store.state.filters.shop !== 'all' ? Store.state.filters.shop : 'shopee_manual';
    const item = isEdit
      ? Store.state.data.marketingLogs[editIdx]
      : { id: '', date: today, shop_id: defaultShop, channel: 'Shopee Ads', campaign: '', spend: 0, revenue: 0, impressions: 0, clicks: 0, conversions: 0, sold_units: 0, note: '' };

    window.OmniApp.openModal(`
      <div class="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
        <div class="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <h3 class="text-sm font-bold text-slate-900">${isEdit ? 'Sửa chi phí Marketing' : 'Thêm chi phí Quảng cáo / KOC'}</h3>
          <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500"><i data-lucide="x" class="w-4 h-4"></i></button>
        </div>
        <form id="modal-mkt-form" class="p-5 space-y-3 text-xs">
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Ngày *</label>
              <input type="date" id="mk-date" required value="${item.date || today}" class="w-full border border-slate-200 rounded-lg px-3 py-2" />
            </div>
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Gian hàng *</label>
              <select id="mk-shop" class="w-full border border-slate-200 rounded-lg px-3 py-2 bg-slate-50">
                <option value="shopee_api" ${item.shop_id === 'shopee_api' ? 'selected' : ''}>Shopee Thường</option>
                <option value="shopee_manual" ${item.shop_id === 'shopee_manual' ? 'selected' : ''}>Shopee Mall</option>
                <option value="tiktok_api" ${item.shop_id === 'tiktok_api' ? 'selected' : ''}>TikTok Shop</option>
              </select>
            </div>
          </div>
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Kênh Marketing *</label>
            <select id="mk-channel" class="w-full border border-slate-200 rounded-lg px-3 py-2 bg-slate-50">
              ${this.CHANNELS.map(c => `<option value="${c}" ${item.channel === c ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Tên chiến dịch hoặc KOC *</label>
            <input type="text" id="mk-camp" required value="${item.campaign || ''}" placeholder="VD: GMV Max Bronchokid / Booking KOC" class="w-full border border-slate-200 rounded-lg px-3 py-2" />
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Chi phí bỏ ra *</label>
              <input type="number" id="mk-spend" min="0" required value="${Math.round(Number(item.spend) || 0)}" class="w-full border border-slate-200 rounded-lg px-3 py-2" />
            </div>
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Doanh số ghi nhận</label>
              <input type="number" id="mk-rev" min="0" value="${Math.round(Number(item.revenue) || 0)}" class="w-full border border-slate-200 rounded-lg px-3 py-2" />
            </div>
          </div>
          <div class="grid grid-cols-3 gap-2">
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Lượt xem</label>
              <input type="number" id="mk-imp" min="0" value="${Math.round(Number(item.impressions) || 0)}" class="w-full border border-slate-200 rounded-lg px-2.5 py-2" />
            </div>
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Lượt click</label>
              <input type="number" id="mk-click" min="0" value="${Math.round(Number(item.clicks) || 0)}" class="w-full border border-slate-200 rounded-lg px-2.5 py-2" />
            </div>
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Chuyển đổi</label>
              <input type="number" id="mk-conv" min="0" value="${Math.round(Number(item.conversions) || 0)}" class="w-full border border-slate-200 rounded-lg px-2.5 py-2" />
            </div>
          </div>
          <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" data-close-modal class="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-medium">Hủy</button>
            <button type="submit" class="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold">Lưu chi phí</button>
          </div>
        </form>
      </div>
    `);

    document.getElementById('modal-mkt-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const conv = Math.max(0, Math.round(Number(document.getElementById('mk-conv').value) || 0));
      const rec = {
        id: isEdit ? item.id : `mkt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        date: document.getElementById('mk-date').value,
        shop_id: document.getElementById('mk-shop').value,
        channel: document.getElementById('mk-channel').value,
        campaign: document.getElementById('mk-camp').value.trim(),
        spend: Math.max(0, Math.round(Number(document.getElementById('mk-spend').value) || 0)),
        revenue: Math.max(0, Math.round(Number(document.getElementById('mk-rev').value) || 0)),
        impressions: Math.max(0, Math.round(Number(document.getElementById('mk-imp').value) || 0)),
        clicks: Math.max(0, Math.round(Number(document.getElementById('mk-click').value) || 0)),
        conversions: conv,
        sold_units: item.sold_units || conv,
        bid_type: item.bid_type || '',
        note: item.note || ''
      };
      if (!Array.isArray(Store.state.data.marketingLogs)) Store.state.data.marketingLogs = [];
      if (isEdit) Store.state.data.marketingLogs[editIdx] = rec;
      else Store.state.data.marketingLogs.unshift(rec);
      Store.saveData(Store.state.data);
      window.OmniApp.closeModal();
      Store.showToast(isEdit ? 'Đã cập nhật chi phí Marketing!' : 'Đã thêm chi phí Marketing!');
      window.OmniApp.renderCurrentPage();
    });
  }
};
