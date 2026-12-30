/**
 * PAGE: BÁO CÁO (Gọn gàng, trực quan — chọn mẫu nhanh, lọc thời gian & tùy chỉnh chỉ số khi cần)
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
    { id: 'day', label: 'Theo ngày' },
    { id: 'week', label: 'Theo tuần' },
    { id: 'month', label: 'Theo tháng' },
    { id: 'shop', label: 'Theo gian hàng' },
    { id: 'master_product', label: 'Sản phẩm chính' },
    { id: 'status', label: 'Trạng thái đơn' },
    { id: 'order', label: 'Từng đơn hàng' }
  ];

  const STATUS_FILTERS = [
    { id: 'all', label: 'Tất cả trạng thái' },
    { id: 'valid', label: 'Đơn hợp lệ' },
    { id: 'completed', label: 'Hoàn thành' },
    { id: 'cancel_return', label: 'Hủy & Hoàn' },
    { id: 'cancelled', label: 'Đã hủy' },
    { id: 'returned', label: 'Hoàn trả' },
    { id: 'processing', label: 'Đang xử lý / giao' }
  ];

  const AGG_METRICS = [
    { id: 'total_orders', group: 'Doanh thu & Đơn', label: 'Tổng đơn', fmt: 'int', color: '#3b82f6' },
    { id: 'valid_orders', group: 'Doanh thu & Đơn', label: 'Đơn hợp lệ', fmt: 'int', color: '#2563eb' },
    { id: 'completed_orders', group: 'Doanh thu & Đơn', label: 'Hoàn thành', fmt: 'int', color: '#10b981' },
    { id: 'gmv', group: 'Doanh thu & Đơn', label: 'GMV', fmt: 'vnd', color: '#2563eb' },
    { id: 'aov', group: 'Doanh thu & Đơn', label: 'AOV', fmt: 'vnd', color: '#6366f1' },
    { id: 'units', group: 'Doanh thu & Đơn', label: 'SL bán', fmt: 'int', color: '#0ea5e9' },
    { id: 'net_revenue', group: 'Doanh thu & Đơn', label: 'Doanh thu ròng', fmt: 'vnd', color: '#059669' },

    { id: 'cancelled_orders', group: 'Hoàn & Hủy', label: 'Đơn hủy', fmt: 'int', color: '#ef4444' },
    { id: 'returned_orders', group: 'Hoàn & Hủy', label: 'Đơn hoàn', fmt: 'int', color: '#f97316' },
    { id: 'cancel_return_orders', group: 'Hoàn & Hủy', label: 'Hoàn + Hủy', fmt: 'int', color: '#dc2626' },
    { id: 'cancel_rate', group: 'Hoàn & Hủy', label: '% Hủy', fmt: 'pct', color: '#ef4444' },
    { id: 'return_rate', group: 'Hoàn & Hủy', label: '% Hoàn', fmt: 'pct', color: '#f97316' },
    { id: 'cancel_return_rate', group: 'Hoàn & Hủy', label: '% Hoàn+Hủy', fmt: 'pct', color: '#b91c1c' },
    { id: 'lost_gmv', group: 'Hoàn & Hủy', label: 'GMV mất', fmt: 'vnd', color: '#e11d48' },

    { id: 'fixed_fee', group: 'Phí & Ads', label: 'Phí cố định', fmt: 'vnd', color: '#f59e0b' },
    { id: 'pay_fee', group: 'Phí & Ads', label: 'Phí TT', fmt: 'vnd', color: '#d97706' },
    { id: 'service_fee', group: 'Phí & Ads', label: 'Phí DV', fmt: 'vnd', color: '#b45309' },
    { id: 'platform_fee', group: 'Phí & Ads', label: 'Tổng phí sàn', fmt: 'vnd', color: '#d97706' },
    { id: 'fee_rate', group: 'Phí & Ads', label: '% Phí/GMV', fmt: 'pct', color: '#92400e' },
    { id: 'discount', group: 'Phí & Ads', label: 'Giảm giá Shop', fmt: 'vnd', color: '#8b5cf6' },
    { id: 'ad_spend', group: 'Phí & Ads', label: 'CP Ads', fmt: 'vnd', color: '#7c3aed' },
    { id: 'ad_revenue', group: 'Phí & Ads', label: 'DT Ads', fmt: 'vnd', color: '#4f46e5' },
    { id: 'roas', group: 'Phí & Ads', label: 'ROAS', fmt: 'dec', color: '#14b8a6' }
  ];

  const ORDER_COLUMNS = [
    { id: 'time', label: 'Thời gian', fmt: 'text' },
    { id: 'shop_name', label: 'Gian hàng', fmt: 'text' },
    { id: 'customer', label: 'Khách hàng', fmt: 'text' },
    { id: 'product_summary', label: 'Sản phẩm', fmt: 'text' },
    { id: 'qty', label: 'SL', fmt: 'int' },
    { id: 'status', label: 'Trạng thái', fmt: 'status' },
    { id: 'gmv', label: 'GMV', fmt: 'vnd' },
    { id: 'platform_fee', label: 'Phí sàn', fmt: 'vnd' },
    { id: 'discount', label: 'Giảm giá', fmt: 'vnd' },
    { id: 'net_revenue', label: 'DT ròng', fmt: 'vnd' },
    { id: 'source', label: 'Nguồn', fmt: 'text' },
    { id: 'cancel_reason', label: 'Lý do hủy', fmt: 'text' }
  ];

  const BUILTIN_PRESETS = [
    { id: 'gmv_daily', name: 'GMV theo ngày', groupBy: 'day', statusFilter: 'all', metrics: ['valid_orders', 'gmv', 'aov', 'units', 'platform_fee', 'net_revenue'] },
    { id: 'cancel_return', name: 'Đơn hoàn & hủy', groupBy: 'day', statusFilter: 'all', metrics: ['total_orders', 'completed_orders', 'cancelled_orders', 'returned_orders', 'cancel_return_rate', 'lost_gmv'] },
    { id: 'gmv_by_order', name: 'GMV theo đơn', groupBy: 'order', statusFilter: 'all', orderCols: ['time', 'shop_name', 'product_summary', 'qty', 'status', 'gmv', 'platform_fee', 'net_revenue'] },
    { id: 'shop_compare', name: '3 Gian hàng', groupBy: 'shop', statusFilter: 'all', metrics: ['valid_orders', 'gmv', 'aov', 'platform_fee', 'fee_rate', 'cancel_return_rate', 'net_revenue'] },
    { id: 'master_prod', name: 'Sản phẩm chính', groupBy: 'master_product', statusFilter: 'all', productFilter: 'all', metrics: ['valid_orders', 'units', 'gmv', 'aov', 'platform_fee', 'fee_rate', 'net_revenue', 'cancel_return_orders', 'cancel_return_rate', 'lost_gmv'] },
    { id: 'per_product_daily', name: 'Từng SP theo ngày', groupBy: 'day', statusFilter: 'all', autoSelectFirstProduct: true, metrics: ['valid_orders', 'units', 'gmv', 'aov', 'platform_fee', 'net_revenue', 'cancel_return_rate'] },
    { id: 'fees_margin', name: 'Phí sàn & Biên ròng', groupBy: 'day', statusFilter: 'valid', metrics: ['gmv', 'fixed_fee', 'pay_fee', 'service_fee', 'platform_fee', 'fee_rate', 'net_revenue'] }
  ];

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

  function loadSavedTemplates() {
    try {
      const parsed = JSON.parse(localStorage.getItem(TEMPLATE_KEY) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch (_e) { return []; }
  }
  function saveTemplates(list) {
    try { localStorage.setItem(TEMPLATE_KEY, JSON.stringify(list)); } catch (_e) {}
  }

  function getWeekKey(ymd) {
    const d = new Date(`${ymd}T00:00:00`);
    const diff = d.getDay() === 0 ? -6 : 1 - d.getDay();
    const mon = new Date(d); mon.setDate(d.getDate() + diff);
    const sun = new Date(mon); sun.setDate(mon.getDate() + 6);
    const s = toYmd(mon), e = toYmd(sun);
    return { key: s, label: `Tuần ${s.slice(8, 10)}/${s.slice(5, 7)} – ${e.slice(8, 10)}/${e.slice(5, 7)}` };
  }

  function matchesStatusFilter(order, filterId) {
    const st = order.status || '';
    if (filterId === 'all') return true;
    if (filterId === 'valid') return st !== 'Đã hủy' && st !== 'Hoàn trả' && st !== 'Chưa thanh toán';
    if (filterId === 'completed') return st === 'Hoàn thành';
    if (filterId === 'cancel_return') return st === 'Đã hủy' || st === 'Hoàn trả';
    if (filterId === 'cancelled') return st === 'Đã hủy';
    if (filterId === 'returned') return st === 'Hoàn trả';
    if (filterId === 'processing') return st === 'Chờ xử lý' || st === 'Đã xử lý' || st === 'Chờ lấy hàng' || st === 'Đang giao' || st === 'Đã giao' || st === 'Đang yêu cầu hủy';
    return true;
  }

  function buildAdMap(startDate, endDate, shopSet) {
    const byKey = new Map();
    for (const r of Store.state.data.records || []) {
      if (!r.date || r.date < startDate || r.date > endDate || !shopSet.has(r.shop_id)) continue;
      byKey.set(`${r.shop_id}_${r.date}`, { date: r.date, shop_id: r.shop_id, ad_spend: Number(r.ad_spend) || 0, ad_revenue: Number(r.ad_revenue) || 0 });
    }
    const mkt = new Map();
    for (const m of Store.state.data.marketingLogs || []) {
      if (!m.date || m.date < startDate || m.date > endDate || !shopSet.has(m.shop_id)) continue;
      const k = `${m.shop_id}_${m.date}`;
      const cur = mkt.get(k) || { date: m.date, shop_id: m.shop_id, ad_spend: 0, ad_revenue: 0 };
      cur.ad_spend += Number(m.spend) || 0;
      cur.ad_revenue += Number(m.revenue) || 0;
      mkt.set(k, cur);
    }
    for (const [k, v] of mkt.entries()) {
      const ex = byKey.get(k);
      if (!ex || (ex.ad_spend === 0 && v.ad_spend > 0)) byKey.set(k, v);
    }
    return Array.from(byKey.values());
  }

  function createEmptyBucket(key, label) {
    return {
      key, label, total_orders: 0, valid_orders: 0, completed_orders: 0,
      cancelled_orders: 0, returned_orders: 0, cancel_return_orders: 0,
      gmv: 0, lost_gmv: 0, units: 0, fixed_fee: 0, pay_fee: 0, service_fee: 0,
      platform_fee: 0, discount: 0, ad_spend: 0, ad_revenue: 0, net_revenue: 0,
      aov: 0, cancel_rate: 0, return_rate: 0, cancel_return_rate: 0, fee_rate: 0, roas: 0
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

  function extractOrderMasterSlices(o, masterMap) {
    const items = Array.isArray(o.items) && o.items.length
      ? o.items
      : [{ sku_id: o.sku_id, product: o.product || 'Sản phẩm', variant: '', qty: o.qty || 1, gmv: o.gmv || 0 }];
    const mappedItems = [];
    for (const it of items) {
      const matchedSku = Store.findMatchingSku ? Store.findMatchingSku(o.shop_id, it.sku_id, it.product, it.variant) : null;
      const mid = matchedSku?.master_id ? String(matchedSku.master_id) : '';
      const master = mid ? masterMap.get(mid) : null;
      if (!master) continue;
      mappedItems.push({ it, matchedSku, master });
    }
    if (mappedItems.length === 0) return [];
    const mappedGmvSum = mappedItems.reduce((sum, x) => sum + (Number(x.it.gmv) || 0), 0);
    const orderGmv = Number(o.gmv) || 0;
    const orderFixed = Number(o.fixed_fee) || 0;
    const orderPay = Number(o.pay_fee) || 0;
    const orderSvc = Number(o.service_fee) || 0;
    const orderDisc = Number(o.seller_discount ?? o.discount ?? 0) || 0;

    return mappedItems.map(({ it, matchedSku, master }) => {
      const skuPack = Math.max(1, Math.round(Number(matchedSku.pack_qty) || 1));
      const pack = skuPack > 1 ? skuPack : (Store.detectPackQty ? Store.detectPackQty(it.product, it.variant) : 1);
      const eqQty = (Number(it.qty) || 1) * pack;
      const share = mappedGmvSum > 0 ? (Number(it.gmv) || 0) / mappedGmvSum : (1 / mappedItems.length);
      return {
        master,
        masterId: String(master.id),
        it,
        eqQty,
        gmv: Math.round(orderGmv * share),
        fixed_fee: Math.round(orderFixed * share),
        pay_fee: Math.round(orderPay * share),
        service_fee: Math.round(orderSvc * share),
        discount: Math.round(orderDisc * share)
      };
    });
  }

  function computeReport(c) {
    const startDate = c.startDate <= c.endDate ? c.startDate : c.endDate;
    const endDate = c.startDate <= c.endDate ? c.endDate : c.startDate;
    const shopSet = new Set(c.shops.length ? c.shops : ['shopee_api', 'shopee_manual', 'tiktok_api']);
    const masterMap = new Map((Store.state.data.masterProducts || []).map(m => [String(m.id), m]));
    const prodFilterId = c.productFilter && c.productFilter !== 'all' ? String(c.productFilter) : '';

    const filteredOrders = (Store.state.data.orders || []).filter(o => {
      if (!shopSet.has(o.shop_id)) return false;
      const ds = String(o.time || '').slice(0, 10);
      return ds && ds >= startDate && ds <= endDate && matchesStatusFilter(o, c.statusFilter);
    });

    if (c.groupBy === 'order') {
      const rows = [];
      for (const o of filteredOrders) {
        const isLost = o.status === 'Đã hủy' || o.status === 'Hoàn trả' || o.status === 'Chưa thanh toán';
        if (prodFilterId) {
          const slices = extractOrderMasterSlices(o, masterMap).filter(x => x.masterId === prodFilterId);
          if (slices.length === 0) continue;
          const gmv = slices.reduce((sum, x) => sum + x.gmv, 0);
          const platformFee = slices.reduce((sum, x) => sum + x.fixed_fee + x.pay_fee + x.service_fee, 0);
          const discount = slices.reduce((sum, x) => sum + x.discount, 0);
          const eqQty = slices.reduce((sum, x) => sum + x.eqQty, 0);
          const prodSummary = slices.map(x => `${x.it.product || '-'}${x.it.variant ? ` (${x.it.variant})` : ''} ×${x.it.qty || 1}`).join('; ');
          rows.push({
            key: o.order_id, label: o.order_id, time: o.time || '',
            shop_name: Store.SHOPS[o.shop_id]?.name || o.shop_id,
            customer: o.customer || '-', product_summary: prodSummary,
            qty: eqQty, status: o.status || '-', gmv, platform_fee: platformFee, discount,
            net_revenue: isLost ? 0 : (gmv - platformFee), source: o.source || '-', cancel_reason: o.cancel_reason || '-'
          });
        } else {
          const platformFee = (Number(o.fixed_fee) || 0) + (Number(o.pay_fee) || 0) + (Number(o.service_fee) || 0);
          const gmv = Number(o.gmv) || 0;
          const discount = Number(o.seller_discount ?? o.discount ?? 0) || 0;
          const items = Array.isArray(o.items) && o.items.length ? o.items : [{ product: o.product || '-', variant: '', qty: o.qty || 1 }];
          const prodSummary = items.map(it => `${it.product || '-'}${it.variant ? ` (${it.variant})` : ''} ×${it.qty || 1}`).join('; ');
          rows.push({
            key: o.order_id, label: o.order_id, time: o.time || '',
            shop_name: Store.SHOPS[o.shop_id]?.name || o.shop_id,
            customer: o.customer || '-', product_summary: prodSummary,
            qty: Number(o.qty) || items.reduce((sum, it) => sum + (Number(it.qty) || 1), 0),
            status: o.status || '-', gmv, platform_fee: platformFee, discount,
            net_revenue: isLost ? 0 : (gmv - platformFee), source: o.source || '-', cancel_reason: o.cancel_reason || '-'
          });
        }
      }
      const totals = {
        count: rows.length,
        qty: rows.reduce((s, r) => s + r.qty, 0),
        gmv: rows.reduce((s, r) => s + r.gmv, 0),
        platform_fee: rows.reduce((s, r) => s + r.platform_fee, 0),
        net_revenue: rows.reduce((s, r) => s + r.net_revenue, 0)
      };
      return { mode: 'order', rows, totals, orderCount: rows.length };
    }

    const buckets = new Map();
    const getBucket = (key, label) => {
      if (!buckets.has(key)) buckets.set(key, createEmptyBucket(key, label));
      return buckets.get(key);
    };

    if (c.groupBy === 'master_product') {
      for (const o of filteredOrders) {
        if (o.status === 'Chưa thanh toán') continue;
        const isCancelled = o.status === 'Đã hủy';
        const isReturned = o.status === 'Hoàn trả';
        const isValid = !isCancelled && !isReturned;
        const isCompleted = o.status === 'Hoàn thành';

        const slices = extractOrderMasterSlices(o, masterMap)
          .filter(x => !prodFilterId || x.masterId === prodFilterId);
        if (slices.length === 0) continue;

        const seenMasters = new Set();
        for (const sl of slices) {
          const bKey = `M_${sl.masterId}`;
          const bLabel = `${sl.master.code ? `[${sl.master.code}] ` : ''}${sl.master.name}`;
          const b = getBucket(bKey, bLabel);
          b.master_id = sl.masterId;

          if (!seenMasters.has(bKey)) {
            seenMasters.add(bKey);
            b.total_orders += 1;
            if (isCancelled) b.cancelled_orders += 1;
            else if (isReturned) b.returned_orders += 1;
            else { b.valid_orders += 1; if (isCompleted) b.completed_orders += 1; }
          }

          if (isValid) {
            b.gmv += sl.gmv; b.units += sl.eqQty;
            b.fixed_fee += sl.fixed_fee;
            b.pay_fee += sl.pay_fee;
            b.service_fee += sl.service_fee;
            b.discount += sl.discount;
          } else {
            b.lost_gmv += sl.gmv;
          }
        }
      }
    } else {
      for (const o of filteredOrders) {
        if (o.status === 'Chưa thanh toán' && c.groupBy !== 'status') continue;
        const ds = String(o.time || '').slice(0, 10);
        let key = ds, label = fmtDateVN(ds);
        if (c.groupBy === 'week') { const wk = getWeekKey(ds); key = wk.key; label = wk.label; }
        else if (c.groupBy === 'month') { key = ds.slice(0, 7); label = `Tháng ${ds.slice(5, 7)}/${ds.slice(0, 4)}`; }
        else if (c.groupBy === 'shop') { key = o.shop_id; label = Store.SHOPS[o.shop_id]?.name || o.shop_id; }
        else if (c.groupBy === 'status') { key = o.status || 'Khác'; label = key; }

        const isCancelled = o.status === 'Đã hủy';
        const isReturned = o.status === 'Hoàn trả';
        const isValid = !isCancelled && !isReturned && o.status !== 'Chưa thanh toán';

        if (prodFilterId) {
          const slices = extractOrderMasterSlices(o, masterMap).filter(x => x.masterId === prodFilterId);
          if (slices.length === 0) continue;
          const b = getBucket(key, label);
          const gmv = slices.reduce((sum, x) => sum + x.gmv, 0);
          const eqQty = slices.reduce((sum, x) => sum + x.eqQty, 0);
          b.total_orders += 1;
          if (isCancelled) { b.cancelled_orders += 1; b.lost_gmv += gmv; }
          else if (isReturned) { b.returned_orders += 1; b.lost_gmv += gmv; }
          else if (isValid) {
            b.valid_orders += 1;
            if (o.status === 'Hoàn thành') b.completed_orders += 1;
            b.gmv += gmv; b.units += eqQty;
            b.fixed_fee += slices.reduce((sum, x) => sum + x.fixed_fee, 0);
            b.pay_fee += slices.reduce((sum, x) => sum + x.pay_fee, 0);
            b.service_fee += slices.reduce((sum, x) => sum + x.service_fee, 0);
            b.discount += slices.reduce((sum, x) => sum + x.discount, 0);
          }
          continue;
        }

        const b = getBucket(key, label);
        const gmv = Number(o.gmv) || 0;

        b.total_orders += 1;
        if (isCancelled) { b.cancelled_orders += 1; b.lost_gmv += gmv; }
        else if (isReturned) { b.returned_orders += 1; b.lost_gmv += gmv; }
        else if (isValid) {
          b.valid_orders += 1;
          if (o.status === 'Hoàn thành') b.completed_orders += 1;
          b.gmv += gmv; b.units += Number(o.qty) || 1;
          b.fixed_fee += Number(o.fixed_fee) || 0;
          b.pay_fee += Number(o.pay_fee) || 0;
          b.service_fee += Number(o.service_fee) || 0;
          b.discount += Number(o.seller_discount ?? o.discount ?? 0) || 0;
        }
      }
      if (!prodFilterId && ['day', 'week', 'month', 'shop'].includes(c.groupBy)) {
        for (const a of buildAdMap(startDate, endDate, shopSet)) {
          if (a.ad_spend === 0 && a.ad_revenue === 0) continue;
          let key = a.date, label = fmtDateVN(a.date);
          if (c.groupBy === 'week') { const wk = getWeekKey(a.date); key = wk.key; label = wk.label; }
          else if (c.groupBy === 'month') { key = a.date.slice(0, 7); label = `Tháng ${a.date.slice(5, 7)}/${a.date.slice(0, 4)}`; }
          else if (c.groupBy === 'shop') { key = a.shop_id; label = Store.SHOPS[a.shop_id]?.name || a.shop_id; }
          const b = getBucket(key, label);
          b.ad_spend += a.ad_spend; b.ad_revenue += a.ad_revenue;
        }
      }
    }

    const rows = Array.from(buckets.values()).map(finalizeBucket);
    const totals = createEmptyBucket('TOTAL', 'Tổng cộng');
    for (const r of rows) {
      totals.total_orders += r.total_orders; totals.valid_orders += r.valid_orders;
      totals.completed_orders += r.completed_orders; totals.cancelled_orders += r.cancelled_orders;
      totals.returned_orders += r.returned_orders; totals.gmv += r.gmv; totals.lost_gmv += r.lost_gmv;
      totals.units += r.units; totals.fixed_fee += r.fixed_fee; totals.pay_fee += r.pay_fee;
      totals.service_fee += r.service_fee; totals.discount += r.discount;
      totals.ad_spend += r.ad_spend; totals.ad_revenue += r.ad_revenue;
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
        : (s === 'Đang giao' || s === 'Đã giao') ? 'bg-sky-50 text-sky-700 border-sky-200'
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

  function exportExcel(report, c) {
    if (typeof XLSX === 'undefined') { Store.showToast('Thư viện XLSX chưa sẵn sàng.', 'error'); return; }
    const isOrder = report.mode === 'order';
    const cols = isOrder
      ? [{ id: 'label', label: 'Mã đơn hàng', fmt: 'text' }, ...ORDER_COLUMNS.filter(col => c.orderCols.includes(col.id))]
      : [{ id: 'label', label: GROUP_OPTIONS.find(g => g.id === c.groupBy)?.label || 'Nhóm', fmt: 'text' }, ...AGG_METRICS.filter(m => c.metrics.includes(m.id))];

    const selProd = (c.productFilter && c.productFilter !== 'all')
      ? (Store.state.data.masterProducts || []).find(m => String(m.id) === String(c.productFilter))
      : null;
    const prodTag = selProd ? `_${(selProd.code || selProd.name).replace(/[^a-zA-Z0-9_-]+/g, '')}` : '';
    const title = `Bao_cao_${c.groupBy}${prodTag}_${c.startDate}_${c.endDate}`;
    const aoa = [
      ['BÁO CÁO — FYTO ECOM'],
      [`Kỳ: ${fmtDateVN(c.startDate)} – ${fmtDateVN(c.endDate)}${selProd ? ` · Sản phẩm: ${selProd.code ? `[${selProd.code}] ` : ''}${selProd.name}` : ''}`],
      [],
      cols.map(col => col.label)
    ];
    for (const r of report.rows) {
      aoa.push(cols.map(col => {
        const v = r[col.id];
        return typeof v === 'number' ? (col.fmt === 'pct' || col.fmt === 'dec' ? Number(v.toFixed(2)) : Math.round(v)) : (v ?? '');
      }));
    }
    if (!isOrder && report.rows.length > 0) {
      aoa.push(cols.map((col, idx) => idx === 0 ? 'TỔNG CỘNG' : (typeof report.totals[col.id] === 'number' ? (col.fmt === 'pct' || col.fmt === 'dec' ? Number(report.totals[col.id].toFixed(2)) : Math.round(report.totals[col.id])) : '')));
    }
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = cols.map((col, i) => ({ wch: i === 0 ? 28 : (col.id === 'product_summary' ? 40 : 16) }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'BaoCao');
    XLSX.writeFile(wb, `${title}.xlsx`);
    Store.showToast(`Đã xuất ${title}.xlsx (${report.rows.length} dòng)`);
  }

  function renderChart(report, c) {
    const canvas = document.getElementById('custom-report-chart');
    if (!canvas || typeof Chart === 'undefined' || report.mode !== 'agg' || !report.rows.length) return;
    const defs = AGG_METRICS.filter(m => c.metrics.includes(m.id));
    if (!defs.length) return;

    const m1 = defs[0];
    const m2 = defs.find((m, idx) => idx > 0 && m.fmt === m1.fmt) || defs[1] || null;
    const useDualAxis = Boolean(m2 && m2.fmt !== m1.fmt);

    let chartRows = [...report.rows];
    if (['day', 'week', 'month'].includes(c.groupBy)) {
      chartRows.sort((a, b) => String(a.key).localeCompare(String(b.key)));
    } else {
      chartRows.sort((a, b) => (Number(b[m1.id]) || 0) - (Number(a[m1.id]) || 0));
      chartRows = chartRows.slice(0, 12);
    }

    const shortChartLabel = (raw) => {
      let out = String(raw || '').trim();
      if (c.groupBy === 'master_product') {
        out = out.replace(/^\[[^\]]+\]\s*/, '');
        out = out.replace(/^(?:thực\s*phẩm\s*bảo\s*v[ệếe]\s*sức\s*kh[ỏo]e|tpbvsk|thực\s*phẩm\s*chức\s*năng|tpcn)\s+/i, '');
        out = out.replace(/\s+(\d+)\s*(ml|g|mg|viên|lọ|hộp)\b/gi, ' $1$2');
        out = out.replace(/\s+/g, ' ').trim();
      }
      return out.length > 22 ? `${out.slice(0, 22)}…` : out;
    };
    const labels = chartRows.map(r => shortChartLabel(r.label));
    const datasets = [{
      label: m1.label,
      data: chartRows.map(r => Number(r[m1.id]) || 0),
      backgroundColor: c.chartType === 'line' ? `${m1.color}22` : `${m1.color}cc`,
      borderColor: m1.color, borderWidth: 2, borderRadius: c.chartType === 'bar' ? 6 : 0,
      tension: 0.3, fill: c.chartType === 'line', yAxisID: 'y'
    }];
    if (m2) {
      datasets.push({
        label: m2.label,
        data: chartRows.map(r => Number(r[m2.id]) || 0),
        type: useDualAxis ? 'line' : c.chartType,
        backgroundColor: useDualAxis ? `${m2.color}22` : `${m2.color}cc`,
        borderColor: m2.color, borderWidth: 2, borderRadius: !useDualAxis && c.chartType === 'bar' ? 6 : 0,
        tension: 0.3, yAxisID: useDualAxis ? 'y1' : 'y'
      });
    }

    const fmtTick = (fmt) => (val) => fmt === 'vnd' ? Store.fmtVND(val) : fmt === 'pct' ? `${val}%` : fmt === 'dec' ? `${val}x` : Number(val).toLocaleString('vi-VN');
    Store.state.charts.customReport = new Chart(canvas, {
      type: c.chartType,
      data: { labels, datasets },
      options: {
        responsive: true, maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { position: 'top', labels: { usePointStyle: true, boxWidth: 8, font: { size: 11 } } },
          tooltip: {
            callbacks: {
              title: (items) => chartRows[items[0]?.dataIndex]?.label || '',
              label: (ctx) => `${ctx.dataset.label}: ${formatKpiVal(ctx.parsed.y, (ctx.datasetIndex === 0 ? m1 : m2).fmt)}`
            }
          }
        },
        scales: {
          x: { grid: { display: false }, ticks: { font: { size: 11 }, maxRotation: c.groupBy === 'master_product' ? 0 : 30, minRotation: 0 } },
          y: { position: 'left', beginAtZero: true, grid: { color: '#f1f5f9' }, ticks: { font: { size: 11 }, callback: fmtTick(m1.fmt) } },
          ...(useDualAxis ? { y1: { position: 'right', beginAtZero: true, grid: { drawOnChartArea: false }, ticks: { font: { size: 11 }, callback: fmtTick(m2.fmt) } } } : {})
        }
      }
    });
  }

  function render(root) {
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

  return { render };
})();
