/**
 * Đọc toàn bộ dữ liệu cho trang web.
 */
const { useSupabase, fetchAllRows } = require('./supabase');
const { readLocalDb } = require('./localDb');

async function readDb() {
  if (!useSupabase) return readLocalDb();

  const [mpData, skuData, ordData, itemData, recData, chanData, tokData, mktData] = await Promise.all([
    fetchAllRows('master_products', 'id', 'code', true),
    fetchAllRows('skus', 'sku_id'),
    fetchAllRows('orders', 'order_id', 'time', false),
    fetchAllRows('order_items', 'id'),
    fetchAllRows('daily_records', 'id', 'date', false),
    fetchAllRows('channel_revenue_summary', 'id'),
    fetchAllRows('shop_tokens', 'shop_id'),
    fetchAllRows('marketing_logs', 'id', 'date', false).catch((err) => {
      // Chỉ bỏ qua khi chưa tạo bảng; lỗi khác phải báo ra, không được âm thầm coi chi phí quảng cáo là 0
      if (/does not exist|schema cache|could not find/i.test(err.message)) return [];
      throw err;
    })
  ]);

  // Group order_items back onto each order
  const itemsByOrder = new Map();
  for (const it of itemData || []) {
    if (!itemsByOrder.has(it.order_id)) itemsByOrder.set(it.order_id, []);
    itemsByOrder.get(it.order_id).push({
      sku_id: it.sku_id || '',
      product: it.product_name,
      variant: it.variant || '',
      qty: Number(it.qty) || 1,
      gmv: Number(it.line_gmv) || 0,
      orig_gmv: Number(it.orig_gmv) || 0
    });
  }

  const orders = (ordData || []).map(o => {
    const items = itemsByOrder.get(o.order_id) || [];
    const first = items[0] || {};
    return {
      order_id: o.order_id,
      shop_id: o.shop_id,
      time: o.time,
      paid_time: o.paid_time || '',
      prepared_time: o.prepared_time || '',
      customer: o.customer || '',
      sku_id: first.sku_id || '',
      product: first.product || '',
      qty: items.reduce((s, it) => s + (it.qty || 1), 0) || 1,
      items,
      source: o.source || '',
      status: o.status,
      cancel_reason: o.cancel_reason || '',
      gmv: Number(o.gmv) || 0,
      discount: Number(o.seller_discount) || 0,
      seller_discount: Number(o.seller_discount) || 0,
      fixed_fee: Number(o.fixed_fee) || 0,
      pay_fee: Number(o.pay_fee) || 0,
      service_fee: Number(o.service_fee) || 0,
      aff_fee: Number(o.aff_fee) || 0
    };
  });

  const channelSummary = {};
  const splitRows = [];
  for (const c of chanData || []) {
    const pLabel = c.period_label || 'latest';
    if (String(c.shop_id || '').endsWith('_split') || String(pLabel).endsWith('__split')) {
      splitRows.push(c);
      continue;
    }
    const key = pLabel === 'latest' ? c.shop_id : `${c.shop_id}__${pLabel}`;
    channelSummary[key] = {
      product_card: Number(c.product_card) || 0,
      video: Number(c.video) || 0,
      live: Number(c.live) || 0,
      affiliate: Number(c.affiliate) || 0,
      ads: Number(c.ads) || 0
    };
  }
  for (const s of splitRows) {
    const baseShop = String(s.shop_id).replace(/_split$/, '');
    const pLabel = String(s.period_label || 'latest').replace(/__split$/, '') || 'latest';
    const key = pLabel === 'latest' ? baseShop : `${baseShop}__${pLabel}`;
    if (channelSummary[key]) {
      channelSummary[key].live_aff = Number(s.live) || 0;
      channelSummary[key].live_seller = Number(s.video) || 0;
      channelSummary[key].video_aff = Number(s.affiliate) || 0;
      channelSummary[key].video_seller = Number(s.product_card) || 0;
    }
  }

  const tokens = { shopee_api: null, shopee_manual: null, tiktok_api: null, tiktok_ads: null };
  const lastSync = { shopee_api: 'Chưa kết nối', shopee_manual: 'Chưa kết nối', tiktok_api: 'Chưa kết nối', tiktok_ads: 'Chưa kết nối' };
  for (const row of tokData || []) {
    if (String(row.shop_id || '').startsWith('__')) continue;
    tokens[row.shop_id] = {
      shop_id: row.external_shop_id ? Number(row.external_shop_id) : undefined,
      access_token: row.access_token,
      refresh_token: row.refresh_token,
      shop_cipher: row.shop_cipher,
      expire_at: row.expire_at ? Number(row.expire_at) : 0,
      updated_at: row.updated_at
    };
    lastSync[row.shop_id] = row.last_sync_label || 'Chưa kết nối';
  }

  return {
    tokens,
    lastSync,
    masterProducts: (mpData || []).map(m => ({ ...m, unit: 'Hộp' })),
    skus: (skuData || []).map(s => ({
      ...s,
      price: Number(s.price) || 0,
      pack_qty: Number(s.pack_qty) || 1,
      master_id: s.master_id || ''
    })),
    orders,
    records: recData || [],
    channelSummary,
    marketingLogs: (() => {
      const raw = Array.isArray(mktData) ? mktData : [];
      const apiBest = new Map();
      const others = [];
      for (const l of raw) {
        if (!l) continue;
        const isApiDaily = String(l.id || '').startsWith('ads_api_') || String(l.campaign || '') === 'Tổng Shopee Ads theo ngày (API)';
        if (isApiDaily && l.shop_id && l.date) {
          const k = `${l.shop_id}_${l.date}`;
          const prev = apiBest.get(k);
          const curScore = (Number(l.spend) || 0) + (Number(l.revenue) || 0) * 0.001;
          const prevScore = prev ? ((Number(prev.spend) || 0) + (Number(prev.revenue) || 0) * 0.001) : -1;
          const curUpd = String(l.updated_at || '');
          const prevUpd = prev ? String(prev.updated_at || '') : '';
          if (!prev || curScore > prevScore || (curScore === prevScore && curUpd >= prevUpd)) {
            apiBest.set(k, { ...l, id: `ads_api_${l.shop_id}_${l.date}` });
          }
        } else {
          others.push(l);
        }
      }
      return [...apiBest.values(), ...others].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    })()
  };
}

module.exports = {
  readDb
};
