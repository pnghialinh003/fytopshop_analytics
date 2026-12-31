/**
 * Ghi / gộp đơn hàng, số liệu ngày, sản phẩm; xóa đơn hoặc ngày.
 */
const { useSupabase, batchUpsert, supabase } = require('./supabase');
const { readLocalDb, writeLocalDb } = require('./localDb');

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
      unit: 'Hộp',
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

module.exports = {
  syncFullState,
  upsertDailyRecords,
  upsertOrders,
  deleteRecordById,
  deleteOrderById
};
