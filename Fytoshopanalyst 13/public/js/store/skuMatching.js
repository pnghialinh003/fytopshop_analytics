/**
 * Ghép dòng hàng trong đơn với mã SKU, nhận diện combo và quà tặng.
 */
import { state } from './state.js';

let _skuCache = null;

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

export function getSkuCache() {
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

export function isGiftItem(itProdRaw, itVarRaw) {
  const p = normText(itProdRaw);
  const v = normText(itVarRaw);
  if (v && /(?:hàng\s*tặng|quà\s*tặng|qùa\s*tặng|không\s*bán|\bgift\b)/i.test(v)) return true;
  if (p && /(?:\[\s*(?:hàng|quà|qùa)\s*tặng|^(?:hàng|quà|qùa)\s*tặng|(?:hàng|quà|qùa)\s*tặng\s*không\s*bán)/i.test(p)) return true;
  return false;
}

export function findMatchingSku(shopId, itSkuRaw, itProdRaw, itVarRaw) {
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

export function detectPackQty(name, variant) {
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

export function clearSkuCache() {
  _skuCache = null;
}
