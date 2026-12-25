/**
 * APP CONTROLLER — Điều hướng Left Sidebar Xổ Dọc, Breadcrumb, Segmented Shop Control, Modal & Bootstrap
 */
window.OmniApp = (function () {
  const Store = window.OmniStore;

  const SIDEBAR_MENU = [
    {
      section: 'BÁO CÁO & PHÂN TÍCH',
      items: [
        { id: 'overview', label: 'Tổng Quan', icon: 'layout-dashboard', children: [] },
        {
          id: 'orders',
          label: 'Đơn Hàng',
          icon: 'receipt',
          subTabKey: 'orders',
          children: [
            { id: 'ledger', label: 'Số Đơn Hàng' },
            { id: 'prep', label: 'Chuẩn Bị Hàng' },
            { id: 'cancels', label: 'Hủy / Hoàn & Chi Phí Đơn' }
          ]
        },
        {
          id: 'analytics',
          label: 'Phân Tích Bán Hàng',
          icon: 'trending-up',
          subTabKey: 'analytics',
          children: [
            { id: 'funnel', label: 'Phễu & Lưu Lượng' },
            { id: 'channels', label: 'Nguồn Doanh Thu' },
            { id: 'daily', label: 'Nhật Ký Ngày' }
          ]
        },
        {
          id: 'product_analytics',
          label: 'Phân Tích Sản Phẩm',
          icon: 'package-search',
          subTabKey: 'productAnalytics',
          children: [
            { id: 'table', label: 'Bảng SL & Doanh Số' },
            { id: 'charts', label: 'Biểu Đồ & Xu Hướng' }
          ]
        },
        {
          id: 'marketing',
          label: 'Quảng Cáo & KOC',
          icon: 'megaphone',
          subTabKey: 'marketing',
          children: [
            { id: 'ledger', label: 'Chiến Dịch & Chi Phí' },
            { id: 'golden_hours', label: 'Khung Giờ Vàng & Tối Ưu' },
            { id: 'charts', label: 'Biểu Đồ Hiệu Quả' }
          ]
        }
      ]
    },
    {
      section: 'QUẢN LÝ & DỮ LIỆU',
      items: [
        {
          id: 'products',
          label: 'Sản Phẩm',
          icon: 'package',
          subTabKey: 'products',
          children: [
            { id: 'master', label: 'Sản Phẩm Chính' },
            { id: 'catalog', label: 'Danh Mục Sàn & Quy Đổi' },
            { id: 'top', label: 'Top Bán Chạy' }
          ]
        },
        {
          id: 'customers',
          label: 'Khách Hàng & Mua Lại',
          icon: 'users',
          subTabKey: 'customers',
          children: [
            { id: 'all', label: 'Danh Sách Khách Hàng' },
            { id: 'care', label: 'Cần Chăm Sóc' }
          ]
        },
        { id: 'reports', label: 'Báo Cáo', icon: 'file-bar-chart-2', children: [] }
      ]
    }
  ];

  const openGroups = new Set();

  function findMenuItem(pageKey) {
    for (const sec of SIDEBAR_MENU) {
      for (const it of sec.items) {
        if (it.id === pageKey) return it;
      }
    }
    return null;
  }

  function getActiveSubKey(item) {
    if (!item || !item.children || !item.children.length) return '';
    const stKey = item.subTabKey;
    const val = stKey && Store.state.subTabs ? Store.state.subTabs[stKey] : '';
    if (val && item.children.some(c => c.id === val)) return val;
    return item.children[0].id;
  }

  function renderSidebar() {
    const nav = document.getElementById('sidebar-nav');
    if (!nav) return;
    const activePage = Store.state.activePage || 'overview';

    nav.innerHTML = SIDEBAR_MENU.map((sec, sIdx) => `
      <p class="px-3 ${sIdx === 0 ? 'pt-1' : 'pt-4'} pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">${sec.section}</p>
      ${sec.items.map(it => {
        const hasKids = it.children && it.children.length > 0;
        const isOpen = openGroups.has(it.id);
        const isAct = activePage === it.id;
        const curSub = hasKids ? getActiveSubKey(it) : '';
        return `
          <div>
            <button type="button" data-parent="${it.id}" class="nav-parent ${isAct && !hasKids ? 'active-parent' : ''} ${isAct && hasKids ? 'text-brand-700 font-semibold bg-brand-50/60' : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'} w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl transition">
              <span class="flex items-center gap-2.5 min-w-0">
                <i data-lucide="${it.icon}" class="w-4 h-4 shrink-0 ${isAct ? 'text-brand-600' : 'text-slate-400'}"></i>
                <span class="truncate">${it.label}</span>
              </span>
              ${hasKids ? `<i data-lucide="chevron-down" class="w-3.5 h-3.5 text-slate-400 shrink-0 nav-chevron ${isOpen ? 'open' : ''}"></i>` : ''}
            </button>
            ${hasKids ? `
              <div class="submenu-wrap ${isOpen ? 'max-h-60 opacity-100 mt-1' : 'max-h-0 opacity-0'}">
                <div class="pl-7 space-y-0.5 py-0.5">
                  ${it.children.map(ch => {
                    const actCh = isAct && curSub === ch.id;
                    return `
                      <button type="button" data-page="${it.id}" data-sub="${ch.id}" class="nav-child ${actCh ? 'active-child' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100/70'} w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition text-left">
                        <span class="truncate">${ch.label}</span>
                      </button>
                    `;
                  }).join('')}
                </div>
              </div>
            ` : ''}
          </div>
        `;
      }).join('')}
    `).join('');

    if (typeof lucide !== 'undefined') lucide.createIcons();
  }

  function renderShopSelectHtml(mode = 'auto') {
    const cur = Store.state.filters.shop || 'all';
    const shops = [
      { id: 'all', label: 'Tất Cả 3 Shop', dot: '' },
      { id: 'shopee_api', label: 'Shopee Thường', dot: 'bg-orange-500' },
      { id: 'shopee_manual', label: 'Shopee Mall', dot: 'bg-amber-500' },
      { id: 'tiktok_api', label: 'TikTok Shop', dot: 'bg-slate-900' }
    ];

    const selectHtml = `
      <select data-page-shop-select class="${mode === 'auto' ? 'md:hidden' : ''} text-xs font-semibold border border-slate-200 rounded-lg px-3 py-1.5 bg-white text-slate-700 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-brand-500">
        ${shops.map(s => `<option value="${s.id}" ${cur === s.id ? 'selected' : ''}>${s.label}</option>`).join('')}
      </select>
    `;

    if (mode === 'compact') return selectHtml;

    const segHtml = `
      <div class="hidden md:inline-flex flex-wrap items-center bg-slate-200/70 p-1 rounded-xl gap-0.5" data-page-shop-pills>
        ${shops.map(s => {
          const act = cur === s.id;
          const cls = act
            ? 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-slate-900 shadow-sm transition inline-flex items-center gap-1.5'
            : 'px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 transition inline-flex items-center gap-1.5';
          const dot = s.dot ? `<span class="w-2 h-2 rounded-full ${s.dot}"></span>` : '';
          return `<button type="button" data-shop-btn="${s.id}" class="${cls}">${dot}${s.label}</button>`;
        }).join('')}
      </div>
    `;

    return `${segHtml}${selectHtml}`;
  }

  function syncTimeFilterVisibility() {
    const tf = document.getElementById('global-time-filter');
    const bar = document.getElementById('top-bar');
    const titleEl = document.getElementById('top-bar-title');

    if (titleEl) {
      const parent = findMenuItem(Store.state.activePage);
      const activeSub = getActiveSubKey(parent);
      const child = parent && parent.children ? parent.children.find(c => c.id === activeSub) : null;
      titleEl.innerHTML = child
        ? `<span class="text-slate-400 font-medium truncate">${parent.label}</span><i data-lucide="chevron-right" class="w-3.5 h-3.5 text-slate-300 shrink-0"></i><span class="font-bold text-slate-900 truncate">${child.label}</span>`
        : `<span class="font-bold text-slate-900 truncate">${parent ? parent.label : 'Fyto Ecom'}</span>`;
    }

    const isPrepView = Store.state.activePage === 'orders' && Store.state.subTabs.orders === 'prep';
    const hideTime = Store.state.activePage === 'customers' || Store.state.activePage === 'reports' || isPrepView;
    if (tf) tf.classList.toggle('hidden', hideTime);
    if (bar) bar.classList.remove('lg:hidden');
  }

  function renderCurrentPage() {
    Store.destroyCharts();
    const curItem = findMenuItem(Store.state.activePage);
    if (curItem && curItem.children && curItem.children.length > 0) {
      openGroups.add(curItem.id);
    }
    renderSidebar();
    syncTimeFilterVisibility();
    syncTimeUI();
    const root = document.getElementById('page-root');
    const pageModule = window.OmniPages[Store.state.activePage] || window.OmniPages.overview;
    pageModule.render(root);

    root.querySelectorAll('[data-goto-page]').forEach(el => {
      el.addEventListener('click', () => navigateTo(el.dataset.gotoPage, el.dataset.gotoSub));
    });

    root.querySelectorAll('[data-page-shop-pills]').forEach(wrap => {
      wrap.addEventListener('click', (e) => {
        const btn = e.target.closest('button[data-shop-btn]');
        if (!btn) return;
        Store.state.filters.shop = btn.dataset.shopBtn;
        Store.state.pagination.orders = 1;
        Store.state.pagination.dailyLog = 1;
        Store.state.pagination.products = 1;
        Store.state.pagination.productAnalytics = 1;
        Store.state.pagination.customers = 1;
        Store.state.pagination.marketing = 1;
        renderCurrentPage();
      });
    });

    root.querySelectorAll('select[data-page-shop-select]').forEach(sel => {
      sel.addEventListener('change', (e) => {
        Store.state.filters.shop = e.target.value;
        Store.state.pagination.orders = 1;
        Store.state.pagination.dailyLog = 1;
        Store.state.pagination.products = 1;
        Store.state.pagination.productAnalytics = 1;
        Store.state.pagination.customers = 1;
        Store.state.pagination.marketing = 1;
        renderCurrentPage();
      });
    });

    updateSidebarCounts();
    if (typeof lucide !== 'undefined') lucide.createIcons();
  }

  function navigateTo(pageKey, subKey) {
    const isSamePage = Store.state.activePage === pageKey;
    Store.state.activePage = pageKey;

    const item = findMenuItem(pageKey);
    if (item && item.subTabKey) {
      if (subKey) {
        Store.state.subTabs[item.subTabKey] = subKey;
      } else if (!Store.state.subTabs[item.subTabKey] && item.children && item.children.length) {
        Store.state.subTabs[item.subTabKey] = item.children[0].id;
      }
      openGroups.add(pageKey);
    }

    // Reset chọn gian hàng về mặc định chỉ khi chuyển sang trang cha khác (giữ nguyên shop khi chuyển mục con)
    if (!isSamePage) {
      Store.state.filters.shop = 'all';
    }
    Store.state.pagination.orders = 1;
    Store.state.pagination.dailyLog = 1;
    Store.state.pagination.products = 1;
    Store.state.pagination.productAnalytics = 1;
    Store.state.pagination.customers = 1;
    Store.state.pagination.marketing = 1;

    closeDrawerOnNavigate();
    renderCurrentPage();
  }

  function updateSidebarCounts() {
    const badge = document.getElementById('sidebar-conn-badge');
    if (!badge) return;
    const conn = Store.state.connected || {};
    const total = 4;
    const active = ['shopee_api', 'shopee_manual', 'tiktok_api', 'tiktok_ads'].filter(k => !!conn[k]).length;
    badge.textContent = `${active}/${total}`;
    badge.className = active === total
      ? 'text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700'
      : active > 0
        ? 'text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700'
        : 'text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-500';
  }

  function syncTimeUI() {
    if (window.OmniShopeeFilter) window.OmniShopeeFilter.render();
  }

  const SIDEBAR_KEY = 'fyto_sidebar_collapsed';

  function isDesktop() {
    return window.innerWidth >= 1024;
  }

  function triggerChartResize() {
    setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
      Object.values(Store.state.charts || {}).forEach(ch => {
        try { if (ch && typeof ch.resize === 'function') ch.resize(); } catch (_e) {}
      });
    }, 240);
  }

  function syncSidebarToggleIcon() {
    const sb = document.getElementById('left-sidebar');
    const icOpen = document.getElementById('icon-sb-open');
    const icClose = document.getElementById('icon-sb-close');
    const btn = document.getElementById('btn-open-sidebar');
    if (!sb || !icOpen || !icClose) return;
    const isSidebarVisible = isDesktop()
      ? !sb.classList.contains('sidebar-desktop-collapsed')
      : !sb.classList.contains('-translate-x-full');
    icClose.classList.toggle('hidden', !isSidebarVisible);
    icOpen.classList.toggle('hidden', isSidebarVisible);
    if (btn) btn.title = isSidebarVisible ? 'Thu gọn thanh menu' : 'Mở thanh menu';
  }

  function toggleSidebar() {
    const sb = document.getElementById('left-sidebar');
    const bd = document.getElementById('sidebar-backdrop');
    if (isDesktop()) {
      const collapsed = sb.classList.toggle('sidebar-desktop-collapsed');
      try { localStorage.setItem(SIDEBAR_KEY, collapsed ? '1' : '0'); } catch (_e) {}
      triggerChartResize();
    } else {
      const isClosed = sb.classList.contains('-translate-x-full');
      sb.classList.toggle('-translate-x-full', !isClosed);
      bd.classList.toggle('hidden', !isClosed);
    }
    syncSidebarToggleIcon();
  }

  function closeMobileSidebar() {
    const sb = document.getElementById('left-sidebar');
    const bd = document.getElementById('sidebar-backdrop');
    if (isDesktop()) {
      sb.classList.add('sidebar-desktop-collapsed');
      try { localStorage.setItem(SIDEBAR_KEY, '1'); } catch (_e) {}
      triggerChartResize();
    } else {
      sb.classList.add('-translate-x-full');
      bd.classList.add('hidden');
    }
    syncSidebarToggleIcon();
  }

  function closeDrawerOnNavigate() {
    if (!isDesktop()) {
      document.getElementById('left-sidebar').classList.add('-translate-x-full');
      document.getElementById('sidebar-backdrop').classList.add('hidden');
      syncSidebarToggleIcon();
    }
  }

  function openModal(innerHtml) {
    const root = document.getElementById('modal-root');
    root.innerHTML = innerHtml;
    root.classList.remove('hidden');
    root.querySelectorAll('[data-close-modal]').forEach(b => b.addEventListener('click', closeModal));
    if (typeof lucide !== 'undefined') lucide.createIcons();
  }

  function closeModal() {
    const root = document.getElementById('modal-root');
    root.classList.add('hidden');
    root.innerHTML = '';
  }

  function openApiModal() {
    if (window.OmniAuth && window.OmniAuth.role !== 'admin') return;
    const conn = Store.state.connected || {};
    const rows = [
      { id: 'shopee_api', name: 'Shopee Thường', dot: 'bg-orange-500', authUrl: '/auth/shopee/login?slot=shopee_api', ok: !!conn.shopee_api },
      { id: 'shopee_manual', name: 'Shopee Mall', dot: 'bg-amber-500', authUrl: '/auth/shopee/login?slot=shopee_manual', ok: !!conn.shopee_manual },
      { id: 'tiktok_api', name: 'TikTok Shop', dot: 'bg-slate-900', authUrl: '/auth/tiktok/login', ok: !!conn.tiktok_api },
      { id: 'tiktok_ads', name: 'TikTok Ads & GMV Max', dot: 'bg-pink-600', authUrl: '/api/v1/oauth/tiktok-ads/start', ok: !!conn.tiktok_ads, isAds: true }
    ];

    const pad = (n) => String(n).padStart(2, '0');
    const fmtYmd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const today = new Date();
    const defTo = fmtYmd(today);
    const defFrom = fmtYmd(new Date(today.getTime() - 6 * 86400000));

    openModal(`
      <div class="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden">
        <div class="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <h3 class="text-sm font-bold text-slate-900">Kết Nối</h3>
          <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500"><i data-lucide="x" class="w-4 h-4"></i></button>
        </div>
        <div class="p-5 space-y-3 text-xs">
          <div class="p-3 rounded-xl border border-brand-200 bg-brand-50/40 space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="font-bold text-slate-800">Khoảng thời gian đồng bộ</span>
              <div class="flex flex-wrap gap-1" id="api-range-presets">
                <button type="button" data-preset="7" class="px-2 py-0.5 rounded-md bg-white border border-slate-200 hover:border-brand-400 text-[11px] font-medium text-slate-700">7 ngày</button>
                <button type="button" data-preset="15" class="px-2 py-0.5 rounded-md bg-white border border-slate-200 hover:border-brand-400 text-[11px] font-medium text-slate-700">15 ngày</button>
                <button type="button" data-preset="30" class="px-2 py-0.5 rounded-md bg-white border border-slate-200 hover:border-brand-400 text-[11px] font-medium text-slate-700">30 ngày</button>
                <button type="button" data-preset="thisMonth" class="px-2 py-0.5 rounded-md bg-white border border-slate-200 hover:border-brand-400 text-[11px] font-medium text-slate-700">Tháng này</button>
                <button type="button" data-preset="lastMonth" class="px-2 py-0.5 rounded-md bg-white border border-slate-200 hover:border-brand-400 text-[11px] font-medium text-slate-700">Tháng trước</button>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-2.5">
              <div>
                <label class="block text-[11px] text-slate-500 mb-1">Từ ngày</label>
                <input type="date" id="api-sync-from" value="${defFrom}" max="${defTo}" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800" />
              </div>
              <div>
                <label class="block text-[11px] text-slate-500 mb-1">Đến ngày</label>
                <input type="date" id="api-sync-to" value="${defTo}" max="${defTo}" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800" />
              </div>
            </div>
            <div class="text-[10px] text-slate-500">Hỗ trợ tự chia nhỏ từng đợt 14 ngày nếu bạn chọn khoảng dài hơn 15 ngày.</div>
          </div>

          ${rows.map(r => `
            <div class="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <span class="w-2.5 h-2.5 rounded-full ${r.dot}"></span>
                <div>
                  <div class="font-bold text-slate-900">${r.name}</div>
                  <div class="text-[11px] ${r.ok ? 'text-emerald-600 font-semibold' : 'text-slate-500'}">${r.ok ? 'Đã kết nối API' : 'Chưa ủy quyền'}</div>
                </div>
              </div>
              <div class="flex items-center gap-1.5">
                <a href="${r.authUrl}" class="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 font-semibold text-slate-700">Ủy quyền</a>
                ${r.isAds ? '' : `<button type="button" data-sync-products="${r.id}" class="px-2.5 py-1.5 rounded-lg border border-brand-200 bg-brand-50 hover:bg-brand-100 text-brand-700 font-semibold">Kéo SP</button>`}
                <button type="button" data-sync-shop="${r.id}" class="px-2.5 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white font-semibold">Cập nhật</button>
              </div>
            </div>
          `).join('')}

        </div>
      </div>
    `);

    const inpFrom = document.getElementById('api-sync-from');
    const inpTo = document.getElementById('api-sync-to');
    const presets = document.getElementById('api-range-presets');
    if (presets && inpFrom && inpTo) {
      presets.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-preset]');
        if (!b) return;
        const p = b.dataset.preset;
        const now = new Date();
        if (p === 'thisMonth') {
          inpFrom.value = fmtYmd(new Date(now.getFullYear(), now.getMonth(), 1));
          inpTo.value = fmtYmd(now);
        } else if (p === 'lastMonth') {
          const firstLast = new Date(now.getFullYear(), now.getMonth() - 1, 1);
          const lastLast = new Date(now.getFullYear(), now.getMonth(), 0);
          inpFrom.value = fmtYmd(firstLast);
          inpTo.value = fmtYmd(lastLast);
        } else {
          const n = Math.max(1, Number(p) || 7);
          inpFrom.value = fmtYmd(new Date(now.getTime() - (n - 1) * 86400000));
          inpTo.value = fmtYmd(now);
        }
      });
    }

    document.querySelectorAll('button[data-sync-shop]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const sid = btn.dataset.syncShop;
        const startDate = inpFrom?.value || defFrom;
        const endDate = inpTo?.value || defTo;
        if (startDate > endDate) {
          Store.showToast('Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.', 'error');
          return;
        }
        const diffDays = Math.round((new Date(endDate) - new Date(startDate)) / 86400000) + 1;
        if (diffDays > 95) {
          Store.showToast('Mỗi lần đồng bộ tối đa 95 ngày (khoảng 3 tháng). Hãy chia làm 2 lần nếu dài hơn.', 'error');
          return;
        }
        btn.disabled = true;
        btn.textContent = 'Đang kéo...';
        try {
          const res = await fetch(`/api/v1/sync/${sid}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ days: diffDays, startDate, endDate })
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Đồng bộ thất bại');
          const fmtShort = (ymd) => ymd.split('-').reverse().slice(0, 2).join('/');
          if (sid === 'tiktok_ads') {
            const spendFmt = Store.fmtVND ? Store.fmtVND(data.totalSpend || 0) : `${Math.round(data.totalSpend || 0).toLocaleString('vi-VN')}đ`;
            Store.showToast(`Đồng bộ xong TikTok Ads & GMV Max (${fmtShort(startDate)} → ${fmtShort(endDate)}): ${data.syncedDays || 0} ngày · Chi phí ${spendFmt}!`);
          } else {
            const shopLabel = (Store.SHOPS[sid] && Store.SHOPS[sid].name) || sid;
            Store.showToast(`Đồng bộ xong ${shopLabel} (${fmtShort(startDate)} → ${fmtShort(endDate)}): ${data.ordersCount || 0} đơn!`);
          }
          if (Store.initCloudSync) await Store.initCloudSync(() => renderCurrentPage());
          closeModal();
        } catch (err) {
          Store.showToast(err.message, 'error');
          btn.disabled = false;
          btn.textContent = 'Cập nhật';
        }
      });
    });

    document.querySelectorAll('button[data-sync-products]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const sid = btn.dataset.syncProducts;
        btn.disabled = true;
        btn.textContent = 'Đang kéo...';
        try {
          const res = await fetch(`/api/v1/sync/${sid}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ days: 1, includeProducts: true })
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Kéo sản phẩm thất bại');
          Store.showToast(`Đã cập nhật ${data.productsCount || 0} sản phẩm từ ${Store.SHOPS[sid].name} (giữ nguyên liên kết SP chính)!`);
          if (Store.initCloudSync) await Store.initCloudSync(() => renderCurrentPage());
          closeModal();
        } catch (err) {
          Store.showToast(err.message, 'error');
          btn.disabled = false;
          btn.textContent = 'Kéo SP';
        }
      });
    });
  }

  async function loadAuthSession() {
    try {
      const res = await fetch('/api/v1/auth/me');
      if (res.status === 401) {
        window.location.href = '/login';
        return false;
      }
      if (res.ok) {
        const data = await res.json();
        if (data && data.authenticated && data.user) {
          window.OmniAuth = {
            username: data.user.username,
            role: data.user.role,
            name: data.user.name || data.user.username,
            isAdmin: data.user.role === 'admin'
          };
          if (!window.OmniAuth.isAdmin) {
            document.body.classList.add('role-viewer');
          } else {
            document.body.classList.remove('role-viewer');
          }
          const nameEl = document.getElementById('sidebar-user-name');
          const roleEl = document.getElementById('sidebar-user-role');
          if (nameEl) nameEl.textContent = window.OmniAuth.name;
          if (roleEl) roleEl.textContent = window.OmniAuth.isAdmin ? 'Toàn quyền' : 'Chỉ xem báo cáo';
        }
      }
    } catch (_e) {}
    return true;
  }

  async function init() {
    const authed = await loadAuthSession();
    if (!authed) return;
    const logoutBtn = document.getElementById('btn-logout');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', async () => {
        try { await fetch('/api/v1/auth/logout', { method: 'POST' }); } catch (_e) {}
        window.location.href = '/login';
      });
    }
    const sidebarNav = document.getElementById('sidebar-nav');
    if (sidebarNav) {
      sidebarNav.addEventListener('click', (e) => {
        const subBtn = e.target.closest('button[data-sub]');
        if (subBtn) {
          openGroups.add(subBtn.dataset.page);
          navigateTo(subBtn.dataset.page, subBtn.dataset.sub);
          return;
        }
        const parentBtn = e.target.closest('button[data-parent]');
        if (parentBtn) {
          const pid = parentBtn.dataset.parent;
          const item = findMenuItem(pid);
          if (item && item.children && item.children.length > 0) {
            if (openGroups.has(pid) && Store.state.activePage === pid) {
              openGroups.delete(pid);
              renderSidebar();
            } else {
              openGroups.add(pid);
              if (Store.state.activePage !== pid) {
                navigateTo(pid, getActiveSubKey(item));
              } else {
                renderSidebar();
              }
            }
          } else {
            navigateTo(pid);
          }
        }
      });
    }

    document.getElementById('btn-open-sidebar').addEventListener('click', toggleSidebar);
    try { if (localStorage.getItem(SIDEBAR_KEY) === '1' && isDesktop()) document.getElementById('left-sidebar').classList.add('sidebar-desktop-collapsed'); } catch (_e) {}
    syncSidebarToggleIcon();
    window.addEventListener('resize', syncSidebarToggleIcon);
    const apiBtn = document.getElementById('btn-open-api-modal');
    if (apiBtn) apiBtn.addEventListener('click', openApiModal);
    document.getElementById('btn-close-sidebar').addEventListener('click', closeMobileSidebar);
    document.getElementById('sidebar-backdrop').addEventListener('click', closeMobileSidebar);

    document.getElementById('modal-root').addEventListener('click', (e) => {
      if (e.target.id === 'modal-root') closeModal();
    });

    syncTimeUI();
    renderCurrentPage();
    if (new URLSearchParams(window.location.search).get('tiktok_ads_connected') === '1') {
      Store.showToast('Kết nối TikTok Ads & GMV Max thành công! Mở Kết Nối → Cập nhật để kéo dữ liệu chi phí Ads.');
      try { window.history.replaceState({}, '', window.location.pathname); } catch (_e) {}
    }
    if (Store.initCloudSync) Store.initCloudSync(() => renderCurrentPage());
    if (Store.startLivePolling) Store.startLivePolling(() => renderCurrentPage(), 60000);
  }

  window.addEventListener('DOMContentLoaded', init);

  return { renderCurrentPage, navigateTo, updateSidebarCounts, syncTimeUI, openModal, closeModal, renderShopSelectHtml };
})();
