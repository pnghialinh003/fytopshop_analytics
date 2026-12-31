/**
 * Lọc đơn hàng / số liệu ngày và CÔNG THỨC TÍNH CHỈ SỐ (GMV, AOV, CTR, CVR, ROAS, CIR...).
 * Muốn đổi công thức một chỉ số: sửa hàm aggregateRecords.
 * Muốn đổi đơn nào được tính là hợp lệ: sửa hàm orderMatchesType.
 */
import { state } from './state.js';
import { getActiveTimeWindow } from './timeWindow.js';

let _filteredRecsCache = null;

function orderMatchesType(o, orderType) {
  if (orderType === 'placed') return true;
  if (orderType === 'paid') return o.status === 'Hoàn thành';
  // Default 'confirmed': valid orders (excluding Đã hủy, Hoàn trả & Chưa thanh toán)
  return o.status !== 'Đã hủy' && o.status !== 'Hoàn trả' && o.status !== 'Chưa thanh toán';
}

export function getRecordsForRange(start, end, shopOverride) {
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
  const affFromOrders = new Map();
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
      affFromOrders.set(key, (affFromOrders.get(key) || 0) + (Number(o.aff_fee) || 0));
    }
  });
  // Hoa hồng liên kết: ưu tiên số quyết toán theo từng đơn; đơn không có thì giữ số nhập theo ngày
  affFromOrders.forEach((fee, key) => {
    if (fee > 0) map.get(key).affiliate_commission = fee;
  });

  return Array.from(map.values());
}

export function getFilteredRecords(shopOverride) {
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

export function getOrdersInWindow(shopOverride) {
  const shop = shopOverride !== undefined ? shopOverride : state.filters.shop;
  const win = getActiveTimeWindow();
  return state.data.orders.filter(o => {
    const d = String(o.time || '').slice(0, 10);
    const inTime = !d || (d >= win.start && d <= win.end);
    const inShop = shop === 'all' || o.shop_id === shop;
    return inTime && inShop;
  });
}

export function getFilteredOrders(shopOverride) {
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

export function aggregateRecords(records) {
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

export function clearRecordsCache() {
  _filteredRecsCache = null;
}
