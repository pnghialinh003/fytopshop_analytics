/**
 * Kéo danh mục sản phẩm TikTok Shop.
 */
const storage = require('../../storage');
const { callTikTokApi } = require('./api');
const { detectPackQty } = require('./helpers');

async function syncProducts() {
  const existingDb = await storage.readDb();
  const shopExisting = (existingDb.skus || []).filter(s => s.shop_id === 'tiktok_api');
  const bySkuId = new Map(shopExisting.map(s => [String(s.sku_id), s]));
  const byProdId = new Map();
  for (const s of shopExisting) {
    const pid = String(s.product_id || '');
    if (!pid) continue;
    if (!byProdId.has(pid)) byProdId.set(pid, []);
    byProdId.get(pid).push(s);
  }

  const skus = [];
  let pageToken = '';
  for (let p = 0; p < 200; p++) {
    const data = await callTikTokApi(
      'POST',
      '/product/202309/products/search',
      { page_size: '50', ...(pageToken ? { page_token: pageToken } : {}) },
      { status: 'ACTIVATE' }
    );
    for (const prod of data?.products || []) {
      const pid = String(prod.id || '');
      if (!pid) continue;
      const pname = prod.title || 'Sản phẩm TikTok Shop';
      const existingForPid = byProdId.get(pid) || [];
      const prodSkus = Array.isArray(prod.skus) && prod.skus.length > 0 ? prod.skus : [null];

      for (const sk of prodSkus) {
        const sid = sk?.id ? String(sk.id) : pid;
        const variant = Array.isArray(sk?.sales_attributes)
          ? sk.sales_attributes.map(a => a.value_name || a.name || '').filter(Boolean).join(', ')
          : '';
        const prev = bySkuId.get(sid) || (existingForPid.length === 1 && !sk ? existingForPid[0] : existingForPid.find(x => x.model_id === sid || (variant && x.variant === variant)));
        const price = Math.round(Number(sk?.price?.sale_price || sk?.price?.tax_exclusive_price || prev?.price) || 0);
        skus.push({
          sku_id: prev ? String(prev.sku_id) : sid,
          product_id: pid,
          model_id: sk?.id ? String(sk.id) : (prev?.model_id || ''),
          seller_sku: sk?.seller_sku || prev?.seller_sku || '',
          name: pname,
          variant: variant || prev?.variant || '',
          shop_id: 'tiktok_api',
          price,
          master_id: prev?.master_id || '',
          pack_qty: prev?.pack_qty || detectPackQty(pname, variant),
          note: prev?.note || ''
        });
      }
    }
    pageToken = data?.next_page_token || '';
    if (!pageToken) break;
  }
  return skus;
}

module.exports = {
  syncProducts
};
