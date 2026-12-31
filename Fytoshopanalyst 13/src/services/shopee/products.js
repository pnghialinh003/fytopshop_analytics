/**
 * Kéo danh mục sản phẩm Shopee.
 */
const storage = require('../../storage');
const { shopGet } = require('./api');
const { detectPackQty } = require('./helpers');

async function syncProducts(shopSlot) {
  const existingDb = await storage.readDb();
  const shopExisting = (existingDb.skus || []).filter(s => s.shop_id === shopSlot);
  const bySkuId = new Map(shopExisting.map(s => [String(s.sku_id), s]));
  const byProdId = new Map();
  for (const s of shopExisting) {
    const pid = String(s.product_id || '');
    if (!pid) continue;
    if (!byProdId.has(pid)) byProdId.set(pid, []);
    byProdId.get(pid).push(s);
  }

  const itemIds = [];
  let offset = 0;
  for (let p = 0; p < 10; p++) {
    const listResp = await shopGet(shopSlot, '/api/v2/product/get_item_list', {
      offset: String(offset), page_size: '100', item_status: 'NORMAL'
    });
    const batch = (listResp.item || []).map(x => x.item_id);
    itemIds.push(...batch);
    if (!listResp.has_next_page || batch.length === 0) break;
    offset = listResp.next_offset || (offset + batch.length);
  }
  if (!itemIds.length) return [];

  const skus = [];
  for (let i = 0; i < itemIds.length; i += 50) {
    const infoResp = await shopGet(shopSlot, '/api/v2/product/get_item_base_info', {
      item_id_list: itemIds.slice(i, i + 50).join(',')
    });
    for (const it of infoResp.item_list || []) {
      const pid = String(it.item_id);
      const itemName = it.item_name || 'Sản phẩm Shopee';
      const existingForPid = byProdId.get(pid) || [];

      if (it.has_model) {
        try {
          const mResp = await shopGet(shopSlot, '/api/v2/product/get_model_list', { item_id: pid });
          const tiers = mResp.tier_variation || [];
          const models = mResp.model || [];
          if (models.length > 0) {
            for (const m of models) {
              const mid = String(m.model_id);
              const tierIdx = Array.isArray(m.tier_index) ? m.tier_index : [];
              const variant = tierIdx.map((ti, idx) => tiers[idx]?.option_list?.[ti]?.option || '').filter(Boolean).join(', ');
              const prev = bySkuId.get(mid) || existingForPid.find(s => String(s.model_id) === mid || (variant && s.variant === variant));
              skus.push({
                sku_id: prev ? String(prev.sku_id) : mid,
                product_id: pid,
                model_id: mid,
                seller_sku: m.model_sku || prev?.seller_sku || '',
                name: itemName,
                variant: variant || prev?.variant || '',
                shop_id: shopSlot,
                price: Math.round(Number(m.price_info?.[0]?.current_price) || Number(prev?.price) || 0),
                master_id: prev?.master_id || '',
                pack_qty: prev?.pack_qty || detectPackQty(itemName, variant),
                note: prev?.note || ''
              });
            }
            continue;
          }
        } catch (_e) {}
      }

      // Single-variant product: reuse existing mapped row for this product_id so we never create unmapped duplicates
      const prev = bySkuId.get(pid) || (existingForPid.length === 1 ? existingForPid[0] : existingForPid.find(s => s.master_id)) || null;
      skus.push({
        sku_id: prev ? String(prev.sku_id) : pid,
        product_id: pid,
        model_id: prev?.model_id || '',
        seller_sku: it.item_sku || prev?.seller_sku || '',
        name: itemName,
        variant: prev?.variant || '',
        shop_id: shopSlot,
        price: Math.round(Number(it.price_info?.[0]?.current_price) || Number(prev?.price) || 0),
        master_id: prev?.master_id || '',
        pack_qty: prev?.pack_qty || detectPackQty(itemName, prev?.variant || ''),
        note: prev?.note || ''
      });
    }
  }
  return skus;
}

module.exports = {
  syncProducts
};
