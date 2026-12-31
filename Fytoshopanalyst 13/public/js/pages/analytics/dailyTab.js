/**
 * Tab Nhật ký ngày.
 */
export const analyticsDaily = {
  renderDailyLog(container, recs) {
    const Store = window.OmniStore;
    const { PAGE_SIZE } = window.OmniConfig;
    const sorted = recs.slice().sort((a, b) => b.date.localeCompare(a.date));
    const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
    const page = Math.min(Store.state.pagination.dailyLog, totalPages);
    Store.state.pagination.dailyLog = page;
    const slice = sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    container.innerHTML = `
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs border-collapse whitespace-nowrap">
            <thead>
              <tr class="bg-slate-50 text-slate-500 text-[11px] uppercase border-b border-slate-200">
                <th class="py-3 px-3 font-semibold">Ngày</th>
                <th class="py-3 px-3 font-semibold">Gian hàng</th>
                <th class="py-3 px-3 font-semibold text-right">Hiển thị</th>
                <th class="py-3 px-3 font-semibold text-right">Click · CTR</th>
                <th class="py-3 px-3 font-semibold text-right">Truy cập</th>
                <th class="py-3 px-3 font-semibold text-right">Đơn · CVR</th>
                <th class="py-3 px-3 font-semibold text-right">GMV</th>
                <th class="py-3 px-3 font-semibold text-right">Phí sàn</th>
                <th class="py-3 px-3 font-semibold text-right">Quyết toán</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              ${slice.length === 0 ? `<tr><td colspan="9" class="py-10 text-center text-slate-400">Chưa có nhật ký ngày nào trong kỳ đã chọn.</td></tr>` : slice.map(r => {
                const m = Store.aggregateRecords([r]);
                const meta = Store.SHOPS[r.shop_id] || Store.SHOPS.shopee_manual;
                return `
                  <tr class="hover:bg-slate-50">
                    <td class="py-2.5 px-3 font-medium text-slate-900">${r.date}</td>
                    <td class="py-2.5 px-3"><span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${meta.badgeBg} ${meta.badgeText}">${meta.name}</span></td>
                    <td class="py-2.5 px-3 text-right">${(r.impressions || 0).toLocaleString('vi-VN')}</td>
                    <td class="py-2.5 px-3 text-right">${(r.clicks || 0).toLocaleString('vi-VN')} <span class="text-slate-400">· ${Store.fmtPct(m.ctr)}</span></td>
                    <td class="py-2.5 px-3 text-right">${(r.sessions || 0).toLocaleString('vi-VN')}</td>
                    <td class="py-2.5 px-3 text-right font-medium">${r.orders_completed} <span class="text-brand-600">· ${Store.fmtPct(m.cvr)}</span></td>
                    <td class="py-2.5 px-3 text-right font-semibold">${Store.fmtVND(r.gmv)}</td>
                    <td class="py-2.5 px-3 text-right text-slate-600">${Store.fmtVND(m.platform_fee + m.affiliate_commission)}</td>
                    <td class="py-2.5 px-3 text-right font-semibold text-emerald-700">${Store.fmtVND(m.settlement)}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
        <div class="px-4 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs">
          <span class="text-slate-500">Trang ${page} / ${totalPages} · ${sorted.length} dòng</span>
          <div class="flex gap-1.5">
            <button type="button" id="dl-prev" ${page <= 1 ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40">Trước</button>
            <button type="button" id="dl-next" ${page >= totalPages ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white disabled:opacity-40">Sau</button>
          </div>
        </div>
      </div>
    `;
    document.getElementById('dl-prev').addEventListener('click', () => {
      if (Store.state.pagination.dailyLog > 1) { Store.state.pagination.dailyLog--; this.renderDailyLog(container, recs); }
    });
    document.getElementById('dl-next').addEventListener('click', () => {
      if (Store.state.pagination.dailyLog < totalPages) { Store.state.pagination.dailyLog++; this.renderDailyLog(container, recs); }
    });
  }
};
