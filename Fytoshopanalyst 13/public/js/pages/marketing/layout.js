/**
 * Khung trang Quảng cáo & KOC và 3 tab con.
 */
export const marketingLayout = {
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
      <div class="hidden" id="mkt-subtabs">
        <button type="button" data-sub="ledger"></button>
        <button type="button" data-sub="golden_hours"></button>
        <button type="button" data-sub="charts"></button>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2">
        ${window.OmniApp.renderShopSelectHtml('auto')}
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
  }
};
