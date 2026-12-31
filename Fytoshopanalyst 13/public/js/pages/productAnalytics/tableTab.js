/**
 * Tab Bảng SL & Doanh số.
 */
export const productAnalyticsTable = {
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
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <input id="pa-search" type="text" value="${Store.esc(Store.state.filters.paSearch || '')}" placeholder="Tìm mã hoặc tên Sản phẩm chính..." class="text-xs border border-slate-200 rounded-lg px-3 py-1.5 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 w-64" />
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
                      <div class="line-clamp-2">${Store.esc(p.name)}</div>
                      <span class="inline-block px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-mono mt-0.5">${Store.esc(p.code)}</span>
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
  }
};
