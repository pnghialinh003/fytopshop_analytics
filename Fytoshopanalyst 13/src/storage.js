const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

const SUPABASE_URL = (process.env.SUPABASE_URL || '').trim().replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const useSupabase = Boolean(SUPABASE_URL && SUPABASE_KEY);

const supabase = useSupabase
  ? createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } })
  : null;

function isUsingSupabase() {
  return useSupabase;
}

function emptyLocalDb() {
  return {
    tokens: { shopee_api: null, shopee_manual: null, tiktok_api: null, tiktok_ads: null },
    lastSync: { shopee_api: 'Chưa kết nối', shopee_manual: 'Chưa kết nối', tiktok_api: 'Chưa kết nối', tiktok_ads: 'Chưa kết nối' },
    masterProducts: [],
    skus: [],
    orders: [],
    records: [],
    channelSummary: {},
    marketingLogs: []
  };
}

function ensureLocalDb() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(emptyLocalDb(), null, 2), 'utf8');
  }
}

function readLocalDb() {
  ensureLocalDb();
  const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  return { ...emptyLocalDb(), ...parsed };
}

function writeLocalDb(data) {
  ensureLocalDb();
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf8');
}

let _orderWriteChain = Promise.resolve();
function withOrderWriteLock(fn) {
  const run = _orderWriteChain.then(fn, fn);
  _orderWriteChain = run.catch(() => {});
  return run;
}

function hasRealOrderItems(o) {
  if (!o || !Array.isArray(o.items) || o.items.length === 0) return false;
  if (o.items.length === 1) {
    const only = o.items[0] || {};
    const name = String(only.product || '').trim();
    if (!name || name === 'Sản phẩm') return false;
  }
  return o.items.some((it) => {
    const name = String((it && it.product) || '').trim();
    return name && name !== 'Sản phẩm';
  });
}

async function fetchAllRows(table, orderCol = null, ascending = true, pageSize = 1000) {
  const all = [];
  for (let from = 0; from < 50000; from += pageSize) {
    let q = supabase.from(table).select('*').range(from, from + pageSize - 1);
    if (orderCol) q = q.order(orderCol, { ascending });
    const { data, error } = await q;
    if (error) throw new Error(`Supabase ${table}: ${error.message}`);
    if (!data || data.length === 0) break;
    all.push(...data);
    if (data.length < pageSize) break;
  }
  return all;
}

async function readDb() {
  if (!useSupabase) return readLocalDb();

  const [mpData, skuData, ordData, itemData, recData, chanData, tokData, mktData] = await Promise.all([
    fetchAllRows('master_products', 'code', true),
    fetchAllRows('skus', 'sku_id', true),
    fetchAllRows('orders', 'time', false),
    fetchAllRows('order_items', 'id', true),
    fetchAllRows('daily_records', 'date', false),
    fetchAllRows('channel_revenue_summary'),
    fetchAllRows('shop_tokens'),
    fetchAllRows('marketing_logs', 'date', false).catch(() => [])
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
    masterProducts: mpData || [],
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

async function batchUpsert(table, rows, onConflict) {
  if (!rows.length) return;
  const CHUNK = 300;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const chunk = rows.slice(i, i + CHUNK);
    const { error } = await supabase.from(table).upsert(chunk, { onConflict });
    if (error) throw new Error(`Supabase upsert ${table}: ${error.message}`);
  }
}

async function syncFullState(payload) {
  const now = new Date().toISOString();
  if (!useSupabase) {
    const db = readLocalDb();
    if (Array.isArray(payload.masterProducts)) db.masterProducts = payload.masterProducts;
    if (Array.isArray(payload.skus)) db.skus = payload.skus;
    if (Array.isArray(payload.orders)) db.orders = payload.orders;
    if (Array.isArray(payload.records)) db.records = payload.records;
    if (payload.channelSummary && typeof payload.channelSummary === 'object') db.channelSummary = payload.channelSummary;
    if (Array.isArray(payload.marketingLogs)) db.marketingLogs = payload.marketingLogs;
    writeLocalDb(db);
    return { ok: true, mode: 'local_json' };
  }

  // 1. master_products
  if (Array.isArray(payload.masterProducts)) {
    const mpRows = payload.masterProducts.filter(m => m && m.id).map(m => ({
      id: String(m.id),
      code: String(m.code || m.id),
      name: String(m.name || ''),
      unit: String(m.unit || 'Hộp'),
      stock_initial: Math.max(0, Math.round(Number(m.stock_initial) || 0)),
      updated_at: now
    }));
    await batchUpsert('master_products', mpRows, 'id');
  }

  // 2. skus
  if (Array.isArray(payload.skus) && payload.skus.length > 0) {
    let validMasterIds;
    if (Array.isArray(payload.masterProducts)) {
      validMasterIds = new Set(payload.masterProducts.map(m => String(m.id)));
    } else {
      const mpRes = await supabase.from('master_products').select('id');
      validMasterIds = new Set((mpRes.data || []).map(m => String(m.id)));
    }
    const skuRows = payload.skus.filter(s => s && s.sku_id).map(s => ({
      sku_id: String(s.sku_id),
      shop_id: String(s.shop_id || 'shopee_manual'),
      product_id: String(s.product_id || s.sku_id),
      model_id: s.model_id ? String(s.model_id) : null,
      name: String(s.name || ''),
      variant: String(s.variant || ''),
      price: Number(s.price) || 0,
      master_id: (s.master_id && validMasterIds.has(String(s.master_id))) ? String(s.master_id) : null,
      pack_qty: Math.max(1, Math.round(Number(s.pack_qty) || 1)),
      note: String(s.note || ''),
      updated_at: now
    }));
    await batchUpsert('skus', skuRows, 'sku_id');
  }

  // 3. orders + order_items
  if (Array.isArray(payload.orders) && payload.orders.length > 0) {
    const validSkuIds = new Set((payload.skus || []).map(s => String(s.sku_id)));
    const ordRows = payload.orders.filter(o => o && o.order_id).map(o => {
      const dateStr = String(o.time || '').slice(0, 10);
      return {
        order_id: String(o.order_id),
        shop_id: String(o.shop_id || 'shopee_manual'),
        time: String(o.time || ''),
        paid_time: String(o.paid_time || ''),
        prepared_time: String(o.prepared_time || ''),
        order_date: /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : null,
        customer: String(o.customer || ''),
        source: String(o.source || ''),
        status: String(o.status || 'Đang giao'),
        cancel_reason: String(o.cancel_reason || ''),
        gmv: Number(o.gmv) || 0,
        seller_discount: Number(o.seller_discount ?? o.discount ?? 0) || 0,
        fixed_fee: Number(o.fixed_fee) || 0,
        pay_fee: Number(o.pay_fee) || 0,
        service_fee: Number(o.service_fee) || 0,
        aff_fee: Number(o.aff_fee) || 0,
        updated_at: now
      };
    });
    const optionalCols = ['prepared_time', 'paid_time', 'seller_discount'];
    let rowsToUpsert = ordRows;
    for (let attempt = 0; attempt <= optionalCols.length; attempt++) {
      try {
        await batchUpsert('orders', rowsToUpsert, 'order_id');
        break;
      } catch (e) {
        const msg = String(e.message || '');
        const missing = optionalCols.filter(col => msg.includes(col) && rowsToUpsert.some(r => col in r));
        if (missing.length === 0) throw e;
        rowsToUpsert = rowsToUpsert.map(r => {
          const copy = { ...r };
          for (const col of missing) delete copy[col];
          return copy;
        });
      }
    }

    // Safely refresh order_items ONLY for orders carrying real item details (never overwrite real items with 'Sản phẩm' x1)
    // Serialized via lock & executed in paired 50-order delete+insert chunks to prevent race-condition data loss.
    const ordersWithRealItems = payload.orders.filter((o) => o && o.order_id && hasRealOrderItems(o));
    if (ordersWithRealItems.length > 0) {
      await withOrderWriteLock(async () => {
        for (let i = 0; i < ordersWithRealItems.length; i += 50) {
          const batchOrders = ordersWithRealItems.slice(i, i + 50);
          const batchIds = batchOrders.map((o) => String(o.order_id));
          const itemRows = [];
          for (const o of batchOrders) {
            for (const it of o.items) {
              const sid = it.sku_id ? String(it.sku_id) : null;
              itemRows.push({
                order_id: String(o.order_id),
                shop_id: String(o.shop_id || 'shopee_manual'),
                sku_id: (sid && validSkuIds.has(sid)) ? sid : null,
                product_name: String(it.product || 'Sản phẩm'),
                variant: String(it.variant || ''),
                qty: Math.max(1, Math.round(Number(it.qty) || 1)),
                line_gmv: Number(it.gmv) || 0,
                orig_gmv: Number(it.orig_gmv) || 0
              });
            }
          }
          if (itemRows.length === 0) continue;
          const { error: delErr } = await supabase.from('order_items').delete().in('order_id', batchIds);
          if (delErr) throw new Error(`Supabase delete order_items: ${delErr.message}`);
          const { error: insErr } = await supabase.from('order_items').insert(itemRows);
          if (insErr) {
            if (String(insErr.message || '').includes('orig_gmv')) {
              const { error: err2 } = await supabase.from('order_items').insert(itemRows.map(({ orig_gmv, ...rest }) => rest));
              if (err2) throw new Error(`Supabase insert order_items: ${err2.message}`);
            } else {
              throw new Error(`Supabase insert order_items: ${insErr.message}`);
            }
          }
        }
      });
    }
  }

  // 4. daily_records
  if (Array.isArray(payload.records)) {
    const recRows = payload.records.filter(r => r && r.date && r.shop_id).map(r => ({
      id: `${r.shop_id}_${r.date}`,
      shop_id: String(r.shop_id),
      date: r.date,
      gmv: Number(r.gmv) || 0,
      fixed_fee: Number(r.fixed_fee) || 0,
      pay_fee: Number(r.pay_fee) || 0,
      service_fee: Number(r.service_fee) || 0,
      platform_fee: Number(r.platform_fee) || 0,
      affiliate_commission: Number(r.affiliate_commission) || 0,
      ad_spend: Number(r.ad_spend) || 0,
      ad_revenue: Number(r.ad_revenue) || 0,
      orders_completed: Math.round(Number(r.orders_completed) || 0),
      orders_cancelled_returned: Math.round(Number(r.orders_cancelled_returned) || 0),
      units_sold: Math.round(Number(r.units_sold) || 0),
      impressions: Math.round(Number(r.impressions) || 0),
      clicks: Math.round(Number(r.clicks) || 0),
      sessions: Math.round(Number(r.sessions) || 0),
      unique_visitors: Math.round(Number(r.unique_visitors) || 0),
      repeat_buyers: Math.round(Number(r.repeat_buyers) || 0),
      sla_on_time_rate: Number(r.sla_on_time_rate) || 100,
      updated_at: now
    }));
    await batchUpsert('daily_records', recRows, 'id');
  }

  // 5. channel_revenue_summary (lưu được theo ngày YYYY-MM-DD, tháng YYYY-MM, và tách LIVE/Video TikTok)
  if (payload.channelSummary && typeof payload.channelSummary === 'object') {
    const chanRows = [];
    for (const [rawKey, v] of Object.entries(payload.channelSummary)) {
      if (!v || typeof v !== 'object') continue;
      const parts = String(rawKey).split('__');
      const shopId = parts[0];
      if (!shopId || shopId.endsWith('_split')) continue;
      const periodLabel = parts[1] || 'latest';
      chanRows.push({
        id: `${shopId}_${periodLabel}`,
        shop_id: shopId,
        period_label: periodLabel,
        product_card: Number(v.product_card) || 0,
        video: Number(v.video) || 0,
        live: Number(v.live) || 0,
        affiliate: Number(v.affiliate) || 0,
        ads: Number(v.ads) || 0,
        updated_at: now
      });
      if (v.live_aff !== undefined || v.live_seller !== undefined || v.video_aff !== undefined || v.video_seller !== undefined) {
        // Giữ shop_id hợp lệ theo khóa ngoại shops(shop_id), đánh dấu split ở id & period_label
        chanRows.push({
          id: `${shopId}_split_${periodLabel}`,
          shop_id: shopId,
          period_label: `${periodLabel}__split`,
          live: Number(v.live_aff) || 0,
          video: Number(v.live_seller) || 0,
          affiliate: Number(v.video_aff) || 0,
          product_card: Number(v.video_seller) || 0,
          ads: 0,
          updated_at: now
        });
      }
    }
    await batchUpsert('channel_revenue_summary', chanRows, 'id');
  }

    // 6. marketing_logs
  if (Array.isArray(payload.marketingLogs)) {
    const mktRows = payload.marketingLogs.filter(m => m && m.id && m.date).map(m => ({
      id: String(m.id),
      date: m.date,
      shop_id: String(m.shop_id || 'shopee_manual'),
      channel: String(m.channel || 'Shopee Ads'),
      campaign: String(m.campaign || ''),
      product_id: String(m.product_id || ''),
      status: String(m.status || ''),
      bid_type: String(m.bid_type || ''),
      impressions: Math.round(Number(m.impressions) || 0),
      clicks: Math.round(Number(m.clicks) || 0),
      add_to_cart: Math.round(Number(m.add_to_cart) || 0),
      conversions: Math.round(Number(m.conversions) || 0),
      sold_units: Math.round(Number(m.sold_units) || 0),
      spend: Number(m.spend) || 0,
      revenue: Number(m.revenue) || 0,
      direct_revenue: Number(m.direct_revenue) || 0,
      note: String(m.note || ''),
      updated_at: now
    }));
    await batchUpsert('marketing_logs', mktRows, 'id');
  }

  return { ok: true, mode: 'supabase' };
}

async function saveToken(shopId, tokenPayload) {
  if (!useSupabase) {
    const db = readLocalDb();
    db.tokens[shopId] = { ...tokenPayload, updated_at: new Date().toISOString() };
    if (tokenPayload.last_sync_label) db.lastSync[shopId] = tokenPayload.last_sync_label;
    writeLocalDb(db);
    return db.tokens[shopId];
  }
  if (shopId === 'tiktok_ads') {
    await supabase.from('shops').upsert(
      { shop_id: 'tiktok_ads', name: 'TikTok Ads & GMV Max', platform: 'TikTokAds' },
      { onConflict: 'shop_id' }
    );
  }
  const extId = tokenPayload.external_shop_id
    ? String(tokenPayload.external_shop_id)
    : (tokenPayload.shop_id ? String(tokenPayload.shop_id) : null);
  const row = {
    shop_id: shopId,
    external_shop_id: extId,
    access_token: tokenPayload.access_token || null,
    refresh_token: tokenPayload.refresh_token || null,
    shop_cipher: tokenPayload.shop_cipher || null,
    expire_at: tokenPayload.expire_at ? Number(tokenPayload.expire_at) : null,
    updated_at: new Date().toISOString()
  };
  if (tokenPayload.last_sync_label) row.last_sync_label = String(tokenPayload.last_sync_label);
  const { error } = await supabase.from('shop_tokens').upsert(row, { onConflict: 'shop_id' });
  if (error) throw new Error(`Supabase saveToken: ${error.message}`);
  return tokenPayload;
}

async function getToken(shopId) {
  if (!useSupabase) return readLocalDb().tokens[shopId] || null;
  const { data, error } = await supabase.from('shop_tokens').select('*').eq('shop_id', shopId).maybeSingle();
  if (error) throw new Error(`Supabase getToken: ${error.message}`);
  if (!data || !data.access_token) return null;
  return {
    shop_id: data.external_shop_id ? Number(data.external_shop_id) : undefined,
    external_shop_id: data.external_shop_id || '',
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    shop_cipher: data.shop_cipher,
    expire_at: data.expire_at ? Number(data.expire_at) : 0,
    updated_at: data.updated_at
  };
}

async function upsertDailyRecords(newRecords) {
  return syncFullState({ records: newRecords });
}

async function upsertOrders(newOrders) {
  return syncFullState({ orders: newOrders });
}

async function deleteRecordById(id) {
  if (!useSupabase) {
    const db = readLocalDb();
    db.records = db.records.filter(r => r.id !== id);
    writeLocalDb(db);
    return;
  }
  const { error } = await supabase.from('daily_records').delete().eq('id', id);
  if (error) throw new Error(`Supabase delete daily_records: ${error.message}`);
}

async function deleteOrderById(orderId) {
  if (!useSupabase) {
    const db = readLocalDb();
    db.orders = db.orders.filter(o => o.order_id !== orderId);
    writeLocalDb(db);
    return;
  }
  const { error } = await supabase.from('orders').delete().eq('order_id', orderId);
  if (error) throw new Error(`Supabase delete orders: ${error.message}`);
}


const USERS_TOKEN_KEY = '__app_users__';

function isMissingTableError(err) {
  const msg = String((err && err.message) || err || '').toLowerCase();
  const code = String((err && err.code) || '');
  return code === '42P01' || code === 'PGRST205' || msg.includes('app_users') && (msg.includes('does not exist') || msg.includes('schema cache') || msg.includes('could not find'));
}

async function getUsers() {
  if (!useSupabase) {
    const db = readLocalDb();
    return Array.isArray(db.users) ? db.users : [];
  }
  // Ưu tiên bảng app_users nếu đã tạo trên Supabase
  const primary = await supabase.from('app_users').select('*').order('created_at', { ascending: true });
  if (!primary.error) {
    return Array.isArray(primary.data) ? primary.data : [];
  }
  if (!isMissingTableError(primary.error)) {
    throw new Error(`Supabase getUsers: ${primary.error.message}`);
  }
  // Tự động lưu trong bảng shop_tokens (đã có sẵn trên Supabase) nếu chưa chạy SQL tạo app_users
  const fallback = await supabase.from('shop_tokens').select('access_token').eq('shop_id', USERS_TOKEN_KEY).maybeSingle();
  if (fallback.error) throw new Error(`Supabase getUsers fallback: ${fallback.error.message}`);
  if (!fallback.data || !fallback.data.access_token) return [];
  try {
    const parsed = JSON.parse(fallback.data.access_token);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_e) {
    return [];
  }
}

async function saveUsers(users) {
  const list = Array.isArray(users) ? users : [];
  if (!useSupabase) {
    const db = readLocalDb();
    db.users = list;
    writeLocalDb(db);
    return list;
  }
  // Thử lưu vào bảng app_users trước
  const probe = await supabase.from('app_users').select('username').limit(1);
  if (!probe.error) {
    const existing = await supabase.from('app_users').select('username');
    const keepSet = new Set(list.map((u) => String(u.username || '').toLowerCase()));
    const toDelete = (existing.data || []).map((r) => r.username).filter((u) => !keepSet.has(String(u || '').toLowerCase()));
    if (toDelete.length > 0) {
      const delRes = await supabase.from('app_users').delete().in('username', toDelete);
      if (delRes.error) throw new Error(`Supabase saveUsers delete: ${delRes.error.message}`);
    }
    if (list.length > 0) {
      const rows = list.map((u) => ({
        username: String(u.username || '').trim().toLowerCase(),
        name: String(u.name || ''),
        role: u.role === 'admin' ? 'admin' : 'viewer',
        active: u.active !== false,
        password_hash: String(u.password_hash || ''),
        created_at: u.created_at || new Date().toISOString(),
        updated_at: u.updated_at || new Date().toISOString()
      }));
      const upRes = await supabase.from('app_users').upsert(rows, { onConflict: 'username' });
      if (upRes.error) throw new Error(`Supabase saveUsers upsert: ${upRes.error.message}`);
    }
    return list;
  }
  if (!isMissingTableError(probe.error)) {
    throw new Error(`Supabase saveUsers: ${probe.error.message}`);
  }
  // Fallback vào shop_tokens (__app_users__) trên Supabase
  const row = {
    shop_id: USERS_TOKEN_KEY,
    access_token: JSON.stringify(list),
    updated_at: new Date().toISOString()
  };
  const { error } = await supabase.from('shop_tokens').upsert(row, { onConflict: 'shop_id' });
  if (error) throw new Error(`Supabase saveUsers fallback: ${error.message}`);
  return list;
}

module.exports = {
  isUsingSupabase,
  readDb,
  syncFullState,
  saveToken,
  getToken,
  getUsers,
  saveUsers,
  upsertDailyRecords,
  upsertOrders,
  deleteRecordById,
  deleteOrderById
};
