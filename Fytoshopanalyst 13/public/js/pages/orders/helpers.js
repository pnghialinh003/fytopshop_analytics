/**
 * Màu trạng thái, cách tính GMV / phí của một đơn và các hàm dùng chung.
 */
export const ordersHelpers = {
  STATUS_BADGES: {
    'Hoàn thành': 'bg-emerald-100 text-emerald-700',
    'Đã giao': 'bg-teal-100 text-teal-700',
    'Đang giao': 'bg-blue-100 text-blue-700',
    'Chờ xử lý': 'bg-amber-100 text-amber-700',
    'Đã xử lý': 'bg-sky-100 text-sky-700',
    'Chờ lấy hàng': 'bg-amber-100 text-amber-700',
    'Chưa thanh toán': 'bg-slate-200 text-slate-700',
    'Đang yêu cầu hủy': 'bg-slate-200 text-slate-700'
  },

  escHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  },

  getOrderGmv(o) {
    if (!o) return 0;
    if (o.shop_id === 'tiktok_api') {
      const origSum = Array.isArray(o.items)
        ? o.items.reduce((s, it) => s + (Number(it.orig_gmv) || 0), 0)
        : 0;
      const sellerDisc = Math.round(Number(o.seller_discount ?? o.discount ?? 0) || 0);
      if (origSum > 0) return Math.max(0, Math.round(origSum) - sellerDisc);
      const platDisc = Math.round(Number(o.platform_discount) || 0);
      if (platDisc > 0) return Math.round((Number(o.gmv) || 0) + platDisc);
    }
    return Math.round(Number(o.gmv) || 0);
  },

  getOrderFees(o) {
    if (!o) return 0;
    return (Number(o.fixed_fee) || 0)
      + (Number(o.pay_fee) || 0)
      + (Number(o.service_fee) || 0)
      + (Number(o.aff_fee) || 0);
  },

  getDefaultDateRange(Store) {
    const range = Store.getActiveDateRange ? Store.getActiveDateRange() : null;
    const today = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const todayStr = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
    return {
      defStart: range?.start || todayStr,
      defEnd: range?.end || todayStr
    };
  },

  triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
};
