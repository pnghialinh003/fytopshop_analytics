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

    root.innerHTML = `
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 class="text-lg sm:text-xl font-bold text-slate-900">Quản lý Đơn hàng</h1>
          <p class="text-xs text-slate-500">Tổng cộng <strong>${allOrders.length}</strong> mã đơn hàng trong kỳ đã chọn</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <div class="inline-flex bg-slate-200/70 p-1 rounded-xl" id="orders-subtabs">
            <button type="button" data-sub="ledger" class="subtab-btn ${sub === 'ledger' ? 'active' : 'text-slate-600'} px-3 py-1.5 rounded-lg text-xs transition">Sổ Đơn hàng</button>
            <button type="button" data-sub="cancels" class="subtab-btn ${sub === 'cancels' ? 'active' : 'text-slate-600'} px-3 py-1.5 rounded-lg text-xs transition">Hủy / Hoàn &amp; Chi phí đơn</button>
          </div>
          <button type="button" id="btn-export-orders-raw" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-sm transition">
            <i data-lucide="download" class="w-3.5 h-3.5 text-brand-600"></i> Xuất đơn Excel
          </button>
          <button type="button" id="btn-export-misa" class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition">
            <i data-lucide="file-spreadsheet" class="w-3.5 h-3.5"></i> Xuất MISA
          </button>
        </div>
      </div>
      <div class="flex items-center justify-between gap-2">
        ${window.OmniApp.renderShopSelectHtml('auto')}
      </div>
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

    const misaBtn = document.getElementById('btn-export-misa');
    if (misaBtn) {
      misaBtn.addEventListener('click', () => this.openMisaExportModal());
    }

    const body = document.getElementById('orders-sub-body');
    if (sub === 'ledger') {
      this.renderLedger(body, allOrders, PAGE_SIZE);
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

  openMisaExportModal() {
    const Store = window.OmniStore;
    const { defStart, defEnd } = this.getDefaultDateRange(Store);
    const curShop = Store.state.filters.shop || 'all';

    window.OmniApp.openModal(`
      <div class="bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-w-md w-full mx-auto">
        <div class="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-emerald-50/60">
          <div class="flex items-center gap-2">
            <i data-lucide="file-spreadsheet" class="w-4 h-4 text-emerald-700"></i>
            <h3 class="text-sm font-bold text-slate-900">Xuất chứng từ bán hàng MISA AMIS</h3>
          </div>
          <button type="button" data-close-modal class="p-1 rounded-lg hover:bg-slate-200/70 text-slate-500">✕</button>
        </div>
        <div class="p-5 space-y-4 text-xs">
          <p class="text-slate-600 leading-relaxed">Xuất gộp file Excel <strong>Mẫu bán hàng đa tiền tệ</strong> chuẩn nhập MISA AMIS — lọc theo <strong>ngày thanh toán/xác nhận đơn</strong>, tự loại đơn Chưa thanh toán / Đã hủy / Hoàn trả, đưa quà tặng về 0đ và không ảnh hưởng báo cáo trên web.</p>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Từ ngày</label>
              <input type="date" id="misa-start" value="${defStart}" class="w-full border border-slate-200 rounded-lg px-2.5 py-2 bg-slate-50 font-medium" />
            </div>
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Đến ngày</label>
              <input type="date" id="misa-end" value="${defEnd}" class="w-full border border-slate-200 rounded-lg px-2.5 py-2 bg-slate-50 font-medium" />
            </div>
          </div>
          <div>
            <label class="block font-semibold text-slate-700 mb-1.5">Chọn gian hàng xuất gộp</label>
            <div class="space-y-1.5 bg-slate-50 border border-slate-200 rounded-xl p-3">
              <label class="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" class="misa-shop-cb rounded text-emerald-600" value="shopee_manual" ${curShop === 'all' || curShop === 'shopee_manual' ? 'checked' : ''} />
                <span class="font-medium text-slate-800">Shopee Mall</span>
                <span class="text-[11px] text-slate-400 ml-auto">Mall • FYTO.KH160</span>
              </label>
              <label class="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" class="misa-shop-cb rounded text-emerald-600" value="shopee_api" ${curShop === 'all' || curShop === 'shopee_api' ? 'checked' : ''} />
                <span class="font-medium text-slate-800">Shopee Thường</span>
                <span class="text-[11px] text-slate-400 ml-auto">SHOP • FYTO.KH0004</span>
              </label>
              <label class="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" class="misa-shop-cb rounded text-emerald-600" value="tiktok_api" ${curShop === 'all' || curShop === 'tiktok_api' ? 'checked' : ''} />
                <span class="font-medium text-slate-800">TikTok Shop</span>
                <span class="text-[11px] text-slate-400 ml-auto">TIK • FYTO.KK037</span>
              </label>
            </div>
          </div>
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Ngày hạch toán cố định <span class="font-normal text-slate-400">(để trống = lấy theo ngày từng đơn)</span></label>
            <input type="date" id="misa-voucher-date" value="" class="w-full border border-slate-200 rounded-lg px-2.5 py-2 bg-slate-50 font-medium" />
          </div>
          <div id="misa-export-err" class="hidden text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 text-[11px] font-medium"></div>
          <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" data-close-modal class="px-4 py-2 rounded-lg border border-slate-200 text-slate-600 font-medium hover:bg-slate-50">Đóng</button>
            <button type="button" id="btn-misa-download" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-sm transition">
              <i data-lucide="download" class="w-3.5 h-3.5"></i> Tải file Excel MISA
            </button>
          </div>
        </div>
      </div>
    `);

    const dlBtn = document.getElementById('btn-misa-download');
    const errBox = document.getElementById('misa-export-err');
    if (!dlBtn) return;

    dlBtn.addEventListener('click', async () => {
      const startDate = document.getElementById('misa-start').value;
      const endDate = document.getElementById('misa-end').value;
      const voucherDate = document.getElementById('misa-voucher-date').value;
      const shopIds = Array.from(document.querySelectorAll('.misa-shop-cb:checked')).map((el) => el.value);

      errBox.classList.add('hidden');
      if (!shopIds.length) {
        errBox.textContent = 'Vui lòng chọn ít nhất 1 gian hàng.';
        errBox.classList.remove('hidden');
        return;
      }
      if (startDate && endDate && startDate > endDate) {
        errBox.textContent = 'Ngày bắt đầu không được lớn hơn ngày kết thúc.';
        errBox.classList.remove('hidden');
        return;
      }

      const origHtml = dlBtn.innerHTML;
      dlBtn.disabled = true;
      dlBtn.textContent = 'Đang tạo file Excel...';

      try {
        const resp = await fetch('/api/v1/export/misa', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ startDate, endDate, shopIds, voucherDate })
        });
        if (!resp.ok) {
          const j = await resp.json().catch(() => ({}));
          throw new Error(j.error || `Lỗi xuất file (${resp.status})`);
        }
        const blob = await resp.blob();
        const fname = resp.headers.get('X-Misa-Filename') || `Mau_ban_hang_MISA_${startDate || 'all'}.xlsx`;
        const orderCount = resp.headers.get('X-Misa-Orders') || '';
        const rowCount = resp.headers.get('X-Misa-Rows') || '';

        this.triggerBlobDownload(blob, fname);
        window.OmniApp.closeModal();
        Store.showToast(`Đã xuất file MISA (${orderCount} đơn / ${rowCount} dòng)!`);
      } catch (err) {
        errBox.textContent = err.message || 'Không thể xuất file MISA.';
        errBox.classList.remove('hidden');
      } finally {
        dlBtn.disabled = false;
        dlBtn.innerHTML = origHtml;
        if (window.lucide) window.lucide.createIcons();
      }
    });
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
