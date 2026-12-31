/**
 * Nhập file sản phẩm mass_update_basic_info_*.xlsx (chỉ lấy Mã Sản phẩm & Tên Sản phẩm).
 */
import { Store } from '../store/index.js';
import { toNum } from './parseHelpers.js';

function parseShopeeStockText(v) {
  if (typeof v === 'number') return isFinite(v) ? Math.round(v) : 0;
  const s = String(v || '').trim().toLowerCase().replace(/,/g, '.');
  if (!s) return 0;
  const km = s.match(/^([\d.]+)\s*k$/);
  if (km) return Math.round(Number(km[1]) * 1000);
  const n = Number(s.replace(/[^0-9.-]/g, ''));
  return isFinite(n) ? Math.round(n) : 0;
}

export function importProductsXlsx(arrayBuffer, shopId) {
  if (typeof XLSX === 'undefined') throw new Error('Thư viện Excel chưa sẵn sàng.');
  const wb = XLSX.read(new Uint8Array(arrayBuffer), { type: 'array' });

  // Pick best sheet containing product headers (handles Shopee, TikTok Template, and custom sheets)
  let chosenSheet = wb.SheetNames[0];
  let aoa = [];
  let headerIdx = -1;
  let colIdx = {};

  const findHeaderInAoa = (rows) => {
    for (let i = 0; i < Math.min(rows.length, 15); i++) {
      const cells = (rows[i] || []).map(c => String(c || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim());
      const iProdId = cells.findIndex(c =>
        c === 'et_title_product_id' || c === 'product id' || c === 'mã sản phẩm' ||
        c.includes('id sản phẩm') || c.includes('product_id')
      );
      const iName = cells.findIndex(c =>
        c === 'et_title_product_name' || c === 'product name' || c === 'tên sản phẩm' ||
        c.includes('tên sản phẩm') || c.includes('product_name')
      );
      if (iProdId >= 0 && iName >= 0) {
        return {
          headerIdx: i,
          colIdx: {
            productId: iProdId,
            modelId: cells.findIndex(c =>
              c === 'et_title_variation_id' || c === 'sku id' || c === 'model id' ||
              c.includes('model id') || c.includes('mã phân loại') || c.includes('variation_id')
            ),
            name: iName,
            variant: cells.findIndex(c =>
              c === 'et_title_variation_name' || c === 'tên phân loại' || c === 'phân loại hàng' ||
              c === 'variation' || c === 'option' ||
              (c.includes('phân loại') && !c.includes('mã') && !c.includes('sku')) ||
              (c.includes('variation') && !c.includes('id') && !c.includes('sku') && !c.includes('price') && !c.includes('stock'))
            ),
            sellerSku: cells.findIndex(c =>
              c === 'et_title_variation_sku' || c === 'seller sku' || c === 'sku' || c === 'sku phân loại hàng'
            ),
            parentSku: cells.findIndex(c =>
              c === 'et_title_parent_sku' || c === 'sku sản phẩm'
            ),
            price: cells.findIndex(c =>
              c === 'et_title_variation_price' || c === 'giá' || c === 'price' ||
              c.includes('giá bán') || c.includes('retail price')
            ),
            stockNum: cells.findIndex(c =>
              c === 'et_title_variation_stock' || c === 'số lượng' || c === 'quantity' || c === 'stock' ||
              (c.includes('tồn kho') && c.includes('số lượng'))
            ),
            stockDisp: cells.findIndex(c => c.includes('tồn kho') && !c.includes('số lượng')),
            note: cells.findIndex(c => c.includes('ghi chú'))
          }
        };
      }
    }
    return null;
  };

  const preferredOrder = [
    ...wb.SheetNames.filter(n => /sản phẩm|template|product|sheet1/i.test(n)),
    ...wb.SheetNames.filter(n => !/sản phẩm|template|product|sheet1/i.test(n))
  ];
  for (const sn of preferredOrder) {
    const candidateAoa = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, defval: '' });
    const found = findHeaderInAoa(candidateAoa);
    if (found) {
      chosenSheet = sn;
      aoa = candidateAoa;
      headerIdx = found.headerIdx;
      colIdx = found.colIdx;
      break;
    }
  }
  if (!aoa.length) {
    chosenSheet = wb.SheetNames[0];
    aoa = XLSX.utils.sheet_to_json(wb.Sheets[chosenSheet], { header: 1, defval: '' });
  }

  // Auto-detect target shop from Shopee mass_update metadata (Row 2) or TikTok headers
  let targetShop = shopId;
  const metaText = aoa.slice(0, 4).map(r => (r || []).join(' ')).join(' ');
  if (metaText.includes('1148255286')) targetShop = 'shopee_api';
  else if (metaText.includes('760725242')) targetShop = 'shopee_manual';
  else if (/tiktok|product id.*product name/i.test(metaText) && !metaText.includes('et_title_product_id')) {
    if (wb.SheetNames.some(n => /template/i.test(n)) || /category|product description|seller sku/i.test(metaText)) {
      targetShop = 'tiktok_api';
    }
  }

  let count = 0;

  if (headerIdx >= 0) {
    for (let i = headerIdx + 1; i < aoa.length; i++) {
      const row = aoa[i] || [];
      const prodId = String(row[colIdx.productId] || '').trim();
      const pname = String(row[colIdx.name] || '').trim();
      if (!prodId || !pname || !/^\d+$/.test(prodId)) continue;

      const modelId = colIdx.modelId >= 0 ? String(row[colIdx.modelId] || '').trim() : '';
      const variant = colIdx.variant >= 0 ? String(row[colIdx.variant] || '').trim() : '';
      const sellerSku = (colIdx.sellerSku >= 0 ? String(row[colIdx.sellerSku] || '').trim() : '') ||
                        (colIdx.parentSku >= 0 ? String(row[colIdx.parentSku] || '').trim() : '');
      const price = colIdx.price >= 0 ? Math.round(toNum(row[colIdx.price])) : 0;
      let stockInit = 0;
      if (colIdx.stockNum >= 0 && row[colIdx.stockNum] !== '' && row[colIdx.stockNum] !== null && row[colIdx.stockNum] !== undefined) {
        stockInit = parseShopeeStockText(row[colIdx.stockNum]);
      } else if (colIdx.stockDisp >= 0) {
        stockInit = parseShopeeStockText(row[colIdx.stockDisp]);
      }
      const note = colIdx.note >= 0 ? String(row[colIdx.note] || '').trim() : '';
      const uniqueKey = modelId || prodId;

      const existing = Store.state.data.skus.find(s =>
        s.shop_id === targetShop && (
          (modelId && (s.model_id === modelId || s.sku_id === modelId)) ||
          (!modelId && s.product_id === prodId && (s.variant || '') === variant)
        )
      );
      if (existing) {
        existing.product_id = prodId;
        existing.model_id = modelId || existing.model_id || '';
        existing.sku_id = uniqueKey;
        if (sellerSku) existing.seller_sku = sellerSku;
        existing.name = pname;
        if (variant) existing.variant = variant;
        if (price > 0) existing.price = price;
        if (stockInit > 0) existing.stock_initial = stockInit;
        if (note) existing.note = note;
      } else {
        Store.state.data.skus.push({
          sku_id: uniqueKey,
          product_id: prodId,
          model_id: modelId,
          seller_sku: sellerSku,
          name: pname,
          variant,
          shop_id: targetShop,
          price,
          stock_initial: stockInit,
          note,
          master_id: '',
          pack_qty: Store.detectPackQty(pname, variant),
          sold: 0
        });
      }
      count++;
    }
  } else {
    // Fallback: Shopee mass_update_basic_info format without detected header
    for (let i = 0; i < aoa.length; i++) {
      const pid = String(aoa[i][0] || '').trim();
      const pname = String(aoa[i][2] || '').trim();
      if (!pid || !pname || !/^\d+$/.test(pid)) continue;
      const existing = Store.state.data.skus.find(s => s.sku_id === pid && s.shop_id === targetShop);
      if (existing) {
        existing.name = pname;
      } else {
        Store.state.data.skus.push({ sku_id: pid, product_id: pid, model_id: '', seller_sku: '', name: pname, variant: '', shop_id: targetShop, stock_initial: 0, price: 0, note: '', master_id: '', pack_qty: Store.detectPackQty(pname, ''), sold: 0 });
      }
      count++;
    }
  }

  Store.saveData(Store.state.data);
  return count;
}
