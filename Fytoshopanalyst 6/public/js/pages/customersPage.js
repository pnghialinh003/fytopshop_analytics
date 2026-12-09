/**
 * PAGE: KHÁCH HÀNG & MUA LẠI (Customer CRM & Retention)
 * Khai thác trực tiếp dữ liệu người mua từ Sổ Đơn hàng (toàn bộ lịch sử, không giới hạn khung thời gian).
 * Chia 2 tab con gọn gàng:
 *   - Tab 1: Danh sách Khách hàng (Tìm kiếm, lọc phân khúc, sắp xếp, phân trang, bấm xem lịch sử đơn)
 *   - Tab 2: Cần chăm sóc mua lại (Khách đã mua từ 30 ngày trở lên chưa quay lại)
 */
window.OmniPages = window.OmniPages || {};

window.OmniPages.customers = {
  buildCustomerList() {
    const Store = window.OmniStore;
    const sf = Store.state.filters.shop;
    const validOrders = Store.state.data.orders.filter(o =>
      (sf === 'all' || o.shop_id === sf) && o.status !== 'Đã hủy' && o.status !== 'Hoàn trả'
    );

    const map = {};
    const nowMs = Date.now();

    for (const o of validOrders) {
      const rawCust = String(o.customer || 'Khách lẻ').trim();
      const key = rawCust.toLowerCase();
      if (!map[key]) {
        map[key] = {
          name: rawCust,
          shopsSet: new Set(),
          orders: [],
          totalGmv: 0,
          totalQty: 0,
          firstDate: '',
          lastDate: '',
          lastProduct: ''
        };
      }
      const c = map[key];
      const d = String(o.time || '').slice(0, 10);
      c.shopsSet.add(o.shop_id);
      c.orders.push(o);
      c.totalGmv += Number(o.gmv) || 0;
      c.totalQty += Number(o.qty) || 1;
      if (d && (!c.firstDate || d < c.firstDate)) c.firstDate = d;
      if (d && (!c.lastDate || d >= c.lastDate)) {
        c.lastDate = d;
        c.lastProduct = o.product || '';
      }
    }

    return Object.values(map).map(c => {
      const lastMs = c.lastDate ? new Date(`${c.lastDate}T00:00:00`).getTime() : nowMs;
      const daysSince = Math.max(0, Math.floor((nowMs - lastMs) / 86400000));
      return {
        ...c,
        shops: Array.from(c.shopsSet),
        orderCount: c.orders.length,
        isRepeat: c.orders.length >= 2,
        daysSince
      };
    });
  },

  render(root) {
    const Store = window.OmniStore;
    const sub = Store.state.subTabs.customers || 'all';
    const list = this.buildCustomerList();

    const totalCust = list.length;
    const repeatCust = list.filter(c => c.isRepeat).length;
    const repeatRate = totalCust > 0 ? (repeatCust / totalCust) * 100 : 0;
    const careList = list.filter(c => c.daysSince >= 30);

    root.innerHTML = `
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 class="text-lg sm:text-xl font-bold text-slate-900">Khách hàng &amp; Mua lại</h1>
          <p class="text-xs text-slate-500">Tổng hợp tự động từ lịch sử đơn hàng hợp lệ để theo dõi khách VIP và chu kỳ mua lại</p>
        </div>
        <div class="inline-flex bg-slate-200/70 p-1 rounded-xl self-start" id="cust-subtabs">
          <button type="button" data-sub="all" class="subtab-btn ${sub === 'all' ? 'active' : 'text-slate-600'} px-3 py-1.5 rounded-lg text-xs transition">Danh sách Khách hàng</button>
          <button type="button" data-sub="care" class="subtab-btn ${sub === 'care' ? 'active' : 'text-slate-600'} px-3 py-1.5 rounded-lg text-xs transition">Cần chăm sóc · ${careList.length}</button>
        </div>
      </div>

      <div class="flex items-center justify-between gap-2">
        ${window.OmniApp.renderShopSelectHtml('auto')}
      </div>

      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div class="text-xs text-slate-500">Tổng số khách hàng</div>
          <div class="text-xl font-bold text-slate-900 mt-1">${totalCust.toLocaleString('vi-VN')}</div>
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div class="text-xs text-slate-500">Khách VIP từ 2 đơn</div>
          <div class="text-xl font-bold text-emerald-700 mt-1">${repeatCust.toLocaleString('vi-VN')}</div>
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div class="text-xs text-slate-500">Tỷ lệ khách mua lại</div>
          <div class="text-xl font-bold text-brand-700 mt-1">${repeatRate.toFixed(1)}%</div>
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div class="text-xs text-slate-500">Quá 30 ngày chưa quay lại</div>
          <div class="text-xl font-bold text-amber-600 mt-1">${careList.length.toLocaleString('vi-VN')}</div>
        </div>
      </div>

      <div id="cust-sub-body"></div>
    `;

    root.querySelector('#cust-subtabs').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-sub]');
      if (!btn) return;
      Store.state.subTabs.customers = btn.dataset.sub;
      Store.state.pagination.customers = 1;
      window.OmniApp.renderCurrentPage();
    });

    const body = document.getElementById('cust-sub-body');
    if (sub === 'care') this.renderTable(body, careList, true);
    else this.renderTable(body, list, false);
  },

  renderTable(container, sourceList, isCareTab) {
    const Store = window.OmniStore;
    const { PAGE_SIZE } = window.OmniConfig;
    const q = (Store.state.filters.custSearch || '').trim().toLowerCase();
    const seg = Store.state.filters.custSeg || 'all';
    const sortBy = Store.state.filters.custSort || (isCareTab ? 'days' : 'gmv');

    let rows = sourceList.filter(c => {
      const mQ = !q || c.name.toLowerCase().includes(q) || c.lastProduct.toLowerCase().includes(q);
      if (!mQ) return false;
      if (isCareTab) return true;
      if (seg === 'vip') return c.orderCount >= 2;
      if (seg === 'one') return c.orderCount === 1;
      if (seg === 'dormant') return c.daysSince >= 30;
      return true;
    });

    rows = [...rows].sort((a, b) => {
      if (sortBy === 'orders') return b.orderCount - a.orderCount || b.totalGmv - a.totalGmv;
      if (sortBy === 'recent') return (b.lastDate || '').localeCompare(a.lastDate || '');
      if (sortBy === 'days') return b.daysSince - a.daysSince || b.totalGmv - a.totalGmv;
      return b.totalGmv - a.totalGmv || b.orderCount - a.orderCount;
    });

    const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    const page = Math.min(Store.state.pagination.customers || 1, totalPages);
    Store.state.pagination.customers = page;
    const slice = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    container.innerHTML = `
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <input id="cust-search" type="text" value="${Store.state.filters.custSearch || ''}" placeholder="Tìm tên khách hàng hoặc sản phẩm..." class="text-xs border border-slate-200 rounded-lg px-3 py-1.5 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 w-64" />
            ${!isCareTab ? `
              <select id="cust-seg" class="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 font-medium text-slate-700">
                <option value="all" ${seg === 'all' ? 'selected' : ''}>Tất cả phân khúc</option>
                <option value="vip" ${seg === 'vip' ? 'selected' : ''}>Khách VIP từ 2 đơn</option>
                <option value="one" ${seg === 'one' ? 'selected' : ''}>Khách mua 1 lần</option>
                <option value="dormant" ${seg === 'dormant' ? 'selected' : ''}>Quá 30 ngày chưa quay lại</option>
              </select>
            ` : ''}
            <select id="cust-sort" class="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50 font-medium text-slate-700">
              <option value="gmv" ${sortBy === 'gmv' ? 'selected' : ''}>Sắp xếp: Chi tiêu cao nhất</option>
              <option value="orders" ${sortBy === 'orders' ? 'selected' : ''}>Sắp xếp: Nhiều đơn nhất</option>
              <option value="recent" ${sortBy === 'recent' ? 'selected' : ''}>Sắp xếp: Mua gần nhất</option>
              <option value="days" ${sortBy === 'days' ? 'selected' : ''}>Sắp xếp: Lâu chưa mua lại</option>
            </select>
          </div>
          <span class="text-xs text-slate-500">Hiển thị <strong>${rows.length}</strong> khách · Bấm vào dòng để xem lịch sử đơn</span>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs sm:text-sm border-collapse">
            <thead>
              <tr class="bg-slate-50 text-slate-500 text-[11px] uppercase border-b border-slate-200">
                <th class="py-3 px-4 font-semibold">Khách hàng</th>
                <th class="py-3 px-4 font-semibold">Gian hàng</th>
                <th class="py-3 px-4 font-semibold text-right">Số đơn</th>
                <th class="py-3 px-4 font-semibold text-right">Tổng chi tiêu</th>
                <th class="py-3 px-4 font-semibold">Mua gần nhất</th>
                <th class="py-3 px-4 font-semibold text-right">Số ngày chưa mua</th>
                <th class="py-3 px-4 font-semibold">Sản phẩm gần nhất</th>
              </tr>
            </thead>
            <tbody id="cust-tbody" class="divide-y divide-slate-100">
              ${slice.length === 0 ? `<tr><td colspan="7" class="py-10 text-center text-slate-400">Chưa có dữ liệu khách hàng. Hãy nạp file đơn hàng ở trang <strong>Đơn hàng &amp; Phí sàn</strong>.</td></tr>` : slice.map((c, idx) => {
                const shopBadges = c.shops.map(sid => {
                  const meta = Store.SHOPS[sid] || Store.SHOPS.shopee_manual;
                  return `<span class="px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${meta.badgeBg} ${meta.badgeText}">${meta.name}</span>`;
                }).join(' ');
                const vipBadge = c.isRepeat ? `<span class="ml-1.5 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-bold">VIP</span>` : '';
                const dayBadge = c.daysSince >= 45
                  ? 'bg-rose-100 text-rose-700'
                  : c.daysSince >= 30
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-slate-100 text-slate-600';
                return `
                  <tr data-cust-idx="${idx}" class="hover:bg-slate-50 cursor-pointer transition">
                    <td class="py-3 px-4 font-semibold text-slate-900">${c.name}${vipBadge}</td>
                    <td class="py-3 px-4 whitespace-nowrap space-x-1">${shopBadges}</td>
                    <td class="py-3 px-4 text-right font-bold text-brand-700">${c.orderCount}</td>
                    <td class="py-3 px-4 text-right font-semibold text-slate-900 whitespace-nowrap">${Store.fmtFullVND(c.totalGmv)}</td>
                    <td class="py-3 px-4 whitespace-nowrap text-xs text-slate-600">${c.lastDate ? c.lastDate.split('-').reverse().join('/') : '—'}</td>
                    <td class="py-3 px-4 text-right whitespace-nowrap"><span class="px-2 py-0.5 rounded-full text-[11px] font-bold ${dayBadge}">${c.daysSince} ngày</span></td>
                    <td class="py-3 px-4 text-xs text-slate-600 max-w-xs truncate" title="${c.lastProduct}">${c.lastProduct || '—'}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>

        <div class="px-4 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs">
          <span class="text-slate-500">Trang ${page} / ${totalPages}</span>
          <div class="flex gap-1.5">
            <button type="button" id="cu-prev" ${page <= 1 ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40">Trước</button>
            <button type="button" id="cu-next" ${page >= totalPages ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40">Sau</button>
          </div>
        </div>
      </div>
    `;

    document.getElementById('cust-search').addEventListener('input', (e) => {
      Store.state.filters.custSearch = e.target.value;
      Store.state.pagination.customers = 1;
      this.renderTable(container, sourceList, isCareTab);
    });
    const segEl = document.getElementById('cust-seg');
    if (segEl) {
      segEl.addEventListener('change', (e) => {
        Store.state.filters.custSeg = e.target.value;
        Store.state.pagination.customers = 1;
        this.renderTable(container, sourceList, isCareTab);
      });
    }
    document.getElementById('cust-sort').addEventListener('change', (e) => {
      Store.state.filters.custSort = e.target.value;
      Store.state.pagination.customers = 1;
      this.renderTable(container, sourceList, isCareTab);
    });
    document.getElementById('cu-prev').addEventListener('click', () => {
      if ((Store.state.pagination.customers || 1) > 1) { Store.state.pagination.customers--; this.renderTable(container, sourceList, isCareTab); }
    });
    document.getElementById('cu-next').addEventListener('click', () => {
      if ((Store.state.pagination.customers || 1) < totalPages) { Store.state.pagination.customers++; this.renderTable(container, sourceList, isCareTab); }
    });

    document.getElementById('cust-tbody').addEventListener('click', (e) => {
      const tr = e.target.closest('tr[data-cust-idx]');
      if (!tr) return;
      const cust = slice[Number(tr.dataset.custIdx)];
      if (cust) this.openHistoryModal(cust);
    });
  },

  openHistoryModal(cust) {
    const Store = window.OmniStore;
    const sorted = [...cust.orders].sort((a, b) => String(b.time || '').localeCompare(String(a.time || '')));
    window.OmniApp.openModal(`
      <div class="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-xl w-full overflow-hidden">
        <div class="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div>
            <h3 class="text-sm font-bold text-slate-900">Lịch sử mua hàng · ${cust.name}</h3>
            <p class="text-xs text-slate-500">${cust.orderCount} đơn hợp lệ · Tổng chi tiêu ${Store.fmtFullVND(cust.totalGmv)}</p>
          </div>
          <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500"><i data-lucide="x" class="w-4 h-4"></i></button>
        </div>
        <div class="p-4 max-h-96 overflow-y-auto divide-y divide-slate-100 text-xs">
          ${sorted.map(o => {
            const meta = Store.SHOPS[o.shop_id] || Store.SHOPS.shopee_manual;
            return `
              <div class="py-2.5 flex items-start justify-between gap-3">
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5">
                    <span class="font-mono font-bold text-slate-900">${o.order_id}</span>
                    <span class="px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${meta.badgeBg} ${meta.badgeText}">${meta.name}</span>
                  </div>
                  <div class="text-slate-700 mt-1">${o.product} · SL ${o.qty || 1}</div>
                  <div class="text-[11px] text-slate-400 mt-0.5">${o.time} · ${o.status}</div>
                </div>
                <div class="font-bold text-brand-700 whitespace-nowrap">${Store.fmtFullVND(o.gmv)}</div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `);
  }
};
