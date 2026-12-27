const path = require('path');
const ExcelJS = require('exceljs');

const TEMPLATE_PATH = path.join(__dirname, '..', 'assets', 'Mau_ban_hang_da_tien_te_template.xlsx');

const SHOP_META = {
  shopee_manual: { name: 'Shopee Mall', prefix: 'Mall', khCode: 'FYTO.KH160', khName: 'FYTO SHOPEE MALL' },
  shopee_api: { name: 'Shopee Thường', prefix: 'SHOP', khCode: 'FYTO.KH0004', khName: 'Shopee FYTO' },
  tiktok_api: { name: 'TikTok Shop', prefix: 'TIK', khCode: 'FYTO.KK037', khName: 'FYTO TIKTOK FYTO' }
};

const MISA_CATALOG = [
  { kw: 'tăm bông', code: 'HB0222', name: 'Tăm Bông Fyto+', isGift: true, unit: 'Hộp' },
  { kw: 'bàn chải', code: 'KK-08', name: 'Bàn chải cho bé từ 1-3 tuổi Dr.Obok', isGift: true, unit: 'Cái' },
  { kw: 'dr.obok', code: 'KK-08', name: 'Bàn chải cho bé từ 1-3 tuổi Dr.Obok', isGift: true, unit: 'Cái' },
  { kw: 'rhamnofit', code: 'HB0210', name: 'Thực phẩm bảo vế sức khỏe Rhamnofit 10 ml', isGift: false, unit: 'Hộp' },
  { kw: 'fytozinc', code: 'HB0209', name: 'Thực phẩm bảo vệ sức khỏe Fytozinc 100ml', isGift: false, unit: 'Hộp' },
  { kw: 'bronchokid', code: 'HB0206', name: 'Thực phẩm bảo vệ sức khỏe Bronchokid 100 ml', isGift: false, unit: 'Hộp' },
  { kw: 'appetit', code: 'HB0205', name: 'Thực phẩm bảo vệ sức khỏe Appetit+ 100 ml', isGift: false, unit: 'Hộp' },
  { kw: 'lactofibre', code: 'HB0211', name: 'Thực phẩm bảo vế sức khỏe Lactofibre 100ml', isGift: false, unit: 'Hộp' }
];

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

function isGiftText(prod, variant) {
  const p = normText(prod);
  const v = normText(variant);
  const txt = `${p} ${v}`;
  if (['hàng tặng', 'quà tặng', 'qùa tặng', 'tăm bông', 'bàn chải', 'dr.obok'].some(k => txt.includes(k))) return true;
  if (v && /(?:không\s*bán|\bgift\b)/i.test(v)) return true;
  return false;
}

function detectPackQty(prod, variant) {
  const txt = `${prod || ''} ${variant || ''}`;
  const patterns = [
    /combo\s*(\d+)/i,
    /bộ\s*(\d+)/i,
    /mua\s*(\d+)/i,
    /(\d+)\s*(?:hộp|chai|lọ|ống|tuýp|gói)\b/i,
    /\bx\s*(\d+)\b/i
  ];
  for (const re of patterns) {
    const m = txt.match(re);
    if (m) {
      const n = parseInt(m[1], 10);
      if (Number.isFinite(n) && n >= 2 && n <= 20) return n;
    }
  }
  return 1;
}

function mapCatalogByText(text) {
  const txt = normText(text);
  for (const entry of MISA_CATALOG) {
    if (txt.includes(entry.kw)) return entry;
  }
  return null;
}

function buildSkuMatcher(skus = []) {
  const byShop = new Map();
  for (const s of skus || []) {
    if (!s) continue;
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
    if (!byShop.has(sid)) byShop.set(sid, []);
    byShop.get(sid).push(entry);
  }

  function scoreEntry(entry, itSku, itProd, itClean, itVar, itPack) {
    const { skuIdNorm, modelIdNorm, sellerSkuNorm, prodIdNorm, skuNameNorm, skuCleanNorm, skuVarNorm, hasSpecificVariant, packQty } = entry;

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

    let packAdj = 0;
    if (itPack > 1) {
      packAdj = (packQty === itPack) ? 200 : -150;
    } else if (packQty > 1) {
      packAdj = -150;
    }

    if (itProd === skuNameNorm || (itClean && skuCleanNorm && itClean === skuCleanNorm)) {
      if (hasSpecificVariant) {
        if (!itVar) return 550 + packAdj;
        if (itVar === skuVarNorm) return 800 + packAdj;
        if (itVar.includes(skuVarNorm) || skuVarNorm.includes(itVar)) return 750 + packAdj;
        return 0;
      }
      return (itVar ? 600 : 780) + packAdj;
    }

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

  return function findMatchingSku(shopId, itSkuRaw, itProdRaw, itVarRaw) {
    const list = byShop.get(shopId || '');
    if (!list || list.length === 0) return null;
    const itSku = normText(itSkuRaw);
    const itProd = normText(itProdRaw);
    const itClean = normCleanName(itProdRaw);
    const itVar = normText(itVarRaw);
    const itPack = detectPackQty(itProdRaw, itVarRaw);

    let best = null;
    let bestScore = 0;
    for (const entry of list) {
      const baseSc = scoreEntry(entry, itSku, itProd, itClean, itVar, itPack);
      const sc = baseSc > 0 ? baseSc + entry.masterBonus : 0;
      if (sc > bestScore) {
        bestScore = sc;
        best = entry.sku;
        if (bestScore >= 1005) break;
      }
    }
    return best;
  };
}

function resolveMisaItem(shopId, it, findMatchingSku, masterById) {
  const prod = it.product || '';
  const variant = it.variant || '';
  const skuId = it.sku_id || '';

  const textMapped = mapCatalogByText(`${prod} ${variant}`);
  if (isGiftText(prod, variant) || (textMapped && textMapped.isGift)) {
    const gift = textMapped || { code: 'CHUA_CO_MA', name: String(prod || 'Hàng tặng'), isGift: true, unit: 'Cái' };
    return { ...gift, isGift: true, packQty: 1 };
  }

  // Ưu tiên khớp đúng SKU đã gắn Sản phẩm chính + Hệ số quy đổi (pack_qty) trong Database
  const matchedSku = findMatchingSku(shopId, skuId, prod, variant);
  const packQty = matchedSku
    ? Math.max(1, Math.round(Number(matchedSku.pack_qty) || 1))
    : detectPackQty(prod, variant);

  if (matchedSku && matchedSku.master_id && masterById.has(matchedSku.master_id)) {
    const master = masterById.get(matchedSku.master_id);
    const canonical = mapCatalogByText(`${master.name || ''} ${master.code || ''}`);
    if (canonical && !canonical.isGift) {
      return { ...canonical, isGift: false, packQty };
    }
    return {
      code: String(master.code || 'CHUA_CO_MA').trim() || 'CHUA_CO_MA',
      name: String(master.name || prod || 'Sản phẩm').trim(),
      isGift: false,
      unit: 'Hộp',
      packQty
    };
  }

  if (textMapped) {
    return { ...textMapped, isGift: false, packQty };
  }

  return { code: 'CHUA_CO_MA', name: String(prod || 'Sản phẩm'), isGift: false, unit: 'Hộp', packQty };
}

async function buildMisaPackedDayWorkbook(allOrders, targetDate, shopFilter = 'all', catalog = {}) {
  const ymd = String(targetDate || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
    throw new Error('Ngày xuất MISA không hợp lệ (định dạng YYYY-MM-DD).');
  }
  const [yyyy, mm, dd] = ymd.split('-');
  const ddmmyyyy = `${dd}/${mm}/${yyyy}`;
  const ddmmyyyyDash = `${dd}-${mm}-${yyyy}`;
  const ddmm = `${dd}${mm}`;

  const orders = (allOrders || []).filter((o) => {
    if (!o) return false;
    const pt = String(o.prepared_time || '').trim();
    if (!pt.startsWith(ymd)) return false;
    if (o.status === 'Đã hủy' || o.status === 'Hoàn trả') return false;
    if (shopFilter && shopFilter !== 'all' && o.shop_id !== shopFilter) return false;
    return Boolean(SHOP_META[o.shop_id]);
  });

  if (orders.length === 0) {
    throw new Error(`Không có đơn hàng nào ghi nhận đã đóng trong ngày ${ddmmyyyy}.`);
  }

  const findMatchingSku = buildSkuMatcher(catalog.skus || []);
  const masterById = new Map((catalog.masterProducts || []).map((m) => [m.id, m]));

  // Aggregate by (shop_id, isZeroVoucher, code, isPromo)
  const agg = new Map();
  const shopPaidCounts = { shopee_manual: 0, shopee_api: 0, tiktok_api: 0 };
  const shopZeroCounts = { shopee_manual: 0, shopee_api: 0, tiktok_api: 0 };

  const getBucket = (sid, isZeroVoucher, code, isPromo, name, unit) => {
    const key = `${sid}|${isZeroVoucher ? 'Z' : 'P'}|${code}|${isPromo ? '1' : '0'}`;
    if (!agg.has(key)) {
      agg.set(key, { sid, isZeroVoucher, code, isPromo, name, unit, qty: 0, amount: 0, discount: 0 });
    }
    return agg.get(key);
  };

  for (const o of orders) {
    const sid = o.shop_id;
    const items = (Array.isArray(o.items) && o.items.length > 0)
      ? o.items
      : [{ sku_id: o.sku_id || '', product: o.product, variant: '', qty: o.qty || 1, gmv: o.gmv || 0, orig_gmv: o.gmv || 0 }];
    const itemsGmvSum = items.reduce((sum, it) => sum + (Number(it.gmv) || 0), 0);
    const isZeroOrder = (Number(o.gmv) || 0) <= 0 && itemsGmvSum <= 0;

    if (isZeroOrder) {
      shopZeroCounts[sid] = (shopZeroCounts[sid] || 0) + 1;
      for (const it of items) {
        const qtyRaw = Math.max(1, Number(it.qty) || 1);
        const resolved = resolveMisaItem(sid, it, findMatchingSku, masterById);
        const qtyFinal = resolved.isGift ? qtyRaw : (qtyRaw * resolved.packQty);
        const b = getBucket(sid, true, resolved.code, true, resolved.name, resolved.unit);
        b.qty += qtyFinal;
      }
      continue;
    }

    shopPaidCounts[sid] = (shopPaidCounts[sid] || 0) + 1;
    const orderDisc = Number(o.discount) || 0;

    const mainItems = [];
    let giftGmvPool = 0;

    for (const it of items) {
      const qtyRaw = Math.max(1, Number(it.qty) || 1);
      const resolved = resolveMisaItem(sid, it, findMatchingSku, masterById);
      if (resolved.isGift) {
        giftGmvPool += Number(it.gmv) || 0;
        const b = getBucket(sid, false, resolved.code, true, resolved.name, resolved.unit);
        b.qty += qtyRaw;
      } else {
        mainItems.push({ it, resolved, qtyRaw });
      }
    }

    mainItems.forEach(({ it, resolved, qtyRaw }, idx) => {
      const qtyFinal = qtyRaw * resolved.packQty;
      let amt = 0;
      if (sid === 'tiktok_api') {
        amt = Number(it.orig_gmv) || Number(it.gmv) || 0;
      } else {
        amt = (Number(it.gmv) || 0) + (idx === 0 ? giftGmvPool : 0);
      }
      const disc = idx === 0 ? orderDisc : 0;
      const b = getBucket(sid, false, resolved.code, false, resolved.name, resolved.unit);
      b.qty += qtyFinal;
      b.amount += amt;
      b.discount += disc;
    });
  }

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(TEMPLATE_PATH);
  const ws = wb.getWorksheet('Ban hang');
  if (!ws) throw new Error('File mẫu MISA thiếu sheet "Ban hang".');

  while (ws.rowCount >= 9) {
    ws.spliceRows(9, 1);
  }

  let rowIdx = 9;
  const shopSequence = ['shopee_manual', 'shopee_api', 'tiktok_api'];
  let totalRows = 0;

  for (const sid of shopSequence) {
    const meta = SHOP_META[sid];
    const voucherSpecs = [
      {
        isZeroVoucher: false,
        docNo: `${meta.prefix}00001.${ddmm}`,
        reason: `Bán hàng ${meta.name} ngày ${ddmmyyyy} (gộp ${shopPaidCounts[sid] || 0} đơn chuẩn bị hàng)`
      },
      {
        isZeroVoucher: true,
        docNo: `${meta.prefix}00002.${ddmm}`,
        reason: `Đơn 0 đồng ${meta.name} ngày ${ddmmyyyy} (gộp ${shopZeroCounts[sid] || 0} đơn chuẩn bị hàng)`
      }
    ];

    for (const vSpec of voucherSpecs) {
      const rows = Array.from(agg.values())
        .filter(b => b.sid === sid && b.isZeroVoucher === vSpec.isZeroVoucher)
        .sort((a, b) => Number(a.isPromo) - Number(b.isPromo) || a.code.localeCompare(b.code));
      if (rows.length === 0) continue;

      const { docNo, reason } = vSpec;

      for (const rec of rows) {
        const r = rowIdx;
        const row = ws.getRow(r);
        const finalAmt = (rec.isPromo || vSpec.isZeroVoucher) ? 0 : Math.round(rec.amount);
        const finalDisc = (rec.isPromo || vSpec.isZeroVoucher) ? 0 : Math.round(rec.discount);

      row.getCell(1).value = 'Bán hàng hóa trong nước';
      row.getCell(2).value = 'Chưa thu tiền';
      row.getCell(3).value = 'Có';
      row.getCell(4).value = 'Không';
      row.getCell(6).value = ddmmyyyy;
      row.getCell(7).value = ddmmyyyy;
      row.getCell(8).value = docNo;
      row.getCell(9).value = docNo;
      row.getCell(14).value = meta.khCode;
      row.getCell(15).value = meta.khName;
      row.getCell(22).value = reason;
      row.getCell(24).value = 'FYTO.KK095';
      row.getCell(31).value = rec.code;
      row.getCell(33).value = rec.name;
      row.getCell(35).value = (rec.isPromo || finalAmt === 0) ? 'Có' : 'Không';

      const textAccounts = [
        [37, '131'], [38, '5111'], [49, '5111'], [58, '33311'],
        [72, '156'], [73, '632'], [74, '156']
      ];
      for (const [col, val] of textAccounts) {
        const cell = row.getCell(col);
        cell.value = val;
        cell.numFmt = '@';
      }

      row.getCell(39).value = rec.unit || 'Hộp';
      row.getCell(40).value = rec.qty;
      row.getCell(41).value = {
        formula: `IF(AN${r}>0,AP${r}/AN${r},0)`,
        result: rec.qty > 0 ? +(finalAmt / rec.qty).toFixed(2) : 0
      };
      row.getCell(42).value = finalAmt;
      if (finalDisc > 0) {
        row.getCell(46).value = finalDisc;
      }

        row.commit();
        rowIdx += 1;
        totalRows += 1;
      }
    }
  }

  const buffer = await wb.xlsx.writeBuffer();
  const filename = `Mẫu Bán hàng Misa ${ddmmyyyyDash}.xlsx`;
  return { buffer, filename, orderCount: orders.length, rowCount: totalRows };
}

module.exports = { buildMisaPackedDayWorkbook };
