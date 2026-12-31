/**
 * Tab Chiến dịch & Chi phí.
 */
export const marketingLedger = {
  renderLedger(container, logs, breakEvenRoas = 2.5) {
    const Store = window.OmniStore;
    const { PAGE_SIZE } = window.OmniConfig;
    const chFilter = Store.state.filters.mktChannel || 'all';
    const q = (Store.state.filters.mktSearch || '').trim().toLowerCase();

    const filtered = logs
      .filter(l => (chFilter === 'all' || l.channel === chFilter) && (!q || String(l.campaign || '').toLowerCase().includes(q)))
      .sort((a, b) => (Number(b.spend) || 0) - (Number(a.spend) || 0) || String(b.date || '').localeCompare(String(a.date || '')));

    const withSpend = filtered.filter(l => (Number(l.spend) || 0) > 0);
    const profitableCount = withSpend.filter(l => ((Number(l.revenue) || 0) / Number(l.spend)) >= breakEvenRoas).length;
    const profitablePct = withSpend.length > 0 ? Math.round((profitableCount / withSpend.length) * 100) : 0;

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const page = Math.min(Store.state.pagination.marketing || 1, totalPages);
    Store.state.pagination.marketing = page;
    const slice = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    container.innerHTML = `
      <div class="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div class="p-4 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <input id="mkt-search" type="text" value="${Store.esc(Store.state.filters.mktSearch || '')}" placeholder="Tìm tên chiến dịch hoặc KOC..." class="text-xs border border-slate-200 rounded-lg px-3 py-1.5 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500 w-60" />
            <select id="mkt-ch-filter" class="text-xs border border-slate-200 rounded-lg px-3 py-1.5 bg-slate-50 font-medium text-slate-700">
              <option value="all" ${chFilter === 'all' ? 'selected' : ''}>Tất cả kênh</option>
              ${this.CHANNELS.map(c => `<option value="${c}" ${chFilter === c ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
          </div>
          <div class="flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <span><strong>${filtered.length}</strong> dòng chi phí</span>
            ${withSpend.length > 0 ? `<span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold">${profitableCount}/${withSpend.length} đạt hòa vốn (${profitablePct}%)</span>` : ''}
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs sm:text-sm border-collapse tabular-nums">
            <thead>
              <tr class="bg-slate-50 text-slate-500 text-[11px] uppercase border-b border-slate-200">
                <th class="py-3 px-4 font-semibold">Ngày</th>
                <th class="py-3 px-3 font-semibold">Gian hàng</th>
                <th class="py-3 px-3 font-semibold">Tên Chiến dịch / KOC</th>
                <th class="py-3 px-3 font-semibold text-right">Xem · Click · CTR</th>
                <th class="py-3 px-3 font-semibold text-right">Đơn · SL</th>
                <th class="py-3 px-3 font-semibold text-right">Chi phí</th>
                <th class="py-3 px-3 font-semibold text-right">Doanh số</th>
                <th class="py-3 px-3 font-semibold text-right">ROAS · ACOS</th>
                <th class="py-3 px-3 font-semibold text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody id="mkt-tbody" class="divide-y divide-slate-100">
              ${slice.length === 0 ? `<tr><td colspan="9" class="py-10 text-center text-slate-400">Chưa có dữ liệu quảng cáo trong kỳ này. Bấm <strong>+ Thêm chi phí</strong> hoặc đồng bộ ở mục <strong>Kết nối</strong>.</td></tr>` : slice.map(l => {
                const origIdx = (Store.state.data.marketingLogs || []).indexOf(l);
                const meta = Store.SHOPS[l.shop_id] || Store.SHOPS.shopee_manual;
                const roas = l.spend > 0 ? l.revenue / l.spend : 0;
                const acos = l.revenue > 0 ? (l.spend / l.revenue) * 100 : 0;
                const ctr = l.impressions > 0 ? (l.clicks / l.impressions) * 100 : 0;
                return `
                  <tr class="hover:bg-slate-50">
                    <td class="py-2.5 px-4 whitespace-nowrap text-xs text-slate-600">${l.date ? l.date.split('-').reverse().join('/') : '—'}</td>
                    <td class="py-2.5 px-3 whitespace-nowrap">
                      <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${meta.badgeBg} ${meta.badgeText}">${meta.name}</span>
                      <div class="text-[10px] text-violet-700 font-semibold mt-0.5">${Store.esc(l.channel)}</div>
                    </td>
                    <td class="py-2.5 px-3 font-medium text-slate-900 max-w-xs">
                      <div class="line-clamp-2">${Store.esc(l.campaign || '—')}</div>
                      ${l.bid_type ? `<div class="text-[10px] text-slate-400 mt-0.5">${Store.esc(l.bid_type)}</div>` : ''}
                    </td>
                    <td class="py-2.5 px-3 text-right whitespace-nowrap text-xs text-slate-600">
                      ${l.impressions > 0 ? `${l.impressions.toLocaleString('vi-VN')} · ${l.clicks} <div class="text-[10px] text-slate-400">CTR ${ctr.toFixed(2)}%</div>` : '—'}
                    </td>
                    <td class="py-2.5 px-3 text-right whitespace-nowrap text-xs font-semibold text-slate-700">
                      ${l.conversions > 0 ? `${l.conversions} đơn<div class="text-[10px] text-slate-400 font-normal">${l.sold_units || l.conversions} SP</div>` : '0'}
                    </td>
                    <td class="py-2.5 px-3 text-right whitespace-nowrap font-semibold text-rose-600">${Store.fmtFullVND(l.spend)}</td>
                    <td class="py-2.5 px-3 text-right whitespace-nowrap font-semibold text-emerald-700">${Store.fmtFullVND(l.revenue)}</td>
                    <td class="py-2.5 px-3 text-right whitespace-nowrap">
                      <div class="font-bold ${roas >= breakEvenRoas ? 'text-emerald-700' : roas > 0 ? 'text-rose-600' : 'text-slate-400'}">${roas.toFixed(2)}x</div>
                      <div class="text-[10px] text-slate-400">ACOS ${acos.toFixed(1)}%</div>
                    </td>
                    <td class="py-2.5 px-3 text-center whitespace-nowrap">
                      <button type="button" data-medit="${origIdx}" class="text-brand-600 hover:bg-brand-50 px-2 py-1 rounded text-xs font-semibold">Sửa</button>
                      <button type="button" data-mdel="${origIdx}" class="text-rose-600 hover:bg-rose-50 px-2 py-1 rounded text-xs font-semibold">Xóa</button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>

        <div class="px-4 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs">
          <span class="text-slate-500">Trang ${page} / ${totalPages}</span>
          <div class="flex gap-1.5">
            <button type="button" id="mk-prev" ${page <= 1 ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40">Trước</button>
            <button type="button" id="mk-next" ${page >= totalPages ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40">Sau</button>
          </div>
        </div>
      </div>
    `;

    Store.bindSearchDebounce(document.getElementById('mkt-search'), (val) => {
      Store.state.filters.mktSearch = val;
      Store.state.pagination.marketing = 1;
      this.renderLedger(container, logs, breakEvenRoas);
    });
    document.getElementById('mkt-ch-filter').addEventListener('change', (e) => {
      Store.state.filters.mktChannel = e.target.value;
      Store.state.pagination.marketing = 1;
      this.renderLedger(container, logs, breakEvenRoas);
    });
    document.getElementById('mk-prev').addEventListener('click', () => {
      if ((Store.state.pagination.marketing || 1) > 1) { Store.state.pagination.marketing--; this.renderLedger(container, logs, breakEvenRoas); }
    });
    document.getElementById('mk-next').addEventListener('click', () => {
      if ((Store.state.pagination.marketing || 1) < totalPages) { Store.state.pagination.marketing++; this.renderLedger(container, logs, breakEvenRoas); }
    });

    document.getElementById('mkt-tbody').addEventListener('click', async (e) => {
      const ed = e.target.closest('button[data-medit]');
      if (ed) return this.openModal(Number(ed.dataset.medit));
      const dl = e.target.closest('button[data-mdel]');
      if (dl) {
        const idx = Number(dl.dataset.mdel);
        const target = Store.state.data.marketingLogs[idx];
        if (!target) return;
        if (!window.confirm(`Xóa khoản chi phí "${target.campaign || ''}" ngày ${target.date}? Không thể hoàn tác.`)) return;
        if (!(await Store.deleteOnServer('marketing-logs', target.id))) return;
        Store.state.data.marketingLogs = Store.state.data.marketingLogs.filter(l => l.id !== target.id);
        Store.saveData(Store.state.data);
        Store.showToast('Đã xóa khoản chi phí Marketing!', 'info');
        window.OmniApp.renderCurrentPage();
      }
    });
  }
};
