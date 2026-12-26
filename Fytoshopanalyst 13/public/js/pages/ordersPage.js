/**
 * PAGE 2: ĐƠN HÀNG & PHÍ SÀN (Orders)
 * Chia nhỏ làm 2 tab con + phân trang 12 dòng/trang để không bao giờ quá tải dữ liệu trên 1 màn hình:
 *   - Tab 2a: Sổ Đơn hàng chi tiết (bấm từng đơn xem modal bóc tách phí sàn & quyết toán)
 *   - Tab 2b: Thống kê Hủy / Hoàn & Chi phí đơn
 */
window.OmniPages = window.OmniPages || {};

window.OmniPages.orders = {
  _settlementCache: new Map(),

  STATUS_BADGES: {
    'Hoàn thành': 'bg-emerald-100 text-emerald-700',
    'Đã giao': 'bg-teal-100 text-teal-700',
    'Đang giao': 'bg-blue-100 text-blue-700',
    'Chờ xử lý': 'bg-amber-100 text-amber-700',
    'Đã xử lý': 'bg-sky-100 text-sky-700',
    'Chờ lấy hàng': 'bg-amber-100 text-amber-700',
    'Chưa thanh toán': 'bg-slate-200 text-slate-700',
    'Đang yêu cầu hủy': 'bg-slate-200 text-slate-700'
  },

  escHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  },

  getOrderGmv(o) {
    if (!o) return 0;
    if (o.shop_id === 'tiktok_api') {
      const origSum = Array.isArray(o.items)
        ? o.items.reduce((s, it) => s + (Number(it.orig_gmv) || 0), 0)
        : 0;
      const sellerDisc = Math.round(Number(o.seller_discount ?? o.discount ?? 0) || 0);
      if (origSum > 0) return Math.max(0, Math.round(origSum) - sellerDisc);
      const platDisc = Math.round(Number(o.platform_discount) || 0);
      if (platDisc > 0) return Math.round((Number(o.gmv) || 0) + platDisc);
    }
    return Math.round(Number(o.gmv) || 0);
  },

  getOrderFees(o) {
    if (!o) return 0;
    return (Number(o.fixed_fee) || 0)
      + (Number(o.pay_fee) || 0)
      + (Number(o.service_fee) || 0)
      + (Number(o.aff_fee) || 0);
  },

  getDefaultDateRange(Store) {
    const range = Store.getActiveDateRange ? Store.getActiveDateRange() : null;
    const today = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const todayStr = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
    return {
      defStart: range?.start || todayStr,
      defEnd: range?.end || todayStr
    };
  },

  triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  },

  render(root) {
    const Store = window.OmniStore;
    const { PAGE_SIZE } = window.OmniConfig;
    const sub = Store.state.subTabs.orders || 'ledger';
    const allOrders = Store.getFilteredOrders();
    const sf = 'all';
    const pendingPrepCount = (Store.state.data.orders || []).filter((o) =>
      (sf === 'all' || o.shop_id === sf) && (o.status === 'Chờ xử lý' || o.status === 'Chờ lấy hàng')
    ).length;

    root.innerHTML = `
      <div class="hidden" id="orders-subtabs">
        <button type="button" data-sub="ledger"></button>
        <button type="button" data-sub="prep"></button>
        <button type="button" data-sub="cancels"></button>
      </div>
      ${sub !== 'prep' ? `<div class="flex flex-wrap items-center justify-between gap-2">
        ${window.OmniApp.renderShopSelectHtml('auto')}
        ${sub === 'ledger' ? `<button type="button" id="btn-export-orders-raw" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-sm transition">
          <i data-lucide="download" class="w-3.5 h-3.5 text-brand-600"></i> Xuất đơn Excel
        </button>` : ''}
      </div>` : ''}
      <div id="orders-sub-body"></div>
    `;

    root.querySelector('#orders-subtabs').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-sub]');
      if (!btn) return;
      Store.state.subTabs.orders = btn.dataset.sub;
      Store.state.pagination.orders = 1;
      window.OmniApp.renderCurrentPage();
    });

    const rawExpBtn = document.getElementById('btn-export-orders-raw');
    if (rawExpBtn) {
      rawExpBtn.addEventListener('click', () => this.openRawOrdersExportModal());
    }


    const body = document.getElementById('orders-sub-body');
    if (sub === 'ledger') {
      this.renderLedger(body, allOrders, PAGE_SIZE);
    } else if (sub === 'prep') {
      this.renderPrepSummary(body);
    } else {
      this.renderCancelSummary(body, allOrders);
    }
  },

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
  },

  renderTikTokSettlementBox(box, o, res) {
    const Store = window.OmniStore;
    const ordGmv = this.getOrderGmv(o);
    const fmtSigned = (n) => {
      const v = Math.round(Number(n) || 0);
      if (v === 0) return '0đ';
      return v < 0 ? `-${Store.fmtFullVND(Math.abs(v))}` : Store.fmtFullVND(v);
    };

    if (!res.ok) {
      box.innerHTML = `
        <div class="px-3 py-2 bg-rose-50 border-b border-rose-100 flex items-center justify-between">
          <span class="font-bold text-slate-800">Phân tích quyết toán</span>
          <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-100 text-rose-700">Không tải được</span>
        </div>
        <div class="p-3 space-y-2">
          <div class="text-[11px] text-rose-600">${this.escHtml(res.error || 'Lỗi gọi API Tài chính TikTok Shop')}</div>
          <div class="pt-1 border-t border-slate-100 flex justify-between"><span>GMV đơn</span><span class="font-semibold">${Store.fmtFullVND(ordGmv)}</span></div>
          <div class="flex justify-between"><span>Giảm giá của Shop</span><span class="text-rose-600">-${Store.fmtFullVND(o.seller_discount || o.discount || 0)}</span></div>
        </div>
      `;
      return;
    }

    if (!res.settled) {
      box.innerHTML = `
        <div class="px-3 py-2 bg-amber-50/70 border-b border-amber-100 flex items-center justify-between">
          <span class="font-bold text-slate-800">Phân tích quyết toán</span>
          <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-700">Chưa quyết toán</span>
        </div>
        <div class="p-3 space-y-1.5 divide-y divide-slate-100">
          <div class="pb-1.5 flex justify-between"><span>GMV đơn</span><span class="font-semibold">${Store.fmtFullVND(ordGmv)}</span></div>
          <div class="py-1.5 flex justify-between"><span>Giảm giá của Shop</span><span class="text-rose-600">-${Store.fmtFullVND(o.seller_discount || o.discount || 0)}</span></div>
          <div class="py-1.5 flex justify-between"><span>Trợ giá sàn TikTok</span><span class="text-violet-700">-${Store.fmtFullVND(o.platform_discount || 0)}</span></div>
          <div class="pt-1.5 text-[11px] text-slate-500">Đơn chưa chốt sao kê trên TikTok Shop nên chưa có số tiền quyết toán.</div>
        </div>
      `;
      return;
    }

    const feeRows = (res.fee_items || []).map((f) => `
      <div class="px-3 py-1.5 flex justify-between text-slate-600">
        <span class="pl-2">${this.escHtml(f.label)}</span>
        <span class="${f.amount < 0 ? 'text-slate-800' : 'text-slate-600'}">${fmtSigned(f.amount)}</span>
      </div>
    `).join('');

    const settleTone = Number(res.settlement_amount || 0) >= 0
      ? 'bg-emerald-50/60 text-emerald-700'
      : 'bg-rose-50/70 text-rose-600';

    box.innerHTML = `
      <div class="px-3 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <span class="font-bold text-slate-900">Phân tích quyết toán</span>
          <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-700">Đã quyết toán</span>
        </div>
        ${res.statement_date ? `<span class="text-[11px] text-slate-500">Ngày QT: <strong class="text-slate-700">${this.escHtml(res.statement_date)}</strong></span>` : ''}
      </div>
      ${res.statement_id ? `<div class="px-3 py-1.5 bg-slate-50/40 border-b border-slate-100 flex justify-between text-[11px] text-slate-500"><span>ID thu nhập liên quan</span><span class="font-mono text-slate-700">${this.escHtml(res.statement_id)}</span></div>` : ''}
      <div class="divide-y divide-slate-100">
        <div>
          <div class="px-3 py-2 bg-slate-50/80 flex justify-between font-semibold text-slate-900">
            <span>Tổng doanh thu</span>
            <span>${Store.fmtFullVND(res.revenue_amount)}</span>
          </div>
          <div class="px-3 py-1.5 flex justify-between text-slate-600">
            <span class="pl-2">Tổng phụ sau giảm giá của người bán</span>
            <span>${Store.fmtFullVND(res.subtotal_after_seller_discount)}</span>
          </div>
        </div>
        <div>
          <div class="px-3 py-2 bg-slate-50/80 flex justify-between font-semibold text-slate-900">
            <span>Tổng phí</span>
            <span class="text-rose-600">${fmtSigned(res.total_fees)}</span>
          </div>
          ${feeRows}
        </div>
        <div class="px-3 py-2.5 ${settleTone} flex justify-between items-center font-bold text-sm">
          <span>Tổng số tiền quyết toán</span>
          <span>${fmtSigned(res.settlement_amount)}</span>
        </div>
      </div>
    `;
  },

  openOrderModal(o) {
    const Store = window.OmniStore;
    const meta = Store.SHOPS[o.shop_id] || Store.SHOPS.shopee_manual;
    const fees = this.getOrderFees(o);
    const ordGmv = this.getOrderGmv(o);
    const isLost = o.status === 'Đã hủy' || o.status === 'Hoàn trả';
    const settle = isLost ? -fees : (ordGmv - fees);
    const items = (Array.isArray(o.items) && o.items.length > 0)
      ? o.items
      : [{ sku_id: o.sku_id || '-', product: o.product || 'Sản phẩm', variant: o.variant || '', qty: o.qty || 1, gmv: o.gmv || 0 }];
    const totalQty = items.reduce((s, it) => s + (Number(it.qty) || 1), 0);

    window.OmniApp.openModal(`
      <div class="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden">
        <div class="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div>
            <h3 class="text-sm font-bold text-slate-900">Đơn ${this.escHtml(o.order_id)} — ${meta.name}</h3>
            <p class="text-xs text-slate-500">${this.escHtml(o.time)} • ${this.escHtml(o.status)}</p>
          </div>
          <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500"><i data-lucide="x" class="w-4 h-4"></i></button>
        </div>
        <div class="p-5 space-y-3 text-xs">
          <div class="bg-slate-50 rounded-xl p-3 space-y-1.5">
            <div class="flex justify-between"><span class="text-slate-500">Khách hàng:</span><span class="font-semibold text-slate-900">${this.escHtml(o.customer)}</span></div>
            ${o.cancel_reason ? `<div class="flex justify-between gap-2"><span class="text-rose-500 shrink-0">Lý do hủy:</span><span class="text-rose-700 text-right">${this.escHtml(o.cancel_reason)}</span></div>` : ''}
          </div>

          <div class="rounded-xl border border-slate-200 overflow-hidden">
            <div class="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <span class="font-bold text-slate-700">Sản phẩm trong đơn (${items.length} dòng)</span>
              <span class="text-[11px] font-semibold text-brand-700">Tổng SL: ${totalQty}</span>
            </div>
            <div class="divide-y divide-slate-100 max-h-56 overflow-y-auto">
              ${items.map((it, idx) => `
                <div class="px-3 py-2.5 flex items-start justify-between gap-3">
                  <div class="min-w-0 flex-1">
                    <div class="font-semibold text-slate-900 leading-snug"><span class="text-slate-400 mr-1">${idx + 1}.</span>${this.escHtml(it.product || 'Sản phẩm')}</div>
                    <div class="flex flex-wrap items-center gap-1.5 mt-1 text-[11px] text-slate-500">
                      ${it.variant ? `<span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">${this.escHtml(it.variant)}</span>` : ''}
                      ${it.sku_id && it.sku_id !== '-' ? `<span class="font-mono text-[10px] text-slate-400">SKU: ${this.escHtml(it.sku_id)}</span>` : ''}
                    </div>
                  </div>
                  <div class="text-right shrink-0">
                    <div class="font-bold text-slate-800">×${Number(it.qty) || 1}</div>
                    ${Number(it.gmv) > 0 ? `<div class="text-[11px] text-slate-500">${Store.fmtFullVND(it.gmv)}</div>` : `<div class="text-[10px] text-emerald-600 font-semibold">Quà tặng / 0đ</div>`}
                  </div>
                </div>
              `).join('')}
            </div>
          </div>

          ${o.shop_id === 'tiktok_api' ? `
            <div id="tt-settlement-box" data-oid="${this.escHtml(o.order_id)}" class="rounded-xl border border-slate-200 overflow-hidden">
              <div class="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <span class="font-bold text-slate-800">Phân tích quyết toán</span>
                <span class="text-[11px] text-slate-400">Đang tải từ TikTok Shop...</span>
              </div>
              <div class="px-3 py-3 text-slate-500 text-center">Đang lấy chi tiết phí &amp; tiền quyết toán...</div>
            </div>
          ` : `
            <div class="divide-y divide-slate-100">
              <div class="py-2 flex justify-between"><span>GMV đơn</span><span class="font-semibold">${Store.fmtFullVND(ordGmv)}</span></div>
              <div class="py-2 flex justify-between"><span>Phí cố định sàn</span><span>-${Store.fmtFullVND(o.fixed_fee)}</span></div>
              <div class="py-2 flex justify-between"><span>Phí Dịch Vụ</span><span>-${Store.fmtFullVND(o.service_fee)}</span></div>
              <div class="py-2 flex justify-between"><span>Phí xử lý giao dịch</span><span>-${Store.fmtFullVND(o.pay_fee)}</span></div>
              <div class="py-2.5 flex justify-between font-bold text-sm ${settle >= 0 ? 'text-emerald-700' : 'text-rose-600'}"><span>Tiền Quyết toán thực nhận</span><span>${Store.fmtFullVND(settle)}</span></div>
            </div>
          `}
        </div>
      </div>
    `);

    if (o.shop_id === 'tiktok_api') {
      const box = document.getElementById('tt-settlement-box');
      if (!box) return;

      const reqOrderId = String(o.order_id);
      if (this._settlementCache.has(reqOrderId)) {
        this.renderTikTokSettlementBox(box, o, this._settlementCache.get(reqOrderId));
        return;
      }

      fetch(`/api/v1/tiktok/orders/${encodeURIComponent(reqOrderId)}/settlement`)
        .then((r) => r.json())
        .then((res) => {
          if (res && res.ok && res.settled) {
            this._settlementCache.set(reqOrderId, res);
          }
          const liveBox = document.getElementById('tt-settlement-box');
          if (!liveBox || liveBox.dataset.oid !== reqOrderId) return;
          this.renderTikTokSettlementBox(liveBox, o, res);
        })
        .catch(() => {
          const liveBox = document.getElementById('tt-settlement-box');
          if (!liveBox || liveBox.dataset.oid !== reqOrderId) return;
          liveBox.innerHTML = `<div class="p-3 text-rose-600">Không kết nối được máy chủ để tải dữ liệu quyết toán.</div>`;
        });
    }
  },

  parseOrderTimeMs(str) {
    const s = String(str || '').trim();
    if (!s) return NaN;
    const m = s.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?::(\d{2}))?/);
    if (m) return Date.parse(`${m[1]}T${m[2]}:${m[3] || '00'}+07:00`);
    const dOnly = s.match(/^(\d{4}-\d{2}-\d{2})$/);
    if (dOnly) return Date.parse(`${dOnly[1]}T00:00:00+07:00`);
    return Date.parse(s);
  },

  formatPrepElapsed(ms) {
    if (!Number.isFinite(ms) || ms < 0) return 'Vừa phát sinh';
    const totalMins = Math.floor(ms / 60000);
    if (totalMins < 1) return 'Vừa phát sinh';
    const days = Math.floor(totalMins / 1440);
    const hours = Math.floor((totalMins % 1440) / 60);
    const mins = totalMins % 60;
    if (days > 0) return hours > 0 ? `${days} ngày ${hours} giờ` : `${days} ngày`;
    if (hours > 0) return mins > 0 ? `${hours} giờ ${mins} phút` : `${hours} giờ`;
    return `${mins} phút`;
  },

  renderPrepSummary(container) {
    const Store = window.OmniStore;
    const sf = Store.state.filters.shop || 'all';
    const rawMode = Store.state.filters.prepMode;
    const mode = (rawMode === 'pending' || rawMode === 'processed' || rawMode === 'packed_day') ? rawMode : 'processed';
    const nowMs = Date.now();
    const LATE_THRESHOLD_MS = 12 * 3600 * 1000;

    const pad = (n) => String(n).padStart(2, '0');
    const toYmd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const todayYmd = toYmd(new Date());
    const yestYmd = toYmd(new Date(Date.now() - 86400000));
    const selectedDate = Store.state.filters.prepDate || todayYmd;
    Store.state.filters.prepDate = selectedDate;
    const fmtDmy = (ymd) => String(ymd || '').split('-').reverse().join('/');
    const shiftYmd = (ymd, delta) => {
      const d = new Date(`${ymd}T00:00:00`);
      if (isNaN(d.getTime())) return todayYmd;
      d.setDate(d.getDate() + delta);
      return toYmd(d);
    };

    const allShopOrders = (Store.state.data.orders || []).filter((o) => sf === 'all' || o.shop_id === sf);
    const pendingList = allShopOrders.filter((o) => o.status === 'Chờ xử lý' || o.status === 'Chờ lấy hàng');
    const processedList = allShopOrders.filter((o) => o.status === 'Đã xử lý');
    const packedDayList = allShopOrders
      .filter((o) => {
        const pt = String(o.prepared_time || '').trim();
        return pt.startsWith(selectedDate) && o.status !== 'Đã hủy' && o.status !== 'Hoàn trả';
      })
      .sort((a, b) => String(b.prepared_time || '').localeCompare(String(a.prepared_time || '')));

    const allModeOrders = mode === 'packed_day'
      ? packedDayList
      : (mode === 'processed' ? processedList : pendingList)
          .slice().sort((a, b) => String(a.paid_time || a.time || '').localeCompare(String(b.paid_time || b.time || '')));

    const masterById = new Map((Store.state.data.masterProducts || []).map((m) => [m.id, m]));
    const countOrderUnits = (order) => {
      const lines = (Array.isArray(order.items) && order.items.length > 0)
        ? order.items
        : [{ sku_id: order.sku_id, product: order.product, variant: '', qty: order.qty || 1 }];
      let totalU = 0;
      lines.forEach((it) => {
        if (Store.isGiftItem && Store.isGiftItem(it.product, it.variant)) return;
        const rawQty = Math.max(1, Number(it.qty) || 1);
        const matchedSku = Store.findMatchingSku ? Store.findMatchingSku(order.shop_id, it.sku_id, it.product, it.variant) : null;
        const master = matchedSku && matchedSku.master_id ? masterById.get(matchedSku.master_id) : null;
        if (!master) return;
        const pack = Math.max(1, Math.round(Number(matchedSku.pack_qty) || 1));
        totalU += rawQty * pack;
      });
      return totalU;
    };

    const loadPrintedSlots = () => {
      try {
        const raw = localStorage.getItem('fyto_prep_printed_slots_v1');
        return new Set(Array.isArray(JSON.parse(raw)) ? JSON.parse(raw) : []);
      } catch (_) {
        return new Set();
      }
    };
    const savePrintedSlots = (setObj) => {
      try {
        const arr = Array.from(setObj).slice(-200);
        localStorage.setItem('fyto_prep_printed_slots_v1', JSON.stringify(arr));
      } catch (_) {}
    };
    const printedSlots = loadPrintedSlots();

    // Chia phiếu nhặt hàng theo khung 2 giờ từ 07:30 đến 17:30 (tự ẩn khung trống)
    const prepBatches = [];
    if (mode !== 'packed_day' && allModeOrders.length > 0) {
      const START_MIN = 7 * 60 + 30;
      const END_MIN = 17 * 60 + 30;
      const STEP_MIN = 120;
      const fmtMin = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
      const uniqueDates = new Set();
      const orderSlotInfo = allModeOrders.map((o) => {
        const raw = String(o.paid_time || o.time || '').trim();
        const ymd = raw.slice(0, 10) || todayYmd;
        const hhmm = raw.slice(11, 16);
        const parts = hhmm.split(':').map(Number);
        const mins = (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1]))
          ? (parts[0] * 60 + parts[1])
          : START_MIN;
        uniqueDates.add(ymd);
        let sortMin, slotLabel, slotId;
        if (mins < START_MIN) {
          sortMin = -1;
          slotLabel = 'Trước 07:30';
          slotId = 'before_0730';
        } else if (mins >= END_MIN) {
          sortMin = END_MIN + 1;
          slotLabel = 'Sau 17:30';
          slotId = 'after_1730';
        } else {
          const idx = Math.floor((mins - START_MIN) / STEP_MIN);
          const sMin = START_MIN + idx * STEP_MIN;
          const eMin = Math.min(END_MIN, sMin + STEP_MIN);
          sortMin = sMin;
          slotLabel = `${fmtMin(sMin)} – ${fmtMin(eMin)}`;
          slotId = `${sMin}_${eMin}`;
        }
        return { o, ymd, sortMin, slotLabel, slotId };
      });
      const multiDay = uniqueDates.size > 1;
      const slotMap = new Map();
      orderSlotInfo.forEach(({ o, ymd, sortMin, slotLabel, slotId }) => {
        const key = `${mode}_${ymd}_${slotId}`;
        if (!slotMap.has(key)) {
          const dispLabel = multiDay ? `${fmtDmy(ymd).slice(0, 5)} · ${slotLabel}` : slotLabel;
          slotMap.set(key, {
            key,
            ymd,
            sortMin,
            label: dispLabel,
            orders: [],
            units: 0,
            shopCounts: { shopee_api: 0, shopee_manual: 0, tiktok_api: 0 }
          });
        }
        const g = slotMap.get(key);
        g.orders.push(o);
        g.units += countOrderUnits(o);
        if (g.shopCounts[o.shop_id] !== undefined) g.shopCounts[o.shop_id] += 1;
      });
      Array.from(slotMap.values())
        .filter((g) => g.orders.length > 0)
        .sort((a, b) => a.ymd.localeCompare(b.ymd) || a.sortMin - b.sortMin)
        .forEach((g, idx) => prepBatches.push({ ...g, index: idx + 1 }));
    }

    let selectedSlotKey = Store.state.filters.prepSlotKey;
    if (mode === 'packed_day' || prepBatches.length === 0) {
      selectedSlotKey = null;
    } else if (selectedSlotKey === undefined) {
      selectedSlotKey = prepBatches[0].key;
      Store.state.filters.prepSlotKey = selectedSlotKey;
    } else if (selectedSlotKey !== null && !prepBatches.some((b) => b.key === selectedSlotKey)) {
      selectedSlotKey = prepBatches[0].key;
      Store.state.filters.prepSlotKey = selectedSlotKey;
    }
    const activeBatch = selectedSlotKey ? prepBatches.find((b) => b.key === selectedSlotKey) : null;
    const prepOrders = activeBatch ? activeBatch.orders : allModeOrders;

    const byShopOrders = { shopee_api: 0, shopee_manual: 0, tiktok_api: 0 };
    const masterPick = new Map();
    let lateCount = 0;

    const prepOrderMeta = prepOrders.map((o) => {
      const isProcessed = o.status === 'Đã xử lý';
      const prepTimeStr = String(o.prepared_time || '').trim();
      const prepMs = prepTimeStr ? this.parseOrderTimeMs(prepTimeStr) : NaN;
      const elapsedMs = Number.isFinite(prepMs) ? Math.max(0, nowMs - prepMs) : NaN;
      const isLate = mode === 'processed' && isProcessed && Number.isFinite(elapsedMs) && elapsedMs > LATE_THRESHOLD_MS;
      if (isLate) lateCount += 1;
      return { o, isProcessed, prepTimeStr, elapsedMs, isLate };
    });

    if (mode !== 'packed_day') {
      prepOrderMeta.sort((a, b) => {
        if (a.isLate !== b.isLate) return a.isLate ? -1 : 1;
        if (a.isProcessed && b.isProcessed) return String(a.prepTimeStr || '9').localeCompare(String(b.prepTimeStr || '9'));
        return 0;
      });
    }

    prepOrders.forEach((o) => {
      if (byShopOrders[o.shop_id] !== undefined) byShopOrders[o.shop_id] += 1;
      const lines = (Array.isArray(o.items) && o.items.length > 0)
        ? o.items
        : [{ sku_id: o.sku_id, product: o.product, variant: '', qty: o.qty || 1 }];

      lines.forEach((it) => {
        if (Store.isGiftItem && Store.isGiftItem(it.product, it.variant)) return;
        const rawQty = Math.max(1, Number(it.qty) || 1);
        const matchedSku = Store.findMatchingSku ? Store.findMatchingSku(o.shop_id, it.sku_id, it.product, it.variant) : null;
        const master = matchedSku && matchedSku.master_id ? masterById.get(matchedSku.master_id) : null;
        if (!master) return;

        const pack = Math.max(1, Math.round(Number(matchedSku.pack_qty) || 1));
        const units = rawQty * pack;
        if (!masterPick.has(master.id)) {
          masterPick.set(master.id, {
            id: master.id,
            code: master.code || '-',
            name: master.name || 'Sản phẩm chính',
            unit: master.unit || 'Hộp',
            total: 0,
            byShop: { shopee_api: 0, shopee_manual: 0, tiktok_api: 0 },
            orderIds: new Set()
          });
        }
        const rec = masterPick.get(master.id);
        rec.total += units;
        if (rec.byShop[o.shop_id] !== undefined) rec.byShop[o.shop_id] += units;
        rec.orderIds.add(o.order_id);
      });
    });

    const masterRows = Array.from(masterPick.values()).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
    const pickedUpCnt = mode === 'packed_day' ? prepOrders.filter(o => o.status !== 'Đã xử lý' && o.status !== 'Chờ xử lý' && o.status !== 'Chờ lấy hàng').length : 0;
    const waitingShipCnt = mode === 'packed_day' ? prepOrders.filter(o => o.status === 'Đã xử lý').length : 0;

    const colSpan = mode === 'packed_day' ? 5 : 4;

    const renderOrderRowsHtml = (items) => {
      if (items.length === 0) {
        return `<tr><td colspan="${colSpan}" class="py-8 text-center text-slate-400">${mode === 'packed_day' ? `Không có đơn nào ghi nhận đóng hàng ngày ${fmtDmy(selectedDate)}.` : 'Không có đơn hàng nào.'}</td></tr>`;
      }
      return items.map(({ o, isProcessed, prepTimeStr, elapsedMs, isLate }) => {
        const meta = Store.SHOPS[o.shop_id] || Store.SHOPS.shopee_manual;
        const rawOrderTime = String(o.paid_time || o.time || '').slice(0, 16);
        const orderMs = rawOrderTime ? this.parseOrderTimeMs(rawOrderTime) : NaN;
        const orderElapsedMs = Number.isFinite(orderMs) ? Math.max(0, nowMs - orderMs) : NaN;
        const elapsedText = Number.isFinite(elapsedMs) ? this.formatPrepElapsed(elapsedMs) : '';
        const orderElapsedText = Number.isFinite(orderElapsedMs) ? this.formatPrepElapsed(orderElapsedMs) : '';
        const isWarnSoon = !isLate && Number.isFinite(elapsedMs) && elapsedMs >= 6 * 3600 * 1000;

        let timeCellHtml = '';
        if (mode === 'packed_day') {
          const hhmm = prepTimeStr.slice(11, 16) || '—';
          timeCellHtml = `<span class="font-semibold text-slate-800">${this.escHtml(hhmm)}</span> <span class="text-[11px] text-slate-400">(${fmtDmy(selectedDate).slice(0, 5)})</span>`;
        } else if (isProcessed) {
          timeCellHtml = prepTimeStr
            ? `<div class="flex items-center gap-2">
                 <span class="font-semibold ${isLate ? 'text-rose-700' : isWarnSoon ? 'text-amber-700' : 'text-slate-800'}">${this.escHtml(prepTimeStr.slice(0, 16))}</span>
                 <span class="text-[11px] ${isLate ? 'px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-bold' : 'text-slate-400'}">${isLate ? `Quá ${this.escHtml(elapsedText)} · Trễ` : `Đã qua ${this.escHtml(elapsedText)}`}</span>
               </div>`
            : `<span class="text-slate-400 text-[11px]">Chưa có mốc giờ</span>`;
        } else {
          timeCellHtml = `<div class="flex items-center gap-2">
               <span class="font-semibold text-slate-800">${this.escHtml(rawOrderTime || '—')}</span>
               ${orderElapsedText ? `<span class="text-[11px] text-slate-400">${this.escHtml(orderElapsedText)} trước</span>` : ''}
             </div>`;
        }

        const rawLines = (Array.isArray(o.items) && o.items.length > 0)
          ? o.items
          : [{ sku_id: o.sku_id, product: o.product, variant: '', qty: o.qty || 1 }];
        const mainLines = rawLines.filter((it) => !(Store.isGiftItem && Store.isGiftItem(it.product, it.variant)));
        const showLines = mainLines.length > 0 ? mainLines : rawLines;
        const itemsHtml = showLines.map((it) => `<span class="inline-block mr-3">${this.escHtml(it.product || '')}${it.variant ? ` <span class="text-slate-400">[${this.escHtml(it.variant)}]</span>` : ''} <strong class="text-slate-900">×${it.qty || 1}</strong></span>`).join('');
        const searchText = `${o.order_id || ''} ${showLines.map(it => `${it.product || ''} ${it.variant || ''}`).join(' ')}`.toLowerCase();

        const statusLabel = o.status === 'Đã xử lý' ? 'Chờ shipper lấy' : o.status;
        const statusCls = o.status === 'Đã xử lý'
          ? 'bg-sky-50 text-sky-700'
          : (o.status === 'Đang giao' || o.status === 'Đã giao' || o.status === 'Hoàn thành')
            ? 'bg-emerald-50 text-emerald-700'
            : (this.STATUS_BADGES[o.status] || 'bg-slate-100 text-slate-700');

        return `
          <tr class="hover:bg-slate-50/80 cursor-pointer ${isLate ? 'bg-rose-50/40' : ''}" data-prep-oid="${this.escHtml(o.order_id)}" data-prep-search="${this.escHtml(searchText)}">
            <td class="py-2 px-4 font-mono font-semibold text-brand-700 whitespace-nowrap">${this.escHtml(o.order_id)}</td>
            <td class="py-2 px-3 whitespace-nowrap">${timeCellHtml}</td>
            <td class="py-2 px-3 whitespace-nowrap"><span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${meta.badgeBg} ${meta.badgeText}">${meta.name}</span></td>
            <td class="py-2 px-3 text-slate-700">${itemsHtml}</td>
            ${mode === 'packed_day' ? `<td class="py-2 px-4 text-center whitespace-nowrap"><span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${statusCls}">${this.escHtml(statusLabel)}</span></td>` : ''}
          </tr>
        `;
      }).join('');
    };

    container.innerHTML = `
      <div class="space-y-3.5">
        <div class="flex flex-wrap items-center justify-between gap-2.5">
          <div class="flex flex-wrap items-center gap-2">
            <div class="inline-flex bg-slate-200/70 p-1 rounded-xl text-xs" id="prep-mode-tabs">
              <button type="button" data-pmode="processed" class="px-3 py-1.5 rounded-lg font-semibold transition ${mode === 'processed' ? 'bg-sky-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'}">Đã xử lý (${processedList.length})</button>
              <button type="button" data-pmode="pending" class="px-3 py-1.5 rounded-lg font-semibold transition ${mode === 'pending' ? 'bg-amber-500 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'}">Chưa xử lý (${pendingList.length})</button>
              <button type="button" data-pmode="packed_day" class="px-3 py-1.5 rounded-lg font-semibold transition ${mode === 'packed_day' ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'}">Đã đóng trong ngày (${packedDayList.length})</button>
            </div>
            ${mode === 'packed_day' ? `
              <div class="inline-flex items-center bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden text-xs">
                <button type="button" id="prep-prev-day" class="px-2 py-1.5 hover:bg-slate-100 text-slate-600 transition" title="Ngày trước"><i data-lucide="chevron-left" class="w-3.5 h-3.5"></i></button>
                <input type="date" id="prep-date-inp" value="${selectedDate}" max="${todayYmd}" class="px-1.5 py-1 text-xs font-semibold text-slate-800 focus:outline-none bg-transparent" />
                <button type="button" id="prep-next-day" class="px-2 py-1.5 hover:bg-slate-100 text-slate-600 transition disabled:opacity-30" ${selectedDate >= todayYmd ? 'disabled' : ''} title="Ngày sau"><i data-lucide="chevron-right" class="w-3.5 h-3.5"></i></button>
              </div>
              <button type="button" id="btn-prep-export-misa" ${packedDayList.length === 0 ? 'disabled' : ''} class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-semibold shadow-sm transition">
                <i data-lucide="file-spreadsheet" class="w-3.5 h-3.5"></i> Xuất MISA
              </button>
            ` : (lateCount > 0 ? `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700 border border-rose-200"><i data-lucide="alert-triangle" class="w-3.5 h-3.5"></i> ${lateCount} đơn quá 12h</span>` : '')}
          </div>
        </div>

        ${mode !== 'packed_day' && prepBatches.length > 0 ? `
          <div id="prep-batch-cards" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            ${prepBatches.map((b) => {
              const isSelected = activeBatch && activeBatch.key === b.key;
              const isPrinted = printedSlots.has(b.key);
              return `
                <div role="button" tabindex="0" data-slot-key="${this.escHtml(b.key)}" class="prep-batch-card text-left p-3 rounded-xl border transition cursor-pointer select-none ${
                  isSelected
                    ? 'border-[#6E3264] bg-[#faf4f9] ring-2 ring-[#6E3264]/15 shadow-sm'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                }">
                  <div class="flex items-center justify-between gap-2 mb-1.5">
                    <span class="text-xs font-extrabold ${isSelected ? 'text-[#6E3264]' : 'text-slate-900'}">Phiếu #${b.index} · ${this.escHtml(b.label)}</span>
                    <button type="button" data-toggle-print="${this.escHtml(b.key)}" title="Bấm để đổi trạng thái in" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold transition ${
                      isPrinted
                        ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200/80'
                        : 'bg-amber-50 text-amber-700 border border-amber-200/80 hover:bg-amber-100'
                    }">${isPrinted ? '<i data-lucide="check" class="w-3 h-3"></i>Đã in' : 'Chưa in'}</button>
                  </div>
                  <div class="flex items-baseline justify-between text-xs tabular-nums">
                    <span class="font-bold text-slate-900">${b.orders.length} đơn</span>
                    <span class="font-bold text-[#6E3264]">${b.units.toLocaleString('vi-VN')} hộp/lọ</span>
                  </div>
                  <div class="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                    <span>SP thường: <strong class="text-slate-800">${b.shopCounts.shopee_api}</strong></span>
                    <span>·</span>
                    <span>Mall: <strong class="text-slate-800">${b.shopCounts.shopee_manual}</strong></span>
                    <span>·</span>
                    <span>TikTok: <strong class="text-slate-800">${b.shopCounts.tiktok_api}</strong></span>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        ` : ''}

        <div class="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
          <div class="px-4 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <i data-lucide="package-check" class="w-4 h-4 text-brand-600"></i>
              <h3 class="text-xs sm:text-sm font-bold text-slate-900">${mode === 'packed_day'
                ? `Tổng Hợp Sản Phẩm Đã Đóng Ngày ${fmtDmy(selectedDate)}`
                : (activeBatch ? `Phiếu Nhặt Hàng · Phiếu #${activeBatch.index} (${this.escHtml(activeBatch.label)})` : 'Phiếu Nhặt Hàng Theo Sản Phẩm Chính')}</h3>
            </div>
            ${mode !== 'packed_day' && masterRows.length > 0 ? `
              <button type="button" id="btn-prep-print-slip" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#6E3264] hover:bg-[#58254f] text-white text-xs font-semibold shadow-sm transition">
                <i data-lucide="printer" class="w-3.5 h-3.5"></i> In phiếu
              </button>
            ` : ''}
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs border-collapse tabular-nums">
              <thead>
                <tr class="bg-slate-50 text-slate-500 text-[11px] uppercase border-b border-slate-200">
                  <th class="py-2 px-4 font-semibold w-28">Mã SP</th>
                  <th class="py-2 px-3 font-semibold">Tên Sản Phẩm Chính</th>
                  <th class="py-2 px-3 font-semibold text-right w-28">Shopee Thường</th>
                  <th class="py-2 px-3 font-semibold text-right w-28">Shopee Mall</th>
                  <th class="py-2 px-3 font-semibold text-right w-28">TikTok Shop</th>
                  <th class="py-2 px-4 font-semibold text-right w-32">${mode === 'packed_day' ? 'Tổng Đã Đóng' : 'Tổng Cần Lấy'}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                ${masterRows.length === 0 ? `
                  <tr><td colspan="6" class="py-8 text-center text-slate-400">${mode === 'packed_day' ? `Không có Sản phẩm chính nào ghi nhận đóng hàng ngày ${fmtDmy(selectedDate)}.` : 'Không có Sản phẩm chính nào cần chuẩn bị ở trạng thái này.'}</td></tr>
                ` : masterRows.map((r) => `
                  <tr class="hover:bg-slate-50/80">
                    <td class="py-2 px-4 font-mono text-[11px] font-semibold text-slate-600 whitespace-nowrap">${this.escHtml(r.code)}</td>
                    <td class="py-2 px-3 font-medium text-slate-900">${this.escHtml(r.name)}</td>
                    <td class="py-2 px-3 text-right text-slate-600">${r.byShop.shopee_api || '—'}</td>
                    <td class="py-2 px-3 text-right text-slate-600">${r.byShop.shopee_manual || '—'}</td>
                    <td class="py-2 px-3 text-right text-slate-600">${r.byShop.tiktok_api || '—'}</td>
                    <td class="py-2 px-4 text-right whitespace-nowrap">
                      <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${mode === 'packed_day' ? 'bg-emerald-50 text-emerald-700' : 'bg-brand-50 text-brand-700'}">${r.total.toLocaleString('vi-VN')} ${this.escHtml(r.unit)}</span>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <div class="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
          <div class="px-4 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2">
              <i data-lucide="clipboard-list" class="w-4 h-4 text-slate-500"></i>
              <h3 class="text-xs sm:text-sm font-bold text-slate-900">${mode === 'packed_day'
                ? `Danh Sách ${prepOrders.length} Đơn Đã Đóng Ngày ${fmtDmy(selectedDate)}`
                : `Danh Sách ${prepOrders.length} Đơn Hàng (${mode === 'processed' ? 'Đã xử lý' : 'Chưa xử lý'})`}</h3>
              ${mode === 'packed_day' ? `<span class="text-[11px] text-slate-500">· <strong class="text-emerald-700">${pickedUpCnt} đã giao ship</strong> / <strong class="text-sky-700">${waitingShipCnt} chờ ship lấy</strong></span>` : ''}
            </div>
            <div class="relative w-full sm:w-64">
              <i data-lucide="search" class="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2"></i>
              <input type="text" id="prep-order-search" placeholder="Tìm mã đơn, sản phẩm..." class="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50/70 focus:bg-white text-xs focus:outline-none focus:ring-2 focus:ring-brand-500" />
            </div>
          </div>
          <div class="overflow-x-auto max-h-[460px]">
            <table class="w-full text-left text-xs border-collapse tabular-nums">
              <thead>
                <tr class="bg-slate-50 text-slate-500 text-[11px] uppercase border-b border-slate-200">
                  <th class="py-2 px-4 font-semibold">Mã Đơn</th>
                  <th class="py-2 px-3 font-semibold">${mode === 'packed_day' ? 'Giờ Đóng Hàng' : (mode === 'processed' ? 'Thời Gian Chuẩn Bị' : 'Thời Gian Đặt Đơn')}</th>
                  <th class="py-2 px-3 font-semibold">Gian Hàng</th>
                  <th class="py-2 px-3 font-semibold">Sản Phẩm Trong Đơn</th>
                  ${mode === 'packed_day' ? '<th class="py-2 px-4 font-semibold text-center">Tình Trạng Giao</th>' : ''}
                </tr>
              </thead>
              <tbody id="prep-orders-tbody" class="divide-y divide-slate-100">
                ${renderOrderRowsHtml(prepOrderMeta)}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    if (window.lucide && window.lucide.createIcons) window.lucide.createIcons();

    const modeTabs = document.getElementById('prep-mode-tabs');
    if (modeTabs) {
      modeTabs.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-pmode]');
        if (!btn) return;
        Store.state.filters.prepMode = btn.dataset.pmode;
        Store.state.filters.prepSlotKey = undefined;
        window.OmniApp.renderCurrentPage();
      });
    }

    const batchCardsWrap = document.getElementById('prep-batch-cards');
    if (batchCardsWrap) {
      batchCardsWrap.addEventListener('click', (e) => {
        const toggleBtn = e.target.closest('button[data-toggle-print]');
        if (toggleBtn) {
          e.stopPropagation();
          const k = toggleBtn.dataset.togglePrint;
          if (printedSlots.has(k)) printedSlots.delete(k);
          else printedSlots.add(k);
          savePrintedSlots(printedSlots);
          window.OmniApp.renderCurrentPage();
          return;
        }
        const card = e.target.closest('[data-slot-key]');
        if (!card) return;
        const k = card.dataset.slotKey;
        Store.state.filters.prepSlotKey = (Store.state.filters.prepSlotKey === k) ? null : k;
        window.OmniApp.renderCurrentPage();
      });
    }

    const printSlipBtn = document.getElementById('btn-prep-print-slip');
    if (printSlipBtn) {
      printSlipBtn.addEventListener('click', () => {
        const titleText = activeBatch
          ? `PHIẾU NHẶT HÀNG — ĐỢT #${activeBatch.index} (${activeBatch.label})`
          : `PHIẾU NHẶT HÀNG (${mode === 'processed' ? 'Đã xử lý' : 'Chưa xử lý'})`;
        const totalUnitsPrint = masterRows.reduce((acc, r) => acc + r.total, 0);
        const nowStr = new Date().toLocaleString('vi-VN', { hour12: false });
        const rowsHtml = masterRows.map((r) => `
          <tr>
            <td style="text-align:center;width:28px;"><span style="display:inline-block;width:13px;height:13px;border:1px solid #475569;border-radius:2px;"></span></td>
            <td style="font-family:monospace;font-weight:700;">${this.escHtml(r.code)}</td>
            <td style="font-weight:600;">${this.escHtml(r.name)}</td>
            <td style="text-align:right;">${r.byShop.shopee_api || '—'}</td>
            <td style="text-align:right;">${r.byShop.shopee_manual || '—'}</td>
            <td style="text-align:right;">${r.byShop.tiktok_api || '—'}</td>
            <td style="text-align:right;font-weight:800;">${r.total.toLocaleString('vi-VN')} ${this.escHtml(r.unit)}</td>
          </tr>
        `).join('');
        const ordersHtml = prepOrders.map((o, idx) => {
          const sh = (Store.SHOPS[o.shop_id] || Store.SHOPS.shopee_manual).name.replace('Shopee ', 'SP ');
          const tm = String(o.paid_time || o.time || '').slice(11, 16) || '';
          return `<div style="display:flex;justify-content:space-between;gap:8px;padding:3px 0;border-bottom:1px dashed #e2e8f0;font-size:11px;">
            <span style="font-family:monospace;font-weight:600;">${idx + 1}. ${this.escHtml(o.order_id)}</span>
            <span style="color:#64748b;">${this.escHtml(tm)} · ${this.escHtml(sh)}</span>
          </div>`;
        }).join('');
        const w = window.open('', '_blank', 'width=820,height=900');
        if (w) {
          w.document.write(`<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><title>${this.escHtml(titleText)}</title>
            <style>
              body{font-family:Inter,Arial,sans-serif;color:#0f172a;margin:20px;font-size:12px;}
              table{width:100%;border-collapse:collapse;margin:12px 0;}
              th,td{padding:6px 8px;border-bottom:1px solid #cbd5e1;text-align:left;}
              th{background:#f1f5f9;font-size:11px;text-transform:uppercase;border-top:1px solid #64748b;border-bottom:1px solid #64748b;}
              @media print{body{margin:8mm;}}
            </style></head><body>
            <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0f172a;padding-bottom:8px;margin-bottom:12px;">
              <div>
                <div style="font-size:11px;font-weight:700;color:#6E3264;">FYTO+ ECOM · KHO HÀNG</div>
                <div style="font-size:16px;font-weight:800;margin-top:2px;">${this.escHtml(titleText)}</div>
              </div>
              <div style="text-align:right;font-size:11px;">
                <div style="font-weight:800;background:#0f172a;color:#fff;padding:3px 8px;border-radius:6px;display:inline-block;">${prepOrders.length} ĐƠN · ${totalUnitsPrint.toLocaleString('vi-VN')} SP</div>
                <div style="color:#64748b;margin-top:4px;">In lúc: ${this.escHtml(nowStr)}</div>
              </div>
            </div>
            <table>
              <thead><tr><th style="text-align:center;">✓</th><th>Mã SP</th><th>Tên Sản Phẩm Chính</th><th style="text-align:right;">SP Thg</th><th style="text-align:right;">Mall</th><th style="text-align:right;">TikTok</th><th style="text-align:right;">Tổng Lấy</th></tr></thead>
              <tbody>${rowsHtml}</tbody>
              <tfoot><tr style="font-weight:800;background:#f8fafc;border-top:2px solid #0f172a;"><td colspan="6" style="text-align:right;">TỔNG CỘNG</td><td style="text-align:right;">${totalUnitsPrint.toLocaleString('vi-VN')} SP</td></tr></tfoot>
            </table>
            <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#475569;margin-top:12px;margin-bottom:4px;">Danh sách ${prepOrders.length} mã đơn:</div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px 16px;border:1px solid #e2e8f0;border-radius:6px;padding:8px 10px;">${ordersHtml}</div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-top:24px;text-align:center;">
              <div><strong>Người nhặt hàng</strong><div style="color:#94a3b8;font-size:10px;margin-top:34px;">(Ký &amp; ghi rõ họ tên)</div></div>
              <div><strong>Người kiểm đóng gói</strong><div style="color:#94a3b8;font-size:10px;margin-top:34px;">(Ký &amp; ghi rõ họ tên)</div></div>
            </div>
          </body></html>`);
          w.document.close();
          w.focus();
          setTimeout(() => { try { w.print(); } catch (_) {} }, 250);
        }
        if (activeBatch) {
          printedSlots.add(activeBatch.key);
          savePrintedSlots(printedSlots);
          window.OmniApp.renderCurrentPage();
        }
      });
    }

    const prevDayBtn = document.getElementById('prep-prev-day');
    if (prevDayBtn) {
      prevDayBtn.addEventListener('click', () => {
        Store.state.filters.prepDate = shiftYmd(selectedDate, -1);
        window.OmniApp.renderCurrentPage();
      });
    }
    const nextDayBtn = document.getElementById('prep-next-day');
    if (nextDayBtn) {
      nextDayBtn.addEventListener('click', () => {
        const nxt = shiftYmd(selectedDate, 1);
        if (nxt <= todayYmd) {
          Store.state.filters.prepDate = nxt;
          window.OmniApp.renderCurrentPage();
        }
      });
    }
    const dateInp = document.getElementById('prep-date-inp');
    if (dateInp) {
      dateInp.addEventListener('change', (e) => {
        if (e.target.value) {
          Store.state.filters.prepDate = e.target.value;
          window.OmniApp.renderCurrentPage();
        }
      });
    }
    const misaExpBtn = document.getElementById('btn-prep-export-misa');
    if (misaExpBtn) {
      misaExpBtn.addEventListener('click', async () => {
        const origHtml = misaExpBtn.innerHTML;
        misaExpBtn.disabled = true;
        misaExpBtn.textContent = 'Đang xuất...';
        try {
          const resp = await fetch('/api/v1/export/misa-packed-day', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ date: selectedDate, shopId: sf })
          });
          if (!resp.ok) {
            const j = await resp.json().catch(() => ({}));
            throw new Error(j.error || `Lỗi xuất MISA (${resp.status})`);
          }
          const blob = await resp.blob();
          const encName = resp.headers.get('X-Export-Filename-Encoded');
          const dmyDash = selectedDate.split('-').reverse().join('-');
          const fname = encName ? decodeURIComponent(encName) : `Mẫu Bán hàng Misa ${dmyDash}.xlsx`;
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = fname;
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(url);
          const ordCnt = resp.headers.get('X-Export-Orders') || packedDayList.length;
          Store.showToast(`Đã xuất ${fname} (${ordCnt} đơn)!`);
        } catch (err) {
          Store.showToast(err.message || 'Không thể xuất file MISA.', 'error');
        } finally {
          misaExpBtn.disabled = false;
          misaExpBtn.innerHTML = origHtml;
          if (window.lucide && window.lucide.createIcons) window.lucide.createIcons();
        }
      });
    }

    const prepTbody = document.getElementById('prep-orders-tbody');
    if (prepTbody) {
      prepTbody.addEventListener('click', (e) => {
        const tr = e.target.closest('tr[data-prep-oid]');
        if (!tr) return;
        this.openOrderDetailModal(tr.dataset.prepOid);
      });
    }

    const searchInp = document.getElementById('prep-order-search');
    if (searchInp && prepTbody) {
      searchInp.addEventListener('input', () => {
        const q = searchInp.value.trim().toLowerCase();
        prepTbody.querySelectorAll('tr[data-prep-oid]').forEach((tr) => {
          const hay = tr.dataset.prepSearch || '';
          tr.classList.toggle('hidden', !!q && !hay.includes(q));
        });
      });
    }

    const syncBtn = document.getElementById('btn-prep-sync-fast');
    if (syncBtn) {
      syncBtn.addEventListener('click', async () => {
        const now = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
        const todayStr = fmt(now);
        const yestStr = fmt(new Date(now.getTime() - 86400000));
        const shopsToSync = sf === 'all' ? ['shopee_manual', 'shopee_api', 'tiktok_api'] : [sf];

        syncBtn.disabled = true;
        const origHtml = syncBtn.innerHTML;
        syncBtn.textContent = 'Đang cập nhật...';

        let okCount = 0;
        const errs = [];
        for (const sid of shopsToSync) {
          try {
            const resp = await fetch(`/api/v1/sync/${sid}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ days: 2, startDate: yestStr, endDate: todayStr })
            });
            const data = await resp.json();
            if (!resp.ok) throw new Error(data.error || 'Lỗi đồng bộ');
            okCount += 1;
          } catch (err) {
            errs.push(`${Store.SHOPS[sid]?.name || sid}: ${err.message}`);
          }
        }

        if (Store.initCloudSync) await Store.initCloudSync(() => window.OmniApp.renderCurrentPage());
        if (okCount > 0) {
          Store.showToast(`Đã cập nhật ${okCount}/${shopsToSync.length} shop (Hôm qua → Hôm nay)!`);
        }
        if (errs.length > 0) {
          Store.showToast(`Chưa đồng bộ được: ${errs.join(' · ')}`, 'error');
        }
        syncBtn.disabled = false;
        syncBtn.innerHTML = origHtml;
      });
    }

    const printBtn = document.getElementById('btn-prep-print');
    if (printBtn) {
      printBtn.addEventListener('click', () => {
        this.printPrepList({ modeLabel, prepOrders, byShopOrders, masterRows, lateCount });
      });
    }
  },

  printPrepList({ modeLabel, prepOrders, byShopOrders, masterRows, lateCount }) {
    const Store = window.OmniStore;
    const nowStr = new Date().toLocaleString('vi-VN');
    const win = window.open('', '_blank', 'width=860,height=720');
    if (!win) {
      Store.showToast('Trình duyệt đang chặn cửa sổ in. Hãy cho phép popup và thử lại.', 'error');
      return;
    }
    win.document.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Phiếu nhặt hàng - Fyto Ecom</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; padding: 24px; font-size: 13px; }
        h1 { font-size: 18px; margin: 0 0 4px; }
        .meta { color: #475569; font-size: 12px; margin-bottom: 16px; }
        .stats { display: flex; gap: 16px; margin-bottom: 16px; padding: 10px 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 18px; }
        th, td { border: 1px solid #cbd5e1; padding: 7px 10px; text-align: left; }
        th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; }
        .num { text-align: right; }
        .bold { font-weight: 700; }
        @media print { body { padding: 0; } }
      </style></head><body>
      <h1>PHIẾU NHẶT HÀNG — FYTO ECOM</h1>
      <div class="meta">Trạng thái: <strong>${this.escHtml(modeLabel)}</strong> · In lúc: ${this.escHtml(nowStr)}${lateCount > 0 ? ` · <strong>Cảnh báo giao trễ: ${lateCount} đơn quá 12h</strong>` : ''}</div>
      <div class="stats">
        <div><strong>Tổng đơn:</strong> ${prepOrders.length}</div>
        <div><strong>Shopee Thường:</strong> ${byShopOrders.shopee_api}</div>
        <div><strong>Shopee Mall:</strong> ${byShopOrders.shopee_manual}</div>
        <div><strong>TikTok Shop:</strong> ${byShopOrders.tiktok_api}</div>
      </div>
      <h3>Sản phẩm chính cần lấy</h3>
      <table><thead><tr><th>Mã SP</th><th>Tên Sản phẩm chính</th><th class="num">Shopee Thường</th><th class="num">Shopee Mall</th><th class="num">TikTok</th><th class="num">Tổng cần lấy</th></tr></thead><tbody>
        ${masterRows.length === 0 ? '<tr><td colspan="6">Không có sản phẩm chính nào.</td></tr>' : masterRows.map((r) => `<tr>
          <td>${this.escHtml(r.code)}</td><td>${this.escHtml(r.name)}</td>
          <td class="num">${r.byShop.shopee_api || ''}</td><td class="num">${r.byShop.shopee_manual || ''}</td><td class="num">${r.byShop.tiktok_api || ''}</td>
          <td class="num bold">${r.total} ${this.escHtml(r.unit)}</td>
        </tr>`).join('')}
      </tbody></table>
      <script>window.onload = function(){ window.print(); };</script>
      </body></html>`);
    win.document.close();
  },

  renderCancelSummary(container, orders) {
    const Store = window.OmniStore;
    const byStatus = {
      'Chờ xử lý': [0, 0],
      'Đã xử lý': [0, 0],
      'Đang giao': [0, 0],
      'Đã giao': [0, 0],
      'Hoàn thành': [0, 0],
      'Đã hủy': [0, 0],
      'Hoàn trả': [0, 0]
    };
    const reasons = {};
    let fFixed = 0, fSvc = 0, fPay = 0, fAff = 0;
    let totalSellerDisc = 0;
    let validCount = 0, validGmv = 0;
    let settledCount = 0, settledGmv = 0, settledNet = 0;
    let lostCount = 0;

    orders.forEach((o) => {
      if (!byStatus[o.status]) byStatus[o.status] = [0, 0];
      const gmv = this.getOrderGmv(o);
      byStatus[o.status][0] += 1;
      byStatus[o.status][1] += gmv;

      const isLost = o.status === 'Đã hủy' || o.status === 'Hoàn trả';
      const isUnpaid = o.status === 'Chưa thanh toán';
      const fixed = Number(o.fixed_fee) || 0;
      const svc = Number(o.service_fee) || 0;
      const pay = Number(o.pay_fee) || 0;
      const aff = Number(o.aff_fee) || 0;
      const orderFee = fixed + svc + pay + aff;

      fFixed += fixed;
      fSvc += svc;
      fPay += pay;
      fAff += aff;

      if (!isLost && !isUnpaid) {
        validCount += 1;
        validGmv += gmv;
        totalSellerDisc += (Number(o.seller_discount ?? o.discount ?? 0) || 0);
      }

      if (orderFee > 0) {
        settledCount += 1;
        if (!isLost) settledGmv += gmv;
        settledNet += isLost ? -orderFee : (gmv - orderFee);
      }

      if (isLost) {
        lostCount += 1;
        const r = o.cancel_reason || 'Không ghi rõ lý do';
        reasons[r] = (reasons[r] || 0) + 1;
      }
    });

    const totalOrders = orders.length;
    const totalFees = fFixed + fSvc + fPay + fAff;
    const feeRate = settledGmv > 0 ? (totalFees / settledGmv) * 100 : null;
    const netRate = settledGmv > 0 ? (settledNet / settledGmv) * 100 : null;
    const discRate = validGmv > 0 ? (totalSellerDisc / validGmv) * 100 : null;
    const lostRate = totalOrders > 0 ? (lostCount / totalOrders) * 100 : 0;
    const fmtPct = (v) => (v === null || !Number.isFinite(v) ? '—' : `${v.toFixed(1)}%`);

    const feeBreakdown = [
      { label: 'Phí cố định / Hoa hồng sàn', val: fFixed, bar: 'bg-orange-400', dot: 'bg-orange-400' },
      { label: 'Phí dịch vụ (Voucher Xtra, SFP, xử lý...)', val: fSvc, bar: 'bg-amber-400', dot: 'bg-amber-400' },
      { label: 'Phí giao dịch / Thanh toán', val: fPay, bar: 'bg-blue-400', dot: 'bg-blue-400' },
      { label: 'Hoa hồng Affiliate (KOC)', val: fAff, bar: 'bg-violet-400', dot: 'bg-violet-400' }
    ];

    const shopFilter = Store.state.filters.shop || 'all';
    const shopTitle = shopFilter === 'tiktok_api'
      ? 'Chi phí đơn TikTok Shop &amp; Lý do hủy'
      : shopFilter === 'shopee_manual'
        ? 'Chi phí đơn Shopee Mall &amp; Lý do hủy'
        : shopFilter === 'shopee_api'
          ? 'Chi phí đơn Shopee Thường &amp; Lý do hủy'
          : 'Chi phí đơn hàng &amp; Lý do hủy phổ biến';

    const topReasons = Object.entries(reasons).sort((a, b) => b[1] - a[1]).slice(0, 6);

    container.innerHTML = `
      <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div class="flex items-center justify-between mb-3">
            <h3 class="text-sm font-bold text-slate-900">Phân bổ Đơn hàng theo Trạng thái</h3>
            <span class="text-xs text-slate-500">${totalOrders} đơn</span>
          </div>
          <div class="divide-y divide-slate-100 text-xs sm:text-sm">
            ${Object.entries(byStatus).map(([k, [cnt, gmv]]) => `
              <div class="py-2.5 flex items-center justify-between">
                <span class="font-medium text-slate-700">${this.escHtml(k)}</span>
                <div class="text-right">
                  <span class="font-bold text-slate-900">${cnt} đơn</span>
                  <span class="text-xs text-slate-500 ml-2">· ${Store.fmtVND(gmv)}</span>
                </div>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div class="flex items-center justify-between gap-2 mb-3">
            <h3 class="text-sm font-bold text-slate-900">${shopTitle}</h3>
            <span class="text-[11px] text-slate-500 shrink-0">${settledCount}/${validCount} đơn đã có phí</span>
          </div>

          <div class="grid grid-cols-3 gap-2 mb-4 text-center">
            <div class="p-2.5 rounded-xl bg-amber-50 border border-amber-100/80">
              <div class="text-[11px] text-amber-800 font-medium">Tổng phí sàn</div>
              <div class="text-sm font-bold text-amber-950 mt-0.5">${Store.fmtVND(totalFees)}</div>
              <div class="text-[10px] text-amber-700 mt-0.5">${feeRate !== null ? `${fmtPct(feeRate)} GMV đã QT` : 'Chưa quyết toán'}</div>
            </div>
            <div class="p-2.5 rounded-xl bg-rose-50 border border-rose-100/80">
              <div class="text-[11px] text-rose-800 font-medium">Giảm giá Shop</div>
              <div class="text-sm font-bold text-rose-950 mt-0.5">${Store.fmtVND(totalSellerDisc)}</div>
              <div class="text-[10px] text-rose-700 mt-0.5">${discRate !== null ? `${fmtPct(discRate)} GMV hợp lệ` : '—'}</div>
            </div>
            <div class="p-2.5 rounded-xl bg-emerald-50 border border-emerald-100/80">
              <div class="text-[11px] text-emerald-800 font-medium">Thực nhận sau phí</div>
              <div class="text-sm font-bold ${settledNet < 0 ? 'text-rose-700' : 'text-emerald-950'} mt-0.5">${settledCount > 0 ? Store.fmtVND(settledNet) : '—'}</div>
              <div class="text-[10px] text-emerald-700 mt-0.5">${netRate !== null ? `${fmtPct(netRate)} GMV đã QT` : 'Chưa quyết toán'}</div>
            </div>
          </div>

          <div class="mb-4 pb-3 border-b border-slate-100">
            <div class="flex items-center justify-between text-xs font-semibold text-slate-600 mb-2">
              <span>Chi tiết</span>
              <span class="text-[11px] font-normal text-slate-400">Tính trên đơn đã quyết toán</span>
            </div>
            <div class="space-y-2 text-xs">
              ${feeBreakdown.map((f) => {
                const shareOfFee = totalFees > 0 ? Math.min(100, (f.val / totalFees) * 100) : 0;
                const pctGmv = settledGmv > 0 ? (f.val / settledGmv) * 100 : null;
                return `
                  <div>
                    <div class="flex items-center justify-between gap-2">
                      <span class="flex items-center gap-1.5 text-slate-700 truncate">
                        <span class="w-2 h-2 rounded-full ${f.dot} shrink-0"></span>
                        <span class="truncate">${f.label}</span>
                      </span>
                      <span class="shrink-0 text-right">
                        <strong class="text-slate-900">${Store.fmtVND(f.val)}</strong>
                        <span class="text-[11px] text-slate-400 ml-1">${pctGmv !== null && f.val > 0 ? `(${fmtPct(pctGmv)})` : ''}</span>
                      </span>
                    </div>
                    <div class="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden mt-1">
                      <div class="h-full ${f.bar} rounded-full" style="width: ${shareOfFee.toFixed(1)}%"></div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>

          <div class="space-y-1.5 text-xs">
            <div class="flex items-center justify-between gap-2">
              <span class="font-semibold text-slate-600">Top lý do hủy / hoàn:</span>
              <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold ${lostCount > 0 ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-500'}">${lostCount} đơn · ${lostRate.toFixed(1)}%</span>
            </div>
            ${topReasons.length === 0 ? `<p class="text-slate-400">Chưa có dữ liệu đơn hủy.</p>` : topReasons.map(([r, c]) => `
              <div class="flex justify-between gap-2 py-1 border-b border-slate-100">
                <span class="text-slate-700 truncate">${this.escHtml(r)}</span>
                <span class="font-semibold text-rose-600 shrink-0">${c} đơn</span>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  },

  openRawOrdersExportModal() {
    const Store = window.OmniStore;
    const { defStart, defEnd } = this.getDefaultDateRange(Store);
    const curShop = Store.state.filters.shop && Store.state.filters.shop !== 'all'
      ? Store.state.filters.shop
      : 'shopee_manual';

    window.OmniApp.openModal(`
      <div class="bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-w-md w-full mx-auto">
        <div class="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div class="flex items-center gap-2">
            <i data-lucide="download" class="w-4 h-4 text-brand-600"></i>
            <h3 class="text-sm font-bold text-slate-900">Xuất Excel đơn hàng đầy đủ cột</h3>
          </div>
          <button type="button" data-close-modal class="p-1 rounded-lg hover:bg-slate-200/70 text-slate-500">✕</button>
        </div>
        <div class="p-5 space-y-4 text-xs">
          <p class="text-slate-600 leading-relaxed">Kéo trực tiếp dữ liệu đầy đủ từ API sàn (gồm mã đơn, SKU, giá gốc, giảm giá, phí sàn, quyết toán, mã vận đơn, đơn vị vận chuyển, người nhận, SĐT, địa chỉ) theo đúng cấu trúc file xuất <strong>Order.all</strong> (Shopee) hoặc <strong>OrderSKUList</strong> (TikTok Shop).</p>
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Chọn gian hàng</label>
            <select id="raw-exp-shop" class="w-full border border-slate-200 rounded-lg px-3 py-2 bg-slate-50 font-semibold text-slate-800">
              <option value="shopee_manual" ${curShop === 'shopee_manual' ? 'selected' : ''}>Shopee Mall (chuẩn Order.all)</option>
              <option value="shopee_api" ${curShop === 'shopee_api' ? 'selected' : ''}>Shopee Thường (chuẩn Order.all)</option>
              <option value="tiktok_api" ${curShop === 'tiktok_api' ? 'selected' : ''}>TikTok Shop (chuẩn OrderSKUList)</option>
            </select>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Từ ngày</label>
              <input type="date" id="raw-exp-start" value="${defStart}" class="w-full border border-slate-200 rounded-lg px-2.5 py-2 bg-slate-50 font-medium" />
            </div>
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Đến ngày</label>
              <input type="date" id="raw-exp-end" value="${defEnd}" class="w-full border border-slate-200 rounded-lg px-2.5 py-2 bg-slate-50 font-medium" />
            </div>
          </div>
          <div id="raw-exp-err" class="hidden text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 text-[11px] font-medium"></div>
          <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" data-close-modal class="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 font-medium hover:bg-slate-50">Đóng</button>
            <button type="button" id="btn-raw-exp-dl" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white font-semibold shadow-sm transition">
              <i data-lucide="download" class="w-3.5 h-3.5"></i> Tải file Excel
            </button>
          </div>
        </div>
      </div>
    `);

    const dlBtn = document.getElementById('btn-raw-exp-dl');
    const errBox = document.getElementById('raw-exp-err');
    if (!dlBtn) return;

    dlBtn.addEventListener('click', async () => {
      const shopId = document.getElementById('raw-exp-shop').value;
      const startDate = document.getElementById('raw-exp-start').value;
      const endDate = document.getElementById('raw-exp-end').value;

      errBox.classList.add('hidden');
      if (startDate && endDate && startDate > endDate) {
        errBox.textContent = 'Ngày bắt đầu không được lớn hơn ngày kết thúc.';
        errBox.classList.remove('hidden');
        return;
      }

      const origHtml = dlBtn.innerHTML;
      dlBtn.disabled = true;
      dlBtn.textContent = 'Đang kéo dữ liệu & tạo file...';

      try {
        const resp = await fetch('/api/v1/export/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ shopId, startDate, endDate })
        });
        if (!resp.ok) {
          const j = await resp.json().catch(() => ({}));
          throw new Error(j.error || `Lỗi xuất file (${resp.status})`);
        }
        const blob = await resp.blob();
        const fname = resp.headers.get('X-Export-Filename') || `Order_${shopId}_${startDate || 'all'}.xlsx`;
        const ordCnt = resp.headers.get('X-Export-Orders') || '';
        const rowCnt = resp.headers.get('X-Export-Rows') || '';

        this.triggerBlobDownload(blob, fname);
        window.OmniApp.closeModal();
        Store.showToast(`Đã xuất ${ordCnt} đơn hàng (${rowCnt} dòng)!`);
      } catch (err) {
        errBox.textContent = err.message || 'Không thể xuất file Excel đơn hàng.';
        errBox.classList.remove('hidden');
      } finally {
        dlBtn.disabled = false;
        dlBtn.innerHTML = origHtml;
        if (window.lucide) window.lucide.createIcons();
      }
    });
  }
};
