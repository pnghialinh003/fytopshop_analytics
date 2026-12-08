/**
 * PAGE 5: NHẬP DỮ LIỆU & KẾT NỐI API (Import & Integrations)
 * Chia 2 tab con gọn gàng:
 *   - Tab 5a: Nạp 3 file Excel chuẩn Shopee (.xlsx) + Tải file mẫu
 *   - Tab 5b: Nhập tay nhanh theo ngày & Kết nối API / Backup JSON
 */
window.OmniPages = window.OmniPages || {};

window.OmniPages.import = {
  render(root) {
    const Store = window.OmniStore;
    const sub = Store.state.subTabs.import || 'excel';

    root.innerHTML = `
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 class="text-lg sm:text-xl font-bold text-slate-900">Nhập dữ liệu &amp; Kết nối API</h1>
          <p class="text-xs text-slate-500">Nạp trực tiếp 3 báo cáo Excel xuất từ Shopee Seller Centre cho bất kỳ gian hàng nào</p>
        </div>
        <div class="inline-flex bg-slate-200/70 p-1 rounded-xl self-start" id="imp-subtabs">
          <button type="button" data-sub="excel" class="subtab-btn ${sub === 'excel' ? 'active' : 'text-slate-600'} px-3 py-1.5 rounded-lg text-xs transition">Nạp 3 file Excel Shopee</button>
          <button type="button" data-sub="manual_api" class="subtab-btn ${sub === 'manual_api' ? 'active' : 'text-slate-600'} px-3 py-1.5 rounded-lg text-xs transition">Nhập tay &amp; API</button>
        </div>
      </div>
      <div id="imp-sub-body"></div>
    `;

    root.querySelector('#imp-subtabs').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-sub]');
      if (!btn) return;
      Store.state.subTabs.import = btn.dataset.sub;
      window.OmniApp.renderCurrentPage();
    });

    const body = document.getElementById('imp-sub-body');
    if (sub === 'excel') this.renderExcelImporter(body);
    else this.renderManualAndApi(body);
  },

  renderExcelImporter(container) {
    const Store = window.OmniStore;
    const Imp = window.OmniImporters;

    container.innerHTML = `
      <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-5">
        <div class="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h2 class="text-sm font-bold text-slate-900">Chọn Gian hàng đích trước khi tải file lên</h2>
            <p class="text-xs text-slate-500">Dữ liệu nạp mới sẽ tự động cập nhật nối tiếp, không làm mất dữ liệu các tháng cũ</p>
          </div>
          <select id="imp-target-shop" class="text-sm font-semibold border border-slate-300 rounded-xl px-3.5 py-2 bg-slate-50 focus:outline-none focus:ring-2 focus:ring-brand-500">
            <option value="shopee_api">Shopee Thường</option>
            <option value="shopee_manual" selected>Shopee Mall</option>
            <option value="tiktok_api">TikTok Shop</option>
          </select>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
          <!-- Card 1 -->
          <div class="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between gap-4">
            <div>
              <span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-100 text-orange-700 mb-2">File 1 — Đơn hàng</span>
              <h3 class="text-sm font-bold text-slate-900">Order.all.*.xlsx</h3>
              <p class="text-xs text-slate-500 mt-1">Tính GMV theo cột Tổng số tiền Người mua thanh toán, khử trùng mã đơn và bóc tách 3 loại phí sàn.</p>
            </div>
            <div class="space-y-2">
              <label class="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold cursor-pointer transition">
                <i data-lucide="upload" class="w-3.5 h-3.5"></i> Nạp file Đơn hàng
                <input type="file" id="in-xlsx-orders" accept=".xlsx,.xls" class="hidden" />
              </label>
              <button type="button" data-dl="orders" class="btn-dl-tpl w-full py-1.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-medium">Tải file mẫu Đơn hàng</button>
            </div>
          </div>

          <!-- Card 2 -->
          <div class="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between gap-4">
            <div>
              <span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-700 mb-2">File 2 — Sản phẩm</span>
              <h3 class="text-sm font-bold text-slate-900">Danh_sach_san_pham_ton_kho.xlsx</h3>
              <p class="text-xs text-slate-500 mt-1">Đọc <strong>ID Sản phẩm, Model ID, Tên Sản phẩm, Phân loại, Giá bán và Tồn kho</strong> theo đúng mẫu Excel của bạn.</p>
            </div>
            <div class="space-y-2">
              <label class="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer transition">
                <i data-lucide="upload" class="w-3.5 h-3.5"></i> Nạp file Sản phẩm
                <input type="file" id="in-xlsx-products" accept=".xlsx,.xls" class="hidden" />
              </label>
              <button type="button" data-dl="products" class="btn-dl-tpl w-full py-1.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-medium">Tải file mẫu Sản phẩm</button>
            </div>
          </div>

          <!-- Card 3 -->
          <div class="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col justify-between gap-4">
            <div>
              <span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-100 text-violet-700 mb-2">File 3 — Phân tích</span>
              <h3 class="text-sm font-bold text-slate-900">shopee-shop-stats.xlsx</h3>
              <p class="text-xs text-slate-500 mt-1">Đọc Hiển thị, Click, Truy cập, Khách mới/cũ theo ngày và cơ cấu Doanh thu theo Nguồn.</p>
            </div>
            <div class="space-y-2">
              <label class="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold cursor-pointer transition">
                <i data-lucide="upload" class="w-3.5 h-3.5"></i> Nạp Phân tích bán hàng
                <input type="file" id="in-xlsx-stats" accept=".xlsx,.xls" class="hidden" />
              </label>
              <button type="button" data-dl="stats" class="btn-dl-tpl w-full py-1.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-medium">Tải file mẫu Phân tích</button>
            </div>
          </div>
        </div>
      </div>
    `;

    container.querySelectorAll('.btn-dl-tpl').forEach(btn => {
      btn.addEventListener('click', () => Imp.downloadTemplate(btn.dataset.dl));
    });

    const getShop = () => document.getElementById('imp-target-shop').value;
    const bindFile = (id, fn) => {
      document.getElementById(id).addEventListener('change', (e) => {
        const f = e.target.files[0];
        if (!f) return;
        const rd = new FileReader();
        rd.onload = (ev) => {
          try {
            fn(ev.target.result, getShop());
            window.OmniApp.updateSidebarCounts();
            window.OmniApp.syncTimeUI();
          } catch (err) {
            Store.showToast(err.message || 'Lỗi đọc file Excel', 'error');
          }
          e.target.value = '';
        };
        rd.readAsArrayBuffer(f);
      });
    };

    bindFile('in-xlsx-orders', (buf, sid) => {
      const res = Imp.importOrdersXlsx(buf, sid);
      Store.showToast(`Đã nạp ${res.ordersCount} đơn (${res.daysCount} ngày) vào ${Store.SHOPS[sid].name}!`);
    });
    bindFile('in-xlsx-products', (buf, sid) => {
      const cnt = Imp.importProductsXlsx(buf, sid);
      Store.showToast(`Đã đồng bộ ${cnt} sản phẩm vào ${Store.SHOPS[sid].name}!`);
    });
    bindFile('in-xlsx-stats', (buf, sid) => {
      const cnt = Imp.importStatsXlsx(buf, sid);
      Store.showToast(`Đã nạp chỉ số Phân tích (${cnt} ngày) vào ${Store.SHOPS[sid].name}!`);
    });
  },

  renderManualAndApi(container) {
    const Store = window.OmniStore;
    container.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div class="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <h3 class="text-sm font-bold text-slate-900 mb-3">Nhập tay / Bổ sung nhanh chỉ số 1 ngày</h3>
          <form id="quick-day-form" class="space-y-3 text-xs">
            <div class="grid grid-cols-2 gap-3">
              <div><label class="block font-semibold text-slate-700 mb-1">Gian hàng</label>
                <select id="qd-shop" class="w-full border border-slate-200 rounded-lg px-2.5 py-2 bg-slate-50">
                  <option value="shopee_api">Shopee Thường</option><option value="shopee_manual" selected>Shopee Mall</option><option value="tiktok_api">TikTok Shop</option>
                </select>
              </div>
              <div><label class="block font-semibold text-slate-700 mb-1">Ngày *</label><input type="date" id="qd-date" required value="2026-11-30" class="w-full border border-slate-200 rounded-lg px-2.5 py-2" /></div>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <div><label class="block text-slate-600 mb-0.5">GMV</label><input type="number" id="qd-gmv" min="0" value="0" class="w-full border border-slate-200 rounded-lg px-2.5 py-1.5" /></div>
              <div><label class="block text-slate-600 mb-0.5">Tổng Phí sàn</label><input type="number" id="qd-fee" min="0" value="0" class="w-full border border-slate-200 rounded-lg px-2.5 py-1.5" /></div>
              <div><label class="block text-slate-600 mb-0.5">Đơn hợp lệ</label><input type="number" id="qd-ord" min="0" value="0" class="w-full border border-slate-200 rounded-lg px-2.5 py-1.5" /></div>
              <div><label class="block text-slate-600 mb-0.5">Hiển thị</label><input type="number" id="qd-imp" min="0" value="0" class="w-full border border-slate-200 rounded-lg px-2.5 py-1.5" /></div>
              <div><label class="block text-slate-600 mb-0.5">Lượt nhấp</label><input type="number" id="qd-clk" min="0" value="0" class="w-full border border-slate-200 rounded-lg px-2.5 py-1.5" /></div>
              <div><label class="block text-slate-600 mb-0.5">Truy cập</label><input type="number" id="qd-ses" min="0" value="0" class="w-full border border-slate-200 rounded-lg px-2.5 py-1.5" /></div>
            </div>
            <button type="submit" class="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-semibold">Lưu dữ liệu ngày</button>
          </form>
        </div>

        <div class="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between gap-4">
          <div class="space-y-3">
            <h3 class="text-sm font-bold text-slate-900">Kết nối API &amp; Sao lưu Database</h3>
            <p class="text-xs text-slate-500">Khi chạy trên máy chủ Node.js + Supabase, bạn có thể kéo tự động Shopee Thường và TikTok Shop bằng nút dưới đây.</p>
            <div class="space-y-2 text-xs">
              <div class="flex justify-between p-2.5 rounded-xl bg-slate-50"><span>Shopee Thường</span><span class="font-semibold text-slate-700">${Store.state.data.lastSync.shopee_api}</span></div>
              <div class="flex justify-between p-2.5 rounded-xl bg-slate-50"><span>TikTok Shop</span><span class="font-semibold text-slate-700">${Store.state.data.lastSync.tiktok_api}</span></div>
            </div>
          </div>
          <div class="flex flex-wrap gap-2">
            <button type="button" id="btn-api-sync-now" class="flex-1 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold">Đồng bộ API</button>
            <button type="button" id="btn-backup-json" class="flex-1 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold">Tải Backup (.json)</button>
          </div>
        </div>
      </div>
    `;

    document.getElementById('quick-day-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const sid = document.getElementById('qd-shop').value;
      const dt = document.getElementById('qd-date').value;
      const fee = Number(document.getElementById('qd-fee').value) || 0;
      Store.upsertRecord({
        id: `${sid}_${dt}`, shop_id: sid, date: dt,
        gmv: Number(document.getElementById('qd-gmv').value) || 0,
        discount_and_refund: 0, fixed_fee: Math.round(fee * 0.52), pay_fee: Math.round(fee * 0.24), service_fee: Math.round(fee * 0.24), platform_fee: fee,
        affiliate_commission: 0, ad_spend: 0, ad_revenue: 0,
        orders_completed: Number(document.getElementById('qd-ord').value) || 0,
        orders_cancelled_returned: 0, units_sold: Number(document.getElementById('qd-ord').value) || 0,
        impressions: Number(document.getElementById('qd-imp').value) || 0,
        clicks: Number(document.getElementById('qd-clk').value) || 0,
        sessions: Number(document.getElementById('qd-ses').value) || 0,
        unique_visitors: Number(document.getElementById('qd-ses').value) || 0,
        add_to_cart: 0, repeat_buyers: 0, sla_on_time_rate: 100
      });
      Store.showToast(`Đã lưu dữ liệu ngày ${dt} cho ${Store.SHOPS[sid].name}!`);
      window.OmniApp.updateSidebarCounts();
    });

    document.getElementById('btn-api-sync-now').addEventListener('click', () => {
      Store.showToast('Chưa kết nối máy chủ Backend API. Hãy chạy server Node.js hoặc dùng tab Nạp 3 file Excel Shopee.', 'info');
    });

    document.getElementById('btn-backup-json').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(Store.state.data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'omnishop_backup.json'; a.click();
      URL.revokeObjectURL(url);
      Store.showToast('Đã tải bản sao lưu dữ liệu (.json)!');
    });
  }
};
