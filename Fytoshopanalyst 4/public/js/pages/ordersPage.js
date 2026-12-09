/**
 * PAGE 2: ĐƠN HÀNG & PHÍ SÀN (Orders)
 * Chia nhỏ làm 2 tab con + phân trang 12 dòng/trang để không bao giờ quá tải dữ liệu trên 1 màn hình:
 *   - Tab 2a: Sổ Đơn hàng chi tiết (bấm từng đơn xem modal bóc tách 3 loại phí sàn)
 *   - Tab 2b: Thống kê Hủy / Hoàn & Lý do hủy
 */
window.OmniPages = window.OmniPages || {};

window.OmniPages.orders = {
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
          <button type="button" id="btn-export-misa" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition">
            <i data-lucide="file-spreadsheet" class="w-3.5 h-3.5"></i> Xuất mẫu MISA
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

    const misaBtn = document.getElementById('btn-export-misa');
    if (misaBtn) misaBtn.addEventListener('click', () => this.openMisaExportModal(allOrders));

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
                <th class="py-3 px-4 font-semibold text-right">${Store.state.filters.shop === 'tiktok_api' ? 'Giảm giá Shop' : 'Phí sàn / Giảm giá'}</th>
                <th class="py-3 px-4 font-semibold text-right">${Store.state.filters.shop === 'tiktok_api' ? 'Trợ giá sàn · Kênh' : 'Thực nhận / Kênh'}</th>
              </tr>
            </thead>
            <tbody id="ord-tbody" class="divide-y divide-slate-100">
              ${slice.length === 0 ? `<tr><td colspan="8" class="py-10 text-center text-slate-400">Chưa có đơn hàng nào trong kỳ lọc này.</td></tr>` : slice.map(o => {
                const meta = Store.SHOPS[o.shop_id] || Store.SHOPS.shopee_manual;
                const fees = (o.fixed_fee || 0) + (o.pay_fee || 0) + (o.service_fee || 0) + (o.aff_fee || 0);
                const isLost = o.status === 'Đã hủy' || o.status === 'Hoàn trả';
                const settle = isLost ? -fees : Math.max(0, o.gmv - fees);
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
                    <td class="py-2.5 px-4 text-right font-semibold text-slate-900">${Store.fmtFullVND(o.gmv)}</td>
                    <td class="py-2.5 px-4 text-right text-slate-600">${o.shop_id === 'tiktok_api' ? Store.fmtFullVND(o.seller_discount || o.discount || 0) : Store.fmtFullVND(fees)}</td>
                    <td class="py-2.5 px-4 text-right font-semibold ${o.shop_id === 'tiktok_api' ? 'text-violet-700' : (settle >= 0 ? 'text-emerald-700' : 'text-rose-600')}">${o.shop_id === 'tiktok_api' ? `${Store.fmtFullVND(o.platform_discount || 0)}<div class="text-[10px] font-normal text-slate-400">${o.source || 'TikTok'}${o.creator ? ` · @${o.creator}` : ''}</div>` : Store.fmtFullVND(settle)}</td>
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

    document.getElementById('ord-search').addEventListener('input', (e) => {
      Store.state.filters.orderSearch = e.target.value;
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
    const settle = isLost ? -fees : Math.max(0, o.gmv - fees);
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

          <div class="divide-y divide-slate-100">
            <div class="py-2 flex justify-between"><span>GMV đơn</span><span class="font-semibold">${Store.fmtFullVND(o.gmv)}</span></div>
            ${o.shop_id === 'tiktok_api' ? `
              <div class="py-2 flex justify-between"><span>Giảm giá của Shop</span><span class="text-rose-600">-${Store.fmtFullVND(o.seller_discount || o.discount || 0)}</span></div>
              <div class="py-2 flex justify-between"><span>Trợ giá sàn TikTok</span><span class="text-violet-700">-${Store.fmtFullVND(o.platform_discount || 0)}</span></div>
              <div class="py-2 flex justify-between"><span>Kênh phát sinh đơn</span><span class="font-semibold text-slate-800">${o.source || 'TikTok Shop'}</span></div>
              ${o.creator ? `<div class="py-2 flex justify-between"><span>KOC / Nhà sáng tạo</span><span class="font-semibold text-brand-700">@${o.creator}</span></div>` : ''}
            ` : `
              <div class="py-2 flex justify-between"><span>Phí cố định sàn</span><span>-${Store.fmtFullVND(o.fixed_fee)}</span></div>
              <div class="py-2 flex justify-between"><span>Phí Dịch Vụ</span><span>-${Store.fmtFullVND(o.service_fee)}</span></div>
              <div class="py-2 flex justify-between"><span>Phí xử lý giao dịch</span><span>-${Store.fmtFullVND(o.pay_fee)}</span></div>
              <div class="py-2.5 flex justify-between font-bold text-sm text-emerald-700"><span>Tiền Quyết toán thực nhận</span><span>${Store.fmtFullVND(settle)}</span></div>
            `}
          </div>
        </div>
      </div>
    `);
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
      byStatus[o.status][1] += o.gmv || 0;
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

  openMisaExportModal(currentOrders) {
    const Store = window.OmniStore;
    const Misa = window.OmniMisaExporter;
    if (!Misa) {
      Store.showToast('Module xuất mẫu MISA chưa sẵn sàng.', 'error');
      return;
    }

    const pad = (n) => String(n).padStart(2, '0');
    const now = new Date();
    let accDate = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    let mode = 'dashboard'; // 'dashboard' | 'excel'
    let customOverrides = {};
    let uploadedPrepared = null;

    const renderModalBody = () => {
      const shopIds = ['shopee_manual', 'shopee_api', 'tiktok_api'];
      const summaries = shopIds.map(sid => Misa.prepareFromDashboardOrders(currentOrders, sid, accDate, customOverrides));
      const allUnmatched = [];
      const seenUn = new Set();
      (mode === 'dashboard' ? summaries : (uploadedPrepared ? [uploadedPrepared] : [])).forEach(s => {
        (s.unmatched || []).forEach(u => {
          if (!seenUn.has(u.key)) { seenUn.add(u.key); allUnmatched.push(u); }
        });
      });

      window.OmniApp.openModal(`
        <div class="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full overflow-hidden">
          <div class="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <div>
              <h3 class="text-sm font-bold text-slate-900 flex items-center gap-2">
                <i data-lucide="file-spreadsheet" class="w-4 h-4 text-emerald-600"></i>
                Xuất mẫu chứng từ bán hàng MISA AMIS (.xlsx)
              </h3>
              <p class="text-[11px] text-slate-500">Tự động tách theo sàn, lọc đơn hủy, nhân hệ số Combo, nhận diện Tăm Bông quà tặng (HB0222) và giữ công thức Đơn giá</p>
            </div>
            <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500"><i data-lucide="x" class="w-4 h-4"></i></button>
          </div>

          <div class="p-5 space-y-4 text-xs max-h-[80vh] overflow-y-auto">
            <!-- Chọn nguồn & ngày hạch toán -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block font-semibold text-slate-700 mb-1">Nguồn đơn hàng</label>
                <div class="inline-flex w-full bg-slate-100 p-1 rounded-xl">
                  <button type="button" data-misa-mode="dashboard" class="flex-1 py-1.5 px-2.5 rounded-lg font-semibold transition ${mode === 'dashboard' ? 'bg-white text-brand-600 shadow-sm' : 'text-slate-600'}">Đơn đang lọc (${currentOrders.length})</button>
                  <button type="button" data-misa-mode="excel" class="flex-1 py-1.5 px-2.5 rounded-lg font-semibold transition ${mode === 'excel' ? 'bg-white text-brand-600 shadow-sm' : 'text-slate-600'}">Tải file Excel sàn</button>
                </div>
              </div>
              <div>
                <label class="block font-semibold text-slate-700 mb-1">Ngày hạch toán / Ngày chứng từ (*)</label>
                <input type="date" id="misa-acc-date" value="${accDate}" class="w-full border border-slate-200 rounded-xl px-3 py-1.5 font-semibold text-slate-800" />
              </div>
            </div>

            ${mode === 'dashboard' ? `
              <div class="space-y-2">
                <div class="flex items-center justify-between">
                  <span class="font-bold text-slate-700">Tóm tắt file sẽ xuất (tự loại đơn Đã hủy / Hoàn trả / Chưa TT)</span>
                  <button type="button" id="misa-dl-all" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shadow-sm transition">
                    <i data-lucide="download" class="w-3.5 h-3.5"></i> Tải tất cả sàn có đơn
                  </button>
                </div>
                <div class="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  ${summaries.map(s => `
                    <div class="p-3 flex flex-wrap items-center justify-between gap-2 bg-white hover:bg-slate-50/70">
                      <div>
                        <div class="font-bold text-slate-900">${s.rule.label} <span class="text-[11px] font-normal text-slate-500">(${s.rule.prefix}00001 · ${s.rule.customerCode})</span></div>
                        <div class="text-[11px] text-slate-500 mt-0.5">${s.orderCount} đơn hợp lệ · ${s.rows.length} dòng hàng · Thành tiền: <strong class="text-slate-800">${Store.fmtFullVND(s.totalAmount)}</strong></div>
                      </div>
                      <button type="button" data-misa-dl="${s.shopId}" ${s.rows.length === 0 ? 'disabled' : ''} class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-semibold disabled:opacity-40 transition">
                        <i data-lucide="download" class="w-3.5 h-3.5"></i> Tải .xlsx
                      </button>
                    </div>
                  `).join('')}
                </div>
              </div>
            ` : `
              <div class="space-y-3 p-4 rounded-xl border border-slate-200 bg-slate-50/60">
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label class="block font-semibold text-slate-700 mb-1">Chọn sàn của file Excel</label>
                    <select id="misa-raw-shop" class="w-full border border-slate-200 rounded-xl px-3 py-2 bg-white font-semibold">
                      <option value="shopee_manual">Shopee Mall (Tiền tố Mall · FYTO.KH160)</option>
                      <option value="shopee_api">Shopee Thường (Tiền tố SHOP · FYTO.KH0004)</option>
                      <option value="tiktok_api">TikTok Shop (Tiền tố TIK · FYTO.KK037)</option>
                    </select>
                  </div>
                  <div>
                    <label class="block font-semibold text-slate-700 mb-1">Chọn file Excel xuất từ sàn</label>
                    <input type="file" id="misa-raw-file" accept=".xlsx,.xls" class="w-full text-xs border border-slate-200 rounded-xl px-2.5 py-1.5 bg-white" />
                  </div>
                </div>
                ${uploadedPrepared ? `
                  <div class="p-3 rounded-xl bg-white border border-emerald-200 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div class="font-bold text-emerald-800">${uploadedPrepared.fileName}</div>
                      <div class="text-[11px] text-slate-600">${uploadedPrepared.orderCount} đơn hợp lệ · ${uploadedPrepared.rows.length} dòng hàng · Tổng: <strong>${Store.fmtFullVND(uploadedPrepared.totalAmount)}</strong></div>
                    </div>
                    <button type="button" id="misa-dl-uploaded" class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold">
                      <i data-lucide="download" class="w-3.5 h-3.5"></i> Tải file MISA (.xlsx)
                    </button>
                  </div>
                ` : `<p class="text-[11px] text-slate-500">Hỗ trợ file <code>Order.all.*.xlsx</code> (Shopee) và <code>Tất cả đơn hàng-*.xlsx</code> (TikTok Shop). Hệ thống tự đọc cột AC trên Shopee và bỏ qua dòng mô tả tiếng Anh trên TikTok.</p>`}
              </div>
            `}

            ${allUnmatched.length > 0 ? `
              <div class="p-3.5 rounded-xl border border-amber-300 bg-amber-50/70 space-y-2">
                <div class="font-bold text-amber-900 flex items-center gap-1.5">
                  <i data-lucide="alert-triangle" class="w-4 h-4 text-amber-600"></i>
                  Phát hiện ${allUnmatched.length} sản phẩm chưa có trong bảng mã HB0205–HB0222
                </div>
                <p class="text-[11px] text-amber-800">Nhập mã hàng MISA tương ứng bên dưới (bấm Áp dụng trước khi tải) để không bị để trống mã hàng:</p>
                <div class="space-y-1.5 max-h-36 overflow-y-auto">
                  ${allUnmatched.map((u, i) => `
                    <div class="grid grid-cols-12 gap-2 items-center bg-white p-2 rounded-lg border border-amber-200">
                      <div class="col-span-7 truncate font-medium text-slate-800" title="${u.key}">${u.product}${u.variant ? ` (${u.variant})` : ''}</div>
                      <input type="text" data-unmatched-code="${i}" value="${customOverrides[u.key]?.code || ''}" placeholder="VD: HB0215" class="col-span-5 border border-slate-200 rounded-lg px-2 py-1 text-xs font-mono uppercase" />
                    </div>
                  `).join('')}
                </div>
                <div class="flex justify-end">
                  <button type="button" id="misa-apply-codes" class="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold text-[11px]">Áp dụng mã hàng</button>
                </div>
              </div>
            ` : ''}

            <div class="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
              <span>TK Nợ 131 · TK Có 5111 · Thuế 33311 · Kho 156 · Giá vốn 632 · NVBH FYTO.KK095</span>
              <button type="button" data-close-modal class="px-3.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 font-semibold">Đóng</button>
            </div>
          </div>
        </div>
      `);

      document.querySelectorAll('button[data-misa-mode]').forEach(btn => {
        btn.addEventListener('click', () => { mode = btn.dataset.misaMode; renderModalBody(); });
      });
      document.getElementById('misa-acc-date')?.addEventListener('change', (e) => {
        accDate = e.target.value;
        renderModalBody();
      });
      document.querySelectorAll('button[data-misa-dl]').forEach(btn => {
        btn.addEventListener('click', () => {
          const s = summaries.find(x => x.shopId === btn.dataset.misaDl);
          if (s && Misa.downloadPrepared(s)) {
            Store.showToast(`Đã xuất ${s.fileName} (${s.orderCount} đơn / ${s.rows.length} dòng)!`);
          }
        });
      });
      document.getElementById('misa-dl-all')?.addEventListener('click', () => {
        let count = 0;
        summaries.forEach(s => {
          if (s.rows.length > 0 && Misa.downloadPrepared(s)) count += 1;
        });
        if (count > 0) Store.showToast(`Đã xuất ${count} file mẫu MISA AMIS thành công!`);
        else Store.showToast('Không có đơn hàng hợp lệ nào trong kỳ lọc hiện tại.', 'error');
      });
      document.getElementById('misa-raw-file')?.addEventListener('change', (e) => {
        const f = e.target.files[0];
        if (!f) return;
        const sid = document.getElementById('misa-raw-shop').value;
        const rd = new FileReader();
        rd.onload = (ev) => {
          try {
            uploadedPrepared = Misa.parseRawPlatformExcel(ev.target.result, sid, accDate, customOverrides);
            renderModalBody();
          } catch (err) {
            Store.showToast(err.message || 'Không đọc được file Excel.', 'error');
          }
        };
        rd.readAsArrayBuffer(f);
      });
      document.getElementById('misa-dl-uploaded')?.addEventListener('click', () => {
        if (uploadedPrepared && Misa.downloadPrepared(uploadedPrepared)) {
          Store.showToast(`Đã xuất ${uploadedPrepared.fileName}!`);
        }
      });
      document.getElementById('misa-apply-codes')?.addEventListener('click', () => {
        document.querySelectorAll('input[data-unmatched-code]').forEach(inp => {
          const u = allUnmatched[Number(inp.dataset.unmatchedCode)];
          const code = inp.value.trim().toUpperCase();
          if (u && code) customOverrides[u.key] = { code, name: u.product };
        });
        Store.showToast('Đã áp dụng mã hàng bổ sung!');
        renderModalBody();
      });
    };

    renderModalBody();
  }
};
