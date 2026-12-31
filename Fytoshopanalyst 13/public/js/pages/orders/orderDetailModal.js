/**
 * Cửa sổ chi tiết một đơn và quyết toán TikTok.
 */
export const ordersDetailModal = {
  _settlementCache: new Map(),

  renderTikTokSettlementBox(box, o, res) {
    const Store = window.OmniStore;
    const ordGmv = this.getOrderGmv(o);
    const fmtSigned = (n) => {
      const v = Math.round(Number(n) || 0);
      if (v === 0) return '0đ';
      return v < 0 ? `-${Store.fmtFullVND(Math.abs(v))}` : Store.fmtFullVND(v);
    };

    if (!res.ok) {
      box.innerHTML = `
        <div class="px-3 py-2 bg-rose-50 border-b border-rose-100 flex items-center justify-between">
          <span class="font-bold text-slate-800">Phân tích quyết toán</span>
          <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-100 text-rose-700">Không tải được</span>
        </div>
        <div class="p-3 space-y-2">
          <div class="text-[11px] text-rose-600">${this.escHtml(res.error || 'Lỗi gọi API Tài chính TikTok Shop')}</div>
          <div class="pt-1 border-t border-slate-100 flex justify-between"><span>GMV đơn</span><span class="font-semibold">${Store.fmtFullVND(ordGmv)}</span></div>
          <div class="flex justify-between"><span>Giảm giá của Shop</span><span class="text-rose-600">-${Store.fmtFullVND(o.seller_discount || o.discount || 0)}</span></div>
        </div>
      `;
      return;
    }

    if (!res.settled) {
      box.innerHTML = `
        <div class="px-3 py-2 bg-amber-50/70 border-b border-amber-100 flex items-center justify-between">
          <span class="font-bold text-slate-800">Phân tích quyết toán</span>
          <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-700">Chưa quyết toán</span>
        </div>
        <div class="p-3 space-y-1.5 divide-y divide-slate-100">
          <div class="pb-1.5 flex justify-between"><span>GMV đơn</span><span class="font-semibold">${Store.fmtFullVND(ordGmv)}</span></div>
          <div class="py-1.5 flex justify-between"><span>Giảm giá của Shop</span><span class="text-rose-600">-${Store.fmtFullVND(o.seller_discount || o.discount || 0)}</span></div>
          <div class="py-1.5 flex justify-between"><span>Trợ giá sàn TikTok</span><span class="text-violet-700">-${Store.fmtFullVND(o.platform_discount || 0)}</span></div>
          <div class="pt-1.5 text-[11px] text-slate-500">Đơn chưa chốt sao kê trên TikTok Shop nên chưa có số tiền quyết toán.</div>
        </div>
      `;
      return;
    }

    const feeRows = (res.fee_items || []).map((f) => `
      <div class="px-3 py-1.5 flex justify-between text-slate-600">
        <span class="pl-2">${this.escHtml(f.label)}</span>
        <span class="${f.amount < 0 ? 'text-slate-800' : 'text-slate-600'}">${fmtSigned(f.amount)}</span>
      </div>
    `).join('');

    const settleTone = Number(res.settlement_amount || 0) >= 0
      ? 'bg-emerald-50/60 text-emerald-700'
      : 'bg-rose-50/70 text-rose-600';

    box.innerHTML = `
      <div class="px-3 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <span class="font-bold text-slate-900">Phân tích quyết toán</span>
          <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-700">Đã quyết toán</span>
        </div>
        ${res.statement_date ? `<span class="text-[11px] text-slate-500">Ngày QT: <strong class="text-slate-700">${this.escHtml(res.statement_date)}</strong></span>` : ''}
      </div>
      ${res.statement_id ? `<div class="px-3 py-1.5 bg-slate-50/40 border-b border-slate-100 flex justify-between text-[11px] text-slate-500"><span>ID thu nhập liên quan</span><span class="font-mono text-slate-700">${this.escHtml(res.statement_id)}</span></div>` : ''}
      <div class="divide-y divide-slate-100">
        <div>
          <div class="px-3 py-2 bg-slate-50/80 flex justify-between font-semibold text-slate-900">
            <span>Tổng doanh thu</span>
            <span>${Store.fmtFullVND(res.revenue_amount)}</span>
          </div>
          <div class="px-3 py-1.5 flex justify-between text-slate-600">
            <span class="pl-2">Tổng phụ sau giảm giá của người bán</span>
            <span>${Store.fmtFullVND(res.subtotal_after_seller_discount)}</span>
          </div>
        </div>
        <div>
          <div class="px-3 py-2 bg-slate-50/80 flex justify-between font-semibold text-slate-900">
            <span>Tổng phí</span>
            <span class="text-rose-600">${fmtSigned(res.total_fees)}</span>
          </div>
          ${feeRows}
        </div>
        <div class="px-3 py-2.5 ${settleTone} flex justify-between items-center font-bold text-sm">
          <span>Tổng số tiền quyết toán</span>
          <span>${fmtSigned(res.settlement_amount)}</span>
        </div>
      </div>
    `;
  },

  openOrderModal(o) {
    const Store = window.OmniStore;
    const meta = Store.SHOPS[o.shop_id] || Store.SHOPS.shopee_manual;
    const fees = this.getOrderFees(o);
    const ordGmv = this.getOrderGmv(o);
    const isLost = o.status === 'Đã hủy' || o.status === 'Hoàn trả';
    const settle = isLost ? -fees : (ordGmv - fees);
    const items = (Array.isArray(o.items) && o.items.length > 0)
      ? o.items
      : [{ sku_id: o.sku_id || '-', product: o.product || 'Sản phẩm', variant: o.variant || '', qty: o.qty || 1, gmv: o.gmv || 0 }];
    const totalQty = items.reduce((s, it) => s + (Number(it.qty) || 1), 0);

    window.OmniApp.openModal(`
      <div class="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden">
        <div class="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div>
            <h3 class="text-sm font-bold text-slate-900">Đơn ${this.escHtml(o.order_id)} — ${meta.name}</h3>
            <p class="text-xs text-slate-500">${this.escHtml(o.time)} • ${this.escHtml(o.status)}</p>
          </div>
          <button type="button" data-close-modal class="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500"><i data-lucide="x" class="w-4 h-4"></i></button>
        </div>
        <div class="p-5 space-y-3 text-xs">
          <div class="bg-slate-50 rounded-xl p-3 space-y-1.5">
            <div class="flex justify-between"><span class="text-slate-500">Khách hàng:</span><span class="font-semibold text-slate-900">${this.escHtml(o.customer)}</span></div>
            ${o.cancel_reason ? `<div class="flex justify-between gap-2"><span class="text-rose-500 shrink-0">Lý do hủy:</span><span class="text-rose-700 text-right">${this.escHtml(o.cancel_reason)}</span></div>` : ''}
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
                    <div class="font-semibold text-slate-900 leading-snug"><span class="text-slate-400 mr-1">${idx + 1}.</span>${this.escHtml(it.product || 'Sản phẩm')}</div>
                    <div class="flex flex-wrap items-center gap-1.5 mt-1 text-[11px] text-slate-500">
                      ${it.variant ? `<span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">${this.escHtml(it.variant)}</span>` : ''}
                      ${it.sku_id && it.sku_id !== '-' ? `<span class="font-mono text-[10px] text-slate-400">SKU: ${this.escHtml(it.sku_id)}</span>` : ''}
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

          ${o.shop_id === 'tiktok_api' ? `
            <div id="tt-settlement-box" data-oid="${this.escHtml(o.order_id)}" class="rounded-xl border border-slate-200 overflow-hidden">
              <div class="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <span class="font-bold text-slate-800">Phân tích quyết toán</span>
                <span class="text-[11px] text-slate-400">Đang tải từ TikTok Shop...</span>
              </div>
              <div class="px-3 py-3 text-slate-500 text-center">Đang lấy chi tiết phí &amp; tiền quyết toán...</div>
            </div>
          ` : `
            <div class="divide-y divide-slate-100">
              <div class="py-2 flex justify-between"><span>GMV đơn</span><span class="font-semibold">${Store.fmtFullVND(ordGmv)}</span></div>
              <div class="py-2 flex justify-between"><span>Phí cố định sàn</span><span>-${Store.fmtFullVND(o.fixed_fee)}</span></div>
              <div class="py-2 flex justify-between"><span>Phí Dịch Vụ</span><span>-${Store.fmtFullVND(o.service_fee)}</span></div>
              <div class="py-2 flex justify-between"><span>Phí xử lý giao dịch</span><span>-${Store.fmtFullVND(o.pay_fee)}</span></div>
              <div class="py-2.5 flex justify-between font-bold text-sm ${settle >= 0 ? 'text-emerald-700' : 'text-rose-600'}"><span>Tiền Quyết toán thực nhận</span><span>${Store.fmtFullVND(settle)}</span></div>
            </div>
          `}
        </div>
      </div>
    `);

    if (o.shop_id === 'tiktok_api') {
      const box = document.getElementById('tt-settlement-box');
      if (!box) return;

      const reqOrderId = String(o.order_id);
      if (this._settlementCache.has(reqOrderId)) {
        this.renderTikTokSettlementBox(box, o, this._settlementCache.get(reqOrderId));
        return;
      }

      fetch(`/api/v1/tiktok/orders/${encodeURIComponent(reqOrderId)}/settlement`)
        .then((r) => r.json())
        .then((res) => {
          if (res && res.ok && res.settled) {
            this._settlementCache.set(reqOrderId, res);
          }
          const liveBox = document.getElementById('tt-settlement-box');
          if (!liveBox || liveBox.dataset.oid !== reqOrderId) return;
          this.renderTikTokSettlementBox(liveBox, o, res);
        })
        .catch(() => {
          const liveBox = document.getElementById('tt-settlement-box');
          if (!liveBox || liveBox.dataset.oid !== reqOrderId) return;
          liveBox.innerHTML = `<div class="p-3 text-rose-600">Không kết nối được máy chủ để tải dữ liệu quyết toán.</div>`;
        });
    }
  }
};
