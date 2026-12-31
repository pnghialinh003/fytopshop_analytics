/**
 * Tab Sổ đơn hàng.
 */
export const ordersLedger = {
  renderLedger(container, orders, pageSize) {
    const Store = window.OmniStore;
    const q = (Store.state.filters.orderSearch || '').trim().toLowerCase();
    const st = Store.state.filters.orderStatus || 'all';
    const sortDir = Store.state.filters.orderTimeSort || 'desc';

    const filtered = orders.filter((o) => {
      if (st !== 'all' && o.status !== st) return false;
      if (!q) return true;
      if (String(o.order_id || '').toLowerCase().includes(q)) return true;
      if (String(o.customer || '').toLowerCase().includes(q)) return true;
      if (Array.isArray(o.items) && o.items.length) {
        return o.items.some((it) =>
          `${it.product || ''} ${it.variant || ''} ${it.sku_id || ''}`.toLowerCase().includes(q)
        );
      }
      return String(o.product || '').toLowerCase().includes(q);
    }).sort((a, b) => {
      const cmp = String(a.time || '').localeCompare(String(b.time || ''))
        || String(a.order_id || '').localeCompare(String(b.order_id || ''));
      return sortDir === 'asc' ? cmp : -cmp;
    });

    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const page = Math.min(Store.state.pagination.orders || 1, totalPages);
    Store.state.pagination.orders = page;
    const slice = filtered.slice((page - 1) * pageSize, page * pageSize);

    container.innerHTML = `
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <input id="ord-search" type="text" value="${this.escHtml(Store.state.filters.orderSearch || '')}" placeholder="Tìm mã đơn, khách, sản phẩm..." class="text-xs border border-slate-200 rounded-lg px-3 py-1.5 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 w-56" />
            <select id="ord-status" class="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 text-slate-700">
              <option value="all" ${st === 'all' ? 'selected' : ''}>Mọi trạng thái</option>
              <option value="Chờ xử lý" ${st === 'Chờ xử lý' ? 'selected' : ''}>Chờ xử lý</option>
              <option value="Đã xử lý" ${st === 'Đã xử lý' ? 'selected' : ''}>Đã xử lý</option>
              <option value="Đang giao" ${st === 'Đang giao' ? 'selected' : ''}>Đang giao</option>
              <option value="Đã giao" ${st === 'Đã giao' ? 'selected' : ''}>Đã giao</option>
              <option value="Hoàn thành" ${st === 'Hoàn thành' ? 'selected' : ''}>Hoàn thành</option>
              <option value="Đang yêu cầu hủy" ${st === 'Đang yêu cầu hủy' ? 'selected' : ''}>Đang yêu cầu hủy</option>
              <option value="Đã hủy" ${st === 'Đã hủy' ? 'selected' : ''}>Đã hủy</option>
              <option value="Hoàn trả" ${st === 'Hoàn trả' ? 'selected' : ''}>Hoàn trả</option>
              <option value="Chưa thanh toán" ${st === 'Chưa thanh toán' ? 'selected' : ''}>Chưa thanh toán</option>
            </select>
            <button type="button" id="ord-sort-time" class="inline-flex items-center gap-1 text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 font-medium transition" title="Đổi chiều sắp xếp theo thời gian">
              <i data-lucide="arrow-up-down" class="w-3.5 h-3.5 text-brand-600"></i>
              <span>${sortDir === 'desc' ? 'Mới nhất trước' : 'Cũ nhất trước'}</span>
            </button>
          </div>
          <span class="text-xs text-slate-500">Hiển thị ${slice.length} / ${filtered.length} đơn · Bấm vào đơn để xem chi tiết</span>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs sm:text-sm border-collapse">
            <thead>
              <tr class="bg-slate-50 text-slate-500 text-[11px] uppercase border-b border-slate-200">
                <th class="py-3 px-4 font-semibold">Mã đơn &amp; Thời gian</th>
                <th class="py-3 px-4 font-semibold">Gian hàng</th>
                <th class="py-3 px-4 font-semibold">Khách hàng</th>
                <th class="py-3 px-4 font-semibold">Sản phẩm</th>
                <th class="py-3 px-4 font-semibold text-center">Trạng thái</th>
                <th class="py-3 px-4 font-semibold text-right">GMV</th>
                <th class="py-3 px-4 font-semibold text-right">Phí sàn</th>
                <th class="py-3 px-4 font-semibold text-right">Tiền quyết toán</th>
              </tr>
            </thead>
            <tbody id="ord-tbody" class="divide-y divide-slate-100">
              ${slice.length === 0 ? `<tr><td colspan="8" class="py-10 text-center text-slate-400">Chưa có đơn hàng nào trong kỳ lọc này.</td></tr>` : slice.map((o) => {
                const meta = Store.SHOPS[o.shop_id] || Store.SHOPS.shopee_manual;
                const fees = this.getOrderFees(o);
                const isLost = o.status === 'Đã hủy' || o.status === 'Hoàn trả';
                const ordGmv = this.getOrderGmv(o);
                const settle = isLost ? -fees : (ordGmv - fees);
                const isTikTok = o.shop_id === 'tiktok_api';
                const ttSettled = isTikTok && fees > 0;
                const badge = this.STATUS_BADGES[o.status] || 'bg-rose-100 text-rose-700';

                const feeCell = isTikTok
                  ? (ttSettled ? Store.fmtFullVND(fees) : (isLost ? '0đ' : '<span class="text-slate-300">—</span>'))
                  : Store.fmtFullVND(fees);

                const settleClass = isTikTok
                  ? (ttSettled
                    ? (settle >= 0 ? 'text-emerald-700' : 'text-rose-600')
                    : (isLost ? 'text-slate-500' : 'text-slate-400 font-normal text-[11px]'))
                  : (settle >= 0 ? 'text-emerald-700' : 'text-rose-600');

                const settleText = isTikTok
                  ? (ttSettled ? Store.fmtFullVND(settle) : (isLost ? '0đ' : 'Chưa quyết toán'))
                  : Store.fmtFullVND(settle);

                return `
                  <tr data-oid="${this.escHtml(o.order_id)}" class="hover:bg-brand-50/40 cursor-pointer transition">
                    <td class="py-2.5 px-4"><div class="font-semibold text-brand-700">${this.escHtml(o.order_id)}</div><div class="text-[11px] text-slate-500">${this.escHtml(o.time)}</div></td>
                    <td class="py-2.5 px-4"><span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${meta.badgeBg} ${meta.badgeText}">${meta.name}</span></td>
                    <td class="py-2.5 px-4 text-slate-700 max-w-[150px] truncate">${this.escHtml(o.customer)}</td>
                    <td class="py-2.5 px-4 max-w-[240px]">
                      <div class="truncate"><span class="font-medium text-slate-900">${this.escHtml(o.product)}</span> <span class="text-slate-400">×${o.qty}</span></div>
                      ${Array.isArray(o.items) && o.items.length > 1 ? `<div class="mt-0.5"><span class="inline-flex items-center px-1.5 py-0.5 rounded bg-brand-50 text-brand-700 text-[10px] font-semibold">+${o.items.length - 1} SP khác (${o.items.length} dòng)</span></div>` : ''}
                    </td>
                    <td class="py-2.5 px-4 text-center"><span class="px-2 py-0.5 rounded-full text-[11px] font-semibold ${badge}">${this.escHtml(o.status)}</span></td>
                    <td class="py-2.5 px-4 text-right font-semibold text-slate-900">${Store.fmtFullVND(ordGmv)}</td>
                    <td class="py-2.5 px-4 text-right text-slate-600">${feeCell}</td>
                    <td class="py-2.5 px-4 text-right font-semibold ${settleClass}">${settleText}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>

        <div class="px-4 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs">
          <span class="text-slate-500">Trang ${page} / ${totalPages}</span>
          <div class="flex items-center gap-1.5">
            <button type="button" id="ord-prev" ${page <= 1 ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40 hover:bg-slate-100">Trước</button>
            <button type="button" id="ord-next" ${page >= totalPages ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40 hover:bg-slate-100">Sau</button>
          </div>
        </div>
      </div>
    `;

    Store.bindSearchDebounce(document.getElementById('ord-search'), (val) => {
      Store.state.filters.orderSearch = val;
      Store.state.pagination.orders = 1;
      this.renderLedger(container, orders, pageSize);
    });
    document.getElementById('ord-status').addEventListener('change', (e) => {
      Store.state.filters.orderStatus = e.target.value;
      Store.state.pagination.orders = 1;
      this.renderLedger(container, orders, pageSize);
    });
    document.getElementById('ord-sort-time').addEventListener('click', () => {
      Store.state.filters.orderTimeSort = (Store.state.filters.orderTimeSort || 'desc') === 'desc' ? 'asc' : 'desc';
      Store.state.pagination.orders = 1;
      this.renderLedger(container, orders, pageSize);
    });
    document.getElementById('ord-prev').addEventListener('click', () => {
      if (Store.state.pagination.orders > 1) {
        Store.state.pagination.orders--;
        this.renderLedger(container, orders, pageSize);
      }
    });
    document.getElementById('ord-next').addEventListener('click', () => {
      if (Store.state.pagination.orders < totalPages) {
        Store.state.pagination.orders++;
        this.renderLedger(container, orders, pageSize);
      }
    });
    document.getElementById('ord-tbody').addEventListener('click', (e) => {
      const tr = e.target.closest('tr[data-oid]');
      if (!tr) return;
      const ord = slice.find((x) => String(x.order_id) === tr.dataset.oid);
      if (ord) this.openOrderModal(ord);
    });

    if (window.lucide) window.lucide.createIcons();
  }
};
