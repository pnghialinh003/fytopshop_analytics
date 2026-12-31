/**
 * PAGE: BÁO CÁO — giao diện chính (chọn mẫu nhanh, lọc thời gian & tùy chỉnh chỉ số khi cần).
 */
import { Store } from '../../store/index.js';
import { toYmd, formatKpiVal, esc, fmtDateVN, formatCell, pad } from './format.js';
import { loadSavedTemplates, saveTemplates } from './savedTemplates.js';
import { computeReport } from './computeReport.js';
import { ORDER_COLUMNS, AGG_METRICS, GROUP_OPTIONS, BUILTIN_PRESETS, STATUS_FILTERS, SHOP_LIST } from './options.js';
import { renderChart } from './chart.js';
import { exportExcel } from './exportExcel.js';

function defaultDateRange() {
  const orders = Store.state.data.orders || [];
  const today = new Date();
  const defEnd = toYmd(today);
  const defStart = toYmd(new Date(today.getTime() - 29 * 86400000));
  if (!orders.length) return { startDate: defStart, endDate: defEnd };
  const dates = orders.map(o => String(o.time || '').slice(0, 10)).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  if (!dates.length) return { startDate: defStart, endDate: defEnd };
  const maxD = dates[dates.length - 1];
  const minFromMax = new Date(`${maxD}T00:00:00`);
  minFromMax.setDate(minFromMax.getDate() - 29);
  const startCand = toYmd(minFromMax);
  return { startDate: startCand < dates[0] ? dates[0] : startCand, endDate: maxD };
}

let cfg = null;

function ensureCfg() {
  if (cfg) return cfg;
  const { startDate, endDate } = defaultDateRange();
  cfg = {
    activePreset: 'gmv_daily',
    dateQuick: '30',
    startDate,
    endDate,
    shops: ['shopee_api', 'shopee_manual', 'tiktok_api'],
    groupBy: 'day',
    statusFilter: 'all',
    productFilter: 'all',
    metrics: ['valid_orders', 'gmv', 'aov', 'units', 'platform_fee', 'net_revenue'],
    orderCols: ['time', 'shop_name', 'product_summary', 'qty', 'status', 'gmv', 'platform_fee', 'net_revenue'],
    showMetricPicker: false,
    chartType: 'bar',
    sortKey: 'key',
    sortDir: 'desc',
    search: '',
    page: 1,
    pageSize: 50
  };
  return cfg;
}

export function render(root) {
  const c = ensureCfg();
  const savedTemplates = loadSavedTemplates();
  const report = computeReport(c);
  const isOrder = report.mode === 'order';

  const q = (c.search || '').trim().toLowerCase();
  let displayRows = q ? report.rows.filter(r => JSON.stringify(r).toLowerCase().includes(q)) : [...report.rows];
  displayRows.sort((a, b) => {
    const va = a[c.sortKey], vb = b[c.sortKey];
    const cmp = (typeof va === 'number' && typeof vb === 'number') ? va - vb : String(va ?? '').localeCompare(String(vb ?? ''), 'vi');
    return c.sortDir === 'asc' ? cmp : -cmp;
  });

  const totalPages = Math.max(1, Math.ceil(displayRows.length / c.pageSize));
  if (c.page > totalPages) c.page = totalPages;
  const pagedRows = displayRows.slice((c.page - 1) * c.pageSize, c.page * c.pageSize);

  const activeCols = isOrder
    ? ORDER_COLUMNS.filter(col => c.orderCols.includes(col.id))
    : AGG_METRICS.filter(m => c.metrics.includes(m.id));
  const firstColLabel = isOrder ? 'Mã đơn hàng' : (GROUP_OPTIONS.find(g => g.id === c.groupBy)?.label || 'Nhóm');

  const metricGroups = {};
  for (const m of AGG_METRICS) {
    if (!metricGroups[m.group]) metricGroups[m.group] = [];
    metricGroups[m.group].push(m);
  }

  const kpiCards = isOrder
    ? [
        { label: 'Số đơn', val: report.totals.count.toLocaleString('vi-VN'), cls: 'text-slate-900' },
        { label: 'Tổng GMV', val: Store.fmtVND(report.totals.gmv), cls: 'text-brand-600' },
        { label: 'Phí sàn', val: Store.fmtVND(report.totals.platform_fee), cls: 'text-amber-600' },
        { label: 'Doanh thu ròng', val: Store.fmtVND(report.totals.net_revenue), cls: 'text-emerald-600' }
      ]
    : activeCols.slice(0, 4).map(m => ({
        label: m.label,
        val: formatKpiVal(report.totals[m.id], m.fmt),
        cls: m.id.includes('cancel') || m.id.includes('return') || m.id === 'lost_gmv' ? 'text-rose-600'
          : m.id === 'net_revenue' || m.id === 'completed_orders' ? 'text-emerald-600'
          : m.id === 'gmv' ? 'text-brand-600' : 'text-slate-900'
      }));

  root.innerHTML = `
      <!-- Header gọn 1 dòng -->
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h1 class="text-lg sm:text-xl font-bold text-slate-900">Báo cáo</h1>
        <div class="flex items-center gap-2">
          <button type="button" id="rep-save-tpl" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition">
            <i data-lucide="bookmark-plus" class="w-3.5 h-3.5 text-brand-600"></i> Lưu mẫu
          </button>
          <button type="button" id="rep-export-xlsx" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition">
            <i data-lucide="download" class="w-3.5 h-3.5"></i> Xuất Excel
          </button>
        </div>
      </div>

      <!-- Thanh chọn mẫu & bộ lọc gọn gàng trong 1 khung duy nhất -->
      <div class="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 space-y-3 shadow-sm">
        <!-- Dòng 1: Mẫu nhanh + mẫu đã lưu -->
        <div class="flex flex-wrap items-center gap-1.5" id="rep-presets">
          ${BUILTIN_PRESETS.map(p => `
            <button type="button" data-preset-id="${p.id}" class="px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${c.activePreset === p.id ? 'bg-brand-600 text-white border-brand-600' : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'}">${esc(p.name)}</button>
          `).join('')}
          ${savedTemplates.map((t, idx) => `
            <span class="inline-flex items-center rounded-lg border text-xs overflow-hidden ${c.activePreset === `saved_${idx}` ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-slate-200 bg-white text-slate-700'}">
              <button type="button" data-load-saved="${idx}" class="px-2.5 py-1 font-medium hover:bg-slate-50">${esc(t.name)}</button>
              <button type="button" data-del-saved="${idx}" class="px-1.5 py-1 text-slate-400 hover:text-rose-600" title="Xóa">×</button>
            </span>
          `).join('')}
        </div>

        <!-- Dòng 2: Thời gian · Gom theo · Trạng thái · Gian hàng · Nút chọn chỉ số -->
        <div class="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
          <select id="rep-date-quick" class="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 font-semibold text-slate-700">
            <option value="today" ${c.dateQuick === 'today' ? 'selected' : ''}>Hôm nay</option>
            <option value="yesterday" ${c.dateQuick === 'yesterday' ? 'selected' : ''}>Hôm qua</option>
            <option value="7" ${c.dateQuick === '7' ? 'selected' : ''}>7 ngày</option>
            <option value="30" ${c.dateQuick === '30' ? 'selected' : ''}>30 ngày</option>
            <option value="thisMonth" ${c.dateQuick === 'thisMonth' ? 'selected' : ''}>Tháng này</option>
            <option value="lastMonth" ${c.dateQuick === 'lastMonth' ? 'selected' : ''}>Tháng trước</option>
            <option value="all" ${c.dateQuick === 'all' ? 'selected' : ''}>Tất cả</option>
            <option value="custom" ${c.dateQuick === 'custom' ? 'selected' : ''}>Tùy chọn</option>
          </select>
          <div class="flex items-center gap-1">
            <input type="date" id="rep-start-date" value="${esc(c.startDate)}" class="px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs" />
            <span class="text-slate-400">→</span>
            <input type="date" id="rep-end-date" value="${esc(c.endDate)}" class="px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs" />
          </div>

          <select id="rep-groupby" class="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold text-slate-700">
            ${GROUP_OPTIONS.map(g => `<option value="${g.id}" ${c.groupBy === g.id ? 'selected' : ''}>${g.label}</option>`).join('')}
          </select>

          <select id="rep-status-filter" class="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-medium text-slate-700">
            ${STATUS_FILTERS.map(s => `<option value="${s.id}" ${c.statusFilter === s.id ? 'selected' : ''}>${s.label}</option>`).join('')}
          </select>

          <select id="rep-product-filter" class="px-2.5 py-1.5 rounded-lg border ${c.productFilter && c.productFilter !== 'all' ? 'border-brand-400 bg-brand-50 text-brand-700 font-semibold' : 'border-slate-200 bg-white font-medium text-slate-700'} max-w-[210px]">
            <option value="all" ${!c.productFilter || c.productFilter === 'all' ? 'selected' : ''}>Tất cả sản phẩm</option>
            ${(Store.state.data.masterProducts || []).map(m => `<option value="${esc(m.id)}" ${String(c.productFilter) === String(m.id) ? 'selected' : ''}>${esc(m.code ? `[${m.code}] ${m.name}` : m.name)}</option>`).join('')}
          </select>

          <div class="flex items-center gap-1">
            ${SHOP_LIST.map(s => {
            const on = c.shops.includes(s.id);
            return `<button type="button" data-toggle-shop="${s.id}" class="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-semibold transition ${on ? 'border-brand-300 bg-brand-50 text-brand-700' : 'border-slate-200 bg-white text-slate-400'}"><span class="w-1.5 h-1.5 rounded-full ${s.dot}"></span>${s.name.replace('Shopee ', 'SP ')}</button>`;
          }).join('')}
          </div>

          <button type="button" id="rep-toggle-metrics" class="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border ${c.showMetricPicker ? 'border-brand-400 bg-brand-50 text-brand-700' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'} font-semibold transition">
            <i data-lucide="sliders-horizontal" class="w-3.5 h-3.5"></i>
            <span>Chỉ số (${activeCols.length})</span>
          </button>
        </div>

        <!-- Khung chọn chỉ số (mặc định ẩn gọn, bấm "Chỉ số" mới xổ ra) -->
        ${c.showMetricPicker ? `
          <div class="pt-3 border-t border-slate-100 space-y-2">
            ${isOrder ? `
              <div class="flex flex-wrap gap-1.5">
                ${ORDER_COLUMNS.map(col => {
                const checked = c.orderCols.includes(col.id);
                return `<label class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs cursor-pointer ${checked ? 'border-brand-400 bg-brand-50 text-brand-700 font-semibold' : 'border-slate-200 bg-white text-slate-600'}"><input type="checkbox" data-rep-order-col="${col.id}" ${checked ? 'checked' : ''} class="rounded text-brand-600 w-3.5 h-3.5" />${col.label}</label>`;
              }).join('')}
              </div>
            ` : `
              <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                ${Object.entries(metricGroups).map(([gName, list]) => `
                  <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 space-y-1.5">
                    <div class="text-[10px] font-bold uppercase tracking-wider text-slate-400">${gName}</div>
                    <div class="flex flex-wrap gap-1">
                      ${list.map(m => {
                      const checked = c.metrics.includes(m.id);
                      return `<label class="inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] cursor-pointer ${checked ? 'border-brand-400 bg-white text-brand-700 font-semibold' : 'border-slate-200 bg-white/60 text-slate-600'}"><input type="checkbox" data-rep-metric="${m.id}" ${checked ? 'checked' : ''} class="rounded text-brand-600 w-3 h-3" />${m.label}</label>`;
                    }).join('')}
                    </div>
                  </div>
                `).join('')}
              </div>
            `}
          </div>
        ` : ''}
      </div>

      <!-- KPI tóm tắt 4 ô gọn -->
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
        ${kpiCards.map(k => `
          <div class="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-sm">
            <div class="text-[11px] font-medium text-slate-500 truncate">${esc(k.label)}</div>
            <div class="text-lg font-bold mt-1 ${k.cls} tabular-nums">${esc(k.val)}</div>
          </div>
        `).join('')}
      </div>

      <!-- Biểu đồ -->
      ${(!isOrder && report.rows.length > 0 && activeCols.length > 0) ? `
        <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div class="flex items-center justify-between gap-2 mb-2.5">
            <span class="text-xs font-bold text-slate-700">${activeCols.slice(0, 2).map(m => m.label).join(' & ')} (${fmtDateVN(c.startDate)} – ${fmtDateVN(c.endDate)})</span>
            <div class="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
              <button type="button" data-chart-type="bar" class="px-2 py-0.5 rounded-md font-semibold ${c.chartType === 'bar' ? 'bg-white text-brand-600 shadow-sm' : 'text-slate-500'}">Cột</button>
              <button type="button" data-chart-type="line" class="px-2 py-0.5 rounded-md font-semibold ${c.chartType === 'line' ? 'bg-white text-brand-600 shadow-sm' : 'text-slate-500'}">Đường</button>
            </div>
          </div>
          <div class="h-64 w-full"><canvas id="custom-report-chart"></canvas></div>
        </div>
      ` : ''}

      <!-- Bảng kết quả -->
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <span class="text-xs font-bold text-slate-800">${displayRows.length.toLocaleString('vi-VN')} dòng kết quả</span>
          <input type="text" id="rep-search" value="${esc(c.search)}" placeholder="Tìm nhanh..." class="w-48 sm:w-56 px-3 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500" />
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-xs text-left border-collapse">
            <thead class="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th data-sort-col="key" class="px-4 py-2.5 font-bold cursor-pointer hover:text-brand-600 whitespace-nowrap select-none">${esc(firstColLabel)} ${c.sortKey === 'key' ? (c.sortDir === 'asc' ? '▲' : '▼') : ''}</th>
                ${activeCols.map(col => `<th data-sort-col="${col.id}" class="px-3.5 py-2.5 font-bold cursor-pointer hover:text-brand-600 whitespace-nowrap select-none ${['vnd', 'int', 'pct', 'dec'].includes(col.fmt) ? 'text-right' : 'text-left'}">${esc(col.label)} ${c.sortKey === col.id ? (c.sortDir === 'asc' ? '▲' : '▼') : ''}</th>`).join('')}
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              ${pagedRows.length === 0 ? `<tr><td colspan="${activeCols.length + 1}" class="px-4 py-8 text-center text-slate-400">Không có dữ liệu trong khoảng ${fmtDateVN(c.startDate)} – ${fmtDateVN(c.endDate)}.</td></tr>` : pagedRows.map(r => `
                <tr class="hover:bg-slate-50/80">
                  <td class="px-4 py-2 font-semibold text-slate-800 whitespace-nowrap max-w-xs truncate" title="${esc(r.label)}">${c.groupBy === 'master_product' && r.master_id ? `<button type="button" data-drill-master="${esc(r.master_id)}" class="text-left text-brand-700 hover:underline font-semibold inline-flex items-center gap-1" title="Xem chi tiết theo ngày của sản phẩm này">${esc(r.label)}</button>` : esc(r.label)}</td>
                  ${activeCols.map(col => `<td class="px-3.5 py-2 ${['vnd', 'int', 'pct', 'dec'].includes(col.fmt) ? 'text-right tabular-nums' : 'text-left'} ${col.id === 'product_summary' ? 'max-w-xs truncate' : 'whitespace-nowrap'}" title="${col.fmt === 'text' ? esc(r[col.id]) : ''}">${formatCell(r[col.id], col.fmt)}</td>`).join('')}
                </tr>
              `).join('')}
            </tbody>
            ${(!isOrder && report.rows.length > 0) ? `
              <tfoot class="bg-slate-100/90 border-t border-slate-300 font-bold text-slate-900">
                <tr>
                  <td class="px-4 py-2.5 whitespace-nowrap">TỔNG CỘNG</td>
                  ${activeCols.map(col => `<td class="px-3.5 py-2.5 text-right tabular-nums whitespace-nowrap">${formatCell(report.totals[col.id], col.fmt)}</td>`).join('')}
                </tr>
              </tfoot>
            ` : ''}
          </table>
        </div>
        ${totalPages > 1 ? `
          <div class="px-4 py-2.5 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600 bg-slate-50/50">
            <span>Trang ${c.page} / ${totalPages}</span>
            <div class="flex gap-1.5">
              <button type="button" id="rep-prev-page" ${c.page <= 1 ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40">Trước</button>
              <button type="button" id="rep-next-page" ${c.page >= totalPages ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40">Sau</button>
            </div>
          </div>
        ` : ''}
      </div>
    `;

  renderChart(report, c);

  // Events
  root.querySelectorAll('#rep-presets button[data-preset-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const p = BUILTIN_PRESETS.find(x => x.id === btn.dataset.presetId);
      if (!p) return;
      c.activePreset = p.id; c.groupBy = p.groupBy; c.statusFilter = p.statusFilter || 'all';
      if (p.autoSelectFirstProduct) {
        const masters = Store.state.data.masterProducts || [];
        if ((!c.productFilter || c.productFilter === 'all') && masters.length > 0) {
          c.productFilter = String(masters[0].id);
        }
      } else if (p.productFilter !== undefined) {
        c.productFilter = p.productFilter;
      }
      if (p.metrics) c.metrics = [...p.metrics];
      if (p.orderCols) c.orderCols = [...p.orderCols];
      c.sortKey = p.groupBy === 'order' ? 'time' : (['day', 'week', 'month'].includes(p.groupBy) ? 'key' : (c.metrics[0] || 'gmv'));
      c.sortDir = 'desc'; c.page = 1;
      window.OmniApp.renderCurrentPage();
    });
  });

  root.querySelectorAll('button[data-load-saved]').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.loadSaved);
      const tpl = savedTemplates[idx];
      if (!tpl) return;
      c.activePreset = `saved_${idx}`; c.groupBy = tpl.groupBy || 'day'; c.statusFilter = tpl.statusFilter || 'all'; c.productFilter = tpl.productFilter || 'all';
      if (Array.isArray(tpl.shops) && tpl.shops.length) c.shops = [...tpl.shops];
      if (Array.isArray(tpl.metrics) && tpl.metrics.length) c.metrics = [...tpl.metrics];
      if (Array.isArray(tpl.orderCols) && tpl.orderCols.length) c.orderCols = [...tpl.orderCols];
      c.page = 1; window.OmniApp.renderCurrentPage();
    });
  });

  root.querySelectorAll('button[data-del-saved]').forEach(btn => {
    btn.addEventListener('click', () => {
      const list = loadSavedTemplates();
      list.splice(Number(btn.dataset.delSaved), 1);
      saveTemplates(list);
      window.OmniApp.renderCurrentPage();
    });
  });

  root.querySelector('#rep-date-quick')?.addEventListener('change', (e) => {
    const dp = e.target.value;
    c.dateQuick = dp;
    const now = new Date();
    const shift = (delta) => { const d = new Date(now); d.setDate(d.getDate() + delta); return toYmd(d); };
    if (dp === 'today') { c.startDate = toYmd(now); c.endDate = toYmd(now); }
    else if (dp === 'yesterday') { c.startDate = shift(-1); c.endDate = shift(-1); }
    else if (dp === '7') { c.startDate = shift(-6); c.endDate = toYmd(now); }
    else if (dp === '30') { c.startDate = shift(-29); c.endDate = toYmd(now); }
    else if (dp === 'thisMonth') { c.startDate = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`; c.endDate = toYmd(now); }
    else if (dp === 'lastMonth') {
      const y = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
      const m = now.getMonth() === 0 ? 12 : now.getMonth();
      c.startDate = `${y}-${pad(m)}-01`; c.endDate = `${y}-${pad(m)}-${pad(new Date(y, m, 0).getDate())}`;
    } else if (dp === 'all') {
      const dates = (Store.state.data.orders || []).map(o => String(o.time || '').slice(0, 10)).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
      c.startDate = dates[0] || shift(-89); c.endDate = dates[dates.length - 1] || toYmd(now);
    }
    c.page = 1; window.OmniApp.renderCurrentPage();
  });

  root.querySelector('#rep-start-date')?.addEventListener('change', (e) => { c.startDate = e.target.value; c.dateQuick = 'custom'; c.page = 1; window.OmniApp.renderCurrentPage(); });
  root.querySelector('#rep-end-date')?.addEventListener('change', (e) => { c.endDate = e.target.value; c.dateQuick = 'custom'; c.page = 1; window.OmniApp.renderCurrentPage(); });
  root.querySelector('#rep-groupby')?.addEventListener('change', (e) => {
    c.groupBy = e.target.value; c.activePreset = '';
    c.sortKey = c.groupBy === 'order' ? 'time' : (['day', 'week', 'month'].includes(c.groupBy) ? 'key' : (c.metrics[0] || 'gmv'));
    c.sortDir = 'desc'; c.page = 1; window.OmniApp.renderCurrentPage();
  });
  root.querySelector('#rep-status-filter')?.addEventListener('change', (e) => { c.statusFilter = e.target.value; c.activePreset = ''; c.page = 1; window.OmniApp.renderCurrentPage(); });
  root.querySelector('#rep-product-filter')?.addEventListener('change', (e) => {
    c.productFilter = e.target.value || 'all';
    if (c.productFilter !== 'all' && c.groupBy === 'master_product') {
      c.groupBy = 'day';
      c.sortKey = 'key';
      c.sortDir = 'desc';
    }
    c.activePreset = '';
    c.page = 1;
    window.OmniApp.renderCurrentPage();
  });
  root.querySelectorAll('button[data-drill-master]').forEach(btn => {
    btn.addEventListener('click', () => {
      c.productFilter = btn.dataset.drillMaster;
      c.groupBy = 'day';
      c.activePreset = 'per_product_daily';
      c.sortKey = 'key';
      c.sortDir = 'desc';
      c.page = 1;
      window.OmniApp.renderCurrentPage();
    });
  });

  root.querySelectorAll('button[data-toggle-shop]').forEach(btn => {
    btn.addEventListener('click', () => {
      const sid = btn.dataset.toggleShop;
      if (c.shops.includes(sid)) {
        if (c.shops.length <= 1) return;
        c.shops = c.shops.filter(x => x !== sid);
      } else {
        c.shops = [...c.shops, sid];
      }
      c.page = 1; window.OmniApp.renderCurrentPage();
    });
  });

  root.querySelector('#rep-toggle-metrics')?.addEventListener('click', () => {
    c.showMetricPicker = !c.showMetricPicker;
    window.OmniApp.renderCurrentPage();
  });

  root.querySelectorAll('input[data-rep-metric]').forEach(cb => {
    cb.addEventListener('change', () => {
      const id = cb.dataset.repMetric;
      if (cb.checked) { if (!c.metrics.includes(id)) c.metrics.push(id); }
      else { if (c.metrics.length <= 1) { cb.checked = true; return; } c.metrics = c.metrics.filter(x => x !== id); }
      c.activePreset = ''; window.OmniApp.renderCurrentPage();
    });
  });

  root.querySelectorAll('input[data-rep-order-col]').forEach(cb => {
    cb.addEventListener('change', () => {
      const id = cb.dataset.repOrderCol;
      if (cb.checked) { if (!c.orderCols.includes(id)) c.orderCols.push(id); }
      else { if (c.orderCols.length <= 1) { cb.checked = true; return; } c.orderCols = c.orderCols.filter(x => x !== id); }
      c.activePreset = ''; window.OmniApp.renderCurrentPage();
    });
  });

  root.querySelectorAll('button[data-chart-type]').forEach(btn => {
    btn.addEventListener('click', () => { c.chartType = btn.dataset.chartType; window.OmniApp.renderCurrentPage(); });
  });

  root.querySelectorAll('th[data-sort-col]').forEach(th => {
    th.addEventListener('click', () => {
      const col = th.dataset.sortCol;
      if (c.sortKey === col) c.sortDir = c.sortDir === 'asc' ? 'desc' : 'asc';
      else { c.sortKey = col; c.sortDir = 'desc'; }
      window.OmniApp.renderCurrentPage();
    });
  });

  let searchTimer = null;
  root.querySelector('#rep-search')?.addEventListener('input', (e) => {
    c.search = e.target.value; c.page = 1;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => window.OmniApp.renderCurrentPage(), 220);
  });

  root.querySelector('#rep-prev-page')?.addEventListener('click', () => { if (c.page > 1) { c.page -= 1; window.OmniApp.renderCurrentPage(); } });
  root.querySelector('#rep-next-page')?.addEventListener('click', () => { if (c.page < totalPages) { c.page += 1; window.OmniApp.renderCurrentPage(); } });
  root.querySelector('#rep-export-xlsx')?.addEventListener('click', () => exportExcel(report, c));
  root.querySelector('#rep-save-tpl')?.addEventListener('click', () => {
    const name = window.prompt('Đặt tên mẫu báo cáo:');
    if (!name || !name.trim()) return;
    const list = loadSavedTemplates();
    list.push({ name: name.trim(), groupBy: c.groupBy, statusFilter: c.statusFilter, productFilter: c.productFilter || 'all', shops: [...c.shops], metrics: [...c.metrics], orderCols: [...c.orderCols] });
    saveTemplates(list);
    c.activePreset = `saved_${list.length - 1}`;
    Store.showToast(`Đã lưu mẫu "${name.trim()}"`);
    window.OmniApp.renderCurrentPage();
  });
}
