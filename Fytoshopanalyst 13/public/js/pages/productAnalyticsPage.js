/**
 * PAGE: PHÂN TÍCH SẢN PHẨM (Chỉ phân tích theo Sản phẩm chính)
 * Gom toàn bộ đơn hàng của 3 shop theo Sản phẩm chính và tự quy đổi hệ số Combo (×1, ×2, ×3...).
 * Chia 2 tab con:
 *   - Tab 1: Bảng SL & Doanh số (kèm biểu đồ trực quan Doanh số & Số đơn hợp lệ theo SP)
 *   - Tab 2: Biểu đồ & Xu hướng (Doanh số & Số đơn SP, Sản lượng qua từng tháng, Doanh số theo tuần trong tháng)
 */
window.OmniPages = window.OmniPages || {};

window.OmniPages.product_analytics = {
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

  shortProductLabel(name) {
    let out = String(name || '').trim();
    out = out.replace(/^(?:thực\s*phẩm\s*bảo\s*v[ệếe]\s*sức\s*kh[ỏo]e|tpbvsk|thực\s*phẩm\s*chức\s*năng|tpcn)\s+/i, '');
    out = out.replace(/\s+(\d+)\s*(ml|g|mg|viên|lọ|hộp)\b/gi, ' $1$2');
    out = out.replace(/\s+/g, ' ').trim();
    return out.length > 22 ? `${out.slice(0, 22)}…` : out;
  },

  extractOrderMasterLines(o, masterMap) {
    const Store = window.OmniStore;
    const out = [];
    const rawLines = (Array.isArray(o.items) && o.items.length > 0)
      ? o.items
      : [{ sku_id: o.sku_id, product: o.product, variant: o.variant || '', qty: o.qty || 1, gmv: Number(o.gmv) || 0 }];

    const totalItemQty = rawLines.reduce((s, it) => s + (Number(it.qty) || 1), 0) || 1;
    const hasExactGmv = rawLines.some((it) => typeof it.gmv === 'number');

    for (const it of rawLines) {
      if (Store.isGiftItem && Store.isGiftItem(it.product, it.variant)) continue;
      const q = Number(it.qty) || 1;
      const g = hasExactGmv ? (Number(it.gmv) || 0) : Math.round((Number(o.gmv) || 0) * (q / totalItemQty));
      const matchedSku = Store.findMatchingSku(o.shop_id, it.sku_id, it.product, it.variant);
      const masterId = matchedSku ? matchedSku.master_id : '';
      if (!masterId || (masterMap && !masterMap[masterId])) {
        out.push({ mapped: false, masterId: '', eqQty: q, gmv: g });
        continue;
      }
      const skuPack = Math.max(1, Math.round(Number(matchedSku.pack_qty) || 1));
      const pack = skuPack > 1 ? skuPack : Store.detectPackQty(it.product, it.variant);
      out.push({ mapped: true, masterId, eqQty: q * pack, gmv: g });
    }
    return out;
  },

  buildMasterStats() {
    const Store = window.OmniStore;
    const sf = Store.state.filters.shop;
    const win = Store.getActiveTimeWindow();
    const masters = Store.state.data.masterProducts || [];

    const map = {};
    masters.forEach((m) => {
      const st = Store.getMasterStockStats(m);
      map[m.id] = {
        id: m.id,
        code: m.code,
        name: m.name,
        unit: m.unit || 'Hộp',
        ordersSet: new Set(),
        qty: 0,
        gmv: 0,
        cancelledQty: 0,
        shopsSet: new Set(),
        stockRemaining: st.remaining
      };
    });

    const ordersInWin = (Store.state.data.orders || []).filter((o) => {
      const d = String(o.time || '').slice(0, 10);
      const inTime = !d || (d >= win.start && d <= win.end);
      const inShop = sf === 'all' || o.shop_id === sf;
      return inTime && inShop;
    });

    let unmappedLines = 0;

    for (const o of ordersInWin) {
      if (o.status === 'Chưa thanh toán') continue;
      const isCancelled = o.status === 'Đã hủy' || o.status === 'Hoàn trả';
      const lines = this.extractOrderMasterLines(o, map);
      for (const ln of lines) {
        if (!ln.mapped) {
          unmappedLines += 1;
          continue;
        }
        const rec = map[ln.masterId];
        rec.shopsSet.add(o.shop_id);
        if (isCancelled) {
          rec.cancelledQty += ln.eqQty;
        } else {
          rec.ordersSet.add(o.order_id);
          rec.qty += ln.eqQty;
          rec.gmv += ln.gmv;
        }
      }
    }

    const list = Object.values(map).map((p) => ({
      ...p,
      orders: p.ordersSet.size,
      shops: Array.from(p.shopsSet)
    }));

    const totalQty = list.reduce((s, p) => s + p.qty, 0);
    const totalGmv = list.reduce((s, p) => s + p.gmv, 0);
    list.forEach((p) => {
      p.gmvShare = totalGmv > 0 ? (p.gmv / totalGmv) * 100 : 0;
    });

    return { list, totalQty, totalGmv, unmappedLines };
  },

  buildMonthlyTrend(masterIdFilter = 'all') {
    const Store = window.OmniStore;
    const sf = Store.state.filters.shop || 'all';
    const masters = Store.state.data.masterProducts || [];
    const masterMap = {};
    masters.forEach((m) => { masterMap[m.id] = m; });

    const byMonth = {};
    const orders = Store.state.data.orders || [];

    for (const o of orders) {
      if (sf !== 'all' && o.shop_id !== sf) continue;
      if (o.status === 'Đã hủy' || o.status === 'Hoàn trả' || o.status === 'Chưa thanh toán') continue;
      const ym = String(o.time || '').slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(ym)) continue;

      const lines = this.extractOrderMasterLines(o, masterMap);
      let orderQty = 0;
      let orderGmv = 0;
      let matchedAny = false;

      for (const ln of lines) {
        if (!ln.mapped) continue;
        if (masterIdFilter !== 'all' && ln.masterId !== masterIdFilter) continue;
        orderQty += ln.eqQty;
        orderGmv += ln.gmv;
        matchedAny = true;
      }
      if (!matchedAny) continue;

      if (!byMonth[ym]) byMonth[ym] = { ym, qty: 0, gmv: 0, ordersSet: new Set() };
      byMonth[ym].qty += orderQty;
      byMonth[ym].gmv += orderGmv;
      byMonth[ym].ordersSet.add(o.order_id);
    }

    const sorted = Object.values(byMonth)
      .sort((a, b) => a.ym.localeCompare(b.ym))
      .map((m) => ({
        ym: m.ym,
        label: `T${Number(m.ym.slice(5, 7))}/${m.ym.slice(0, 4)}`,
        qty: m.qty,
        gmv: m.gmv,
        orders: m.ordersSet.size
      }));

    for (let i = 0; i < sorted.length; i++) {
      const prev = i > 0 ? sorted[i - 1].qty : 0;
      sorted[i].qtyChangePct = prev > 0 ? ((sorted[i].qty - prev) / prev) * 100 : null;
    }
    return sorted;
  },

  getAvailableMonths() {
    const Store = window.OmniStore;
    const sf = Store.state.filters.shop || 'all';
    const set = new Set();
    (Store.state.data.orders || []).forEach((o) => {
      if (sf !== 'all' && o.shop_id !== sf) return;
      const ym = String(o.time || '').slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(ym)) set.add(ym);
    });
    const win = Store.getActiveTimeWindow();
    const activeYm = String(win.end || win.start || '').slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(activeYm)) set.add(activeYm);
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  },

  buildWeeklyInMonth(ym) {
    const Store = window.OmniStore;
    const sf = Store.state.filters.shop || 'all';
    const [yStr, mStr] = String(ym || '').split('-');
    const year = Number(yStr) || new Date().getFullYear();
    const month = Number(mStr) || (new Date().getMonth() + 1);
    const daysInMonth = new Date(year, month, 0).getDate();

    const buckets = [
      { idx: 1, startDay: 1, endDay: 7, label: 'Tuần 1 (01–07)', gmv: 0, qty: 0, orders: 0 },
      { idx: 2, startDay: 8, endDay: 14, label: 'Tuần 2 (08–14)', gmv: 0, qty: 0, orders: 0 },
      { idx: 3, startDay: 15, endDay: 21, label: 'Tuần 3 (15–21)', gmv: 0, qty: 0, orders: 0 },
      { idx: 4, startDay: 22, endDay: 28, label: 'Tuần 4 (22–28)', gmv: 0, qty: 0, orders: 0 }
    ];
    if (daysInMonth > 28) {
      buckets.push({
        idx: 5,
        startDay: 29,
        endDay: daysInMonth,
        label: `Tuần 5 (29–${daysInMonth})`,
        gmv: 0,
        qty: 0,
        orders: 0
      });
    }

    const masters = Store.state.data.masterProducts || [];
    const masterMap = {};
    masters.forEach((m) => { masterMap[m.id] = m; });

    for (const o of (Store.state.data.orders || [])) {
      if (sf !== 'all' && o.shop_id !== sf) continue;
      if (o.status === 'Đã hủy' || o.status === 'Hoàn trả' || o.status === 'Chưa thanh toán') continue;
      const d = String(o.time || '').slice(0, 10);
      if (!d.startsWith(`${ym}-`)) continue;
      const dayNum = Number(d.slice(8, 10));
      if (!dayNum || dayNum < 1 || dayNum > daysInMonth) continue;

      const bIdx = Math.min(buckets.length - 1, Math.floor((dayNum - 1) / 7));
      const b = buckets[bIdx];
      b.orders += 1;
      b.gmv += Number(o.gmv) || 0;

      const lines = this.extractOrderMasterLines(o, masterMap);
      let orderEqQty = 0;
      for (const ln of lines) {
        if (ln.mapped) orderEqQty += ln.eqQty;
      }
      b.qty += orderEqQty > 0 ? orderEqQty : (Number(o.qty) || 1);
    }

    const totalGmv = buckets.reduce((s, b) => s + b.gmv, 0);
    const totalOrders = buckets.reduce((s, b) => s + b.orders, 0);
    let peak = null;
    buckets.forEach((b) => {
      b.gmvShare = totalGmv > 0 ? (b.gmv / totalGmv) * 100 : 0;
      if (!peak || b.gmv > peak.gmv) peak = b;
    });

    return { buckets, totalGmv, totalOrders, peak: peak && peak.gmv > 0 ? peak : null };
  },

  render(root) {
    const Store = window.OmniStore;
    const sub = Store.state.subTabs.productAnalytics || 'table';
    const win = Store.getActiveTimeWindow();
    const { list } = this.buildMasterStats();
    const activeProducts = list.filter((p) => p.qty > 0 || p.gmv > 0);

    root.innerHTML = `
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 class="text-lg sm:text-xl font-bold text-slate-900">Phân tích Sản phẩm chính</h1>
          <p class="text-xs text-slate-500">Kỳ báo cáo: <strong>${win.label}</strong> · Đã gom 3 shop, quy đổi hệ số Combo &amp; loại bỏ hàng tặng</p>
        </div>
        <div class="inline-flex bg-slate-200/70 p-1 rounded-xl self-start" id="pa-subtabs">
          <button type="button" data-sub="table" class="subtab-btn ${sub === 'table' ? 'active' : 'text-slate-600'} px-3 py-1.5 rounded-lg text-xs transition">Bảng SL &amp; Doanh số</button>
          <button type="button" data-sub="charts" class="subtab-btn ${sub === 'charts' ? 'active' : 'text-slate-600'} px-3 py-1.5 rounded-lg text-xs transition">Biểu đồ &amp; Xu hướng</button>
        </div>
      </div>
      <div class="flex items-center justify-between gap-2">
        ${window.OmniApp.renderShopSelectHtml('auto')}
      </div>

      <div id="pa-sub-body"></div>
    `;

    root.querySelector('#pa-subtabs').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-sub]');
      if (!btn) return;
      Store.state.subTabs.productAnalytics = btn.dataset.sub;
      Store.state.pagination.productAnalytics = 1;
      window.OmniApp.renderCurrentPage();
    });

    const body = document.getElementById('pa-sub-body');
    if (sub === 'table') this.renderTable(body, list, activeProducts);
    else this.renderCharts(body, activeProducts);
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

  renderTable(container, allRows, activeProducts) {
    const Store = window.OmniStore;
    const { PAGE_SIZE } = window.OmniConfig;
    const win = Store.getActiveTimeWindow();
    const q = (Store.state.filters.paSearch || '').trim().toLowerCase();
    const sortBy = Store.state.filters.paSort || 'qty';

    let rows = allRows.filter((p) =>
      !q || p.name.toLowerCase().includes(q) || (p.code || '').toLowerCase().includes(q)
    );

    rows = [...rows].sort((a, b) => {
      if (sortBy === 'gmv') return b.gmv - a.gmv || b.qty - a.qty;
      if (sortBy === 'orders') return b.orders - a.orders || b.qty - a.qty;
      if (sortBy === 'cancelled') return b.cancelledQty - a.cancelledQty || b.qty - a.qty;
      return b.qty - a.qty || b.gmv - a.gmv;
    });

    const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    const page = Math.min(Store.state.pagination.productAnalytics || 1, totalPages);
    Store.state.pagination.productAnalytics = page;
    const slice = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    container.innerHTML = `
      ${activeProducts && activeProducts.length > 0 ? `
        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm mb-4">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h3 class="text-sm font-bold text-slate-900">Biểu đồ Doanh số &amp; Số đơn hợp lệ theo Sản phẩm</h3>
              <p class="text-xs text-slate-500">Kỳ: <strong>${win.label}</strong> · Di chuột vào cột để xem thêm sản lượng quy đổi</p>
            </div>
            <button type="button" id="pa-goto-trends" class="text-xs font-semibold text-brand-600 hover:text-brand-700 hover:underline">Xem biểu đồ theo Tháng &amp; Tuần →</button>
          </div>
          <div class="relative h-64"><canvas id="pa-chart-inline-gmv-orders"></canvas></div>
        </div>
      ` : ''}

      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <input id="pa-search" type="text" value="${Store.state.filters.paSearch || ''}" placeholder="Tìm mã hoặc tên Sản phẩm chính..." class="text-xs border border-slate-200 rounded-lg px-3 py-1.5 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 w-64" />
            <select id="pa-sort" class="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 font-medium text-slate-700">
              <option value="qty" ${sortBy === 'qty' ? 'selected' : ''}>Sắp xếp: Số lượng bán nhiều nhất</option>
              <option value="gmv" ${sortBy === 'gmv' ? 'selected' : ''}>Sắp xếp: Doanh số GMV cao nhất</option>
              <option value="orders" ${sortBy === 'orders' ? 'selected' : ''}>Sắp xếp: Số đơn nhiều nhất</option>
              <option value="cancelled" ${sortBy === 'cancelled' ? 'selected' : ''}>Sắp xếp: Hủy/Hoàn nhiều nhất</option>
            </select>
          </div>
          <span class="text-xs text-slate-500">Tổng <strong>${rows.length}</strong> sản phẩm chính</span>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs sm:text-sm border-collapse">
            <thead>
              <tr class="bg-slate-50 text-slate-500 text-[11px] uppercase border-b border-slate-200">
                <th class="py-3 px-4 font-semibold">#</th>
                <th class="py-3 px-4 font-semibold">Sản phẩm chính</th>
                <th class="py-3 px-4 font-semibold">Gian hàng phát sinh</th>
                <th class="py-3 px-4 font-semibold text-right">Số đơn</th>
                <th class="py-3 px-4 font-semibold text-right">SL quy đổi</th>
                <th class="py-3 px-4 font-semibold text-right">Doanh số GMV</th>
                <th class="py-3 px-4 font-semibold text-right">Tỷ trọng</th>
                <th class="py-3 px-4 font-semibold text-right">Hủy/Hoàn</th>
                <th class="py-3 px-4 font-semibold text-right">Tồn kho chung</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              ${slice.length === 0 ? `<tr><td colspan="9" class="py-10 text-center text-slate-400">Chưa có Sản phẩm chính nào. Hãy tạo tại mục <strong>Sản phẩm → Sản phẩm chính</strong> rồi gắn mã sàn vào.</td></tr>` : slice.map((p, idx) => {
                const rank = (page - 1) * PAGE_SIZE + idx + 1;
                const shopBadges = p.shops.length > 0
                  ? p.shops.map((sid) => {
                      const meta = Store.SHOPS[sid] || Store.SHOPS.shopee_manual;
                      return `<span class="px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${meta.badgeBg} ${meta.badgeText}">${meta.name}</span>`;
                    }).join(' ')
                  : '<span class="text-xs text-slate-300">—</span>';
                const stockBadge = p.stockRemaining <= 0
                  ? 'bg-rose-100 text-rose-700'
                  : p.stockRemaining <= 10
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-emerald-100 text-emerald-700';
                return `
                  <tr class="hover:bg-slate-50">
                    <td class="py-3 px-4 font-bold text-slate-400">${rank}</td>
                    <td class="py-3 px-4 text-slate-900 font-medium max-w-xs">
                      <div class="line-clamp-2">${p.name}</div>
                      <span class="inline-block px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-mono mt-0.5">${p.code}</span>
                    </td>
                    <td class="py-3 px-4 whitespace-nowrap space-x-1">${shopBadges}</td>
                    <td class="py-3 px-4 text-right whitespace-nowrap text-slate-700">${p.orders.toLocaleString('vi-VN')}</td>
                    <td class="py-3 px-4 text-right whitespace-nowrap"><span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-brand-50 text-brand-700">${p.qty.toLocaleString('vi-VN')} ${p.unit}</span></td>
                    <td class="py-3 px-4 text-right whitespace-nowrap font-semibold text-slate-900">${Store.fmtFullVND(p.gmv)}</td>
                    <td class="py-3 px-4 text-right whitespace-nowrap text-xs text-slate-600">${p.gmvShare.toFixed(1)}%</td>
                    <td class="py-3 px-4 text-right whitespace-nowrap text-xs ${p.cancelledQty > 0 ? 'text-rose-600 font-semibold' : 'text-slate-400'}">${p.cancelledQty > 0 ? `${p.cancelledQty}` : '0'}</td>
                    <td class="py-3 px-4 text-right whitespace-nowrap"><span class="px-2 py-0.5 rounded-full text-[11px] font-bold ${stockBadge}">${p.stockRemaining.toLocaleString('vi-VN')}</span></td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>

        <div class="px-4 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs">
          <span class="text-slate-500">Trang ${page} / ${totalPages}</span>
          <div class="flex gap-1.5">
            <button type="button" id="pa-prev" ${page <= 1 ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40">Trước</button>
            <button type="button" id="pa-next" ${page >= totalPages ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40">Sau</button>
          </div>
        </div>
      </div>
    `;

    if (activeProducts && activeProducts.length > 0) {
      this.renderProductGmvOrdersChart('pa-chart-inline-gmv-orders', 'paInlineGmvOrders', activeProducts);
    }

    const gotoBtn = document.getElementById('pa-goto-trends');
    if (gotoBtn) {
      gotoBtn.addEventListener('click', () => {
        Store.state.subTabs.productAnalytics = 'charts';
        window.OmniApp.renderCurrentPage();
      });
    }

    document.getElementById('pa-search').addEventListener('input', (e) => {
      Store.state.filters.paSearch = e.target.value;
      Store.state.pagination.productAnalytics = 1;
      this.renderTable(container, allRows, activeProducts);
    });
    document.getElementById('pa-sort').addEventListener('change', (e) => {
      Store.state.filters.paSort = e.target.value;
      Store.state.pagination.productAnalytics = 1;
      this.renderTable(container, allRows, activeProducts);
    });
    document.getElementById('pa-prev').addEventListener('click', () => {
      if ((Store.state.pagination.productAnalytics || 1) > 1) {
        Store.state.pagination.productAnalytics--;
        this.renderTable(container, allRows, activeProducts);
      }
    });
    document.getElementById('pa-next').addEventListener('click', () => {
      if ((Store.state.pagination.productAnalytics || 1) < totalPages) {
        Store.state.pagination.productAnalytics++;
        this.renderTable(container, allRows, activeProducts);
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
        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h3 class="text-sm font-bold text-slate-900">1. Doanh số &amp; Số đơn hợp lệ theo từng Sản phẩm chính</h3>
              <p class="text-xs text-slate-500">Kỳ đang chọn: <strong>${win.label}</strong> · Loại trừ đơn hủy, hoàn trả và chưa thanh toán</p>
            </div>
          </div>
          ${activeProducts.length === 0
            ? `<div class="py-12 text-center text-xs text-slate-400">Chưa có đơn hàng hợp lệ trong khung thời gian đã chọn.</div>`
            : `<div class="relative h-72"><canvas id="pa-chart-gmv-orders"></canvas></div>`}
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <div class="flex flex-wrap items-start justify-between gap-2 mb-3">
              <div>
                <h3 class="text-sm font-bold text-slate-900">2. Tổng sản lượng bán qua từng tháng</h3>
                <p class="text-xs text-slate-500">Biến động sản lượng quy đổi &amp; doanh số theo tháng</p>
              </div>
              <select id="pa-monthly-master" class="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 font-medium text-slate-700 max-w-[200px]">
                <option value="all" ${monthlyMasterId === 'all' ? 'selected' : ''}>Tất cả Sản phẩm chính</option>
                ${masters.map((m) => `<option value="${m.id}" title="${m.name}" ${monthlyMasterId === m.id ? 'selected' : ''}>${this.shortProductLabel(m.name)}</option>`).join('')}
              </select>
            </div>
            ${monthlyData.length === 0
              ? `<div class="py-12 text-center text-xs text-slate-400">Chưa có dữ liệu đơn hàng hợp lệ theo tháng.</div>`
              : `<div class="relative h-72"><canvas id="pa-chart-monthly-qty"></canvas></div>`}
          </div>

          <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <div class="flex flex-wrap items-start justify-between gap-2 mb-3">
              <div>
                <h3 class="text-sm font-bold text-slate-900">3. Doanh số theo từng tuần trong tháng</h3>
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

    // Chart 1: GMV & Valid Orders per Master Product
    if (activeProducts.length > 0) {
      this.renderProductGmvOrdersChart('pa-chart-gmv-orders', 'paGmvOrders', activeProducts);
    }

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
              backgroundColor: '#4f46e5',
              borderRadius: 6,
              yAxisID: 'yQty'
            },
            {
              type: 'line',
              label: 'Doanh số GMV (tr)',
              data: monthlyData.map((m) => +(m.gmv / 1e6).toFixed(2)),
              borderColor: '#10b981',
              backgroundColor: 'rgba(16,185,129,0.12)',
              tension: 0.3,
              pointRadius: 4,
              borderWidth: 2,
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
              backgroundColor: weeklyData.buckets.map((b) => (b.idx === peakIdx ? '#10b981' : '#60a5fa')),
              borderRadius: 6,
              yAxisID: 'yGmv'
            },
            {
              type: 'line',
              label: 'Số đơn hợp lệ',
              data: weeklyData.buckets.map((b) => b.orders),
              borderColor: '#f59e0b',
              backgroundColor: 'rgba(245,158,11,0.12)',
              tension: 0.3,
              pointRadius: 4,
              borderWidth: 2,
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
