/**
 * Tab Hủy / Hoàn & Chi phí đơn.
 */
export const ordersCancels = {
  renderCancelSummary(container, orders) {
    const Store = window.OmniStore;
    const byStatus = {
      'Chờ xử lý': [0, 0],
      'Đã xử lý': [0, 0],
      'Đang giao': [0, 0],
      'Đã giao': [0, 0],
      'Hoàn thành': [0, 0],
      'Đã hủy': [0, 0],
      'Hoàn trả': [0, 0]
    };
    const reasons = {};
    let fFixed = 0, fSvc = 0, fPay = 0, fAff = 0;
    let totalSellerDisc = 0;
    let validCount = 0, validGmv = 0;
    let settledCount = 0, settledGmv = 0, settledNet = 0;
    let lostCount = 0;

    orders.forEach((o) => {
      if (!byStatus[o.status]) byStatus[o.status] = [0, 0];
      const gmv = this.getOrderGmv(o);
      byStatus[o.status][0] += 1;
      byStatus[o.status][1] += gmv;

      const isLost = o.status === 'Đã hủy' || o.status === 'Hoàn trả';
      const isUnpaid = o.status === 'Chưa thanh toán';
      const fixed = Number(o.fixed_fee) || 0;
      const svc = Number(o.service_fee) || 0;
      const pay = Number(o.pay_fee) || 0;
      const aff = Number(o.aff_fee) || 0;
      const orderFee = fixed + svc + pay + aff;

      fFixed += fixed;
      fSvc += svc;
      fPay += pay;
      fAff += aff;

      if (!isLost && !isUnpaid) {
        validCount += 1;
        validGmv += gmv;
        totalSellerDisc += (Number(o.seller_discount ?? o.discount ?? 0) || 0);
      }

      if (orderFee > 0) {
        settledCount += 1;
        if (!isLost) settledGmv += gmv;
        settledNet += isLost ? -orderFee : (gmv - orderFee);
      }

      if (isLost) {
        lostCount += 1;
        const r = o.cancel_reason || 'Không ghi rõ lý do';
        reasons[r] = (reasons[r] || 0) + 1;
      }
    });

    const totalOrders = orders.length;
    const totalFees = fFixed + fSvc + fPay + fAff;
    const feeRate = settledGmv > 0 ? (totalFees / settledGmv) * 100 : null;
    const netRate = settledGmv > 0 ? (settledNet / settledGmv) * 100 : null;
    const discRate = validGmv > 0 ? (totalSellerDisc / validGmv) * 100 : null;
    const lostRate = totalOrders > 0 ? (lostCount / totalOrders) * 100 : 0;
    const fmtPct = (v) => (v === null || !Number.isFinite(v) ? '—' : `${v.toFixed(1)}%`);

    const feeBreakdown = [
      { label: 'Phí cố định / Hoa hồng sàn', val: fFixed, bar: 'bg-orange-400', dot: 'bg-orange-400' },
      { label: 'Phí dịch vụ (Voucher Xtra, SFP, xử lý...)', val: fSvc, bar: 'bg-amber-400', dot: 'bg-amber-400' },
      { label: 'Phí giao dịch / Thanh toán', val: fPay, bar: 'bg-blue-400', dot: 'bg-blue-400' },
      { label: 'Hoa hồng Affiliate (KOC)', val: fAff, bar: 'bg-violet-400', dot: 'bg-violet-400' }
    ];

    const shopFilter = Store.state.filters.shop || 'all';
    const shopTitle = shopFilter === 'tiktok_api'
      ? 'Chi phí đơn TikTok Shop &amp; Lý do hủy'
      : shopFilter === 'shopee_manual'
        ? 'Chi phí đơn Shopee Mall &amp; Lý do hủy'
        : shopFilter === 'shopee_api'
          ? 'Chi phí đơn Shopee Thường &amp; Lý do hủy'
          : 'Chi phí đơn hàng &amp; Lý do hủy phổ biến';

    const topReasons = Object.entries(reasons).sort((a, b) => b[1] - a[1]).slice(0, 6);

    container.innerHTML = `
      <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div class="flex items-center justify-between mb-3">
            <h3 class="text-sm font-bold text-slate-900">Phân bổ Đơn hàng theo Trạng thái</h3>
            <span class="text-xs text-slate-500">${totalOrders} đơn</span>
          </div>
          <div class="divide-y divide-slate-100 text-xs sm:text-sm">
            ${Object.entries(byStatus).map(([k, [cnt, gmv]]) => `
              <div class="py-2.5 flex items-center justify-between">
                <span class="font-medium text-slate-700">${this.escHtml(k)}</span>
                <div class="text-right">
                  <span class="font-bold text-slate-900">${cnt} đơn</span>
                  <span class="text-xs text-slate-500 ml-2">· ${Store.fmtVND(gmv)}</span>
                </div>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <div class="flex items-center justify-between gap-2 mb-3">
            <h3 class="text-sm font-bold text-slate-900">${shopTitle}</h3>
            <span class="text-[11px] text-slate-500 shrink-0">${settledCount}/${validCount} đơn đã có phí</span>
          </div>

          <div class="grid grid-cols-3 gap-2 mb-4 text-center">
            <div class="p-2.5 rounded-xl bg-amber-50 border border-amber-100/80">
              <div class="text-[11px] text-amber-800 font-medium">Tổng phí sàn</div>
              <div class="text-sm font-bold text-amber-950 mt-0.5">${Store.fmtVND(totalFees)}</div>
              <div class="text-[10px] text-amber-700 mt-0.5">${feeRate !== null ? `${fmtPct(feeRate)} GMV đã QT` : 'Chưa quyết toán'}</div>
            </div>
            <div class="p-2.5 rounded-xl bg-rose-50 border border-rose-100/80">
              <div class="text-[11px] text-rose-800 font-medium">Giảm giá Shop</div>
              <div class="text-sm font-bold text-rose-950 mt-0.5">${Store.fmtVND(totalSellerDisc)}</div>
              <div class="text-[10px] text-rose-700 mt-0.5">${discRate !== null ? `${fmtPct(discRate)} GMV hợp lệ` : '—'}</div>
            </div>
            <div class="p-2.5 rounded-xl bg-emerald-50 border border-emerald-100/80">
              <div class="text-[11px] text-emerald-800 font-medium">Thực nhận sau phí</div>
              <div class="text-sm font-bold ${settledNet < 0 ? 'text-rose-700' : 'text-emerald-950'} mt-0.5">${settledCount > 0 ? Store.fmtVND(settledNet) : '—'}</div>
              <div class="text-[10px] text-emerald-700 mt-0.5">${netRate !== null ? `${fmtPct(netRate)} GMV đã QT` : 'Chưa quyết toán'}</div>
            </div>
          </div>

          <div class="mb-4 pb-3 border-b border-slate-100">
            <div class="flex items-center justify-between text-xs font-semibold text-slate-600 mb-2">
              <span>Chi tiết</span>
              <span class="text-[11px] font-normal text-slate-400">Tính trên đơn đã quyết toán</span>
            </div>
            <div class="space-y-2 text-xs">
              ${feeBreakdown.map((f) => {
                const shareOfFee = totalFees > 0 ? Math.min(100, (f.val / totalFees) * 100) : 0;
                const pctGmv = settledGmv > 0 ? (f.val / settledGmv) * 100 : null;
                return `
                  <div>
                    <div class="flex items-center justify-between gap-2">
                      <span class="flex items-center gap-1.5 text-slate-700 truncate">
                        <span class="w-2 h-2 rounded-full ${f.dot} shrink-0"></span>
                        <span class="truncate">${f.label}</span>
                      </span>
                      <span class="shrink-0 text-right">
                        <strong class="text-slate-900">${Store.fmtVND(f.val)}</strong>
                        <span class="text-[11px] text-slate-400 ml-1">${pctGmv !== null && f.val > 0 ? `(${fmtPct(pctGmv)})` : ''}</span>
                      </span>
                    </div>
                    <div class="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden mt-1">
                      <div class="h-full ${f.bar} rounded-full" style="width: ${shareOfFee.toFixed(1)}%"></div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>

          <div class="space-y-1.5 text-xs">
            <div class="flex items-center justify-between gap-2">
              <span class="font-semibold text-slate-600">Top lý do hủy / hoàn:</span>
              <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold ${lostCount > 0 ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-500'}">${lostCount} đơn · ${lostRate.toFixed(1)}%</span>
            </div>
            ${topReasons.length === 0 ? `<p class="text-slate-400">Chưa có dữ liệu đơn hủy.</p>` : topReasons.map(([r, c]) => `
              <div class="flex justify-between gap-2 py-1 border-b border-slate-100">
                <span class="text-slate-700 truncate">${this.escHtml(r)}</span>
                <span class="font-semibold text-rose-600 shrink-0">${c} đơn</span>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  }
};
