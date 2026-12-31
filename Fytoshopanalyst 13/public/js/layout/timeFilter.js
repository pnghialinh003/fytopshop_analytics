/**
 * SHOPEE-STYLE FILTER BAR — Bộ lọc "Khung Thời Gian" (2 cột + Lịch tương tác) & "Loại Đơn Hàng"
 * Khớp giao diện Phân tích Bán hàng Shopee Seller Centre.
 */
import { Store } from '../store/index.js';

window.OmniShopeeFilter = (function () {
  let isTimeOpen = false;
  let isOrderTypeOpen = false;
  let activePanelMode = 'day'; // 'day' | 'week' | 'month' | 'year'
  let viewYear = 2026;
  let viewMonth = 11; // 1..12

  const ORDER_TYPES = [
    { key: 'placed', label: 'Đơn hàng đã đặt', desc: 'Tất cả đơn khách đã đặt (gồm cả đơn hủy và hoàn trả)' },
    { key: 'confirmed', label: 'Đơn đã xác nhận', desc: 'Các đơn hợp lệ đã xác nhận / đang giao / hoàn thành (loại trừ hủy & hoàn)' },
    { key: 'paid', label: 'Đơn Đã Thanh Toán', desc: 'Các đơn đã thanh toán / hoàn thành giao dịch' }
  ];

  function pad(n) { return String(n).padStart(2, '0'); }
  function toYmd(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
  function fmtDmy(ymd) { return ymd ? ymd.split('-').reverse().join('-') : ''; }
  function todayYmd() { return toYmd(new Date()); }
  function shiftDays(ymd, delta) {
    const d = new Date(`${ymd}T00:00:00`);
    d.setDate(d.getDate() + delta);
    return toYmd(d);
  }

  function getTriggerSummary() {
    const f = Store.state.filters;
    const win = Store.getActiveTimeWindow();
    if (f.timeMode === 'today') return { prefix: 'Hôm nay', detail: `${fmtDmy(win.start)}` };
    if (f.timeMode === 'yesterday') return { prefix: 'Hôm qua', detail: `${fmtDmy(win.start)}` };
    if (f.timeMode === 'last7') return { prefix: 'Trong 7 ngày qua', detail: `${fmtDmy(win.start)} – ${fmtDmy(win.end)}` };
    if (f.timeMode === 'last30') return { prefix: 'Trong 30 ngày qua', detail: `${fmtDmy(win.start)} – ${fmtDmy(win.end)}` };
    if (f.timeMode === 'day') return { prefix: 'Theo ngày', detail: `${fmtDmy(win.start)}` };
    if (f.timeMode === 'week') return { prefix: 'Theo tuần', detail: `${fmtDmy(win.start)} – ${fmtDmy(win.end)}` };
    if (f.timeMode === 'month') return { prefix: 'Theo tháng', detail: `Tháng ${Number(f.selectedMonth)}/${f.selectedYear}` };
    if (f.timeMode === 'year') return { prefix: 'Theo năm', detail: `Năm ${f.selectedYear}` };
    return { prefix: 'Khung thời gian', detail: `${fmtDmy(win.start)} – ${fmtDmy(win.end)}` };
  }

  function renderRightPanel() {
    const f = Store.state.filters;
    const win = Store.getActiveTimeWindow();

    if (activePanelMode === 'month') {
      const months = Array.from({ length: 12 }, (_, i) => i + 1);
      return `
        <div class="w-64 p-3">
          <div class="flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-100">
            <button type="button" data-cal-nav="prevYear" class="p-1 rounded hover:bg-slate-100 text-slate-500 text-xs">«</button>
            <span class="text-sm font-bold text-slate-900">${viewYear}</span>
            <button type="button" data-cal-nav="nextYear" class="p-1 rounded hover:bg-slate-100 text-slate-500 text-xs">»</button>
          </div>
          <div class="grid grid-cols-3 gap-1.5">
            ${months.map(m => {
              const sel = f.timeMode === 'month' && Number(f.selectedYear) === viewYear && Number(f.selectedMonth) === m;
              return `<button type="button" data-pick-month="${m}" class="py-2 rounded-lg text-xs font-medium transition ${sel ? 'bg-orange-500 text-white font-semibold' : 'hover:bg-orange-50 hover:text-orange-600 text-slate-700'}">Tháng ${m}</button>`;
            }).join('')}
          </div>
        </div>
      `;
    }

    if (activePanelMode === 'year') {
      const years = [2023, 2024, 2025, 2026, 2027, 2028];
      return `
        <div class="w-64 p-3">
          <div class="text-center pb-2.5 mb-2.5 border-b border-slate-100 text-sm font-bold text-slate-900">Chọn Năm</div>
          <div class="grid grid-cols-3 gap-2">
            ${years.map(y => {
              const sel = f.timeMode === 'year' && Number(f.selectedYear) === y;
              return `<button type="button" data-pick-year="${y}" class="py-2.5 rounded-lg text-xs font-medium transition ${sel ? 'bg-orange-500 text-white font-semibold' : 'hover:bg-orange-50 hover:text-orange-600 text-slate-700'}">${y}</button>`;
            }).join('')}
          </div>
        </div>
      `;
    }

    // Calendar grid for 'day' or 'week'
    const first = new Date(viewYear, viewMonth - 1, 1);
    const startDow = (first.getDay() + 6) % 7; // Mon=0 .. Sun=6
    const gridStart = new Date(viewYear, viewMonth - 1, 1 - startDow);
    const cells = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(gridStart);
      d.setDate(gridStart.getDate() + i);
      cells.push({
        ymd: toYmd(d),
        day: d.getDate(),
        inMonth: d.getMonth() === (viewMonth - 1)
      });
    }
    const td = todayYmd();

    return `
      <div class="w-64 p-3">
        <div class="flex items-center justify-between pb-2.5 mb-2 border-b border-slate-100">
          <div class="flex items-center gap-0.5">
            <button type="button" data-cal-nav="prevYear" class="px-1.5 py-0.5 rounded hover:bg-slate-100 text-slate-500 text-xs" title="Năm trước">«</button>
            <button type="button" data-cal-nav="prevMonth" class="px-1.5 py-0.5 rounded hover:bg-slate-100 text-slate-500 text-xs" title="Tháng trước">‹</button>
          </div>
          <div class="text-sm font-bold"><span class="text-orange-600">Tháng ${viewMonth}</span> <span class="text-slate-900">${viewYear}</span></div>
          <div class="flex items-center gap-0.5">
            <button type="button" data-cal-nav="nextMonth" class="px-1.5 py-0.5 rounded hover:bg-slate-100 text-slate-500 text-xs" title="Tháng sau">›</button>
            <button type="button" data-cal-nav="nextYear" class="px-1.5 py-0.5 rounded hover:bg-slate-100 text-slate-500 text-xs" title="Năm sau">»</button>
          </div>
        </div>
        <div class="grid grid-cols-7 text-center text-[11px] font-medium text-slate-500 mb-1.5">
          <span>T2</span><span>T3</span><span>T4</span><span>T5</span><span>T6</span><span>T7</span><span>CN</span>
        </div>
        <div class="grid grid-cols-7 gap-y-1 text-center text-xs">
          ${cells.map(c => {
            const isSelected = c.ymd >= win.start && c.ymd <= win.end && (f.timeMode === 'day' || f.timeMode === 'week' || f.timeMode === 'today' || f.timeMode === 'yesterday');
            const isToday = c.ymd === td;
            let cls = c.inMonth ? 'text-slate-800 hover:bg-orange-50 hover:text-orange-600' : 'text-slate-300 hover:bg-slate-50';
            if (isSelected) cls = 'bg-orange-500 text-white font-semibold';
            else if (isToday && c.inMonth) cls = 'text-orange-600 font-bold hover:bg-orange-50';
            return `<button type="button" data-pick-date="${c.ymd}" class="h-7 w-full rounded-md transition ${cls}">${c.day}</button>`;
          }).join('')}
        </div>
      </div>
    `;
  }

  function render() {
    const host = document.getElementById('global-time-filter');
    if (!host) return;
    const f = Store.state.filters;
    const summary = getTriggerSummary();
    const curOrderType = ORDER_TYPES.find(o => o.key === f.orderType) || ORDER_TYPES[1];
    const showOrderType = Store.state.activePage === 'orders';
    if (!showOrderType) isOrderTypeOpen = false;

    const quickPresets = [
      { key: 'today', label: 'Hôm nay' },
      { key: 'yesterday', label: 'Hôm qua' },
      { key: 'last7', label: 'Trong 7 ngày qua' },
      { key: 'last30', label: 'Trong 30 ngày qua' }
    ];
    const detailModes = [
      { key: 'day', label: 'Theo ngày' },
      { key: 'week', label: 'Theo tuần' },
      { key: 'month', label: 'Theo tháng' },
      { key: 'year', label: 'Theo năm' }
    ];

    host.innerHTML = `
      <!-- 1. Shopee Khung Thời Gian Picker -->
      <div class="relative" id="sp-time-wrap">
        <button type="button" id="sp-time-trigger" class="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border ${isTimeOpen ? 'border-orange-500 ring-2 ring-orange-100' : 'border-slate-200 hover:border-slate-300'} bg-white text-xs transition">
          <span class="text-slate-500">Khung Thời Gian</span>
          <span class="font-semibold text-slate-900">${summary.prefix}</span>
          <span class="text-slate-600 hidden sm:inline">${summary.detail}</span>
          <i data-lucide="calendar" class="w-3.5 h-3.5 text-slate-500 ml-0.5"></i>
        </button>

        ${isTimeOpen ? `
          <div id="sp-time-popover" class="absolute right-0 mt-1.5 z-50 bg-white rounded-xl border border-slate-200 shadow-xl flex flex-col sm:flex-row overflow-hidden">
            <div class="w-44 py-2 border-b sm:border-b-0 sm:border-r border-slate-100 bg-white flex flex-col text-xs">
              ${quickPresets.map(p => {
                const act = f.timeMode === p.key;
                return `<button type="button" data-quick-mode="${p.key}" class="text-left px-4 py-2 transition ${act ? 'text-orange-600 font-semibold bg-orange-50/50' : 'text-slate-700 hover:bg-slate-50'}">${p.label}</button>`;
              }).join('')}
              <div class="my-1.5 border-t border-slate-100 mx-3"></div>
              ${detailModes.map(m => {
                const act = activePanelMode === m.key || f.timeMode === m.key;
                return `
                  <button type="button" data-detail-mode="${m.key}" class="flex items-center justify-between px-4 py-2 transition ${act ? 'text-orange-600 font-semibold bg-slate-100/80' : 'text-slate-700 hover:bg-slate-50'}">
                    <span>${m.label}</span>
                    <span class="text-slate-400">›</span>
                  </button>
                `;
              }).join('')}
            </div>
            <div class="bg-white">${renderRightPanel()}</div>
          </div>
        ` : ''}
      </div>

      <!-- 2. Shopee Loại Đơn Hàng Dropdown (Chỉ hiển thị ở trang Đơn hàng) -->
      ${showOrderType ? `<div class="relative" id="sp-ordertype-wrap">
        <button type="button" id="sp-ordertype-trigger" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border ${isOrderTypeOpen ? 'border-orange-500 ring-2 ring-orange-100' : 'border-slate-200 hover:border-slate-300'} bg-white text-xs transition" title="${curOrderType.desc}">
          <span class="text-slate-500">Loại Đơn Hàng</span>
          <i data-lucide="help-circle" class="w-3.5 h-3.5 text-slate-400"></i>
          <span class="font-semibold text-slate-900 ml-0.5">${curOrderType.label}</span>
          <i data-lucide="chevron-down" class="w-3.5 h-3.5 text-slate-400"></i>
        </button>

        ${isOrderTypeOpen ? `
          <div id="sp-ordertype-menu" class="absolute right-0 mt-1.5 z-50 w-64 bg-white rounded-xl border border-slate-200 shadow-xl py-1.5 text-xs">
            ${ORDER_TYPES.map(o => {
              const act = f.orderType === o.key;
              return `
                <button type="button" data-pick-ordertype="${o.key}" class="w-full text-left px-3.5 py-2.5 transition ${act ? 'bg-orange-50/70 text-orange-600' : 'hover:bg-slate-50 text-slate-800'}">
                  <div class="font-semibold flex items-center justify-between">
                    <span>${o.label}</span>
                    ${act ? '<span class="text-orange-600">✓</span>' : ''}
                  </div>
                  <div class="text-[11px] text-slate-500 mt-0.5 leading-snug">${o.desc}</div>
                </button>
              `;
            }).join('')}
          </div>
        ` : ''}
      </div>` : ''}
    `;

    // Wire events
    document.getElementById('sp-time-trigger').addEventListener('click', (e) => {
      e.stopPropagation();
      isTimeOpen = !isTimeOpen;
      isOrderTypeOpen = false;
      if (isTimeOpen) {
        const refDate = f.selectedDate || `${f.selectedYear}-${f.selectedMonth}-01`;
        viewYear = Number(refDate.slice(0, 4)) || 2026;
        viewMonth = Number(refDate.slice(5, 7)) || 11;
        if (['day', 'week', 'month', 'year'].includes(f.timeMode)) activePanelMode = f.timeMode;
        else activePanelMode = 'day';
      }
      render();
    });

    const otTrigger = document.getElementById('sp-ordertype-trigger');
    if (otTrigger) otTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      isOrderTypeOpen = !isOrderTypeOpen;
      isTimeOpen = false;
      render();
    });

    if (isTimeOpen) {
      const pop = document.getElementById('sp-time-popover');
      pop.addEventListener('click', (e) => e.stopPropagation());

      pop.querySelectorAll('[data-quick-mode]').forEach(btn => {
        btn.addEventListener('click', () => {
          f.timeMode = btn.dataset.quickMode;
          isTimeOpen = false;
          applyFilterChange();
        });
      });

      pop.querySelectorAll('[data-detail-mode]').forEach(btn => {
        btn.addEventListener('click', () => {
          activePanelMode = btn.dataset.detailMode;
          render();
        });
      });

      pop.querySelectorAll('[data-cal-nav]').forEach(btn => {
        btn.addEventListener('click', () => {
          const act = btn.dataset.calNav;
          if (act === 'prevYear') viewYear--;
          if (act === 'nextYear') viewYear++;
          if (act === 'prevMonth') { viewMonth--; if (viewMonth < 1) { viewMonth = 12; viewYear--; } }
          if (act === 'nextMonth') { viewMonth++; if (viewMonth > 12) { viewMonth = 1; viewYear++; } }
          render();
        });
      });

      pop.querySelectorAll('[data-pick-date]').forEach(btn => {
        btn.addEventListener('click', () => {
          const ymd = btn.dataset.pickDate;
          f.selectedDate = ymd;
          f.selectedYear = ymd.slice(0, 4);
          f.selectedMonth = ymd.slice(5, 7);
          f.timeMode = activePanelMode === 'week' ? 'week' : 'day';
          isTimeOpen = false;
          applyFilterChange();
        });
      });

      pop.querySelectorAll('[data-pick-month]').forEach(btn => {
        btn.addEventListener('click', () => {
          f.selectedYear = String(viewYear);
          f.selectedMonth = pad(Number(btn.dataset.pickMonth));
          f.timeMode = 'month';
          isTimeOpen = false;
          applyFilterChange();
        });
      });

      pop.querySelectorAll('[data-pick-year]').forEach(btn => {
        btn.addEventListener('click', () => {
          f.selectedYear = btn.dataset.pickYear;
          f.timeMode = 'year';
          isTimeOpen = false;
          applyFilterChange();
        });
      });
    }

    if (isOrderTypeOpen) {
      const menu = document.getElementById('sp-ordertype-menu');
      menu.addEventListener('click', (e) => e.stopPropagation());
      menu.querySelectorAll('[data-pick-ordertype]').forEach(btn => {
        btn.addEventListener('click', () => {
          f.orderType = btn.dataset.pickOrdertype;
          isOrderTypeOpen = false;
          applyFilterChange();
        });
      });
    }

    if (typeof lucide !== 'undefined') lucide.createIcons();
  }

  function applyFilterChange() {
    Store.state.pagination.orders = 1;
    Store.state.pagination.dailyLog = 1;
    Store.state.pagination.productAnalytics = 1;
    render();
    window.OmniApp.renderCurrentPage();
  }

  // Close popovers when clicking outside
  document.addEventListener('click', () => {
    if (isTimeOpen || isOrderTypeOpen) {
      isTimeOpen = false;
      isOrderTypeOpen = false;
      render();
    }
  });

  function getOrderTypeLabel() {
    const cur = ORDER_TYPES.find(o => o.key === Store.state.filters.orderType) || ORDER_TYPES[1];
    return cur.label;
  }

  return { render, getOrderTypeLabel };
})();
