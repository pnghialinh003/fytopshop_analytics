/**
 * PAGE: PHÂN TÍCH SẢN PHẨM (Chỉ phân tích theo Sản phẩm chính)
 * Gom toàn bộ đơn hàng của 3 shop theo Sản phẩm chính và tự quy đổi hệ số Combo (×1, ×2, ×3...).
 * Chia 2 tab con gọn gàng:
 *   - Tab 1: Bảng SL quy đổi & Doanh số theo Sản phẩm chính
 *   - Tab 2: Biểu đồ Top Sản phẩm chính
 */
window.OmniPages = window.OmniPages || {};

window.OmniPages.product_analytics = {
  buildMasterStats() {
    const Store = window.OmniStore;
    const sf = Store.state.filters.shop;
    const win = Store.getActiveTimeWindow();
    const masters = Store.state.data.masterProducts || [];

    const map = {};
    masters.forEach(m => {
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

    const ordersInWin = Store.state.data.orders.filter(o => {
      const d = String(o.time || '').slice(0, 10);
      const inTime = !d || (d >= win.start && d <= win.end);
      const inShop = sf === 'all' || o.shop_id === sf;
      return inTime && inShop;
    });

    let unmappedLines = 0;

    const processLine = (o, skuId, prodName, variantName, rawQty, lineGmv) => {
      const matchedSku = Store.findMatchingSku(o.shop_id, skuId, prodName, variantName);
      const masterId = matchedSku ? matchedSku.master_id : '';
      if (!masterId || !map[masterId]) {
        unmappedLines++;
        return;
      }
      const skuPack = Math.max(1, Math.round(Number(matchedSku.pack_qty) || 1));
      const pack = skuPack > 1 ? skuPack : Store.detectPackQty(prodName, variantName);
      const eqQty = rawQty * pack;
      const rec = map[masterId];
      rec.shopsSet.add(o.shop_id);

      if (o.status === 'Chưa thanh toán') return;
      const isCancelled = o.status === 'Đã hủy' || o.status === 'Hoàn trả';
      if (isCancelled) {
        rec.cancelledQty += eqQty;
      } else {
        rec.ordersSet.add(o.order_id);
        rec.qty += eqQty;
        rec.gmv += lineGmv;
      }
    };

    for (const o of ordersInWin) {
      if (Array.isArray(o.items) && o.items.length > 0) {
        const totalItemQty = o.items.reduce((s, it) => s + (Number(it.qty) || 1), 0) || 1;
        const hasExactGmv = o.items.some(it => typeof it.gmv === 'number');
        for (const it of o.items) {
          const q = Number(it.qty) || 1;
          const g = hasExactGmv ? (Number(it.gmv) || 0) : Math.round((Number(o.gmv) || 0) * (q / totalItemQty));
          processLine(o, it.sku_id, it.product, it.variant, q, g);
        }
      } else {
        processLine(o, o.sku_id, o.product, o.variant || '', Number(o.qty) || 1, Number(o.gmv) || 0);
      }
    }

    const list = Object.values(map).map(p => ({
      ...p,
      orders: p.ordersSet.size,
      shops: Array.from(p.shopsSet)
    }));

    const totalQty = list.reduce((s, p) => s + p.qty, 0);
    const totalGmv = list.reduce((s, p) => s + p.gmv, 0);
    list.forEach(p => {
      p.gmvShare = totalGmv > 0 ? (p.gmv / totalGmv) * 100 : 0;
    });

    return { list, totalQty, totalGmv, unmappedLines };
  },

  render(root) {
    const Store = window.OmniStore;
    const sub = Store.state.subTabs.productAnalytics || 'table';
    const win = Store.getActiveTimeWindow();
    const { list, totalQty, totalGmv, unmappedLines } = this.buildMasterStats();

    const activeProducts = list.filter(p => p.qty > 0);
    const topByQty = [...activeProducts].sort((a, b) => b.qty - a.qty || b.gmv - a.gmv)[0];

    root.innerHTML = `
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 class="text-lg sm:text-xl font-bold text-slate-900">Phân tích Sản phẩm chính</h1>
          <p class="text-xs text-slate-500">Kỳ báo cáo: <strong>${win.label}</strong> · Đã gom 3 shop và quy đổi hệ số Combo</p>
        </div>
        <div class="inline-flex bg-slate-200/70 p-1 rounded-xl self-start" id="pa-subtabs">
          <button type="button" data-sub="table" class="subtab-btn ${sub === 'table' ? 'active' : 'text-slate-600'} px-3 py-1.5 rounded-lg text-xs transition">Bảng SL &amp; Doanh số</button>
          <button type="button" data-sub="charts" class="subtab-btn ${sub === 'charts' ? 'active' : 'text-slate-600'} px-3 py-1.5 rounded-lg text-xs transition">Biểu đồ Top Sản phẩm</button>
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
    if (sub === 'table') this.renderTable(body, list);
    else this.renderCharts(body, activeProducts);
  },

  renderTable(container, allRows) {
    const Store = window.OmniStore;
    const { PAGE_SIZE } = window.OmniConfig;
    const q = (Store.state.filters.paSearch || '').trim().toLowerCase();
    const sortBy = Store.state.filters.paSort || 'qty';

    let rows = allRows.filter(p =>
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
                  ? p.shops.map(sid => {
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

    document.getElementById('pa-search').addEventListener('input', (e) => {
      Store.state.filters.paSearch = e.target.value;
      Store.state.pagination.productAnalytics = 1;
      this.renderTable(container, allRows);
    });
    document.getElementById('pa-sort').addEventListener('change', (e) => {
      Store.state.filters.paSort = e.target.value;
      Store.state.pagination.productAnalytics = 1;
      this.renderTable(container, allRows);
    });
    document.getElementById('pa-prev').addEventListener('click', () => {
      if ((Store.state.pagination.productAnalytics || 1) > 1) { Store.state.pagination.productAnalytics--; this.renderTable(container, allRows); }
    });
    document.getElementById('pa-next').addEventListener('click', () => {
      if ((Store.state.pagination.productAnalytics || 1) < totalPages) { Store.state.pagination.productAnalytics++; this.renderTable(container, allRows); }
    });
  },

  renderCharts(container, activeProducts) {
    const Store = window.OmniStore;
    const topQty = [...activeProducts].sort((a, b) => b.qty - a.qty).slice(0, 10);
    const topGmv = [...activeProducts].sort((a, b) => b.gmv - a.gmv).slice(0, 8);
    const shortName = (p) => p.name.length > 34 ? `${p.name.slice(0, 34)}…` : p.name;

    container.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h3 class="text-sm font-bold text-slate-900">Top 10 Sản phẩm chính theo Số lượng</h3>
          <p class="text-xs text-slate-500 mb-3">Đã quy đổi hệ số Combo</p>
          <div class="relative h-80"><canvas id="pa-chart-qty"></canvas></div>
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h3 class="text-sm font-bold text-slate-900">Top 8 Sản phẩm chính theo Doanh số GMV</h3>
          <p class="text-xs text-slate-500 mb-3">Đơn vị: triệu VNĐ</p>
          <div class="relative h-80"><canvas id="pa-chart-gmv"></canvas></div>
        </div>
      </div>
    `;

    Store.state.charts.paQty = new Chart(document.getElementById('pa-chart-qty'), {
      type: 'bar',
      data: {
        labels: topQty.map(shortName),
        datasets: [{ label: 'Số lượng bán', data: topQty.map(p => p.qty), backgroundColor: '#2563eb', borderRadius: 6 }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { x: { beginAtZero: true, grid: { color: '#f1f5f9' } }, y: { grid: { display: false }, ticks: { font: { size: 11 } } } }
      }
    });

    Store.state.charts.paGmv = new Chart(document.getElementById('pa-chart-gmv'), {
      type: 'bar',
      data: {
        labels: topGmv.map(shortName),
        datasets: [{ label: 'GMV', data: topGmv.map(p => +(p.gmv / 1e6).toFixed(2)), backgroundColor: '#10b981', borderRadius: 6 }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { x: { beginAtZero: true, grid: { color: '#f1f5f9' }, ticks: { callback: v => `${v}tr` } }, y: { grid: { display: false }, ticks: { font: { size: 11 } } } }
      }
    });
  }
};
