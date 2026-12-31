/**
 * Tính số đã bán và tồn kho theo SKU sàn / sản phẩm chính.
 */
import { getSkuCache, findMatchingSku } from './skuMatching.js';
import { state } from './state.js';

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

export function getProductSoldQty(sku, win) {
  if (!sku) return 0;
  return getSoldBySkuMap(win).get(sku) || 0;
}

export function getMasterStockStats(master, win) {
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

export function getProductStockStats(sku, win) {
  const initial = Math.max(0, Math.round(Number(sku.stock_initial ?? sku.stock ?? 0) || 0));
  const sold = getProductSoldQty(sku, win);
  const soldAllTime = win ? getProductSoldQty(sku) : sold;
  const remaining = initial - soldAllTime;
  return { initial, sold, soldAllTime, remaining };
}
