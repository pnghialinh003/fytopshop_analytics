/**
 * Tính số liệu cho báo cáo.
 */
import { Store } from '../../store/index.js';
import { toYmd, fmtDateVN } from './format.js';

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
    gmv: 0, lost_gmv: 0, units: 0, fixed_fee: 0, pay_fee: 0, service_fee: 0, aff_fee: 0,
    platform_fee: 0, discount: 0, ad_spend: 0, ad_revenue: 0, net_revenue: 0,
    aov: 0, cancel_rate: 0, return_rate: 0, cancel_return_rate: 0, fee_rate: 0, roas: 0
  };
}

function finalizeBucket(b) {
  b.cancel_return_orders = b.cancelled_orders + b.returned_orders;
  b.platform_fee = b.fixed_fee + b.pay_fee + b.service_fee + b.aff_fee;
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
  const orderAff = Number(o.aff_fee) || 0;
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
      aff_fee: Math.round(orderAff * share),
      discount: Math.round(orderDisc * share)
    };
  });
}

export function computeReport(c) {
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
        const platformFee = slices.reduce((sum, x) => sum + x.fixed_fee + x.pay_fee + x.service_fee + x.aff_fee, 0);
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
        const platformFee = (Number(o.fixed_fee) || 0) + (Number(o.pay_fee) || 0) + (Number(o.service_fee) || 0) + (Number(o.aff_fee) || 0);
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
          b.aff_fee += sl.aff_fee;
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
          b.aff_fee += slices.reduce((sum, x) => sum + x.aff_fee, 0);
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
        b.aff_fee += Number(o.aff_fee) || 0;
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
    totals.service_fee += r.service_fee; totals.aff_fee += r.aff_fee; totals.discount += r.discount;
    totals.ad_spend += r.ad_spend; totals.ad_revenue += r.ad_revenue;
  }
  finalizeBucket(totals);
  return { mode: 'agg', rows, totals, orderCount: filteredOrders.length };
}
