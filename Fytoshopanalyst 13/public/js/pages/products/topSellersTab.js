/**
 * Tab Top bán chạy.
 */
export const productsTopSellers = {
  renderTopSellers(container) {
    const Store = window.OmniStore;
    const sf = Store.state.filters.shop;
    const win = Store.getActiveTimeWindow();

    const orders = (Store.state.data.orders || []).filter(o => {
      if (sf !== 'all' && o.shop_id !== sf) return false;
      if (o.status === 'Đã hủy' || o.status === 'Hoàn trả' || o.status === 'Chưa thanh toán') return false;
      const d = String(o.time || '').slice(0, 10);
      if (!d) return false;
      if (win.start && d < win.start) return false;
      if (win.end && d > win.end) return false;
      return true;
    });

    const byProd = {};
    orders.forEach(o => {
      if (Array.isArray(o.items) && o.items.length > 0) {
        const orderQtyTotal = o.items.reduce((s, it) => s + (Number(it.qty) || 1), 0) || 1;
        const hasExact = o.items.some(it => typeof it.gmv === 'number');
        o.items.forEach(it => {
          const k = `${o.shop_id}||${it.product}||${it.variant || ''}`;
          if (!byProd[k]) byProd[k] = { shop_id: o.shop_id, name: it.product, variant: it.variant || '', orders: 0, qty: 0, gmv: 0 };
          byProd[k].orders += 1;
          byProd[k].qty += Number(it.qty) || 1;
          byProd[k].gmv += hasExact ? (Number(it.gmv) || 0) : Math.round((o.gmv || 0) * ((Number(it.qty) || 1) / orderQtyTotal));
        });
      } else {
        const k = `${o.shop_id}||${o.product}`;
        if (!byProd[k]) byProd[k] = { shop_id: o.shop_id, name: o.product, variant: '', orders: 0, qty: 0, gmv: 0 };
        byProd[k].orders += 1;
        byProd[k].qty += o.qty || 1;
        byProd[k].gmv += o.gmv || 0;
      }
    });
    const ranked = Object.values(byProd).sort((a, b) => b.qty - a.qty || b.gmv - a.gmv).slice(0, 15);

    container.innerHTML = `
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 class="text-sm font-bold text-slate-900">Top 15 Sản phẩm bán chạy</h3>
            <p class="text-[11px] text-slate-500 mt-0.5">${win.label} · <strong>${orders.length}</strong> đơn hợp lệ</p>
          </div>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs sm:text-sm border-collapse">
            <thead>
              <tr class="bg-slate-50 text-slate-500 text-[11px] uppercase border-b border-slate-200">
                <th class="py-3 px-4 font-semibold">#</th>
                <th class="py-3 px-4 font-semibold">Tên Sản phẩm</th>
                <th class="py-3 px-4 font-semibold">Gian hàng</th>
                <th class="py-3 px-4 font-semibold text-right">Số đơn</th>
                <th class="py-3 px-4 font-semibold text-right">SL bán</th>
                <th class="py-3 px-4 font-semibold text-right">Tổng GMV</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              ${ranked.length === 0 ? `<tr><td colspan="6" class="py-10 text-center text-slate-400">Chưa có dữ liệu đơn hàng hợp lệ trong khung thời gian đã chọn.</td></tr>` : ranked.map((p, idx) => {
                const meta = Store.SHOPS[p.shop_id] || Store.SHOPS.shopee_manual;
                return `
                  <tr class="hover:bg-slate-50">
                    <td class="py-3 px-4 font-bold text-slate-400">${idx + 1}</td>
                    <td class="py-3 px-4 font-medium text-slate-900">${Store.esc(p.name)}${p.variant ? ` <span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">${Store.esc(p.variant)}</span>` : ''}</td>
                    <td class="py-3 px-4"><span class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${meta.badgeBg} ${meta.badgeText}">${meta.name}</span></td>
                    <td class="py-3 px-4 text-right">${p.orders}</td>
                    <td class="py-3 px-4 text-right font-semibold">${p.qty}</td>
                    <td class="py-3 px-4 text-right font-bold text-brand-700">${Store.fmtFullVND(p.gmv)}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }
};
