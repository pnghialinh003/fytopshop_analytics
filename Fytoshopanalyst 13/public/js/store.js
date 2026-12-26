/**
 * STORE & METRICS ENGINE — Quản lý trạng thái, bộ lọc thời gian & tính toán chỉ số từ dữ liệu Shopee/TikTok
 */
window.OmniStore = (function () {
  const { STORAGE_KEY, SHOPS } = window.OmniConfig;

  function emptyState() {
    return {
      records: [],
      orders: [],
      skus: [],
      masterProducts: [],
      marketingLogs: [],
      channelSummary: {}, // { shop_id: { product_card, video, live, affiliate, ads } }
      lastSync: { shopee_api: 'Chưa kết nối', tiktok_api: 'Chưa kết nối' }
    };
  }

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.records) && Array.isArray(parsed.skus)) {
          return {
            records: parsed.records,
            orders: Array.isArray(parsed.orders) ? parsed.orders : [],
            skus: parsed.skus,
            masterProducts: Array.isArray(parsed.masterProducts) ? parsed.masterProducts.map(m => ({ ...m, unit: 'Hộp' })) : [],
            marketingLogs: Array.isArray(parsed.marketingLogs) ? parsed.marketingLogs : [],
            channelSummary: parsed.channelSummary || {},
            lastSync: parsed.lastSync || { shopee_api: 'Chưa kết nối', tiktok_api: 'Chưa kết nối' }
          };
        }
      }
    } catch (_e) {
      // Ignore storage errors in sandboxed contexts
    }
    return emptyState();
  }

  let _skuCache = null;
  let _filteredRecsCache = null;
  function invalidateSkuCache() {
    _skuCache = null;
    _filteredRecsCache = null;
  }

  function saveData(data) {
    invalidateSkuCache();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (_e) {
      // Ignore storage quota errors
    }
    scheduleCloudSync(data);
  }

  let syncTimer = null;
  let cloudMode = 'local';

  function canUseApi() {
    return typeof window !== 'undefined' && (window.location.protocol === 'http:' || window.location.protocol === 'https:') && window.location.hostname !== '';
  }

  function scheduleCloudSync(data) {
    if (!canUseApi() || cloudMode === 'offline') return;
    if (window.OmniAuth && window.OmniAuth.role !== 'admin') return;
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      fetch('/api/v1/state/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          masterProducts: data.masterProducts || [],
          skus: data.skus || [],
          records: data.records || [],
          channelSummary: data.channelSummary || {},
          marketingLogs: data.marketingLogs || []
        })
      }).then(async (res) => {
        if (!res.ok) {
          const j = await res.json().catch(() => ({}));
          showToast(`Lỗi lưu lên Cloud: ${j.error || res.status}`, 'error');
        }
      }).catch(() => {
        showToast('Không kết nối được server để lưu dữ liệu lên Cloud.', 'error');
      });
    }, 700);
  }

  async function initCloudSync(onHydrated) {
    if (!canUseApi()) { cloudMode = 'offline'; return; }
    try {
      const res = await fetch('/api/v1/dashboard');
      if (res.status === 401) { window.location.href = '/login'; return; }
      if (!res.ok) { cloudMode = 'offline'; return; }
      const remote = await res.json();
      cloudMode = remote.storageMode || 'local_json';

      const hasRemoteData = (remote.records && remote.records.length) || (remote.orders && remote.orders.length) || (remote.skus && remote.skus.length) || (remote.masterProducts && remote.masterProducts.length);
      if (hasRemoteData) {
        state.data.masterProducts = Array.isArray(remote.masterProducts) ? remote.masterProducts.map(m => ({ ...m, unit: 'Hộp' })) : state.data.masterProducts;
        state.data.skus = Array.isArray(remote.skus) && remote.skus.length ? remote.skus : state.data.skus;
        state.data.orders = Array.isArray(remote.orders) ? remote.orders : state.data.orders;
        state.data.records = Array.isArray(remote.records) ? remote.records : state.data.records;
        state.data.channelSummary = remote.channelSummary && Object.keys(remote.channelSummary).length ? remote.channelSummary : state.data.channelSummary;
        if (Array.isArray(remote.marketingLogs) && remote.marketingLogs.length) state.data.marketingLogs = remote.marketingLogs;
        if (remote.connected) state.connected = remote.connected;
        if (remote.lastSync) state.data.lastSync = remote.lastSync;
        invalidateSkuCache();
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.data)); } catch (_e) {}
        if (typeof onHydrated === 'function') onHydrated(cloudMode);
      } else {
        // First deploy with empty DB: push seed/local state up to Supabase once
        scheduleCloudSync(state.data);
        if (typeof onHydrated === 'function') onHydrated(cloudMode);
      }
    } catch (_e) {
      cloudMode = 'offline';
    }
  }



  let livePollTimer = null;
  let lastDataFingerprint = '';

  function computeFingerprint(d) {
    const oLen = (d.orders || []).length;
    const oTop = oLen ? `${d.orders[0].order_id}:${d.orders[0].status}:${d.orders[0].gmv}` : '';
    const rGmv = (d.records || []).reduce((s, r) => s + (Number(r.gmv) || 0), 0);
    const sLen = (d.skus || []).length;
    return `${oLen}|${oTop}|${rGmv}|${sLen}`;
  }

  function startLivePolling(onUpdated, intervalMs = 60000) {
    if (!canUseApi() || livePollTimer) return;
    lastDataFingerprint = computeFingerprint(state.data);
    livePollTimer = setInterval(async () => {
      if (document.hidden || cloudMode === 'offline') return;
      const modalRoot = document.getElementById('modal-root');
      if (modalRoot && !modalRoot.classList.contains('hidden')) return;
      const activeTag = document.activeElement?.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') return;
      try {
        const res = await fetch('/api/v1/dashboard');
        if (res.status === 401) { window.location.href = '/login'; return; }
        if (!res.ok) return;
        const remote = await res.json();
        const fp = computeFingerprint(remote);
        if (fp !== lastDataFingerprint) {
          lastDataFingerprint = fp;
          if (Array.isArray(remote.masterProducts)) state.data.masterProducts = remote.masterProducts.map(m => ({ ...m, unit: 'Hộp' }));
          if (Array.isArray(remote.skus) && remote.skus.length) state.data.skus = remote.skus;
          if (Array.isArray(remote.orders)) state.data.orders = remote.orders;
          if (Array.isArray(remote.records)) state.data.records = remote.records;
          if (remote.channelSummary && Object.keys(remote.channelSummary).length) state.data.channelSummary = remote.channelSummary;
          if (Array.isArray(remote.marketingLogs) && remote.marketingLogs.length) state.data.marketingLogs = remote.marketingLogs;
          if (remote.connected) state.connected = remote.connected;
          if (remote.lastSync) state.data.lastSync = remote.lastSync;
          invalidateSkuCache();
          try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.data)); } catch (_e) {}
          if (typeof onUpdated === 'function') onUpdated();
        }
      } catch (_e) {}
    }, intervalMs);
  }

  const state = {
    data: loadData(),
    activePage: 'overview',
    subTabs: {
      orders: 'ledger',
      analytics: 'funnel',
      productAnalytics: 'table',
      customers: 'all',
      marketing: 'ledger',
      products: 'master',
      import: 'excel'
    },
    pagination: {
      orders: 1,
      dailyLog: 1,
      products: 1,
      productAnalytics: 1,
      customers: 1,
      marketing: 1
    },
    filters: (() => {
      const _now = new Date();
      const _pad = (n) => String(n).padStart(2, '0');
      const _today = `${_now.getFullYear()}-${_pad(_now.getMonth() + 1)}-${_pad(_now.getDate())}`;
      return {
      shop: 'all',
      timeMode: 'today',
      orderType: 'placed',
      rangeStart: _today,
      rangeEnd: _today,
      selectedDate: _today,
      selectedMonth: _pad(_now.getMonth() + 1),
      selectedYear: String(_now.getFullYear()),
      orderSearch: '',
      orderStatus: 'all',
      productSearch: '',
      paSearch: '',
      paSort: 'qty',
      paGroupBy: 'master',
      custSearch: '',
      custSeg: 'all',
      custSort: 'gmv',
      mktChannel: 'all'
      };
    })(),
    charts: {}
  };

  function getWeekBounds(dateStr) {
    const d = new Date(`${dateStr}T00:00:00`);
    const day = d.getDay();
    const diffToMon = day === 0 ? -6 : 1 - day;
    const mon = new Date(d);
    mon.setDate(d.getDate() + diffToMon);
    const sun = new Date(mon);
    sun.setDate(mon.getDate() + 6);
    const fmt = (dt) => dt.toISOString().slice(0, 10);
    return { start: fmt(mon), end: fmt(sun) };
  }

  function getActiveTimeWindow() {
    const { timeMode, rangeStart, rangeEnd, selectedDate, selectedMonth, selectedYear } = state.filters;
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const toYmd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const shift = (baseDate, delta) => { const d = new Date(baseDate); d.setDate(d.getDate() + delta); return toYmd(d); };
    const f = (ds) => ds.split('-').reverse().join('/');

    if (timeMode === 'today') {
      const td = toYmd(now);
      return { start: td, end: td, label: `Hôm nay · ${f(td)}` };
    }
    if (timeMode === 'yesterday') {
      const yd = shift(now, -1);
      return { start: yd, end: yd, label: `Hôm qua · ${f(yd)}` };
    }
    if (timeMode === 'last7') {
      const end = shift(now, -1);
      const start = shift(now, -7);
      return { start, end, label: `7 ngày qua · ${f(start)} – ${f(end)}` };
    }
    if (timeMode === 'last30') {
      const end = shift(now, -1);
      const start = shift(now, -30);
      return { start, end, label: `30 ngày qua · ${f(start)} – ${f(end)}` };
    }
    if (timeMode === 'range') {
      const s = rangeStart <= rangeEnd ? rangeStart : rangeEnd;
      const e = rangeStart <= rangeEnd ? rangeEnd : rangeStart;
      return { start: s, end: e, label: `${f(s)} – ${f(e)}` };
    }
    if (timeMode === 'day') {
      return { start: selectedDate, end: selectedDate, label: `Ngày ${f(selectedDate)}` };
    }
    if (timeMode === 'week') {
      const cur = getWeekBounds(selectedDate);
      const fs = (ds) => ds.slice(5).split('-').reverse().join('/');
      return { start: cur.start, end: cur.end, label: `Tuần ${fs(cur.start)} – ${fs(cur.end)}/${cur.end.slice(0, 4)}` };
    }
    if (timeMode === 'year') {
      return { start: `${selectedYear}-01-01`, end: `${selectedYear}-12-31`, label: `Năm ${selectedYear}` };
    }
    // Default: month
    const y = Number(selectedYear), m = Number(selectedMonth);
    const lastDay = new Date(y, m, 0).getDate();
    return {
      start: `${selectedYear}-${selectedMonth}-01`,
      end: `${selectedYear}-${selectedMonth}-${String(lastDay).padStart(2, '0')}`,
      label: `Tháng ${m}/${y}`
    };
  }

  function orderMatchesType(o, orderType) {
    if (orderType === 'placed') return true;
    if (orderType === 'paid') return o.status === 'Hoàn thành';
    // Default 'confirmed': valid orders (excluding Đã hủy, Hoàn trả & Chưa thanh toán)
    return o.status !== 'Đã hủy' && o.status !== 'Hoàn trả' && o.status !== 'Chưa thanh toán';
  }

  function getRecordsForRange(start, end, shopOverride) {
    const shop = shopOverride !== undefined ? shopOverride : state.filters.shop;
    const effectiveOrderType = state.activePage === 'orders' ? (state.filters.orderType || 'confirmed') : 'confirmed';
    const baseRecs = state.data.records.filter(r => r.date >= start && r.date <= end && (shop === 'all' || r.shop_id === shop));

    const ordersInWin = state.data.orders.filter(o => {
      const d = String(o.time || '').slice(0, 10);
      return d && d >= start && d <= end && (shop === 'all' || o.shop_id === shop);
    });
    if (ordersInWin.length === 0) return baseRecs;

    const map = new Map();
    baseRecs.forEach(r => {
      map.set(`${r.shop_id}_${r.date}`, { ...r });
    });

    const touchedKeys = new Set();
    ordersInWin.forEach(o => {
      const d = String(o.time || '').slice(0, 10);
      const key = `${o.shop_id}_${d}`;
      if (!touchedKeys.has(key)) {
        touchedKeys.add(key);
        const existing = map.get(key);
        map.set(key, {
          ...(existing || {
            id: key, shop_id: o.shop_id, date: d,
            affiliate_commission: 0, ad_spend: 0, ad_revenue: 0,
            impressions: 0, clicks: 0, sessions: 0, unique_visitors: 0, add_to_cart: 0, repeat_buyers: 0, sla_on_time_rate: 100
          }),
          gmv: 0, discount_and_refund: 0, fixed_fee: 0, pay_fee: 0, service_fee: 0, platform_fee: 0,
          orders_completed: 0, orders_cancelled_returned: 0, units_sold: 0
        });
      }
      const rec = map.get(key);
      if (o.status === 'Đã hủy' || o.status === 'Hoàn trả') {
        rec.orders_cancelled_returned += 1;
      }
      if (orderMatchesType(o, effectiveOrderType)) {
        rec.orders_completed += 1;
        rec.gmv += Number(o.gmv) || 0;
        rec.discount_and_refund += Number(o.discount) || 0;
        rec.fixed_fee += Number(o.fixed_fee) || 0;
        rec.pay_fee += Number(o.pay_fee) || 0;
        rec.service_fee += Number(o.service_fee) || 0;
        rec.platform_fee += (Number(o.fixed_fee) || 0) + (Number(o.pay_fee) || 0) + (Number(o.service_fee) || 0);
        rec.units_sold += Number(o.qty) || 1;
      }
    });

    return Array.from(map.values());
  }

  function getFilteredRecords(shopOverride) {
    const shop = shopOverride !== undefined ? shopOverride : state.filters.shop;
    const win = getActiveTimeWindow();
    const effectiveOrderType = state.activePage === 'orders' ? (state.filters.orderType || 'confirmed') : 'confirmed';
    const cacheKey = `${shop}|${win.start}|${win.end}|${effectiveOrderType}|${state.data.records.length}|${state.data.orders.length}`;
    if (
      _filteredRecsCache &&
      _filteredRecsCache.key === cacheKey &&
      _filteredRecsCache.ordersRef === state.data.orders &&
      _filteredRecsCache.recordsRef === state.data.records
    ) {
      return _filteredRecsCache.result;
    }
    const out = getRecordsForRange(win.start, win.end, shop);
    _filteredRecsCache = { key: cacheKey, ordersRef: state.data.orders, recordsRef: state.data.records, result: out };
    return out;
  }

  function getOrdersInWindow(shopOverride) {
    const shop = shopOverride !== undefined ? shopOverride : state.filters.shop;
    const win = getActiveTimeWindow();
    return state.data.orders.filter(o => {
      const d = String(o.time || '').slice(0, 10);
      const inTime = !d || (d >= win.start && d <= win.end);
      const inShop = shop === 'all' || o.shop_id === shop;
      return inTime && inShop;
    });
  }

  function getFilteredOrders(shopOverride) {
    const shop = shopOverride !== undefined ? shopOverride : state.filters.shop;
    const win = getActiveTimeWindow();
    const orderType = state.filters.orderType || 'confirmed';
    return state.data.orders.filter(o => {
      const d = String(o.time || '').slice(0, 10);
      const inTime = !d || (d >= win.start && d <= win.end);
      const inShop = shop === 'all' || o.shop_id === shop;
      return inTime && inShop && orderMatchesType(o, orderType);
    });
  }

  function safeDiv(a, b) {
    return b > 0 ? a / b : 0;
  }

  function aggregateRecords(records) {
    const sum = records.reduce((acc, r) => {
      const pf = Number(r.platform_fee) || 0;
      acc.gmv += Number(r.gmv) || 0;
      acc.discount_and_refund += Number(r.discount_and_refund) || 0;
      acc.fixed_fee += r.fixed_fee !== undefined ? (Number(r.fixed_fee) || 0) : Math.round(pf * 0.52);
      acc.pay_fee += r.pay_fee !== undefined ? (Number(r.pay_fee) || 0) : Math.round(pf * 0.24);
      acc.service_fee += r.service_fee !== undefined ? (Number(r.service_fee) || 0) : Math.round(pf * 0.24);
      acc.platform_fee += pf;
      acc.affiliate_commission += Number(r.affiliate_commission) || 0;
      acc.ad_spend += Number(r.ad_spend) || 0;
      acc.ad_revenue += Number(r.ad_revenue) || 0;
      acc.orders_completed += Number(r.orders_completed) || 0;
      acc.orders_cancelled_returned += Number(r.orders_cancelled_returned) || 0;
      acc.units_sold += Number(r.units_sold) || 0;
      acc.impressions += Number(r.impressions) || 0;
      acc.clicks += Number(r.clicks) || 0;
      acc.sessions += Number(r.sessions) || 0;
      acc.unique_visitors += Number(r.unique_visitors) || 0;
      acc.add_to_cart += Number(r.add_to_cart) || 0;
      acc.repeat_buyers += Number(r.repeat_buyers) || 0;
      acc.sla_sum += (Number(r.sla_on_time_rate) || 0) * (Number(r.orders_completed) || 0);
      return acc;
    }, {
      gmv: 0, discount_and_refund: 0, fixed_fee: 0, pay_fee: 0, service_fee: 0, platform_fee: 0,
      affiliate_commission: 0, ad_spend: 0, ad_revenue: 0, orders_completed: 0, orders_cancelled_returned: 0,
      units_sold: 0, impressions: 0, clicks: 0, sessions: 0, unique_visitors: 0, add_to_cart: 0, repeat_buyers: 0, sla_sum: 0
    });

    const settlement = Math.max(0, sum.gmv - sum.platform_fee - sum.affiliate_commission);
    const totalOrders = sum.orders_completed + sum.orders_cancelled_returned;

    return {
      ...sum,
      settlement,
      totalOrders,
      aov: safeDiv(sum.gmv, sum.orders_completed),
      upt: safeDiv(sum.units_sold, sum.orders_completed),
      ctr: safeDiv(sum.clicks, sum.impressions) * 100,
      cvr: safeDiv(sum.orders_completed, sum.sessions) * 100,
      ctor: safeDiv(sum.orders_completed, sum.clicks) * 100,
      roas: safeDiv(sum.ad_revenue, sum.ad_spend),
      cir: safeDiv(sum.ad_spend, sum.gmv) * 100,
      cancelRate: safeDiv(sum.orders_cancelled_returned, totalOrders) * 100,
      repeatRate: safeDiv(sum.repeat_buyers, sum.orders_completed) * 100,
      slaRate: safeDiv(sum.sla_sum, sum.orders_completed)
    };
  }

  function upsertRecord(rec) {
    const idx = state.data.records.findIndex(r => r.shop_id === rec.shop_id && r.date === rec.date);
    if (idx >= 0) state.data.records[idx] = { ...state.data.records[idx], ...rec };
    else state.data.records.push(rec);
    saveData(state.data);
  }


  function normText(s) {
    return String(s || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
  }

  function normCleanName(s) {
    return normText(s)
      .replace(/[\[\]()【】|\-–_,]+/g, ' ')
      .replace(/\bcomb[o]?\s*(\d+)\b/g, 'combo $1')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function getSkuCache() {
    const skus = state.data.skus || [];
    const orders = state.data.orders || [];
    if (
      _skuCache &&
      _skuCache.skusRef === skus &&
      _skuCache.ordersRef === orders &&
      _skuCache.skusLen === skus.length &&
      _skuCache.ordersLen === orders.length
    ) {
      return _skuCache;
    }
    const byShop = new Map();
    for (let i = 0; i < skus.length; i++) {
      const s = skus[i];
      const sid = s.shop_id || '';
      const skuVarNorm = normText(s.variant);
      const entry = {
        sku: s,
        skuIdNorm: normText(s.sku_id),
        modelIdNorm: normText(s.model_id),
        sellerSkuNorm: normText(s.seller_sku),
        prodIdNorm: normText(s.product_id),
        skuNameNorm: normText(s.name),
        skuCleanNorm: normCleanName(s.name),
        skuVarNorm,
        hasSpecificVariant: Boolean(skuVarNorm && skuVarNorm !== 'mặc định'),
        packQty: Math.max(1, Math.round(Number(s.pack_qty) || 1)),
        masterBonus: s.master_id ? 5 : 0
      };
      let list = byShop.get(sid);
      if (!list) { list = []; byShop.set(sid, list); }
      list.push(entry);
    }
    _skuCache = {
      skusRef: skus,
      ordersRef: orders,
      skusLen: skus.length,
      ordersLen: orders.length,
      byShop,
      matchCache: new Map(),
      soldBySku: null
    };
    return _skuCache;
  }

  function scoreSkuEntry(entry, itSku, itProd, itClean, itVar, itPack) {
    const { skuIdNorm, modelIdNorm, sellerSkuNorm, prodIdNorm, skuNameNorm, skuCleanNorm, skuVarNorm, hasSpecificVariant, packQty } = entry;

    // Priority 1: Exact SKU / Model ID / Seller SKU match
    if (itSku && itSku !== '-') {
      if ((skuIdNorm && itSku === skuIdNorm) || (modelIdNorm && itSku === modelIdNorm) || (sellerSkuNorm && itSku === sellerSkuNorm)) {
        return 1000;
      }
      if (prodIdNorm && itSku === prodIdNorm) {
        if (hasSpecificVariant && itVar) {
          if (itVar === skuVarNorm) return 900;
          if (itVar.includes(skuVarNorm) || skuVarNorm.includes(itVar)) return 850;
          return 0;
        }
        return hasSpecificVariant ? 700 : 880;
      }
    }

    if (!skuNameNorm || !itProd) return 0;

    // Thưởng/phạt đồng bộ hệ số Combo (tránh đơn Combo 2/3 khớp nhầm vào mã lẻ x1)
    let packAdj = 0;
    if (itPack > 1) {
      packAdj = (packQty === itPack) ? 200 : -150;
    } else if (packQty > 1) {
      packAdj = -150;
    }

    // Priority 2: Exact Product Name match (raw or cleaned)
    if (itProd === skuNameNorm || (itClean && skuCleanNorm && itClean === skuCleanNorm)) {
      if (hasSpecificVariant) {
        if (!itVar) return 550 + packAdj;
        if (itVar === skuVarNorm) return 800 + packAdj;
        if (itVar.includes(skuVarNorm) || skuVarNorm.includes(itVar)) return 750 + packAdj;
        return 0;
      }
      return (itVar ? 600 : 780) + packAdj;
    }

    // Priority 3: Substring Name match (raw or cleaned, prefer longest skuCleanNorm so "Combo 2 ..." beats base name)
    const rawSub = itProd.includes(skuNameNorm) || skuNameNorm.includes(itProd);
    const cleanSub = Boolean(itClean && skuCleanNorm && (itClean.includes(skuCleanNorm) || skuCleanNorm.includes(itClean)));
    if (rawSub || cleanSub) {
      const lenBonus = Math.min((skuCleanNorm || skuNameNorm).length, 150);
      if (hasSpecificVariant && itVar) {
        if (itVar === skuVarNorm) return 400 + lenBonus + packAdj;
        if (itVar.includes(skuVarNorm) || skuVarNorm.includes(itVar)) return 350 + lenBonus + packAdj;
        return 0;
      }
      return Math.max(1, 200 + lenBonus + packAdj);
    }

    return 0;
  }

  function isGiftItem(itProdRaw, itVarRaw) {
    const p = normText(itProdRaw);
    const v = normText(itVarRaw);
    if (v && /(?:hàng\s*tặng|quà\s*tặng|qùa\s*tặng|không\s*bán|\bgift\b)/i.test(v)) return true;
    if (p && /(?:\[\s*(?:hàng|quà|qùa)\s*tặng|^(?:hàng|quà|qùa)\s*tặng|(?:hàng|quà|qùa)\s*tặng\s*không\s*bán)/i.test(p)) return true;
    return false;
  }

  function findMatchingSku(shopId, itSkuRaw, itProdRaw, itVarRaw) {
    if (isGiftItem(itProdRaw, itVarRaw)) return null;
    const cache = getSkuCache();
    const list = cache.byShop.get(shopId || '');
    if (!list || list.length === 0) return null;

    const key = `${shopId || ''}${itSkuRaw || ''}${itProdRaw || ''}${itVarRaw || ''}`;
    if (cache.matchCache.has(key)) return cache.matchCache.get(key);

    const itSku = normText(itSkuRaw);
    const itProd = normText(itProdRaw);
    const itClean = normCleanName(itProdRaw);
    const itVar = normText(itVarRaw);
    const itPack = detectPackQty(itProdRaw, itVarRaw);

    let best = null;
    let bestScore = 0;
    for (let i = 0; i < list.length; i++) {
      const entry = list[i];
      const baseSc = scoreSkuEntry(entry, itSku, itProd, itClean, itVar, itPack);
      const sc = baseSc > 0 ? baseSc + entry.masterBonus : 0;
      if (sc > bestScore) {
        bestScore = sc;
        best = entry.sku;
        if (bestScore >= 1005) break;
      }
    }
    cache.matchCache.set(key, best);
    return best;
  }

  function getSoldBySkuMap(win) {
    const cache = getSkuCache();
    const start = win && win.start ? String(win.start) : '';
    const end = win && win.end ? String(win.end) : '';
    const rangeKey = `${start}|${end}`;
    if (!cache.soldBySkuByRange) cache.soldBySkuByRange = new Map();
    if (cache.soldBySkuByRange.has(rangeKey)) return cache.soldBySkuByRange.get(rangeKey);
    const soldMap = new Map();
    const orders = state.data.orders || [];
    for (let i = 0; i < orders.length; i++) {
      const o = orders[i];
      if (o.status === 'Đã hủy' || o.status === 'Hoàn trả' || o.status === 'Chưa thanh toán') continue;
      if (start || end) {
        const d = String(o.time || '').slice(0, 10);
        if (!d) continue;
        if (start && d < start) continue;
        if (end && d > end) continue;
      }
      if (Array.isArray(o.items) && o.items.length > 0) {
        for (let j = 0; j < o.items.length; j++) {
          const it = o.items[j];
          const matched = findMatchingSku(o.shop_id, it.sku_id, it.product, it.variant);
          if (matched) soldMap.set(matched, (soldMap.get(matched) || 0) + (Number(it.qty) || 1));
        }
      } else {
        const matched = findMatchingSku(o.shop_id, o.sku_id, o.product, o.variant);
        if (matched) soldMap.set(matched, (soldMap.get(matched) || 0) + (Number(o.qty) || 1));
      }
    }
    cache.soldBySkuByRange.set(rangeKey, soldMap);
    return soldMap;
  }

  function getProductSoldQty(sku, win) {
    if (!sku) return 0;
    return getSoldBySkuMap(win).get(sku) || 0;
  }

  function detectPackQty(name, variant) {
    const text = normText(`${name || ''} ${variant || ''}`);
    const mCombo = text.match(/comb[o]?\s*(\d+)/);
    if (mCombo) return Math.max(1, Math.min(99, parseInt(mCombo[1], 10) || 1));
    const mUnit = text.match(/(?:^|[\s\[\(])(\d+)\s*(?:lọ|hộp|chai|tuýp|gói|túi|set|sản phẩm)\b/);
    if (mUnit) {
      const n = parseInt(mUnit[1], 10);
      if (n >= 2 && n <= 20) return n;
    }
    const mMult = text.match(/(?:^|[\s\[\(])[x×]\s*(\d+)\b/);
    if (mMult) {
      const n = parseInt(mMult[1], 10);
      if (n >= 2 && n <= 20) return n;
    }
    return 1;
  }

  function getMasterStockStats(master, win) {
    const linked = state.data.skus.filter(s => s.master_id === master.id);
    let sold = 0;
    let soldAllTime = 0;
    const byShop = { shopee_api: 0, shopee_manual: 0, tiktok_api: 0 };

    for (const s of linked) {
      const pack = Math.max(1, Math.round(Number(s.pack_qty) || 1));
      const rawSold = getProductSoldQty(s, win);
      const rawSoldAll = win ? getProductSoldQty(s) : rawSold;
      const eq = rawSold * pack;
      sold += eq;
      soldAllTime += rawSoldAll * pack;
      if (byShop[s.shop_id] !== undefined) byShop[s.shop_id] += eq;
    }

    const initial = Math.max(0, Math.round(Number(master.stock_initial) || 0));
    return {
      initial,
      sold,
      soldAllTime,
      remaining: initial - soldAllTime,
      linkedCount: linked.length,
      byShop
    };
  }

  function getProductStockStats(sku, win) {
    const initial = Math.max(0, Math.round(Number(sku.stock_initial ?? sku.stock ?? 0) || 0));
    const sold = getProductSoldQty(sku, win);
    const soldAllTime = win ? getProductSoldQty(sku) : sold;
    const remaining = initial - soldAllTime;
    return { initial, sold, soldAllTime, remaining };
  }

  function upsertOrder(ord) {
    const idx = state.data.orders.findIndex(o => o.order_id === ord.order_id);
    if (idx >= 0) state.data.orders[idx] = ord;
    else state.data.orders.unshift(ord);
    saveData(state.data);
  }

  function destroyCharts() {
    Object.keys(state.charts).forEach(k => {
      try { state.charts[k].destroy(); } catch (_e) {}
      delete state.charts[k];
    });
  }

  const fmtVND = (val) => {
    const abs = Math.abs(Number(val) || 0);
    const sign = val < 0 ? '-' : '';
    if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(2)} tỷ`;
    if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(1)} tr`;
    return `${sign}${Math.round(abs).toLocaleString('vi-VN')}đ`;
  };
  const fmtFullVND = (val) => `${Math.round(Number(val) || 0).toLocaleString('vi-VN')}đ`;
  const fmtPct = (val) => `${(Number(val) || 0).toFixed(1)}%`;

  function showToast(msg, type = 'success') {
    const box = document.getElementById('toast-container');
    const el = document.createElement('div');
    const cls = type === 'error' ? 'bg-rose-600 text-white' : type === 'info' ? 'bg-slate-900 text-white' : 'bg-emerald-600 text-white';
    el.className = `toast-enter px-4 py-2.5 rounded-xl shadow-lg text-xs sm:text-sm font-medium ${cls}`;
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => el.remove(), 3500);
  }

  const _searchTimers = new Map();
  function bindSearchDebounce(inputEl, onApply, delay = 180) {
    if (!inputEl) return;
    const id = inputEl.id || 'search';
    inputEl.addEventListener('input', (e) => {
      const val = e.target.value;
      const pos = e.target.selectionStart ?? val.length;
      if (_searchTimers.has(id)) clearTimeout(_searchTimers.get(id));
      _searchTimers.set(id, setTimeout(() => {
        _searchTimers.delete(id);
        onApply(val);
        const nextEl = id ? document.getElementById(id) : null;
        if (nextEl && document.activeElement !== nextEl) {
          nextEl.focus();
          try { nextEl.setSelectionRange(pos, pos); } catch (_e) {}
        }
      }, delay));
    });
  }

  return {
    state,
    SHOPS,
    saveData, initCloudSync, startLivePolling,
    getActiveTimeWindow,
    getFilteredRecords,
    getRecordsForRange,
    getFilteredOrders, getOrdersInWindow,
    aggregateRecords,
    upsertRecord,
    upsertOrder, getProductSoldQty, getProductStockStats, detectPackQty, isGiftItem, findMatchingSku, getMasterStockStats,
    destroyCharts,
    fmtVND,
    fmtFullVND,
    fmtPct,
    showToast,
    bindSearchDebounce
  };
})();
