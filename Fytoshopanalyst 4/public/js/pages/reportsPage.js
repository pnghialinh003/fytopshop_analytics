/**
 * PAGE: BÁO CÁO TÙY CHỈNH (Custom Report Builder)
 * Cho phép người dùng tự chọn loại báo cáo (chiều gom nhóm), chỉ số, gian hàng, trạng thái đơn, khoảng thời gian,
 * xem biểu đồ trực quan, lưu mẫu báo cáo riêng và xuất Excel / CSV.
 */
window.OmniPages = window.OmniPages || {};

window.OmniPages.reports = (function () {
  const Store = window.OmniStore;
  const TEMPLATE_KEY = 'fyto_custom_report_templates_v1';

  const pad = (n) => String(n).padStart(2, '0');
  const toYmd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fmtDateVN = (ymd) => (ymd && ymd.length >= 10) ? ymd.slice(0, 10).split('-').reverse().join('/') : '-';
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const SHOP_LIST = [
    { id: 'shopee_api', name: 'Shopee Thường', dot: 'bg-orange-500' },
    { id: 'shopee_manual', name: 'Shopee Mall', dot: 'bg-amber-500' },
    { id: 'tiktok_api', name: 'TikTok Shop', dot: 'bg-slate-900' }
  ];

  const GROUP_OPTIONS = [
    { id: 'day', label: 'Theo ngày', desc: 'Tổng hợp diễn biến từng ngày' },
    { id: 'week', label: 'Theo tuần', desc: 'Gom nhóm theo tuần (Thứ 2 – CN)' },
    { id: 'month', label: 'Theo tháng', desc: 'Tổng hợp theo từng tháng' },
    { id: 'shop', label: 'Theo gian hàng', desc: 'So sánh Shopee Thường / Mall / TikTok' },
    { id: 'master_product', label: 'Theo Sản phẩm chính', desc: 'Doanh thu & SL quy đổi theo SP chính' },
    { id: 'status', label: 'Theo trạng thái đơn', desc: 'Phân bổ hoàn thành, đang giao, hủy, hoàn' },
    { id: 'order', label: 'Chi tiết từng đơn hàng', desc: 'GMV, phí sàn, trạng thái theo từng mã đơn' }
  ];

  const STATUS_FILTERS = [
    { id: 'all', label: 'Tất cả trạng thái' },
    { id: 'valid', label: 'Chỉ đơn hợp lệ (trừ Hủy / Hoàn / Chưa TT)' },
    { id: 'completed', label: 'Chỉ đơn Hoàn thành' },
    { id: 'cancel_return', label: 'Chỉ đơn Hủy & Hoàn trả' },
    { id: 'cancelled', label: 'Chỉ đơn Đã hủy' },
    { id: 'returned', label: 'Chỉ đơn Hoàn trả' },
    { id: 'processing', label: 'Đang xử lý / Đang giao' }
  ];

  // Chỉ số cho chế độ tổng hợp (day, week, month, shop, master_product, status)
  const AGG_METRICS = [
    { id: 'total_orders', group: 'Doanh thu & Đơn hàng', label: 'Tổng đơn đặt', short: 'Tổng đơn', fmt: 'int', color: '#3b82f6' },
    { id: 'valid_orders', group: 'Doanh thu & Đơn hàng', label: 'Đơn hợp lệ', short: 'Đơn hợp lệ', fmt: 'int', color: '#2563eb' },
    { id: 'completed_orders', group: 'Doanh thu & Đơn hàng', label: 'Đơn hoàn thành', short: 'Hoàn thành', fmt: 'int', color: '#10b981' },
    { id: 'gmv', group: 'Doanh thu & Đơn hàng', label: 'GMV (Doanh thu hợp lệ)', short: 'GMV', fmt: 'vnd', color: '#2563eb' },
    { id: 'aov', group: 'Doanh thu & Đơn hàng', label: 'AOV (GMV / Đơn hợp lệ)', short: 'AOV', fmt: 'vnd', color: '#6366f1' },
    { id: 'units', group: 'Doanh thu & Đơn hàng', label: 'Số lượng bán (SL)', short: 'SL bán', fmt: 'int', color: '#0ea5e9' },
    { id: 'net_revenue', group: 'Doanh thu & Đơn hàng', label: 'Doanh thu ròng (GMV − Phí − Ads)', short: 'DT ròng', fmt: 'vnd', color: '#059669' },

    { id: 'cancelled_orders', group: 'Đơn hoàn & Đơn hủy', label: 'Đơn hủy', short: 'Đơn hủy', fmt: 'int', color: '#ef4444' },
    { id: 'returned_orders', group: 'Đơn hoàn trả', label: 'Đơn hoàn trả', short: 'Đơn hoàn', fmt: 'int', color: '#f97316', groupOverride: 'Đơn hoàn & Đơn hủy' },
    { id: 'cancel_return_orders', group: 'Đơn hoàn & Đơn hủy', label: 'Tổng Hoàn + Hủy', short: 'Hoàn + Hủy', fmt: 'int', color: '#dc2626' },
    { id: 'cancel_rate', group: 'Đơn hoàn & Đơn hủy', label: 'Tỷ lệ hủy (%)', short: '% Hủy', fmt: 'pct', color: '#ef4444' },
    { id: 'return_rate', group: 'Đơn hoàn & Đơn hủy', label: 'Tỷ lệ hoàn (%)', short: '% Hoàn', fmt: 'pct', color: '#f97316' },
    { id: 'cancel_return_rate', group: 'Đơn hoàn & Đơn hủy', label: 'Tỷ lệ Hoàn + Hủy (%)', short: '% Hoàn+Hủy', fmt: 'pct', color: '#b91c1c' },
    { id: 'lost_gmv', group: 'Đơn hoàn & Đơn hủy', label: 'GMV thất thoát (Hủy + Hoàn)', short: 'GMV mất', fmt: 'vnd', color: '#e11d48' },

    { id: 'fixed_fee', group: 'Phí sàn & Quảng cáo', label: 'Phí cố định', short: 'Phí cố định', fmt: 'vnd', color: '#f59e0b' },
    { id: 'pay_fee', group: 'Phí sàn & Quảng cáo', label: 'Phí thanh toán', short: 'Phí TT', fmt: 'vnd', color: '#d97706' },
    { id: 'service_fee', group: 'Phí sàn & Quảng cáo', label: 'Phí dịch vụ', short: 'Phí DV', fmt: 'vnd', color: '#b45309' },
    { id: 'platform_fee', group: 'Phí sàn & Quảng cáo', label: 'Tổng phí sàn', short: 'Tổng phí sàn', fmt: 'vnd', color: '#d97706' },
    { id: 'fee_rate', group: 'Phí sàn & Quảng cáo', label: '% Phí sàn / GMV', short: '% Phí/GMV', fmt: 'pct', color: '#92400e' },
    { id: 'discount', group: 'Phí sàn & Quảng cáo', label: 'Giảm giá Shop', short: 'Giảm giá', fmt: 'vnd', color: '#8b5cf6' },
    { id: 'ad_spend', group: 'Phí sàn & Quảng cáo', label: 'Chi phí Ads', short: 'CP Ads', fmt: 'vnd', color: '#7c3aed' },
    { id: 'ad_revenue', group: 'Phí sàn & Quảng cáo', label: 'Doanh thu Ads', short: 'DT Ads', fmt: 'vnd', color: '#4f46e5' },
    { id: 'roas', group: 'Phí sàn & Quảng cáo', label: 'ROAS (DT Ads / CP Ads)', short: 'ROAS', fmt: 'dec', color: '#14b8a6' }
  ].map(m => ({ ...m, group: m.groupOverride || m.group }));

  // Cột hiển thị khi Group By = 'order' (Chi tiết từng đơn hàng)
  const ORDER_COLUMNS = [
    { id: 'time', label: 'Thời gian', fmt: 'text' },
    { id: 'shop_name', label: 'Gian hàng', fmt: 'text' },
    { id: 'customer', label: 'Khách hàng', fmt: 'text' },
    { id: 'product_summary', label: 'Sản phẩm', fmt: 'text' },
    { id: 'qty', label: 'SL', fmt: 'int' },
    { id: 'status', label: 'Trạng thái', fmt: 'status' },
    { id: 'gmv', label: 'GMV', fmt: 'vnd' },
    { id: 'platform_fee', label: 'Tổng phí sàn', fmt: 'vnd' },
    { id: 'discount', label: 'Giảm giá Shop', fmt: 'vnd' },
    { id: 'net_revenue', label: 'Doanh thu ròng', fmt: 'vnd' },
    { id: 'source', label: 'Kênh / Nguồn', fmt: 'text' },
    { id: 'cancel_reason', label: 'Lý do hủy / hoàn', fmt: 'text' }
  ];

  // Mẫu báo cáo có sẵn (1 bấm)
  const BUILTIN_PRESETS = [
    {
      id: 'gmv_daily',
      name: 'GMV & Doanh thu theo ngày',
      icon: 'trending-up',
      groupBy: 'day',
      statusFilter: 'all',
      metrics: ['valid_orders', 'gmv', 'aov', 'units', 'platform_fee', 'ad_spend', 'net_revenue']
    },
    {
      id: 'cancel_return',
      name: 'Đơn hoàn & Đơn hủy',
      icon: 'rotate-ccw',
      groupBy: 'day',
      statusFilter: 'all',
      metrics: ['total_orders', 'completed_orders', 'cancelled_orders', 'returned_orders', 'cancel_return_rate', 'lost_gmv']
    },
    {
      id: 'gmv_by_order',
      name: 'GMV theo từng đơn hàng',
      icon: 'receipt',
      groupBy: 'order',
      statusFilter: 'all',
      orderCols: ['time', 'shop_name', 'customer', 'product_summary', 'qty', 'status', 'gmv', 'platform_fee', 'net_revenue']
    },
    {
      id: 'shop_compare',
      name: 'So sánh 3 Gian hàng',
      icon: 'store',
      groupBy: 'shop',
      statusFilter: 'all',
      metrics: ['valid_orders', 'gmv', 'aov', 'platform_fee', 'fee_rate', 'ad_spend', 'cancel_return_orders', 'cancel_return_rate', 'net_revenue']
    },
    {
      id: 'master_prod',
      name: 'Hiệu quả Sản phẩm chính',
      icon: 'package',
      groupBy: 'master_product',
      statusFilter: 'all',
      metrics: ['valid_orders', 'units', 'gmv', 'aov', 'cancelled_orders', 'returned_orders', 'lost_gmv']
    },
    {
      id: 'fees_margin',
      name: 'Phí sàn & Biên ròng',
      icon: 'wallet',
      groupBy: 'day',
      statusFilter: 'valid',
      metrics: ['gmv', 'fixed_fee', 'pay_fee', 'service_fee', 'platform_fee', 'fee_rate', 'ad_spend', 'net_revenue']
    },
    {
      id: 'cancel_orders_detail',
      name: 'Danh sách đơn Hủy & Hoàn',
      icon: 'alert-triangle',
      groupBy: 'order',
      statusFilter: 'cancel_return',
      orderCols: ['time', 'shop_name', 'customer', 'product_summary', 'qty', 'status', 'gmv', 'cancel_reason']
    }
  ];

  // Trạng thái cấu hình cục bộ của trang báo cáo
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
      startDate,
      endDate,
      shops: ['shopee_api', 'shopee_manual', 'tiktok_api'],
      groupBy: 'day',
      statusFilter: 'all',
      metrics: ['valid_orders', 'gmv', 'aov', 'units', 'platform_fee', 'ad_spend', 'net_revenue'],
      orderCols: ['time', 'shop_name', 'customer', 'product_summary', 'qty', 'status', 'gmv', 'platform_fee', 'net_revenue'],
      chartType: 'bar',
      sortKey: 'key',
      sortDir: 'desc',
      search: '',
      page: 1,
      pageSize: 50
    };
    return cfg;
  }

  function loadSavedTemplates() {
    try {
      const raw = localStorage.getItem(TEMPLATE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_e) {
      return [];
    }
  }

  function saveTemplates(list) {
    try { localStorage.setItem(TEMPLATE_KEY, JSON.stringify(list)); } catch (_e) {}
  }

  function getWeekKey(ymd) {
    const d = new Date(`${ymd}T00:00:00`);
    const day = d.getDay();
    const diffToMon = day === 0 ? -6 : 1 - day;
    const mon = new Date(d);
    mon.setDate(d.getDate() + diffToMon);
    const sun = new Date(mon);
    sun.setDate(mon.getDate() + 6);
    const s = toYmd(mon);
    const e = toYmd(sun);
    return { key: s, label: `Tuần ${s.slice(8, 10)}/${s.slice(5, 7)} – ${e.slice(8, 10)}/${e.slice(5, 7)}/${e.slice(0, 4)}` };
  }

  function matchesStatusFilter(order, filterId) {
    const st = order.status || '';
    if (filterId === 'all') return true;
    if (filterId === 'valid') return st !== 'Đã hủy' && st !== 'Hoàn trả' && st !== 'Chưa thanh toán';
    if (filterId === 'completed') return st === 'Hoàn thành';
    if (filterId === 'cancel_return') return st === 'Đã hủy' || st === 'Hoàn trả';
    if (filterId === 'cancelled') return st === 'Đã hủy';
    if (filterId === 'returned') return st === 'Hoàn trả';
    if (filterId === 'processing') return st === 'Chờ lấy hàng' || st === 'Đang giao' || st === 'Đã giao' || st === 'Đang yêu cầu hủy';
    return true;
  }

  function buildAdMap(startDate, endDate, shopSet) {
    const byDateShop = new Map();
    for (const r of Store.state.data.records || []) {
      if (!r.date || r.date < startDate || r.date > endDate) continue;
      if (!shopSet.has(r.shop_id)) continue;
      const k = `${r.shop_id}_${r.date}`;
      byDateShop.set(k, {
        date: r.date,
        shop_id: r.shop_id,
        ad_spend: Number(r.ad_spend) || 0,
        ad_revenue: Number(r.ad_revenue) || 0
      });
    }
    // Bổ sung từ marketingLogs nếu ngày đó daily_records chưa có ad_spend
    const mktByKey = new Map();
    for (const m of Store.state.data.marketingLogs || []) {
      if (!m.date || m.date < startDate || m.date > endDate) continue;
      if (!shopSet.has(m.shop_id)) continue;
      const k = `${m.shop_id}_${m.date}`;
      const cur = mktByKey.get(k) || { date: m.date, shop_id: m.shop_id, ad_spend: 0, ad_revenue: 0 };
      cur.ad_spend += Number(m.spend) || 0;
      cur.ad_revenue += Number(m.revenue) || 0;
      mktByKey.set(k, cur);
    }
    for (const [k, v] of mktByKey.entries()) {
      const existing = byDateShop.get(k);
      if (!existing || (existing.ad_spend === 0 && v.ad_spend > 0)) {
        byDateShop.set(k, v);
      }
    }
    return Array.from(byDateShop.values());
  }

  function createEmptyBucket(key, label) {
    return {
      key,
      label,
      total_orders: 0,
      valid_orders: 0,
      completed_orders: 0,
      cancelled_orders: 0,
      returned_orders: 0,
      cancel_return_orders: 0,
      gmv: 0,
      lost_gmv: 0,
      units: 0,
      fixed_fee: 0,
      pay_fee: 0,
      service_fee: 0,
      platform_fee: 0,
      discount: 0,
      ad_spend: 0,
      ad_revenue: 0,
      net_revenue: 0,
      aov: 0,
      cancel_rate: 0,
      return_rate: 0,
      cancel_return_rate: 0,
      fee_rate: 0,
      roas: 0
    };
  }

  function finalizeBucket(b) {
    b.cancel_return_orders = b.cancelled_orders + b.returned_orders;
    b.platform_fee = b.fixed_fee + b.pay_fee + b.service_fee;
    b.net_revenue = b.gmv - b.platform_fee - b.ad_spend;
    b.aov = b.valid_orders > 0 ? Math.round(b.gmv / b.valid_orders) : 0;
    const denom = b.total_orders > 0 ? b.total_orders : (b.valid_orders + b.cancel_return_orders);
    b.cancel_rate = denom > 0 ? (b.cancelled_orders / denom) * 100 : 0;
    b.return_rate = denom > 0 ? (b.returned_orders / denom) * 100 : 0;
    b.cancel_return_rate = denom > 0 ? (b.cancel_return_orders / denom) * 100 : 0;
    b.fee_rate = b.gmv > 0 ? (b.platform_fee / b.gmv) * 100 : 0;
    b.roas = b.ad_spend > 0 ? (b.ad_revenue / b.ad_spend) : 0;
    return b;
  }

  function computeReport(c) {
    const startDate = c.startDate <= c.endDate ? c.startDate : c.endDate;
    const endDate = c.startDate <= c.endDate ? c.endDate : c.startDate;
    const shopSet = new Set(c.shops.length ? c.shops : ['shopee_api', 'shopee_manual', 'tiktok_api']);

    const filteredOrders = (Store.state.data.orders || []).filter(o => {
      if (!shopSet.has(o.shop_id)) return false;
      const ds = String(o.time || '').slice(0, 10);
      if (!ds || ds < startDate || ds > endDate) return false;
      return matchesStatusFilter(o, c.statusFilter);
    });

    // MODE 1: Chi tiết từng đơn hàng
    if (c.groupBy === 'order') {
      const rows = filteredOrders.map(o => {
        const fixedFee = Number(o.fixed_fee) || 0;
        const payFee = Number(o.pay_fee) || 0;
        const serviceFee = Number(o.service_fee) || 0;
        const platformFee = fixedFee + payFee + serviceFee;
        const gmv = Number(o.gmv) || 0;
        const discount = Number(o.seller_discount ?? o.discount ?? 0) || 0;
        const items = Array.isArray(o.items) && o.items.length ? o.items : [{ product: o.product || '-', variant: '', qty: o.qty || 1 }];
        const prodSummary = items.map(it => `${it.product || '-'}${it.variant ? ` (${it.variant})` : ''} ×${it.qty || 1}`).join('; ');
        const isLost = o.status === 'Đã hủy' || o.status === 'Hoàn trả' || o.status === 'Chưa thanh toán';
        return {
          key: o.order_id,
          label: o.order_id,
          time: o.time || '',
          shop_id: o.shop_id,
          shop_name: Store.SHOPS[o.shop_id]?.name || o.shop_id,
          customer: o.customer || '-',
          product_summary: prodSummary,
          qty: Number(o.qty) || items.reduce((s, it) => s + (Number(it.qty) || 1), 0),
          status: o.status || '-',
          gmv,
          platform_fee: platformFee,
          discount,
          net_revenue: isLost ? 0 : (gmv - platformFee),
          source: o.source || '-',
          cancel_reason: o.cancel_reason || '-'
        };
      });

      const totals = {
        count: rows.length,
        qty: rows.reduce((s, r) => s + r.qty, 0),
        gmv: rows.reduce((s, r) => s + r.gmv, 0),
        platform_fee: rows.reduce((s, r) => s + r.platform_fee, 0),
        discount: rows.reduce((s, r) => s + r.discount, 0),
        net_revenue: rows.reduce((s, r) => s + r.net_revenue, 0)
      };
      return { mode: 'order', rows, totals, orderCount: rows.length };
    }

    // MODE 2: Tổng hợp theo chiều gom nhóm
    const buckets = new Map();
    const getBucket = (key, label) => {
      if (!buckets.has(key)) buckets.set(key, createEmptyBucket(key, label));
      return buckets.get(key);
    };

    if (c.groupBy === 'master_product') {
      const masterMap = new Map((Store.state.data.masterProducts || []).map(m => [String(m.id), m]));
      for (const o of filteredOrders) {
        if (o.status === 'Chưa thanh toán') continue;
        const isCancelled = o.status === 'Đã hủy';
        const isReturned = o.status === 'Hoàn trả';
        const isValid = !isCancelled && !isReturned;
        const isCompleted = o.status === 'Hoàn thành';

        const items = Array.isArray(o.items) && o.items.length
          ? o.items
          : [{ sku_id: o.sku_id, product: o.product || 'Sản phẩm', variant: '', qty: o.qty || 1, gmv: o.gmv || 0 }];

        const itemsGmvSum = items.reduce((s, it) => s + (Number(it.gmv) || 0), 0);
        const orderGmv = Number(o.gmv) || 0;
        const orderFee = (Number(o.fixed_fee) || 0) + (Number(o.pay_fee) || 0) + (Number(o.service_fee) || 0);
        const seenMastersInOrder = new Set();

        for (const it of items) {
          const matchedSku = Store.findMatchingSku ? Store.findMatchingSku(it, o.shop_id) : null;
          const mid = matchedSku?.master_id ? String(matchedSku.master_id) : '';
          const master = mid ? masterMap.get(mid) : null;
          const bKey = master ? `M_${master.id}` : `U_${(it.product || 'Chưa liên kết').slice(0, 60)}`;
          const bLabel = master ? `${master.code ? `[${master.code}] ` : ''}${master.name}` : `(Chưa gắn SP chính) ${it.product || '-'}`;
          const b = getBucket(bKey, bLabel);

          const pack = matchedSku ? Math.max(1, Math.round(Number(matchedSku.pack_qty) || 1)) : 1;
          const eqQty = (Number(it.qty) || 1) * pack;
          const share = itemsGmvSum > 0 ? (Number(it.gmv) || 0) / itemsGmvSum : (1 / items.length);
          const lineGmv = Math.round(orderGmv * share);

          if (!seenMastersInOrder.has(bKey)) {
            seenMastersInOrder.add(bKey);
            b.total_orders += 1;
            if (isCancelled) b.cancelled_orders += 1;
            else if (isReturned) b.returned_orders += 1;
            else {
              b.valid_orders += 1;
              if (isCompleted) b.completed_orders += 1;
            }
          }

          if (isValid) {
            b.gmv += lineGmv;
            b.units += eqQty;
            b.fixed_fee += Math.round((Number(o.fixed_fee) || 0) * share);
            b.pay_fee += Math.round((Number(o.pay_fee) || 0) * share);
            b.service_fee += Math.round((Number(o.service_fee) || 0) * share);
            b.discount += Math.round((Number(o.seller_discount ?? o.discount ?? 0) || 0) * share);
          } else {
            b.lost_gmv += lineGmv;
          }
        }
      }
    } else {
      for (const o of filteredOrders) {
        if (o.status === 'Chưa thanh toán' && c.groupBy !== 'status') continue;
        const ds = String(o.time || '').slice(0, 10);
        let key = ds;
        let label = fmtDateVN(ds);

        if (c.groupBy === 'week') {
          const wk = getWeekKey(ds);
          key = wk.key;
          label = wk.label;
        } else if (c.groupBy === 'month') {
          key = ds.slice(0, 7);
          label = `Tháng ${ds.slice(5, 7)}/${ds.slice(0, 4)}`;
        } else if (c.groupBy === 'shop') {
          key = o.shop_id;
          label = Store.SHOPS[o.shop_id]?.name || o.shop_id;
        } else if (c.groupBy === 'status') {
          key = o.status || 'Khác';
          label = o.status || 'Khác';
        }

        const b = getBucket(key, label);
        const isCancelled = o.status === 'Đã hủy';
        const isReturned = o.status === 'Hoàn trả';
        const isUnpaid = o.status === 'Chưa thanh toán';
        const isValid = !isCancelled && !isReturned && !isUnpaid;
        const gmv = Number(o.gmv) || 0;

        b.total_orders += 1;
        if (isCancelled) {
          b.cancelled_orders += 1;
          b.lost_gmv += gmv;
        } else if (isReturned) {
          b.returned_orders += 1;
          b.lost_gmv += gmv;
        } else if (isValid) {
          b.valid_orders += 1;
          if (o.status === 'Hoàn thành') b.completed_orders += 1;
          b.gmv += gmv;
          b.units += Number(o.qty) || 1;
          b.fixed_fee += Number(o.fixed_fee) || 0;
          b.pay_fee += Number(o.pay_fee) || 0;
          b.service_fee += Number(o.service_fee) || 0;
          b.discount += Number(o.seller_discount ?? o.discount ?? 0) || 0;
        }
      }

      // Gắn chi phí Ads & doanh thu Ads cho chiều day / week / month / shop
      if (['day', 'week', 'month', 'shop'].includes(c.groupBy)) {
        const adRows = buildAdMap(startDate, endDate, shopSet);
        for (const a of adRows) {
          if (a.ad_spend === 0 && a.ad_revenue === 0) continue;
          let key = a.date;
          let label = fmtDateVN(a.date);
          if (c.groupBy === 'week') {
            const wk = getWeekKey(a.date);
            key = wk.key; label = wk.label;
          } else if (c.groupBy === 'month') {
            key = a.date.slice(0, 7); label = `Tháng ${a.date.slice(5, 7)}/${a.date.slice(0, 4)}`;
          } else if (c.groupBy === 'shop') {
            key = a.shop_id; label = Store.SHOPS[a.shop_id]?.name || a.shop_id;
          }
          const b = getBucket(key, label);
          b.ad_spend += a.ad_spend;
          b.ad_revenue += a.ad_revenue;
        }
      }
    }

    const rows = Array.from(buckets.values()).map(finalizeBucket);

    // Tính dòng Tổng cộng
    const totals = createEmptyBucket('TOTAL', 'Tổng cộng');
    for (const r of rows) {
      totals.total_orders += r.total_orders;
      totals.valid_orders += r.valid_orders;
      totals.completed_orders += r.completed_orders;
      totals.cancelled_orders += r.cancelled_orders;
      totals.returned_orders += r.returned_orders;
      totals.gmv += r.gmv;
      totals.lost_gmv += r.lost_gmv;
      totals.units += r.units;
      totals.fixed_fee += r.fixed_fee;
      totals.pay_fee += r.pay_fee;
      totals.service_fee += r.service_fee;
      totals.discount += r.discount;
      totals.ad_spend += r.ad_spend;
      totals.ad_revenue += r.ad_revenue;
    }
    finalizeBucket(totals);

    return { mode: 'agg', rows, totals, orderCount: filteredOrders.length };
  }

  function formatCell(val, fmt) {
    if (fmt === 'vnd') return Store.fmtFullVND(val);
    if (fmt === 'int') return Math.round(Number(val) || 0).toLocaleString('vi-VN');
    if (fmt === 'pct') return `${(Number(val) || 0).toFixed(1)}%`;
    if (fmt === 'dec') return `${(Number(val) || 0).toFixed(2)}x`;
    if (fmt === 'status') {
      const s = String(val || '');
      const cls = s === 'Hoàn thành' ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
        : (s === 'Đã hủy' || s === 'Hoàn trả') ? 'bg-rose-50 text-rose-700 border-rose-200'
        : s === 'Đang giao' || s === 'Đã giao' ? 'bg-sky-50 text-sky-700 border-sky-200'
        : 'bg-amber-50 text-amber-700 border-amber-200';
      return `<span class="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${cls}">${esc(s)}</span>`;
    }
    return esc(val ?? '-');
  }

  function formatKpiVal(val, fmt) {
    if (fmt === 'vnd') return Store.fmtVND(val);
    if (fmt === 'int') return Math.round(Number(val) || 0).toLocaleString('vi-VN');
    if (fmt === 'pct') return `${(Number(val) || 0).toFixed(1)}%`;
    if (fmt === 'dec') return `${(Number(val) || 0).toFixed(2)}x`;
    return String(val ?? '-');
  }

  function exportReport(format, report, c) {
    const isOrder = report.mode === 'order';
    const cols = isOrder
      ? [{ id: 'label', label: 'Mã đơn hàng', fmt: 'text' }, ...ORDER_COLUMNS.filter(col => c.orderCols.includes(col.id))]
      : [{ id: 'label', label: GROUP_OPTIONS.find(g => g.id === c.groupBy)?.label || 'Nhóm', fmt: 'text' }, ...AGG_METRICS.filter(m => c.metrics.includes(m.id))];

    const shopNames = SHOP_LIST.filter(s => c.shops.includes(s.id)).map(s => s.name).join(', ');
    const title = `Bao_cao_${c.groupBy}_${c.startDate}_den_${c.endDate}`;

    if (format === 'csv') {
      const header = cols.map(col => `"${col.label.replace(/"/g, '""')}"`).join(',');
      const lines = report.rows.map(r => cols.map(col => {
        const v = r[col.id];
        if (typeof v === 'number') return col.fmt === 'pct' || col.fmt === 'dec' ? v.toFixed(2) : Math.round(v);
        return `"${String(v ?? '').replace(/"/g, '""')}"`;
      }).join(','));
      const csv = '\uFEFF' + [header, ...lines].join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${title}.csv`;
      a.click();
      Store.showToast(`Đã xuất file ${title}.csv (${report.rows.length} dòng)`);
      return;
    }

    if (typeof XLSX === 'undefined') {
      Store.showToast('Thư viện XLSX chưa sẵn sàng, hãy dùng Xuất CSV.', 'error');
      return;
    }

    const aoa = [
      ['BÁO CÁO TÙY CHỈNH — FYTO ECOM'],
      [`Khoảng thời gian: ${fmtDateVN(c.startDate)} – ${fmtDateVN(c.endDate)} | Gian hàng: ${shopNames} | Trạng thái: ${STATUS_FILTERS.find(s => s.id === c.statusFilter)?.label || ''}`],
      [],
      cols.map(col => col.label)
    ];

    for (const r of report.rows) {
      aoa.push(cols.map(col => {
        const v = r[col.id];
        if (typeof v === 'number') return col.fmt === 'pct' || col.fmt === 'dec' ? Number(v.toFixed(2)) : Math.round(v);
        return v ?? '';
      }));
    }

    if (!isOrder && report.rows.length > 0) {
      aoa.push(cols.map((col, idx) => {
        if (idx === 0) return 'TỔNG CỘNG / TRUNG BÌNH';
        const v = report.totals[col.id];
        return typeof v === 'number' ? (col.fmt === 'pct' || col.fmt === 'dec' ? Number(v.toFixed(2)) : Math.round(v)) : '';
      }));
    }

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = cols.map((col, idx) => ({ wch: idx === 0 ? 28 : (col.id === 'product_summary' ? 40 : 18) }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'BaoCao');
    XLSX.writeFile(wb, `${title}.xlsx`);
    Store.showToast(`Đã xuất file ${title}.xlsx (${report.rows.length} dòng)`);
  }

  function renderChart(report, c) {
    const canvas = document.getElementById('custom-report-chart');
    if (!canvas || typeof Chart === 'undefined' || report.mode !== 'agg' || !report.rows.length) return;

    const selectedDefs = AGG_METRICS.filter(m => c.metrics.includes(m.id));
    if (!selectedDefs.length) return;

    // Lấy tối đa 2 chỉ số đầu tiên để biểu đồ rõ ràng (ưu tiên trục thứ 2 nếu khác đơn vị)
    const m1 = selectedDefs[0];
    const m2 = selectedDefs.find((m, idx) => idx > 0 && m.fmt === m1.fmt) || selectedDefs[1] || null;
    const useDualAxis = Boolean(m2 && m2.fmt !== m1.fmt);

    // Sắp xếp dữ liệu cho biểu đồ: theo thời gian tăng dần nếu là day/week/month, ngược lại top 12 theo m1
    let chartRows = [...report.rows];
    if (['day', 'week', 'month'].includes(c.groupBy)) {
      chartRows.sort((a, b) => String(a.key).localeCompare(String(b.key)));
    } else {
      chartRows.sort((a, b) => (Number(b[m1.id]) || 0) - (Number(a[m1.id]) || 0));
      chartRows = chartRows.slice(0, 12);
    }

    const labels = chartRows.map(r => r.label.length > 26 ? `${r.label.slice(0, 24)}…` : r.label);
    const datasets = [
      {
        label: m1.label,
        data: chartRows.map(r => Number(r[m1.id]) || 0),
        backgroundColor: c.chartType === 'line' ? `${m1.color}22` : `${m1.color}cc`,
        borderColor: m1.color,
        borderWidth: 2,
        borderRadius: c.chartType === 'bar' ? 6 : 0,
        tension: 0.3,
        fill: c.chartType === 'line',
        yAxisID: 'y'
      }
    ];

    if (m2) {
      datasets.push({
        label: m2.label,
        data: chartRows.map(r => Number(r[m2.id]) || 0),
        type: useDualAxis ? 'line' : c.chartType,
        backgroundColor: useDualAxis ? `${m2.color}22` : `${m2.color}cc`,
        borderColor: m2.color,
        borderWidth: 2,
        borderRadius: !useDualAxis && c.chartType === 'bar' ? 6 : 0,
        tension: 0.3,
        yAxisID: useDualAxis ? 'y1' : 'y'
      });
    }

    const fmtTick = (fmt) => (val) => {
      if (fmt === 'vnd') return Store.fmtVND(val);
      if (fmt === 'pct') return `${val}%`;
      if (fmt === 'dec') return `${val}x`;
      return Number(val).toLocaleString('vi-VN');
    };

    Store.state.charts.customReport = new Chart(canvas, {
      type: c.chartType,
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { position: 'top', labels: { usePointStyle: true, boxWidth: 8, font: { size: 11 } } },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const def = ctx.datasetIndex === 0 ? m1 : m2;
                return `${ctx.dataset.label}: ${formatKpiVal(ctx.parsed.y, def.fmt)}`;
              }
            }
          }
        },
        scales: {
          x: { grid: { display: false }, ticks: { font: { size: 11 }, maxRotation: 35 } },
          y: {
            position: 'left',
            beginAtZero: true,
            grid: { color: '#f1f5f9' },
            ticks: { font: { size: 11 }, callback: fmtTick(m1.fmt) }
          },
          ...(useDualAxis ? {
            y1: {
              position: 'right',
              beginAtZero: true,
              grid: { drawOnChartArea: false },
              ticks: { font: { size: 11 }, callback: fmtTick(m2.fmt) }
            }
          } : {})
        }
      }
    });
  }

  function render(root) {
    const c = ensureCfg();
    const savedTemplates = loadSavedTemplates();
    const report = computeReport(c);
    const isOrder = report.mode === 'order';

    // Lọc tìm kiếm trong bảng
    const q = (c.search || '').trim().toLowerCase();
    let displayRows = q
      ? report.rows.filter(r => JSON.stringify(r).toLowerCase().includes(q))
      : [...report.rows];

    // Sắp xếp
    displayRows.sort((a, b) => {
      const va = a[c.sortKey];
      const vb = b[c.sortKey];
      const cmp = (typeof va === 'number' && typeof vb === 'number')
        ? va - vb
        : String(va ?? '').localeCompare(String(vb ?? ''), 'vi');
      return c.sortDir === 'asc' ? cmp : -cmp;
    });

    const totalPages = Math.max(1, Math.ceil(displayRows.length / c.pageSize));
    if (c.page > totalPages) c.page = totalPages;
    const pagedRows = displayRows.slice((c.page - 1) * c.pageSize, c.page * c.pageSize);

    const activeCols = isOrder
      ? ORDER_COLUMNS.filter(col => c.orderCols.includes(col.id))
      : AGG_METRICS.filter(m => c.metrics.includes(m.id));

    const firstColLabel = isOrder
      ? 'Mã đơn hàng'
      : (GROUP_OPTIONS.find(g => g.id === c.groupBy)?.label || 'Nhóm');

    // Nhóm các chỉ số để render gọn gàng
    const metricGroups = {};
    for (const m of AGG_METRICS) {
      if (!metricGroups[m.group]) metricGroups[m.group] = [];
      metricGroups[m.group].push(m);
    }

    // KPI cards tóm tắt đầu báo cáo
    const kpiCards = isOrder
      ? [
          { label: 'Số đơn khớp lọc', val: report.totals.count.toLocaleString('vi-VN'), sub: `${report.totals.qty.toLocaleString('vi-VN')} sản phẩm`, cls: 'text-slate-900' },
          { label: 'Tổng GMV đơn lọc', val: Store.fmtVND(report.totals.gmv), sub: Store.fmtFullVND(report.totals.gmv), cls: 'text-brand-600' },
          { label: 'Tổng phí sàn', val: Store.fmtVND(report.totals.platform_fee), sub: Store.fmtFullVND(report.totals.platform_fee), cls: 'text-amber-600' },
          { label: 'Doanh thu ròng', val: Store.fmtVND(report.totals.net_revenue), sub: Store.fmtFullVND(report.totals.net_revenue), cls: 'text-emerald-600' }
        ]
      : activeCols.slice(0, 6).map(m => ({
          label: m.label,
          val: formatKpiVal(report.totals[m.id], m.fmt),
          sub: m.fmt === 'vnd' ? Store.fmtFullVND(report.totals[m.id]) : `${report.rows.length} dòng · ${report.orderCount.toLocaleString('vi-VN')} đơn`,
          cls: m.id.includes('cancel') || m.id.includes('return') || m.id === 'lost_gmv' ? 'text-rose-600'
            : m.id === 'net_revenue' || m.id === 'completed_orders' ? 'text-emerald-600'
            : m.id === 'gmv' ? 'text-brand-600' : 'text-slate-900'
        }));

    root.innerHTML = `
      <!-- Header -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-xl font-bold text-slate-900 flex items-center gap-2">
            <i data-lucide="file-bar-chart-2" class="w-5 h-5 text-brand-600"></i>
            Báo cáo tùy chỉnh
          </h1>
          <p class="text-xs text-slate-500 mt-0.5">Tự chọn mẫu báo cáo, chiều gom nhóm, chỉ số và khoảng thời gian — xuất Excel / CSV trong 1 bấm</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" id="rep-save-tpl" class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition">
            <i data-lucide="bookmark-plus" class="w-3.5 h-3.5 text-brand-600"></i> Lưu mẫu này
          </button>
          <button type="button" id="rep-export-csv" class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition">
            <i data-lucide="file-spreadsheet" class="w-3.5 h-3.5 text-slate-600"></i> Xuất CSV
          </button>
          <button type="button" id="rep-export-xlsx" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition">
            <i data-lucide="download" class="w-3.5 h-3.5"></i> Xuất Excel (.xlsx)
          </button>
        </div>
      </div>

      <!-- 1. Mẫu báo cáo nhanh + Mẫu đã lưu -->
      <div class="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-sm">
        <div class="flex items-center justify-between">
          <span class="text-xs font-bold uppercase tracking-wider text-slate-400">Mẫu báo cáo nhanh (1 bấm)</span>
          <span class="text-[11px] text-slate-400">Chọn mẫu có sẵn rồi tùy chỉnh thêm bên dưới</span>
        </div>
        <div class="flex flex-wrap gap-2" id="rep-presets">
          ${BUILTIN_PRESETS.map(p => {
            const act = c.activePreset === p.id;
            return `
              <button type="button" data-preset-id="${p.id}" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${act ? 'bg-brand-600 text-white border-brand-600 shadow-sm' : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'}">
                <i data-lucide="${p.icon}" class="w-3.5 h-3.5"></i>
                <span>${esc(p.name)}</span>
              </button>
            `;
          }).join('')}
        </div>
        ${savedTemplates.length ? `
          <div class="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
            <span class="text-[11px] font-semibold text-slate-500">Mẫu bạn đã lưu:</span>
            ${savedTemplates.map((t, idx) => `
              <div class="inline-flex items-center rounded-xl border ${c.activePreset === `saved_${idx}` ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-slate-200 bg-white text-slate-700'} overflow-hidden text-xs">
                <button type="button" data-load-saved="${idx}" class="px-2.5 py-1 font-medium hover:bg-slate-50">${esc(t.name)}</button>
                <button type="button" data-del-saved="${idx}" class="px-1.5 py-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50" title="Xóa mẫu">×</button>
              </div>
            `).join('')}
          </div>
        ` : ''}
      </div>

      <!-- 2. Bộ cấu hình báo cáo -->
      <div class="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4 shadow-sm">
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <!-- Khoảng thời gian -->
          <div class="lg:col-span-5 space-y-2">
            <div class="flex items-center justify-between">
              <label class="text-xs font-bold text-slate-700">1. Khoảng thời gian</label>
              <div class="flex flex-wrap gap-1" id="rep-date-presets">
                <button type="button" data-dp="today" class="px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-medium text-slate-600">Hôm nay</button>
                <button type="button" data-dp="yesterday" class="px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-medium text-slate-600">Hôm qua</button>
                <button type="button" data-dp="7" class="px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-medium text-slate-600">7 ngày</button>
                <button type="button" data-dp="30" class="px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-medium text-slate-600">30 ngày</button>
                <button type="button" data-dp="thisMonth" class="px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-medium text-slate-600">Tháng này</button>
                <button type="button" data-dp="lastMonth" class="px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-medium text-slate-600">Tháng trước</button>
                <button type="button" data-dp="all" class="px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-medium text-slate-600">Tất cả</button>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <input type="date" id="rep-start-date" value="${esc(c.startDate)}" class="w-full px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-brand-500" />
              <input type="date" id="rep-end-date" value="${esc(c.endDate)}" class="w-full px-3 py-2 text-xs font-medium rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-brand-500" />
            </div>
          </div>

          <!-- Chiều gom nhóm -->
          <div class="lg:col-span-4 space-y-2">
            <label class="block text-xs font-bold text-slate-700">2. Xem báo cáo theo</label>
            <select id="rep-groupby" class="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-brand-500">
              ${GROUP_OPTIONS.map(g => `<option value="${g.id}" ${c.groupBy === g.id ? 'selected' : ''}>${g.label} — ${g.desc}</option>`).join('')}
            </select>
          </div>

          <!-- Lọc trạng thái đơn -->
          <div class="lg:col-span-3 space-y-2">
            <label class="block text-xs font-bold text-slate-700">3. Trạng thái đơn</label>
            <select id="rep-status-filter" class="w-full px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-brand-500">
              ${STATUS_FILTERS.map(s => `<option value="${s.id}" ${c.statusFilter === s.id ? 'selected' : ''}>${s.label}</option>`).join('')}
            </select>
          </div>
        </div>

        <!-- Chọn Gian hàng -->
        <div class="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
          <span class="text-xs font-bold text-slate-700">4. Gian hàng:</span>
          ${SHOP_LIST.map(s => {
            const checked = c.shops.includes(s.id);
            return `
              <label class="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border cursor-pointer text-xs font-medium transition ${checked ? 'border-brand-300 bg-brand-50/60 text-slate-900' : 'border-slate-200 bg-white text-slate-500'}">
                <input type="checkbox" data-rep-shop="${s.id}" ${checked ? 'checked' : ''} class="rounded text-brand-600 focus:ring-brand-500" />
                <span class="w-2 h-2 rounded-full ${s.dot}"></span>
                <span>${s.name}</span>
              </label>
            `;
          }).join('')}
        </div>

        <!-- Chọn chỉ số / cột hiển thị -->
        <div class="pt-3 border-t border-slate-100 space-y-2.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-xs font-bold text-slate-700">
              5. ${isOrder ? 'Chọn cột hiển thị cho bảng đơn hàng' : 'Chọn các chỉ số cần đưa vào báo cáo'}
              <span class="text-brand-600 font-semibold">(${activeCols.length} đang chọn)</span>
            </span>
            <div class="flex items-center gap-2 text-[11px]">
              <button type="button" id="rep-select-all-metrics" class="text-brand-600 hover:underline font-semibold">Chọn tất cả</button>
              <span class="text-slate-300">|</span>
              <button type="button" id="rep-clear-metrics" class="text-slate-500 hover:text-rose-600 font-medium">Thu gọn mặc định</button>
            </div>
          </div>

          ${isOrder ? `
            <div class="flex flex-wrap gap-2">
              ${ORDER_COLUMNS.map(col => {
                const checked = c.orderCols.includes(col.id);
                return `
                  <label class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition ${checked ? 'border-brand-400 bg-brand-50 text-brand-800 font-semibold' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}">
                    <input type="checkbox" data-rep-order-col="${col.id}" ${checked ? 'checked' : ''} class="rounded text-brand-600 focus:ring-brand-500" />
                    <span>${col.label}</span>
                  </label>
                `;
              }).join('')}
            </div>
          ` : `
            <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
              ${Object.entries(metricGroups).map(([gName, list]) => `
                <div class="p-3 rounded-xl bg-slate-50/80 border border-slate-200/70 space-y-2">
                  <div class="text-[11px] font-bold uppercase tracking-wider text-slate-500">${gName}</div>
                  <div class="flex flex-wrap gap-1.5">
                    ${list.map(m => {
                      const checked = c.metrics.includes(m.id);
                      return `
                        <label class="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] cursor-pointer transition ${checked ? 'border-brand-400 bg-white text-brand-700 font-semibold shadow-sm' : 'border-slate-200/80 bg-white/60 text-slate-600 hover:bg-white'}">
                          <input type="checkbox" data-rep-metric="${m.id}" ${checked ? 'checked' : ''} class="rounded text-brand-600 focus:ring-brand-500 w-3.5 h-3.5" />
                          <span>${m.short}</span>
                        </label>
                      `;
                    }).join('')}
                  </div>
                </div>
              `).join('')}
            </div>
          `}
        </div>
      </div>

      <!-- 3. KPI Summary Cards -->
      <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-${Math.min(Math.max(kpiCards.length, 2), 6)} gap-3">
        ${kpiCards.map(k => `
          <div class="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-sm">
            <div class="text-[11px] font-medium text-slate-500 truncate" title="${esc(k.label)}">${esc(k.label)}</div>
            <div class="text-lg sm:text-xl font-bold mt-1 ${k.cls}">${esc(k.val)}</div>
            <div class="text-[11px] text-slate-400 mt-0.5 truncate">${esc(k.sub)}</div>
          </div>
        `).join('')}
      </div>

      <!-- 4. Biểu đồ trực quan (cho chế độ tổng hợp) -->
      ${(!isOrder && report.rows.length > 0 && activeCols.length > 0) ? `
        <div class="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 class="text-sm font-bold text-slate-900">Biểu đồ trực quan</h2>
              <p class="text-[11px] text-slate-500">Hiển thị ${activeCols.slice(0, 2).map(m => m.label).join(' & ')} (${fmtDateVN(c.startDate)} – ${fmtDateVN(c.endDate)})</p>
            </div>
            <div class="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs">
              <button type="button" data-chart-type="bar" class="px-2.5 py-1 rounded-lg font-semibold transition ${c.chartType === 'bar' ? 'bg-white text-brand-600 shadow-sm' : 'text-slate-500'}">Biểu đồ cột</button>
              <button type="button" data-chart-type="line" class="px-2.5 py-1 rounded-lg font-semibold transition ${c.chartType === 'line' ? 'bg-white text-brand-600 shadow-sm' : 'text-slate-500'}">Biểu đồ đường</button>
            </div>
          </div>
          <div class="h-72 w-full">
            <canvas id="custom-report-chart"></canvas>
          </div>
        </div>
      ` : ''}

      <!-- 5. Bảng dữ liệu báo cáo -->
      <div class="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div class="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-sm font-bold text-slate-900">Bảng kết quả báo cáo (${displayRows.length.toLocaleString('vi-VN')} dòng)</h2>
            <p class="text-[11px] text-slate-500">Bấm vào tiêu đề cột để sắp xếp tăng/giảm dần</p>
          </div>
          <div class="relative w-full sm:w-64">
            <i data-lucide="search" class="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"></i>
            <input type="text" id="rep-search" value="${esc(c.search)}" placeholder="Tìm trong kết quả..." class="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500" />
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-xs text-left border-collapse">
            <thead class="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th data-sort-col="key" class="px-4 py-3 font-bold cursor-pointer hover:text-brand-600 whitespace-nowrap select-none">
                  ${esc(firstColLabel)} ${c.sortKey === 'key' ? (c.sortDir === 'asc' ? '▲' : '▼') : ''}
                </th>
                ${activeCols.map(col => `
                  <th data-sort-col="${col.id}" class="px-3.5 py-3 font-bold cursor-pointer hover:text-brand-600 whitespace-nowrap select-none ${['vnd', 'int', 'pct', 'dec'].includes(col.fmt) ? 'text-right' : 'text-left'}">
                    ${esc(col.short || col.label)} ${c.sortKey === col.id ? (c.sortDir === 'asc' ? '▲' : '▼') : ''}
                  </th>
                `).join('')}
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              ${pagedRows.length === 0 ? `
                <tr>
                  <td colspan="${activeCols.length + 1}" class="px-4 py-10 text-center text-slate-400">
                    Không có dữ liệu phù hợp trong khoảng ${fmtDateVN(c.startDate)} – ${fmtDateVN(c.endDate)}. Hãy thử mở rộng khoảng ngày hoặc kiểm tra bộ lọc trạng thái.
                  </td>
                </tr>
              ` : pagedRows.map(r => `
                <tr class="hover:bg-slate-50/80 transition">
                  <td class="px-4 py-2.5 font-semibold text-slate-800 whitespace-nowrap max-w-xs truncate" title="${esc(r.label)}">${esc(r.label)}</td>
                  ${activeCols.map(col => `
                    <td class="px-3.5 py-2.5 ${['vnd', 'int', 'pct', 'dec'].includes(col.fmt) ? 'text-right tabular-nums' : 'text-left'} ${col.id === 'product_summary' ? 'max-w-xs truncate' : 'whitespace-nowrap'}" title="${col.fmt === 'text' ? esc(r[col.id]) : ''}">
                      ${formatCell(r[col.id], col.fmt)}
                    </td>
                  `).join('')}
                </tr>
              `).join('')}
            </tbody>
            ${(!isOrder && report.rows.length > 0) ? `
              <tfoot class="bg-slate-100/90 border-t-2 border-slate-300 font-bold text-slate-900">
                <tr>
                  <td class="px-4 py-3 whitespace-nowrap">TỔNG CỘNG / TRUNG BÌNH</td>
                  ${activeCols.map(col => `
                    <td class="px-3.5 py-3 text-right tabular-nums whitespace-nowrap">${formatCell(report.totals[col.id], col.fmt)}</td>
                  `).join('')}
                </tr>
              </tfoot>
            ` : ''}
          </table>
        </div>

        ${totalPages > 1 ? `
          <div class="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600 bg-slate-50/50">
            <span>Trang <b>${c.page}</b> / ${totalPages} (${displayRows.length.toLocaleString('vi-VN')} dòng)</span>
            <div class="flex items-center gap-1.5">
              <button type="button" id="rep-prev-page" ${c.page <= 1 ? 'disabled' : ''} class="px-3 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 font-medium">Trước</button>
              <button type="button" id="rep-next-page" ${c.page >= totalPages ? 'disabled' : ''} class="px-3 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 font-medium">Sau</button>
            </div>
          </div>
        ` : ''}
      </div>
    `;

    // Vẽ biểu đồ
    renderChart(report, c);

    // Gắn sự kiện tương tác
    root.querySelectorAll('#rep-presets button[data-preset-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const p = BUILTIN_PRESETS.find(x => x.id === btn.dataset.presetId);
        if (!p) return;
        c.activePreset = p.id;
        c.groupBy = p.groupBy;
        c.statusFilter = p.statusFilter || 'all';
        if (p.metrics) c.metrics = [...p.metrics];
        if (p.orderCols) c.orderCols = [...p.orderCols];
        c.sortKey = p.groupBy === 'order' ? 'time' : (['day', 'week', 'month'].includes(p.groupBy) ? 'key' : (c.metrics[0] || 'gmv'));
        c.sortDir = 'desc';
        c.page = 1;
        window.OmniApp.renderCurrentPage();
      });
    });

    root.querySelectorAll('button[data-load-saved]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.loadSaved);
        const tpl = savedTemplates[idx];
        if (!tpl) return;
        c.activePreset = `saved_${idx}`;
        c.groupBy = tpl.groupBy || 'day';
        c.statusFilter = tpl.statusFilter || 'all';
        if (Array.isArray(tpl.shops) && tpl.shops.length) c.shops = [...tpl.shops];
        if (Array.isArray(tpl.metrics) && tpl.metrics.length) c.metrics = [...tpl.metrics];
        if (Array.isArray(tpl.orderCols) && tpl.orderCols.length) c.orderCols = [...tpl.orderCols];
        c.page = 1;
        window.OmniApp.renderCurrentPage();
      });
    });

    root.querySelectorAll('button[data-del-saved]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.delSaved);
        const list = loadSavedTemplates();
        list.splice(idx, 1);
        saveTemplates(list);
        Store.showToast('Đã xóa mẫu báo cáo đã lưu.', 'info');
        window.OmniApp.renderCurrentPage();
      });
    });

    root.querySelectorAll('#rep-date-presets button[data-dp]').forEach(btn => {
      btn.addEventListener('click', () => {
        const dp = btn.dataset.dp;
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
          const lastD = new Date(y, m, 0).getDate();
          c.startDate = `${y}-${pad(m)}-01`;
          c.endDate = `${y}-${pad(m)}-${pad(lastD)}`;
        } else if (dp === 'all') {
          const dates = (Store.state.data.orders || []).map(o => String(o.time || '').slice(0, 10)).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
          c.startDate = dates[0] || shift(-89);
          c.endDate = dates[dates.length - 1] || toYmd(now);
        }
        c.page = 1;
        window.OmniApp.renderCurrentPage();
      });
    });

    root.querySelector('#rep-start-date')?.addEventListener('change', (e) => { c.startDate = e.target.value; c.page = 1; window.OmniApp.renderCurrentPage(); });
    root.querySelector('#rep-end-date')?.addEventListener('change', (e) => { c.endDate = e.target.value; c.page = 1; window.OmniApp.renderCurrentPage(); });
    root.querySelector('#rep-groupby')?.addEventListener('change', (e) => {
      c.groupBy = e.target.value;
      c.activePreset = '';
      c.sortKey = c.groupBy === 'order' ? 'time' : (['day', 'week', 'month'].includes(c.groupBy) ? 'key' : (c.metrics[0] || 'gmv'));
      c.sortDir = 'desc';
      c.page = 1;
      window.OmniApp.renderCurrentPage();
    });
    root.querySelector('#rep-status-filter')?.addEventListener('change', (e) => { c.statusFilter = e.target.value; c.activePreset = ''; c.page = 1; window.OmniApp.renderCurrentPage(); });

    root.querySelectorAll('input[data-rep-shop]').forEach(cb => {
      cb.addEventListener('change', () => {
        const checked = Array.from(root.querySelectorAll('input[data-rep-shop]:checked')).map(x => x.dataset.repShop);
        if (!checked.length) { cb.checked = true; Store.showToast('Cần chọn ít nhất 1 gian hàng.', 'info'); return; }
        c.shops = checked;
        c.page = 1;
        window.OmniApp.renderCurrentPage();
      });
    });

    root.querySelectorAll('input[data-rep-metric]').forEach(cb => {
      cb.addEventListener('change', () => {
        const id = cb.dataset.repMetric;
        if (cb.checked) { if (!c.metrics.includes(id)) c.metrics.push(id); }
        else {
          if (c.metrics.length <= 1) { cb.checked = true; Store.showToast('Cần chọn ít nhất 1 chỉ số.', 'info'); return; }
          c.metrics = c.metrics.filter(x => x !== id);
        }
        c.activePreset = '';
        window.OmniApp.renderCurrentPage();
      });
    });

    root.querySelectorAll('input[data-rep-order-col]').forEach(cb => {
      cb.addEventListener('change', () => {
        const id = cb.dataset.repOrderCol;
        if (cb.checked) { if (!c.orderCols.includes(id)) c.orderCols.push(id); }
        else {
          if (c.orderCols.length <= 1) { cb.checked = true; Store.showToast('Cần chọn ít nhất 1 cột.', 'info'); return; }
          c.orderCols = c.orderCols.filter(x => x !== id);
        }
        c.activePreset = '';
        window.OmniApp.renderCurrentPage();
      });
    });

    root.querySelector('#rep-select-all-metrics')?.addEventListener('click', () => {
      if (isOrder) c.orderCols = ORDER_COLUMNS.map(x => x.id);
      else c.metrics = AGG_METRICS.map(x => x.id);
      c.activePreset = '';
      window.OmniApp.renderCurrentPage();
    });

    root.querySelector('#rep-clear-metrics')?.addEventListener('click', () => {
      if (isOrder) c.orderCols = ['time', 'shop_name', 'product_summary', 'qty', 'status', 'gmv'];
      else c.metrics = ['valid_orders', 'gmv', 'aov', 'cancel_return_orders', 'platform_fee', 'net_revenue'];
      c.activePreset = '';
      window.OmniApp.renderCurrentPage();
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
      c.search = e.target.value;
      c.page = 1;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => window.OmniApp.renderCurrentPage(), 220);
    });

    root.querySelector('#rep-prev-page')?.addEventListener('click', () => { if (c.page > 1) { c.page -= 1; window.OmniApp.renderCurrentPage(); } });
    root.querySelector('#rep-next-page')?.addEventListener('click', () => { if (c.page < totalPages) { c.page += 1; window.OmniApp.renderCurrentPage(); } });

    root.querySelector('#rep-export-xlsx')?.addEventListener('click', () => exportReport('xlsx', report, c));
    root.querySelector('#rep-export-csv')?.addEventListener('click', () => exportReport('csv', report, c));

    root.querySelector('#rep-save-tpl')?.addEventListener('click', () => {
      const name = window.prompt('Đặt tên cho mẫu báo cáo này (ví dụ: Báo cáo tuần Shopee Mall):');
      if (!name || !name.trim()) return;
      const list = loadSavedTemplates();
      list.push({
        name: name.trim(),
        groupBy: c.groupBy,
        statusFilter: c.statusFilter,
        shops: [...c.shops],
        metrics: [...c.metrics],
        orderCols: [...c.orderCols]
      });
      saveTemplates(list);
      c.activePreset = `saved_${list.length - 1}`;
      Store.showToast(`Đã lưu mẫu báo cáo "${name.trim()}"!`);
      window.OmniApp.renderCurrentPage();
    });
  }

  return { render };
})();
