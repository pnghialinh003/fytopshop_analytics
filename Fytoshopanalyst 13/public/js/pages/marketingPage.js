/**
 * PAGE: QUẢNG CÁO & KOC (Shopee Ads CSV + TikTok GMV Max + Booking KOC / Affiliate)
 * Tương thích trực tiếp file CSV/Excel "Dữ liệu Dịch vụ Hiển thị Shopee" (35 cột: Lượt xem, Click, CTR,
 * Thêm giỏ hàng, Chuyển đổi, SP đã bán, Doanh số, Chi phí, ROAS, ACOS) kết hợp nhập tay KOC & TikTok Ads.
 */
window.OmniPages = window.OmniPages || {};

window.OmniPages.marketing = {
  CHANNELS: ['Shopee Ads', 'TikTok GMV Max', 'Booking KOC', 'Affiliate'],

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

  render(root) {
    const Store = window.OmniStore;
    const sub = Store.state.subTabs.marketing || 'ledger';
    const win = Store.getActiveTimeWindow();
    const logs = this.getFilteredLogs();

    const totalSpend = logs.reduce((s, l) => s + (Number(l.spend) || 0), 0);
    const totalRev = logs.reduce((s, l) => s + (Number(l.revenue) || 0), 0);
    const totalDirectRev = logs.reduce((s, l) => s + (Number(l.direct_revenue) || 0), 0);
    const totalImp = logs.reduce((s, l) => s + (Number(l.impressions) || 0), 0);
    const totalClicks = logs.reduce((s, l) => s + (Number(l.clicks) || 0), 0);
    const totalConv = logs.reduce((s, l) => s + (Number(l.conversions) || 0), 0);
    const totalSold = logs.reduce((s, l) => s + (Number(l.sold_units) || 0), 0);

    const roas = totalSpend > 0 ? totalRev / totalSpend : 0;
    const acos = totalRev > 0 ? (totalSpend / totalRev) * 100 : 0;
    const ctr = totalImp > 0 ? (totalClicks / totalImp) * 100 : 0;
    const cvr = totalClicks > 0 ? (totalConv / totalClicks) * 100 : 0;

    const shopRecs = Store.getFilteredRecords();
    const totalShopGmv = Store.aggregateRecords(shopRecs).gmv;
    const cir = totalShopGmv > 0 ? (totalSpend / totalShopGmv) * 100 : 0;

    root.innerHTML = `
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 class="text-lg sm:text-xl font-bold text-slate-900">Quảng cáo &amp; KOC</h1>
          <p class="text-xs text-slate-500">Kỳ báo cáo: <strong>${win.label}</strong> · Đọc trực tiếp file CSV Dịch vụ Hiển thị Shopee và chi phí KOC</p>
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

      <!-- 6 Shopee Ads & Marketing KPIs -->
      <div class="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div class="text-xs text-slate-500">Tổng chi phí Quảng cáo &amp; KOC</div>
          <div class="text-xl font-bold text-rose-600 mt-1">${Store.fmtFullVND(totalSpend)}</div>
          <div class="text-[11px] text-slate-400 mt-0.5">${logs.length} chiến dịch trong kỳ</div>
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div class="text-xs text-slate-500">Doanh số từ Quảng cáo</div>
          <div class="text-xl font-bold text-emerald-700 mt-1">${Store.fmtFullVND(totalRev)}</div>
          <div class="text-[11px] text-slate-400 mt-0.5">${totalDirectRev > 0 ? `Trực tiếp: ${Store.fmtVND(totalDirectRev)}` : 'Doanh số ghi nhận từ Ads & KOC'}</div>
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div class="text-xs text-slate-500">ROAS &amp; ACOS</div>
          <div class="text-xl font-bold text-brand-700 mt-1">${roas.toFixed(2)}x</div>
          <div class="text-[11px] text-slate-500 mt-0.5">ACOS ${acos.toFixed(2)}% · CIR ${cir.toFixed(1)}%</div>
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div class="text-xs text-slate-500">Lượt xem &amp; Lượt click</div>
          <div class="text-xl font-bold text-slate-900 mt-1">${totalImp.toLocaleString('vi-VN')}</div>
          <div class="text-[11px] text-slate-500 mt-0.5">${totalClicks.toLocaleString('vi-VN')} click · CTR ${ctr.toFixed(2)}%</div>
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div class="text-xs text-slate-500">Chuyển đổi &amp; Sản phẩm bán</div>
          <div class="text-xl font-bold text-indigo-700 mt-1">${totalConv.toLocaleString('vi-VN')} <span class="text-xs font-normal text-slate-400">đơn</span></div>
          <div class="text-[11px] text-slate-500 mt-0.5">${totalSold.toLocaleString('vi-VN')} SP bán · CVR ${cvr.toFixed(1)}%</div>
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div class="text-xs text-slate-500">Chi phí trên mỗi đơn Ads</div>
          <div class="text-xl font-bold text-slate-900 mt-1">${totalConv > 0 ? Store.fmtFullVND(totalSpend / totalConv) : '0đ'}</div>
          <div class="text-[11px] text-slate-400 mt-0.5">CPC: ${totalClicks > 0 ? Store.fmtFullVND(totalSpend / totalClicks) : '0đ'}</div>
        </div>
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
    if (sub === 'golden_hours') this.renderGoldenHours(body, logs);
    else if (sub === 'charts') this.renderCharts(body, logs);
    else this.renderLedger(body, logs);
  },

  renderLedger(container, logs) {
    const Store = window.OmniStore;
    const { PAGE_SIZE } = window.OmniConfig;
    const chFilter = Store.state.filters.mktChannel || 'all';
    const q = (Store.state.filters.mktSearch || '').trim().toLowerCase();

    const filtered = logs
      .filter(l => (chFilter === 'all' || l.channel === chFilter) && (!q || String(l.campaign || '').toLowerCase().includes(q)))
      .sort((a, b) => (Number(b.spend) || 0) - (Number(a.spend) || 0) || String(b.date || '').localeCompare(String(a.date || '')));

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const page = Math.min(Store.state.pagination.marketing || 1, totalPages);
    Store.state.pagination.marketing = page;
    const slice = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    container.innerHTML = `
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <input id="mkt-search" type="text" value="${Store.state.filters.mktSearch || ''}" placeholder="Tìm tên chiến dịch hoặc KOC..." class="text-xs border border-slate-200 rounded-lg px-3 py-1.5 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 w-60" />
            <select id="mkt-ch-filter" class="text-xs border border-slate-200 rounded-lg px-3 py-1.5 bg-slate-50 font-medium text-slate-700">
              <option value="all" ${chFilter === 'all' ? 'selected' : ''}>Tất cả kênh</option>
              ${this.CHANNELS.map(c => `<option value="${c}" ${chFilter === c ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
          </div>
          <span class="text-xs text-slate-500">Hiển thị <strong>${filtered.length}</strong> chiến dịch</span>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs sm:text-sm border-collapse">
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
              ${slice.length === 0 ? `<tr><td colspan="9" class="py-10 text-center text-slate-400">Chưa có dữ liệu quảng cáo trong kỳ này. Bấm <strong>+ Thêm chi phí → Nhập file Ads Shopee / TikTok</strong>.</td></tr>` : slice.map(l => {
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
                      <div class="font-bold ${roas >= 5 ? 'text-emerald-700' : roas > 0 ? 'text-slate-900' : 'text-slate-400'}">${roas.toFixed(2)}x</div>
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
      this.renderLedger(container, logs);
    });
    document.getElementById('mkt-ch-filter').addEventListener('change', (e) => {
      Store.state.filters.mktChannel = e.target.value;
      Store.state.pagination.marketing = 1;
      this.renderLedger(container, logs);
    });
    document.getElementById('mk-prev').addEventListener('click', () => {
      if ((Store.state.pagination.marketing || 1) > 1) { Store.state.pagination.marketing--; this.renderLedger(container, logs); }
    });
    document.getElementById('mk-next').addEventListener('click', () => {
      if ((Store.state.pagination.marketing || 1) < totalPages) { Store.state.pagination.marketing++; this.renderLedger(container, logs); }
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


  _hourlyCache: {},
  _hourlyMode: 'roas',

  extractOrderHour(o) {
    const raw = String(o.time || o.paid_time || '');
    const m = raw.match(/(?:T|\s)(\d{2}):/);
    if (!m) return -1;
    const h = Number(m[1]);
    return (h >= 0 && h <= 23) ? h : -1;
  },

  renderGoldenHours(container, logs) {
    const Store = window.OmniStore;
    const win = Store.getActiveTimeWindow();
    const sf = Store.state.filters.shop || 'all';

    // 1. Optimization KPIs from current window data
    const totalSpend = logs.reduce((s, l) => s + (Number(l.spend) || 0), 0);
    const totalAdsRev = logs.reduce((s, l) => s + (Number(l.revenue) || 0), 0);
    const roas = totalSpend > 0 ? totalAdsRev / totalSpend : 0;

    const isCancelled = (st) => st === 'Đã hủy' || st === 'Trả hàng/Hoàn tiền';
    const allOrders = Store.getFilteredOrders ? Store.getFilteredOrders() : [];
    const validOrders = allOrders.filter(o => !isCancelled(o.status));
    const cancelledOrders = allOrders.filter(o => isCancelled(o.status));

    const shopRecs = Store.getFilteredRecords();
    const aggRec = Store.aggregateRecords(shopRecs);
    const totalShopGmv = aggRec.gmv || validOrders.reduce((s, o) => s + (Number(o.gmv) || 0), 0);
    const totalPlatformFee = validOrders.reduce((s, o) => s + (Number(o.fixed_fee) || 0) + (Number(o.pay_fee) || 0) + (Number(o.service_fee) || 0) + (Number(o.aff_fee) || 0), 0);

    // Estimate COGS & gross margin for Break-even ROAS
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
    const contribMargin = Math.max(0.12, Math.min(0.85, 1 - feeRate - cogsRate));
    const breakEvenRoas = +(1 / contribMargin).toFixed(2);
    const tacos = totalShopGmv > 0 ? (totalSpend / totalShopGmv) * 100 : 0;
    const paidShare = totalShopGmv > 0 ? Math.min(100, (totalAdsRev / totalShopGmv) * 100) : 0;
    const organicShare = Math.max(0, 100 - paidShare);
    const estProfitAfterAds = totalShopGmv - totalPlatformFee - totalCogs - totalSpend;

    const tacosBadge = tacos === 0
      ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-500">Chưa có chi phí</span>'
      : tacos <= 15
        ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700">Khỏe mạnh (≤15%)</span>'
        : tacos <= 25
          ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700">Cân bằng (15–25%)</span>'
          : '<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-700">Chi phí cao (&gt;25%)</span>';

    const roasOk = roas >= breakEvenRoas;
    const roasBadge = roas === 0
      ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-500">Chưa có ROAS</span>'
      : roasOk
        ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700">Có lãi (+${(roas - breakEvenRoas).toFixed(2)}x)</span>`
        : `<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-700">Dưới hòa vốn</span>`;

    // 2. Real Order 24-hour distribution
    const ordHours = Array.from({ length: 24 }, (_, h) => ({
      hour: h,
      label: `${String(h).padStart(2, '0')}h`,
      validCount: 0,
      cancelCount: 0,
      gmv: 0
    }));
    for (const o of validOrders) {
      const h = this.extractOrderHour(o);
      if (h >= 0) {
        ordHours[h].validCount += 1;
        ordHours[h].gmv += Number(o.gmv) || 0;
      }
    }
    for (const o of cancelledOrders) {
      const h = this.extractOrderHour(o);
      if (h >= 0) ordHours[h].cancelCount += 1;
    }
    const topOrdHours = [...ordHours].filter(x => x.gmv > 0).sort((a, b) => b.gmv - a.gmv).slice(0, 3);
    const topOrdHourSet = new Set(topOrdHours.map(x => x.hour));

    container.innerHTML = `
      <div class="space-y-5">
        <!-- 4 Optimization KPI Cards -->
        <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          <div class="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-medium text-slate-500">TACOS (Ads / Tổng GMV)</span>
              ${tacosBadge}
            </div>
            <div class="text-2xl font-bold text-slate-900 mt-1.5 tabular-nums">${tacos.toFixed(1)}%</div>
            <div class="text-[11px] text-slate-400 mt-1">Chi phí Ads ${Store.fmtVND(totalSpend)} / GMV ${Store.fmtVND(totalShopGmv)}</div>
          </div>

          <div class="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-medium text-slate-500">ROAS thực tế vs. Hòa vốn</span>
              ${roasBadge}
            </div>
            <div class="flex items-baseline gap-2 mt-1.5">
              <span class="text-2xl font-bold ${roasOk ? 'text-emerald-700' : 'text-slate-900'} tabular-nums">${roas.toFixed(2)}x</span>
              <span class="text-xs text-slate-400">hòa vốn ~${breakEvenRoas}x</span>
            </div>
            <div class="text-[11px] text-slate-400 mt-1">Biên đóng góp ước tính ${(contribMargin * 100).toFixed(0)}% sau phí &amp; giá vốn</div>
          </div>

          <div class="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-medium text-slate-500">Tự nhiên vs. Quảng cáo</span>
              <span class="text-[11px] font-semibold text-brand-700 tabular-nums">${paidShare.toFixed(0)}% Paid</span>
            </div>
            <div class="text-2xl font-bold text-slate-900 mt-1.5 tabular-nums">${organicShare.toFixed(0)}% <span class="text-xs font-medium text-slate-400">Organic</span></div>
            <div class="w-full h-2 rounded-full bg-slate-100 overflow-hidden mt-2 flex">
              <div class="bg-emerald-500 h-full" style="width:${organicShare.toFixed(1)}%"></div>
              <div class="bg-brand-600 h-full" style="width:${paidShare.toFixed(1)}%"></div>
            </div>
          </div>

          <div class="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-medium text-slate-500">Lãi ước tính sau Phí &amp; Ads</span>
              <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">${validOrders.length} đơn hợp lệ</span>
            </div>
            <div class="text-2xl font-bold ${estProfitAfterAds >= 0 ? 'text-emerald-700' : 'text-rose-600'} mt-1.5 tabular-nums">${Store.fmtVND(estProfitAfterAds)}</div>
            <div class="text-[11px] text-slate-400 mt-1">Phí sàn ${Store.fmtVND(totalPlatformFee)} · Giá vốn ${Store.fmtVND(totalCogs)}</div>
          </div>
        </div>

        <!-- Hourly Ads Optimization Panel (Live API Shopee + TikTok GMV Max) -->
        <div class="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 class="text-sm font-bold text-slate-900 flex items-center gap-2">
                <i data-lucide="clock" class="w-4 h-4 text-brand-600"></i>
                Hiệu quả Quảng cáo theo 24 khung giờ (0h–23h)
              </h3>
              <p class="text-xs text-slate-500 mt-0.5" id="gh-ads-subtitle">Đang tải dữ liệu quảng cáo theo giờ từ API Shopee &amp; TikTok GMV Max...</p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <div class="inline-flex bg-slate-100 p-0.5 rounded-lg text-[11px]" id="gh-ads-mode">
                <button type="button" data-mode="roas" class="px-2.5 py-1 rounded-md font-semibold transition ${this._hourlyMode === 'roas' ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600'}">ROAS &amp; Chi phí</button>
                <button type="button" data-mode="ctr" class="px-2.5 py-1 rounded-md font-semibold transition ${this._hourlyMode === 'ctr' ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600'}">CTR &amp; Click</button>
                <button type="button" data-mode="cvr" class="px-2.5 py-1 rounded-md font-semibold transition ${this._hourlyMode === 'cvr' ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600'}">Đơn &amp; CVR</button>
              </div>
              <button type="button" id="btn-refresh-hourly-ads" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition">
                <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i> Tải lại
              </button>
            </div>
          </div>

          <div id="gh-ads-insights" class="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-100 animate-pulse h-20"></div>
            <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-100 animate-pulse h-20"></div>
            <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-100 animate-pulse h-20"></div>
          </div>

          <div class="relative h-72"><canvas id="gh-chart-ads-hourly"></canvas></div>
        </div>

        <!-- Real Orders 24-Hour Peak Chart -->
        <div class="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 class="text-sm font-bold text-slate-900 flex items-center gap-2">
                <i data-lucide="flame" class="w-4 h-4 text-amber-500"></i>
                Khung giờ Khách đặt hàng thực tế (0h–23h)
              </h3>
              <p class="text-xs text-slate-500 mt-0.5">
                ${topOrdHours.length ? `Top 3 giờ cao điểm: <strong class="text-amber-600">${topOrdHours.map(x => `${x.label} (${x.validCount} đơn · ${Store.fmtVND(x.gmv)})`).join(' · ')}</strong>` : 'Chưa có đơn hàng trong kỳ đang chọn'}
              </p>
            </div>
            <span class="text-[11px] text-slate-400">Cột cam = Top 3 giờ cao điểm GMV</span>
          </div>
          <div class="relative h-64"><canvas id="gh-chart-orders-hourly"></canvas></div>
        </div>

        <!-- 6 Time-Slot Actionable Table -->
        <div class="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div class="px-5 py-3.5 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 class="text-sm font-bold text-slate-900">Bảng tối ưu theo 6 Khung giờ trong ngày</h3>
              <p class="text-xs text-slate-500">Kết hợp hành vi đặt đơn thực tế và hiệu quả quảng cáo để phân bổ ngân sách</p>
            </div>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs sm:text-sm border-collapse">
              <thead>
                <tr class="bg-slate-50 text-slate-500 text-[11px] uppercase border-b border-slate-200">
                  <th class="py-3 px-4 font-semibold">Khung giờ</th>
                  <th class="py-3 px-3 font-semibold text-right">Đơn hợp lệ</th>
                  <th class="py-3 px-3 font-semibold text-right">Doanh số (GMV)</th>
                  <th class="py-3 px-3 font-semibold text-right">Tỷ trọng</th>
                  <th class="py-3 px-3 font-semibold text-right">AOV</th>
                  <th class="py-3 px-3 font-semibold text-right">Tỷ lệ hủy</th>
                  <th class="py-3 px-3 font-semibold text-right">Chi phí Ads</th>
                  <th class="py-3 px-3 font-semibold text-right">ROAS Ads</th>
                  <th class="py-3 px-4 font-semibold text-center">Gợi ý tối ưu</th>
                </tr>
              </thead>
              <tbody id="gh-slot-tbody" class="divide-y divide-slate-100"></tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    // Render Real Orders 24h chart immediately
    const ctxOrd = document.getElementById('gh-chart-orders-hourly');
    if (ctxOrd) {
      Store.state.charts.ghOrders = new Chart(ctxOrd, {
        type: 'bar',
        data: {
          labels: ordHours.map(x => x.label),
          datasets: [
            {
              label: 'Doanh số (nghìn đ)',
              data: ordHours.map(x => Math.round(x.gmv / 1000)),
              backgroundColor: ordHours.map(x => topOrdHourSet.has(x.hour) ? '#f59e0b' : '#93c5fd'),
              borderRadius: 6,
              yAxisID: 'y'
            },
            {
              label: 'Số đơn hợp lệ',
              type: 'line',
              data: ordHours.map(x => x.validCount),
              borderColor: '#1d4ed8',
              backgroundColor: '#1d4ed8',
              borderWidth: 2,
              pointRadius: 3,
              tension: 0.3,
              yAxisID: 'y1'
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: { position: 'top', labels: { usePointStyle: true, boxWidth: 8, font: { size: 11 } } }
          },
          scales: {
            x: { grid: { display: false }, ticks: { font: { size: 11 } } },
            y: { beginAtZero: true, grid: { color: '#f1f5f9' }, ticks: { callback: v => `${v}k`, font: { size: 11 } } },
            y1: { beginAtZero: true, position: 'right', grid: { drawOnChartArea: false }, ticks: { precision: 0, font: { size: 11 } } }
          }
        }
      });
    }

    const renderSlotTable = (adsHours) => {
      const tbody = document.getElementById('gh-slot-tbody');
      if (!tbody) return;
      const slots = [
        { name: '00h – 04h (Đêm khuya)', from: 0, to: 3 },
        { name: '04h – 08h (Sáng sớm)', from: 4, to: 7 },
        { name: '08h – 12h (Buổi sáng)', from: 8, to: 11 },
        { name: '12h – 16h (Buổi chiều)', from: 12, to: 15 },
        { name: '16h – 20h (Chiều tối)', from: 16, to: 19 },
        { name: '20h – 24h (Tối vàng)', from: 20, to: 23 }
      ];
      const sumGmvAll = ordHours.reduce((s, x) => s + x.gmv, 0) || 1;
      tbody.innerHTML = slots.map(sl => {
        let vCnt = 0, cCnt = 0, gmv = 0, spend = 0, adsRev = 0;
        for (let h = sl.from; h <= sl.to; h++) {
          vCnt += ordHours[h].validCount;
          cCnt += ordHours[h].cancelCount;
          gmv += ordHours[h].gmv;
          if (adsHours && adsHours[h]) {
            spend += adsHours[h].spend || 0;
            adsRev += adsHours[h].revenue || 0;
          }
        }
        const share = (gmv / sumGmvAll) * 100;
        const aov = vCnt > 0 ? gmv / vCnt : 0;
        const cancelRate = (vCnt + cCnt) > 0 ? (cCnt / (vCnt + cCnt)) * 100 : 0;
        const slotRoas = spend > 0 ? adsRev / spend : 0;

        let actionBadge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600">Theo dõi thêm</span>';
        if (spend > 0 && slotRoas >= breakEvenRoas * 1.35) {
          actionBadge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700">Đẩy thầu / Tăng NS</span>';
        } else if (spend > 0 && slotRoas < breakEvenRoas) {
          actionBadge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-50 text-rose-700">Hạ thầu / Cắt lỗ</span>';
        } else if (share >= 22) {
          actionBadge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700">Giờ cao điểm đơn</span>';
        } else if (spend > 0) {
          actionBadge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 text-blue-700">Giữ ổn định</span>';
        }

        return `
          <tr class="hover:bg-slate-50/80 transition">
            <td class="py-2.5 px-4 font-semibold text-slate-800 whitespace-nowrap">${sl.name}</td>
            <td class="py-2.5 px-3 text-right font-semibold text-slate-700 tabular-nums">${vCnt}</td>
            <td class="py-2.5 px-3 text-right font-semibold text-slate-900 tabular-nums">${Store.fmtVND(gmv)}</td>
            <td class="py-2.5 px-3 text-right text-slate-600 tabular-nums">${share.toFixed(1)}%</td>
            <td class="py-2.5 px-3 text-right text-slate-600 tabular-nums">${aov > 0 ? Store.fmtVND(aov) : '—'}</td>
            <td class="py-2.5 px-3 text-right tabular-nums ${cancelRate >= 15 ? 'text-rose-600 font-semibold' : 'text-slate-500'}">${(vCnt + cCnt) > 0 ? `${cancelRate.toFixed(1)}%` : '—'}</td>
            <td class="py-2.5 px-3 text-right font-semibold text-rose-600 tabular-nums">${spend > 0 ? Store.fmtVND(spend) : '—'}</td>
            <td class="py-2.5 px-3 text-right font-bold tabular-nums ${slotRoas >= breakEvenRoas ? 'text-emerald-700' : spend > 0 ? 'text-rose-600' : 'text-slate-400'}">${spend > 0 ? `${slotRoas.toFixed(2)}x` : '—'}</td>
            <td class="py-2.5 px-4 text-center whitespace-nowrap">${actionBadge}</td>
          </tr>
        `;
      }).join('');
    };

    renderSlotTable(null);

    const drawHourlyAds = (payload) => {
      const hours = (payload && Array.isArray(payload.hours)) ? payload.hours : [];
      const subEl = document.getElementById('gh-ads-subtitle');
      const insEl = document.getElementById('gh-ads-insights');
      const canvas = document.getElementById('gh-chart-ads-hourly');
      if (!subEl || !insEl || !canvas) return;

      const activeSources = [];
      const src = payload?.sources || {};
      if (src.shopee_api?.ok) activeSources.push(`Shopee Thường (${src.shopee_api.daysFetched} ngày)`);
      if (src.shopee_manual?.ok) activeSources.push(`Shopee Mall (${src.shopee_manual.daysFetched} ngày)`);
      if (src.tiktok_api?.ok) activeSources.push(`TikTok GMV Max`);

      const totalHrSpend = hours.reduce((s, h) => s + (h.spend || 0), 0);
      const totalHrClicks = hours.reduce((s, h) => s + (h.clicks || 0), 0);
      subEl.innerHTML = activeSources.length
        ? `Nguồn theo giờ: <strong class="text-slate-700">${activeSources.join(' · ')}</strong> (${payload.startDate.split('-').reverse().slice(0,2).join('/')} → ${payload.endDate.split('-').reverse().slice(0,2).join('/')})`
        : 'Chưa có dữ liệu Ads theo giờ trong kỳ này (kiểm tra lại kết nối API hoặc chọn kỳ rộng hơn).';

      // Insights
      const withSpend = hours.filter(h => h.spend > 0);
      const topRoas = [...withSpend].filter(h => h.revenue > 0).sort((a, b) => b.roas - a.roas || b.revenue - a.revenue).slice(0, 3);
      const topCtr = [...hours].filter(h => h.clicks > 0).sort((a, b) => b.ctr - a.ctr || b.clicks - a.clicks).slice(0, 3);
      const lowRoas = [...withSpend].filter(h => h.roas < breakEvenRoas).sort((a, b) => b.spend - a.spend).slice(0, 3);

      insEl.innerHTML = `
        <div class="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200/70">
          <div class="text-[11px] font-bold text-emerald-800 uppercase tracking-wide">Top 3 Khung giờ vàng Ads</div>
          <div class="text-sm font-bold text-emerald-900 mt-1">
            ${topRoas.length ? topRoas.map(h => `${h.label} (${h.roas.toFixed(1)}x)`).join(' · ') : 'Chưa đủ dữ liệu'}
          </div>
          <div class="text-[11px] text-emerald-700 mt-0.5">Ưu tiên tăng ngân sách / đẩy giá thầu các giờ này</div>
        </div>
        <div class="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200/70">
          <div class="text-[11px] font-bold text-blue-800 uppercase tracking-wide">Giờ Click &amp; CTR tốt nhất</div>
          <div class="text-sm font-bold text-blue-900 mt-1">
            ${topCtr.length ? topCtr.map(h => `${h.label} (${h.ctr > 0 ? h.ctr + '%' : h.clicks + ' click'})`).join(' · ') : (totalHrClicks === 0 && totalHrSpend > 0 ? 'GMV Max chỉ trả Đơn & ROAS' : 'Chưa có dữ liệu Click')}
          </div>
          <div class="text-[11px] text-blue-700 mt-0.5">Khung giờ khách tương tác quảng cáo cao nhất</div>
        </div>
        <div class="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200/70">
          <div class="text-[11px] font-bold text-rose-800 uppercase tracking-wide">Giờ cần hạ thầu / tối ưu</div>
          <div class="text-sm font-bold text-rose-900 mt-1">
            ${lowRoas.length ? lowRoas.map(h => `${h.label} (${h.roas.toFixed(1)}x)`).join(' · ') : (withSpend.length ? 'Không có giờ dưới hòa vốn!' : 'Chưa đủ dữ liệu')}
          </div>
          <div class="text-[11px] text-rose-700 mt-0.5">Chi tiêu cao nhưng ROAS thấp hơn mức hòa vốn ${breakEvenRoas}x</div>
        </div>
      `;

      renderSlotTable(hours);

      if (Store.state.charts.ghAds) {
        try { Store.state.charts.ghAds.destroy(); } catch (_e) {}
      }
      const mode = this._hourlyMode || 'roas';
      let datasets = [];
      let yTick = v => `${v}k`;
      let y1Tick = v => `${v}x`;
      if (mode === 'ctr') {
        datasets = [
          { label: 'Lượt Click', data: hours.map(h => h.clicks), backgroundColor: '#60a5fa', borderRadius: 5, yAxisID: 'y' },
          { label: 'CTR (%)', type: 'line', data: hours.map(h => h.ctr), borderColor: '#7c3aed', backgroundColor: '#7c3aed', borderWidth: 2, pointRadius: 3, tension: 0.3, yAxisID: 'y1' }
        ];
        yTick = v => `${v}`;
        y1Tick = v => `${v}%`;
      } else if (mode === 'cvr') {
        datasets = [
          { label: 'Đơn từ Ads', data: hours.map(h => h.orders), backgroundColor: '#34d399', borderRadius: 5, yAxisID: 'y' },
          { label: 'CVR (%)', type: 'line', data: hours.map(h => h.cvr), borderColor: '#ea580c', backgroundColor: '#ea580c', borderWidth: 2, pointRadius: 3, tension: 0.3, yAxisID: 'y1' }
        ];
        yTick = v => `${v}`;
        y1Tick = v => `${v}%`;
      } else {
        const topSet = new Set(topRoas.map(x => x.hour));
        datasets = [
          { label: 'Chi phí Ads (nghìn đ)', data: hours.map(h => Math.round(h.spend / 1000)), backgroundColor: hours.map(h => topSet.has(h.hour) ? '#10b981' : '#fda4af'), borderRadius: 5, yAxisID: 'y' },
          { label: 'ROAS (x)', type: 'line', data: hours.map(h => h.roas), borderColor: '#2563eb', backgroundColor: '#2563eb', borderWidth: 2.2, pointRadius: 3, tension: 0.3, yAxisID: 'y1' }
        ];
      }

      Store.state.charts.ghAds = new Chart(canvas, {
        type: 'bar',
        data: { labels: hours.map(h => h.label), datasets },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: 'index', intersect: false },
          plugins: { legend: { position: 'top', labels: { usePointStyle: true, boxWidth: 8, font: { size: 11 } } } },
          scales: {
            x: { grid: { display: false }, ticks: { font: { size: 11 } } },
            y: { beginAtZero: true, grid: { color: '#f1f5f9' }, ticks: { callback: yTick, font: { size: 11 } } },
            y1: { beginAtZero: true, position: 'right', grid: { drawOnChartArea: false }, ticks: { callback: y1Tick, font: { size: 11 } } }
          }
        }
      });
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
      document.querySelectorAll('#gh-ads-mode button').forEach(x => {
        const act = x.dataset.mode === this._hourlyMode;
        x.className = `px-2.5 py-1 rounded-md font-semibold transition ${act ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600'}`;
      });
      const key = `${sf}|${win.start}|${win.end}`;
      if (this._hourlyCache[key]) drawHourlyAds(this._hourlyCache[key]);
    });

    document.getElementById('btn-refresh-hourly-ads')?.addEventListener('click', () => loadHourly(true));
    loadHourly(false);
  },

  renderCharts(container, logs) {
    const Store = window.OmniStore;
    const topCamps = [...logs].sort((a, b) => (Number(b.spend) || 0) - (Number(a.spend) || 0)).slice(0, 8);
    const shortName = (s) => (s && s.length > 30 ? `${s.slice(0, 30)}…` : (s || 'Chiến dịch'));

    const byCh = {};
    this.CHANNELS.forEach(c => { byCh[c] = 0; });
    logs.forEach(l => { byCh[l.channel] = (byCh[l.channel] || 0) + (Number(l.spend) || 0); });
    const chLabels = Object.keys(byCh);

    container.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h3 class="text-sm font-bold text-slate-900">Chi phí &amp; Doanh số theo Chiến dịch</h3>
          <p class="text-xs text-slate-500 mb-3">Đơn vị: nghìn VNĐ</p>
          <div class="relative h-80"><canvas id="mkt-chart-camp"></canvas></div>
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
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
          { label: 'Chi phí', data: topCamps.map(c => Math.round((c.spend || 0) / 1000)), backgroundColor: '#f43f5e', borderRadius: 5 },
          { label: 'Doanh số', data: topCamps.map(c => Math.round((c.revenue || 0) / 1000)), backgroundColor: '#10b981', borderRadius: 5 }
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
          backgroundColor: '#2563eb',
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
