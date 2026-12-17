/**
 * PAGE 2: ĐƠN HÀNG & PHÍ SÀN (Orders)
 * Chia nhỏ làm 2 tab con + phân trang 12 dòng/trang để không bao giờ quá tải dữ liệu trên 1 màn hình:
 *   - Tab 2a: Sổ Đơn hàng chi tiết (bấm từng đơn xem modal bóc tách 3 loại phí sàn)
 *   - Tab 2b: Thống kê Hủy / Hoàn & Lý do hủy
 */
window.OmniPages = window.OmniPages || {};

window.OmniPages.orders = {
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
          <div class="relative" id="add-order-wrap">
            <button type="button" id="btn-add-order-menu" class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold shadow-sm transition">
              <i data-lucide="plus" class="w-3.5 h-3.5"></i> Thêm đơn hàng
              <i data-lucide="chevron-down" class="w-3.5 h-3.5"></i>
            </button>
            <div id="add-order-dropdown" class="hidden absolute right-0 mt-1.5 z-40 w-48 bg-white rounded-xl border border-slate-200 shadow-xl py-1.5 text-xs">
              <button type="button" id="opt-order-manual" class="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 flex items-center gap-2 text-slate-800 font-medium">
                <i data-lucide="edit-3" class="w-3.5 h-3.5 text-brand-600"></i> Nhập thủ công
              </button>
              <button type="button" id="opt-order-excel" class="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 flex items-center gap-2 text-slate-800 font-medium">
                <i data-lucide="file-spreadsheet" class="w-3.5 h-3.5 text-emerald-600"></i> Nhập Excel
              </button>
            </div>
          </div>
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

    const ddBtn = document.getElementById('btn-add-order-menu');
    const ddMenu = document.getElementById('add-order-dropdown');
    if (ddBtn && ddMenu) {
      ddBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        ddMenu.classList.toggle('hidden');
      });
      document.addEventListener('click', () => ddMenu.classList.add('hidden'), { once: false });
      document.getElementById('opt-order-manual').addEventListener('click', () => {
        ddMenu.classList.add('hidden');
        this.openManualOrderModal();
      });
      document.getElementById('opt-order-excel').addEventListener('click', () => {
        ddMenu.classList.add('hidden');
        this.openExcelOrderModal();
      });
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
    const q = Store.state.filters.orderSearch.trim().toLowerCase();
    const st = Store.state.filters.orderStatus;

    const sortDir = Store.state.filters.orderTimeSort || 'desc';
    const filtered = orders.filter(o => {
      const mSt = st === 'all' || o.status === st;
      const allProdText = Array.isArray(o.items) && o.items.length
        ? o.items.map(it => `${it.product || ''} ${it.variant || ''} ${it.sku_id || ''}`).join(' ').toLowerCase()
        : (o.product || '').toLowerCase();
      const mQ = !q || o.order_id.toLowerCase().includes(q) || (o.customer || '').toLowerCase().includes(q) || allProdText.includes(q);
      return mSt && mQ;
    }).sort((a, b) => {
      const ta = String(a.time || '');
      const tb = String(b.time || '');
      const cmp = ta.localeCompare(tb) || String(a.order_id || '').localeCompare(String(b.order_id || ''));
      return sortDir === 'asc' ? cmp : -cmp;
    });

    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const page = Math.min(Store.state.pagination.orders, totalPages);
    Store.state.pagination.orders = page;
    const slice = filtered.slice((page - 1) * pageSize, page * pageSize);

    container.innerHTML = `
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <input id="ord-search" type="text" value="${Store.state.filters.orderSearch}" placeholder="Tìm mã đơn, khách, sản phẩm..." class="text-xs border border-slate-200 rounded-lg px-3 py-1.5 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 w-56" />
            <select id="ord-status" class="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 text-slate-700">
              <option value="all" ${st === 'all' ? 'selected' : ''}>Mọi trạng thái</option>
              <option value="Chờ lấy hàng" ${st === 'Chờ lấy hàng' ? 'selected' : ''}>Chờ lấy hàng</option>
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
                <th class="py-3 px-4 font-semibold text-right">${Store.state.filters.shop === 'tiktok_api' ? 'Tiền quyết toán' : 'Tiền quyết toán'}</th>
              </tr>
            </thead>
            <tbody id="ord-tbody" class="divide-y divide-slate-100">
              ${slice.length === 0 ? `<tr><td colspan="8" class="py-10 text-center text-slate-400">Chưa có đơn hàng nào trong kỳ lọc này.</td></tr>` : slice.map(o => {
                const meta = Store.SHOPS[o.shop_id] || Store.SHOPS.shopee_manual;
                const fees = (o.fixed_fee || 0) + (o.pay_fee || 0) + (o.service_fee || 0) + (o.aff_fee || 0);
                const isLost = o.status === 'Đã hủy' || o.status === 'Hoàn trả';
                const ordGmv = this.getOrderGmv(o);
                const settle = isLost ? -fees : (ordGmv - fees);
                const ttSettled = o.shop_id === 'tiktok_api' && fees > 0;
                const badge = o.status === 'Hoàn thành' ? 'bg-emerald-100 text-emerald-700' : o.status === 'Đã giao' ? 'bg-teal-100 text-teal-700' : o.status === 'Đang giao' ? 'bg-blue-100 text-blue-700' : o.status === 'Chờ lấy hàng' ? 'bg-amber-100 text-amber-700' : o.status === 'Chưa thanh toán' || o.status === 'Đang yêu cầu hủy' ? 'bg-slate-200 text-slate-700' : 'bg-rose-100 text-rose-700';
                return `
                  <tr data-oid="${o.order_id}" class="hover:bg-brand-50/40 cursor-pointer transition">
                    <td class="py-2.5 px-4"><div class="font-semibold text-brand-700">${o.order_id}</div><div class="text-[11px] text-slate-500">${o.time}</div></td>
                    <td class="py-2.5 px-4"><span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${meta.badgeBg} ${meta.badgeText}">${meta.name}</span></td>
                    <td class="py-2.5 px-4 text-slate-700 max-w-[150px] truncate">${o.customer}</td>
                    <td class="py-2.5 px-4 max-w-[240px]">
                      <div class="truncate"><span class="font-medium text-slate-900">${o.product}</span> <span class="text-slate-400">×${o.qty}</span></div>
                      ${Array.isArray(o.items) && o.items.length > 1 ? `<div class="mt-0.5"><span class="inline-flex items-center px-1.5 py-0.5 rounded bg-brand-50 text-brand-700 text-[10px] font-semibold">+${o.items.length - 1} SP khác (${o.items.length} dòng)</span></div>` : ''}
                    </td>
                    <td class="py-2.5 px-4 text-center"><span class="px-2 py-0.5 rounded-full text-[11px] font-semibold ${badge}">${o.status}</span></td>
                    <td class="py-2.5 px-4 text-right font-semibold text-slate-900">${Store.fmtFullVND(this.getOrderGmv(o))}</td>
                    <td class="py-2.5 px-4 text-right text-slate-600">${o.shop_id === 'tiktok_api' ? (ttSettled ? Store.fmtFullVND(fees) : (isLost ? '0đ' : '<span class="text-slate-300">—</span>')) : Store.fmtFullVND(fees)}</td>
                    <td class="py-2.5 px-4 text-right font-semibold ${o.shop_id === 'tiktok_api' ? (ttSettled ? (settle >= 0 ? 'text-emerald-700' : 'text-rose-600') : (isLost ? 'text-slate-500' : 'text-slate-400 font-normal text-[11px]')) : (settle >= 0 ? 'text-emerald-700' : 'text-rose-600')}">${o.shop_id === 'tiktok_api' ? (ttSettled ? Store.fmtFullVND(settle) : (isLost ? '0đ' : 'Chưa quyết toán')) : Store.fmtFullVND(settle)}</td>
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
      if (Store.state.pagination.orders > 1) { Store.state.pagination.orders--; this.renderLedger(container, orders, pageSize); }
    });
    document.getElementById('ord-next').addEventListener('click', () => {
      if (Store.state.pagination.orders < totalPages) { Store.state.pagination.orders++; this.renderLedger(container, orders, pageSize); }
    });
    document.getElementById('ord-tbody').addEventListener('click', (e) => {
      const tr = e.target.closest('tr[data-oid]');
      if (!tr) return;
      const ord = orders.find(x => x.order_id === tr.dataset.oid);
      if (ord) this.openOrderModal(ord);
    });
  },

  openOrderModal(o) {
    const Store = window.OmniStore;
    const meta = Store.SHOPS[o.shop_id] || Store.SHOPS.shopee_manual;
    const fees = (o.fixed_fee || 0) + (o.pay_fee || 0) + (o.service_fee || 0) + (o.aff_fee || 0);
    const isLost = o.status === 'Đã hủy' || o.status === 'Hoàn trả';
    const settle = isLost ? -fees : (this.getOrderGmv(o) - fees);
    const items = (Array.isArray(o.items) && o.items.length > 0)
      ? o.items
      : [{ sku_id: o.sku_id || '-', product: o.product || 'Sản phẩm', variant: o.variant || '', qty: o.qty || 1, gmv: o.gmv || 0 }];
    const totalQty = items.reduce((s, it) => s + (Number(it.qty) || 1), 0);

    window.OmniApp.openModal(`
      <div class="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden">
        <div class="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div>
            <h3 class="text-sm font-bold text-slate-900">Đơn ${o.order_id} — ${meta.name}</h3>
            <p class="text-xs text-slate-500">${o.time} • ${o.status}</p>
          </div>
          <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500"><i data-lucide="x" class="w-4 h-4"></i></button>
        </div>
        <div class="p-5 space-y-3 text-xs">
          <div class="bg-slate-50 rounded-xl p-3 space-y-1.5">
            <div class="flex justify-between"><span class="text-slate-500">Khách hàng:</span><span class="font-semibold text-slate-900">${o.customer}</span></div>
            ${o.cancel_reason ? `<div class="flex justify-between gap-2"><span class="text-rose-500 shrink-0">Lý do hủy:</span><span class="text-rose-700 text-right">${o.cancel_reason}</span></div>` : ''}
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
                    <div class="font-semibold text-slate-900 leading-snug"><span class="text-slate-400 mr-1">${idx + 1}.</span>${it.product || 'Sản phẩm'}</div>
                    <div class="flex flex-wrap items-center gap-1.5 mt-1 text-[11px] text-slate-500">
                      ${it.variant ? `<span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">${it.variant}</span>` : ''}
                      ${it.sku_id && it.sku_id !== '-' ? `<span class="font-mono text-[10px] text-slate-400">SKU: ${it.sku_id}</span>` : ''}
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
            <div id="tt-settlement-box" class="rounded-xl border border-slate-200 overflow-hidden">
              <div class="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <span class="font-bold text-slate-800">Phân tích quyết toán</span>
                <span class="text-[11px] text-slate-400">Đang tải từ TikTok Shop...</span>
              </div>
              <div class="px-3 py-3 text-slate-500 text-center">Đang lấy chi tiết phí &amp; tiền quyết toán...</div>
            </div>
          ` : `
            <div class="divide-y divide-slate-100">
              <div class="py-2 flex justify-between"><span>GMV đơn</span><span class="font-semibold">${Store.fmtFullVND(o.gmv)}</span></div>
              <div class="py-2 flex justify-between"><span>Phí cố định sàn</span><span>-${Store.fmtFullVND(o.fixed_fee)}</span></div>
              <div class="py-2 flex justify-between"><span>Phí Dịch Vụ</span><span>-${Store.fmtFullVND(o.service_fee)}</span></div>
              <div class="py-2 flex justify-between"><span>Phí xử lý giao dịch</span><span>-${Store.fmtFullVND(o.pay_fee)}</span></div>
              <div class="py-2.5 flex justify-between font-bold text-sm text-emerald-700"><span>Tiền Quyết toán thực nhận</span><span>${Store.fmtFullVND(settle)}</span></div>
            </div>
          `}
        </div>
      </div>
    `);

    if (o.shop_id === 'tiktok_api') {
      const box = document.getElementById('tt-settlement-box');
      if (box) {
        const fmtSigned = (n) => {
          const v = Math.round(Number(n) || 0);
          if (v === 0) return '0đ';
          return v < 0 ? `-${Store.fmtFullVND(Math.abs(v))}` : Store.fmtFullVND(v);
        };
        fetch(`/api/v1/tiktok/orders/${encodeURIComponent(o.order_id)}/settlement`)
          .then(r => r.json())
          .then(res => {
            if (!document.getElementById('tt-settlement-box')) return;
            if (!res.ok) {
              box.innerHTML = `
                <div class="px-3 py-2 bg-rose-50 border-b border-rose-100 flex items-center justify-between">
                  <span class="font-bold text-slate-800">Phân tích quyết toán</span>
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-100 text-rose-700">Không tải được</span>
                </div>
                <div class="p-3 space-y-2">
                  <div class="text-[11px] text-rose-600">${res.error || 'Lỗi gọi API Tài chính TikTok Shop'}</div>
                  <div class="pt-1 border-t border-slate-100 flex justify-between"><span>GMV đơn</span><span class="font-semibold">${Store.fmtFullVND(this.getOrderGmv(o))}</span></div>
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
                  <div class="pb-1.5 flex justify-between"><span>GMV đơn</span><span class="font-semibold">${Store.fmtFullVND(this.getOrderGmv(o))}</span></div>
                  <div class="py-1.5 flex justify-between"><span>Giảm giá của Shop</span><span class="text-rose-600">-${Store.fmtFullVND(o.seller_discount || o.discount || 0)}</span></div>
                  <div class="py-1.5 flex justify-between"><span>Trợ giá sàn TikTok</span><span class="text-violet-700">-${Store.fmtFullVND(o.platform_discount || 0)}</span></div>
                  <div class="pt-1.5 text-[11px] text-slate-500">Đơn chưa chốt sao kê trên TikTok Shop nên chưa có số tiền quyết toán.</div>
                </div>
              `;
              return;
            }
            const feeRows = (res.fee_items || []).map(f => `
              <div class="px-3 py-1.5 flex justify-between text-slate-600">
                <span class="pl-2">${f.label}</span>
                <span class="${f.amount < 0 ? 'text-slate-800' : 'text-slate-600'}">${fmtSigned(f.amount)}</span>
              </div>
            `).join('');
            box.innerHTML = `
              <div class="px-3 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <span class="font-bold text-slate-900">Phân tích quyết toán</span>
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-700">Đã quyết toán</span>
                </div>
                ${res.statement_date ? `<span class="text-[11px] text-slate-500">Ngày QT: <strong class="text-slate-700">${res.statement_date}</strong></span>` : ''}
              </div>
              ${res.statement_id ? `<div class="px-3 py-1.5 bg-slate-50/40 border-b border-slate-100 flex justify-between text-[11px] text-slate-500"><span>ID thu nhập liên quan</span><span class="font-mono text-slate-700">${res.statement_id}</span></div>` : ''}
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
                <div class="px-3 py-2.5 bg-emerald-50/60 flex justify-between items-center font-bold text-sm text-emerald-700">
                  <span>Tổng số tiền quyết toán</span>
                  <span>${fmtSigned(res.settlement_amount)}</span>
                </div>
              </div>
            `;
          })
          .catch(() => {
            if (!document.getElementById('tt-settlement-box')) return;
            box.innerHTML = `<div class="p-3 text-rose-600">Không kết nối được máy chủ để tải dữ liệu quyết toán.</div>`;
          });
      }
    }
  },

  renderCancelSummary(container, orders) {
    const Store = window.OmniStore;
    const byStatus = { 'Chờ lấy hàng': [0, 0], 'Đang giao': [0, 0], 'Đã giao': [0, 0], 'Hoàn thành': [0, 0], 'Đã hủy': [0, 0], 'Hoàn trả': [0, 0] };
    const reasons = {};
    let fFixed = 0, fSvc = 0, fPay = 0;
    let ttSellerDisc = 0, ttPlatDisc = 0, ttVideoOrders = 0, ttCount = 0;

    orders.forEach(o => {
      if (!byStatus[o.status]) byStatus[o.status] = [0, 0];
      byStatus[o.status][0] += 1;
      byStatus[o.status][1] += this.getOrderGmv(o);
      if (o.shop_id === 'tiktok_api') {
        ttCount += 1;
        ttSellerDisc += (o.seller_discount || o.discount || 0);
        ttPlatDisc += (o.platform_discount || 0);
        if (String(o.source || '').toLowerCase().includes('video')) ttVideoOrders += 1;
      } else {
        fFixed += o.fixed_fee || 0;
        fSvc += o.service_fee || 0;
        fPay += o.pay_fee || 0;
      }
      if (o.status === 'Đã hủy' || o.status === 'Hoàn trả') {
        const r = o.cancel_reason || 'Không ghi rõ lý do';
        reasons[r] = (reasons[r] || 0) + 1;
      }
    });

    const isTikTokOnly = Store.state.filters.shop === 'tiktok_api' || (orders.length > 0 && ttCount === orders.length);
    const topReasons = Object.entries(reasons).sort((a, b) => b[1] - a[1]).slice(0, 6);

    container.innerHTML = `
      <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h3 class="text-sm font-bold text-slate-900 mb-3">Phân bổ Đơn hàng theo Trạng thái</h3>
          <div class="divide-y divide-slate-100 text-xs sm:text-sm">
            ${Object.entries(byStatus).map(([k, [cnt, gmv]]) => `
              <div class="py-2.5 flex items-center justify-between">
                <span class="font-medium text-slate-700">${k}</span>
                <div class="text-right">
                  <span class="font-bold text-slate-900">${cnt} đơn</span>
                  <span class="text-xs text-slate-500 ml-2">· ${Store.fmtVND(gmv)}</span>
                </div>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h3 class="text-sm font-bold text-slate-900 mb-3">${isTikTokOnly ? 'Ưu đãi đơn TikTok &amp; Lý do hủy phổ biến' : 'Bóc tách Phí sàn &amp; Lý do hủy phổ biến'}</h3>
          ${isTikTokOnly ? `
            <div class="grid grid-cols-3 gap-2 mb-4 text-center">
              <div class="p-2.5 rounded-xl bg-rose-50"><div class="text-[11px] text-rose-700">Giảm giá Shop</div><div class="text-sm font-bold text-rose-900 mt-0.5">${Store.fmtVND(ttSellerDisc)}</div></div>
              <div class="p-2.5 rounded-xl bg-violet-50"><div class="text-[11px] text-violet-700">Trợ giá TikTok</div><div class="text-sm font-bold text-violet-900 mt-0.5">${Store.fmtVND(ttPlatDisc)}</div></div>
              <div class="p-2.5 rounded-xl bg-indigo-50"><div class="text-[11px] text-indigo-700">Đơn từ Video</div><div class="text-sm font-bold text-indigo-900 mt-0.5">${ttVideoOrders} đơn</div></div>
            </div>
          ` : `
            <div class="grid grid-cols-3 gap-2 mb-3 text-center">
              <div class="p-2.5 rounded-xl bg-orange-50"><div class="text-[11px] text-orange-700">Phí cố định</div><div class="text-sm font-bold text-orange-900 mt-0.5">${Store.fmtVND(fFixed)}</div></div>
              <div class="p-2.5 rounded-xl bg-amber-50"><div class="text-[11px] text-amber-700">Phí dịch vụ</div><div class="text-sm font-bold text-amber-900 mt-0.5">${Store.fmtVND(fSvc)}</div></div>
              <div class="p-2.5 rounded-xl bg-blue-50"><div class="text-[11px] text-blue-700">Phí giao dịch</div><div class="text-sm font-bold text-blue-900 mt-0.5">${Store.fmtVND(fPay)}</div></div>
            </div>
            ${ttCount > 0 ? `<div class="mb-3 px-3 py-2 rounded-xl bg-violet-50/70 text-[11px] text-violet-800 flex flex-wrap items-center justify-between gap-2"><span>TikTok Shop · Giảm giá Shop: <strong>${Store.fmtVND(ttSellerDisc)}</strong></span><span>Trợ giá sàn: <strong>${Store.fmtVND(ttPlatDisc)}</strong></span></div>` : ''}
          `}
          <div class="space-y-1.5 text-xs">
            <div class="font-semibold text-slate-600">Top lý do hủy / hoàn:</div>
            ${topReasons.length === 0 ? `<p class="text-slate-400">Chưa có dữ liệu đơn hủy.</p>` : topReasons.map(([r, c]) => `
              <div class="flex justify-between gap-2 py-1 border-b border-slate-100">
                <span class="text-slate-700 truncate">${r}</span>
                <span class="font-semibold text-rose-600 shrink-0">${c} đơn</span>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  },

  openManualOrderModal() {
    const Store = window.OmniStore;
    const defaultShop = Store.state.filters.shop !== 'all' ? Store.state.filters.shop : 'shopee_manual';
    const today = new Date().toISOString().slice(0, 10);
    const skuOptions = Store.state.data.skus.map(s => `<option value="${s.name}${s.variant ? ` | ${s.variant}` : ''}">${s.name}${s.variant ? ` · ${s.variant}` : ''}</option>`).join('');

    window.OmniApp.openModal(`
      <div class="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden">
        <div class="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <h3 class="text-sm font-bold text-slate-900">Thêm đơn hàng thủ công</h3>
          <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500"><i data-lucide="x" class="w-4 h-4"></i></button>
        </div>
        <form id="modal-manual-order-form" class="p-5 space-y-3 text-xs">
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Mã đơn hàng *</label>
              <input type="text" id="mo-id" required value="ORD-${Date.now().toString().slice(-6)}" class="w-full border border-slate-200 rounded-lg px-3 py-2" />
            </div>
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Gian hàng *</label>
              <select id="mo-shop" class="w-full border border-slate-200 rounded-lg px-3 py-2 bg-slate-50">
                <option value="shopee_api" ${defaultShop === 'shopee_api' ? 'selected' : ''}>Shopee Thường</option>
                <option value="shopee_manual" ${defaultShop === 'shopee_manual' ? 'selected' : ''}>Shopee Mall</option>
                <option value="tiktok_api" ${defaultShop === 'tiktok_api' ? 'selected' : ''}>TikTok Shop</option>
              </select>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Ngày đặt hàng *</label>
              <input type="date" id="mo-date" required value="${today}" class="w-full border border-slate-200 rounded-lg px-3 py-2" />
            </div>
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Trạng thái *</label>
              <select id="mo-status" class="w-full border border-slate-200 rounded-lg px-3 py-2 bg-slate-50">
                <option value="Hoàn thành">Hoàn thành</option>
                <option value="Đang giao">Đang giao</option>
                <option value="Đã hủy">Đã hủy</option>
                <option value="Hoàn trả">Hoàn trả</option>
              </select>
            </div>
          </div>
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Tên sản phẩm *</label>
            <input type="text" id="mo-product" list="mo-sku-list" required placeholder="Nhập hoặc chọn sản phẩm..." class="w-full border border-slate-200 rounded-lg px-3 py-2" />
            <datalist id="mo-sku-list">${skuOptions}</datalist>
          </div>
          <div class="grid grid-cols-3 gap-3">
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Số lượng *</label>
              <input type="number" id="mo-qty" min="1" value="1" required class="w-full border border-slate-200 rounded-lg px-3 py-2" />
            </div>
            <div class="col-span-2">
              <label class="block font-semibold text-slate-700 mb-1">GMV khách thanh toán *</label>
              <input type="number" id="mo-gmv" min="0" value="0" required class="w-full border border-slate-200 rounded-lg px-3 py-2" />
            </div>
          </div>
          <div class="grid grid-cols-3 gap-3">
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Phí cố định</label>
              <input type="number" id="mo-fixed" min="0" value="0" class="w-full border border-slate-200 rounded-lg px-3 py-2" />
            </div>
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Phí dịch vụ</label>
              <input type="number" id="mo-service" min="0" value="0" class="w-full border border-slate-200 rounded-lg px-3 py-2" />
            </div>
            <div>
              <label class="block font-semibold text-slate-700 mb-1">Phí giao dịch</label>
              <input type="number" id="mo-pay" min="0" value="0" class="w-full border border-slate-200 rounded-lg px-3 py-2" />
            </div>
          </div>
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Khách hàng</label>
            <input type="text" id="mo-customer" placeholder="Tên hoặc tài khoản người mua" class="w-full border border-slate-200 rounded-lg px-3 py-2" />
          </div>
          <div class="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" data-close-modal class="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-medium">Hủy</button>
            <button type="submit" class="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold">Lưu đơn hàng</button>
          </div>
        </form>
      </div>
    `);

    document.getElementById('modal-manual-order-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const oid = document.getElementById('mo-id').value.trim();
      const shopId = document.getElementById('mo-shop').value;
      const dateStr = document.getElementById('mo-date').value;
      const status = document.getElementById('mo-status').value;
      const rawProd = document.getElementById('mo-product').value.trim();
      const parts = rawProd.split(' | ');
      const prodName = parts[0].trim();
      const variant = parts[1] ? parts[1].trim() : '';
      const qty = Math.max(1, Math.round(Number(document.getElementById('mo-qty').value) || 1));
      const gmv = Math.max(0, Math.round(Number(document.getElementById('mo-gmv').value) || 0));
      const fixedFee = Math.max(0, Math.round(Number(document.getElementById('mo-fixed').value) || 0));
      const serviceFee = Math.max(0, Math.round(Number(document.getElementById('mo-service').value) || 0));
      const payFee = Math.max(0, Math.round(Number(document.getElementById('mo-pay').value) || 0));
      const customer = document.getElementById('mo-customer').value.trim() || 'Khách lẻ';

      Store.upsertOrder({
        order_id: oid,
        shop_id: shopId,
        time: `${dateStr} 12:00`,
        customer,
        sku_id: '-',
        product: prodName,
        variant,
        qty,
        items: [{ sku_id: '-', product: prodName, variant, qty, gmv }],
        source: 'Nhập thủ công',
        status,
        cancel_reason: '',
        gmv,
        discount: 0,
        fixed_fee: fixedFee,
        pay_fee: payFee,
        service_fee: serviceFee,
        aff_fee: 0
      });

      // Also update daily record for that date
      const existing = Store.state.data.records.find(r => r.shop_id === shopId && r.date === dateStr);
      const isCancelled = status === 'Đã hủy' || status === 'Hoàn trả';
      const rec = existing ? { ...existing } : {
        id: `${shopId}_${dateStr}`, shop_id: shopId, date: dateStr,
        gmv: 0, discount_and_refund: 0, fixed_fee: 0, pay_fee: 0, service_fee: 0, platform_fee: 0,
        affiliate_commission: 0, ad_spend: 0, ad_revenue: 0,
        orders_completed: 0, orders_cancelled_returned: 0, units_sold: 0,
        impressions: 0, clicks: 0, sessions: 0, unique_visitors: 0, add_to_cart: 0, repeat_buyers: 0, sla_on_time_rate: 100
      };
      if (isCancelled) {
        rec.orders_cancelled_returned += 1;
      } else {
        rec.orders_completed += 1;
        rec.gmv += gmv;
        rec.fixed_fee += fixedFee;
        rec.service_fee += serviceFee;
        rec.pay_fee += payFee;
        rec.platform_fee = rec.fixed_fee + rec.service_fee + rec.pay_fee;
        rec.units_sold += qty;
      }
      Store.upsertRecord(rec);

      window.OmniApp.closeModal();
      Store.showToast(`Đã thêm đơn hàng ${oid}!`);
      window.OmniApp.renderCurrentPage();
    });
  },

  openExcelOrderModal() {
    const Store = window.OmniStore;
    const Imp = window.OmniImporters;
    const defaultShop = Store.state.filters.shop !== 'all' ? Store.state.filters.shop : 'shopee_manual';

    window.OmniApp.openModal(`
      <div class="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
        <div class="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <h3 class="text-sm font-bold text-slate-900">Nhập đơn hàng từ Excel</h3>
          <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500"><i data-lucide="x" class="w-4 h-4"></i></button>
        </div>
        <div class="p-5 space-y-4 text-xs">
          <div>
            <label class="block font-semibold text-slate-700 mb-1">Chọn Gian hàng đích</label>
            <select id="exo-shop" class="w-full border border-slate-200 rounded-lg px-3 py-2 bg-slate-50 font-semibold">
              <option value="shopee_api" ${defaultShop === 'shopee_api' ? 'selected' : ''}>Shopee Thường</option>
              <option value="shopee_manual" ${defaultShop === 'shopee_manual' ? 'selected' : ''}>Shopee Mall</option>
              <option value="tiktok_api" ${defaultShop === 'tiktok_api' ? 'selected' : ''}>TikTok Shop</option>
            </select>
          </div>
          <label class="block border-2 border-dashed border-slate-300 hover:border-brand-500 rounded-xl p-6 text-center cursor-pointer transition bg-slate-50/50">
            <i data-lucide="upload" class="w-6 h-6 text-brand-600 mx-auto mb-2"></i>
            <div class="font-semibold text-slate-800">Bấm chọn file Excel đơn hàng</div>
            <div class="text-[11px] text-slate-500 mt-1">Hỗ trợ file Order.all Shopee và Tất cả đơn hàng TikTok Shop</div>
            <input type="file" id="exo-file" accept=".xlsx,.xls" class="hidden" />
          </label>
          <div class="flex items-center justify-between pt-2 border-t border-slate-100">
            <button type="button" id="exo-dl-tpl" class="text-brand-600 hover:underline font-semibold">Tải file mẫu Đơn hàng</button>
            <button type="button" data-close-modal class="px-4 py-1.5 rounded-lg border border-slate-200 text-slate-600 font-medium">Đóng</button>
          </div>
        </div>
      </div>
    `);

    document.getElementById('exo-dl-tpl').addEventListener('click', () => Imp.downloadTemplate('orders'));
    document.getElementById('exo-file').addEventListener('change', (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const shopId = document.getElementById('exo-shop').value;
      const rd = new FileReader();
      rd.onload = (ev) => {
        try {
          const res = Imp.importOrdersXlsx(ev.target.result, shopId);
          window.OmniApp.closeModal();
          Store.showToast(`Đã nạp ${res.ordersCount} đơn hàng / ${res.daysCount} ngày!`);
          window.OmniApp.syncTimeUI();
          window.OmniApp.renderCurrentPage();
        } catch (err) {
          Store.showToast(err.message || 'Không đọc được file Excel.', 'error');
        }
      };
      rd.readAsArrayBuffer(f);
    });
  },

  openMisaExportModal() {
    const Store = window.OmniStore;
    const range = Store.getActiveDateRange ? Store.getActiveDateRange() : null;
    const today = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const todayStr = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
    const defStart = range?.start || todayStr;
    const defEnd = range?.end || todayStr;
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
          <p class="text-slate-600 leading-relaxed">Xuất gộp file Excel <strong>Mẫu bán hàng đa tiền tệ</strong> chuẩn nhập MISA AMIS (tự động đưa quà tặng về 0đ, giữ nguyên đơn giá sản phẩm chính và không ảnh hưởng các báo cáo trên web).</p>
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
    if (dlBtn) {
      dlBtn.addEventListener('click', async () => {
        const startDate = document.getElementById('misa-start').value;
        const endDate = document.getElementById('misa-end').value;
        const voucherDate = document.getElementById('misa-voucher-date').value;
        const shopIds = Array.from(document.querySelectorAll('.misa-shop-cb:checked')).map(el => el.value);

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

          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = fname;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 5000);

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
    }
  },

  openRawOrdersExportModal() {
    const Store = window.OmniStore;
    const range = Store.getActiveDateRange ? Store.getActiveDateRange() : null;
    const today = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const todayStr = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
    const defStart = range?.start || todayStr;
    const defEnd = range?.end || todayStr;
    const curShop = Store.state.filters.shop && Store.state.filters.shop !== 'all' ? Store.state.filters.shop : 'shopee_manual';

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
    if (dlBtn) {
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
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = fname;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 5000);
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
  }
};
