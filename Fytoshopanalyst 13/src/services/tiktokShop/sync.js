/**
 * Kéo đơn hàng, phí và chi phí quảng cáo TikTok Shop theo khoảng ngày.
 */
const storage = require('../../storage');
const { parseVnDateRangeSec, toVnDateTime, mapTikTokStatus } = require('./helpers');
const { callTikTokApi } = require('./api');
const { getOrderSettlementDetail } = require('./settlement');
const { syncProducts } = require('./products');

/**
 * Kéo chi phí quảng cáo GMV Max từ TikTok Marketing API (nếu đã cấu hình trong .env)
 */
async function fetchTikTokAdSpendByDate(startDate, endDate) {
  const token = process.env.TIKTOK_ADS_ACCESS_TOKEN;
  const advertiserId = process.env.TIKTOK_ADVERTISER_ID;
  const storeId = process.env.TIKTOK_STORE_ID;
  if (!token || !advertiserId || !storeId) return {};

  const params = new URLSearchParams({
    advertiser_id: advertiserId,
    store_ids: JSON.stringify([storeId]),
    start_date: startDate,
    end_date: endDate,
    dimensions: JSON.stringify(['stat_time_day']),
    metrics: JSON.stringify(['cost', 'gross_revenue'])
  });

  try {
    const res = await fetch(`https://business-api.tiktok.com/open_api/v1.3/gmv_max/report/get/?${params.toString()}`, {
      headers: { 'Access-Token': token }
    });
    const json = await res.json();
    const map = {};
    for (const row of json?.data?.list || []) {
      const dateStr = (row.dimensions?.stat_time_day || '').slice(0, 10);
      if (dateStr) {
        map[dateStr] = {
          ad_spend: Number(row.metrics?.cost) || 0,
          ad_revenue: Number(row.metrics?.gross_revenue) || 0
        };
      }
    }
    return map;
  } catch (_err) {
    return {};
  }
}

/**
 * Kéo đơn hàng chi tiết TikTok Shop (lưu đầy đủ orders + order_items + daily_records chuẩn UTC+7)
 */
async function syncDailyMetrics(days = 7, options = {}) {
  const existingDb = await storage.readDb();
  const existingRecMap = new Map((existingDb.records || []).map(r => [`${r.shop_id}_${r.date}`, r]));
  const { fromSec, toSec, startDate, endDate } = parseVnDateRangeSec(options.startDate, options.endDate, days);
  const adMap = await fetchTikTokAdSpendByDate(startDate, endDate);

  const rawOrderMap = new Map();
  const timeFilters = [
    { create_time_ge: fromSec, create_time_lt: toSec + 1 },
    { update_time_ge: fromSec, update_time_lt: toSec + 1 }
  ];
  for (const tf of timeFilters) {
    let pageToken = '';
    for (let p = 0; p < 1000; p++) {
      const data = await callTikTokApi(
        'POST',
        '/order/202309/orders/search',
        { page_size: '50', ...(pageToken ? { page_token: pageToken } : {}) },
        tf
      );
      for (const ord of data?.orders || []) {
        if (ord && ord.id) rawOrderMap.set(String(ord.id), ord);
      }
      pageToken = data?.next_page_token || '';
      if (!pageToken) break;
    }
  }

  const existingTtById = new Map((existingDb.orders || []).filter(x => x.shop_id === 'tiktok_api').map(x => [String(x.order_id), x]));
  const orders = [];
  const affectedDates = {};
  for (const order of rawOrderMap.values()) {
      const { dateStr, timeStr } = toVnDateTime(order.create_time || Math.floor(Date.now() / 1000));
      const status = mapTikTokStatus(order.status);
      const paidTimeStr = status === 'Chưa thanh toán'
        ? ''
        : (Number(order.paid_time) > 0 ? toVnDateTime(order.paid_time).timeStr : timeStr);
      const prevTtPrepared = existingTtById.get(String(order.id))?.prepared_time || '';
      const preparedTimeStr = Number(order.rts_time) > 0
        ? toVnDateTime(order.rts_time).timeStr
        : (status === 'Đã xử lý'
          ? (prevTtPrepared || (Number(order.update_time) > 0 ? toVnDateTime(order.update_time).timeStr : ''))
          : ((status === 'Đang giao' || status === 'Đã giao' || status === 'Hoàn thành') ? prevTtPrepared : ''));

      // Group duplicate line_items by sku_id
      const itemMap = new Map();
      for (const li of order.line_items || []) {
        const sid = String(li.sku_id || li.product_id || '');
        const key = `${sid}__${li.sku_name || ''}`;
        const price = Math.round(Number(li.sale_price) || Number(li.original_price) || 0);
        const origPrice = Math.round(Number(li.original_price) || Number(li.sale_price) || 0);
        if (!itemMap.has(key)) {
          itemMap.set(key, {
            sku_id: sid,
            product: li.product_name || 'Sản phẩm TikTok Shop',
            variant: li.sku_name || '',
            qty: 0,
            gmv: 0,
            orig_gmv: 0
          });
        }
        const entry = itemMap.get(key);
        entry.qty += 1;
        entry.gmv += price;
        entry.orig_gmv += origPrice;
      }
      const items = Array.from(itemMap.values());
      const totalQty = items.reduce((s, it) => s + it.qty, 0) || 1;
      const itemsGmv = items.reduce((s, it) => s + it.gmv, 0);
      const itemsOrigGmv = items.reduce((s, it) => s + (Number(it.orig_gmv) || 0), 0);

      const origTotal = Math.round(Number(order.payment?.original_total_product_price) || itemsOrigGmv || 0);
      const subTotal = Number(order.payment?.sub_total) || 0;
      const totalAmount = Number(order.payment?.total_amount) || 0;
      const sellerDiscount = Math.round(Number(order.payment?.seller_discount) || 0);
      const platformDiscount = Math.round(Number(order.payment?.platform_discount) || 0);
      // GMV TikTok Shop = Tổng các mặt hàng trước khi giảm giá - Giảm giá mà người bán chi trả
      const orderGmv = origTotal > 0
        ? Math.max(0, origTotal - sellerDiscount)
        : Math.round(subTotal > 0 ? (subTotal + platformDiscount) : (itemsGmv > 0 ? itemsGmv : totalAmount));

      const buyer = order.recipient_address?.name || order.buyer_email || 'Khách TikTok';
      const source = order.is_sample_order ? 'Sample' : (order.payment_method_name || 'TikTok Shop');

      orders.push({
        order_id: String(order.id),
        shop_id: 'tiktok_api',
        time: timeStr,
        paid_time: paidTimeStr,
        prepared_time: preparedTimeStr,
        customer: buyer,
        sku_id: items[0]?.sku_id || '-',
        product: items[0]?.product || 'Sản phẩm TikTok Shop',
        qty: totalQty,
        items,
        source,
        status,
        cancel_reason: order.cancel_reason || '',
        gmv: orderGmv,
        discount: sellerDiscount,
        seller_discount: sellerDiscount,
        platform_discount: platformDiscount,
        creator: '',
        fixed_fee: 0,
        pay_fee: 0,
        service_fee: 0,
        aff_fee: 0
      });
      affectedDates[dateStr] = true;
  }

  // Kéo phí sàn & tiền quyết toán từ TikTok Finance API cho các đơn đã giao / hoàn thành / hoàn trả
  // Chỉ cập nhật khi fin.settled === true; đơn chưa quyết toán giữ nguyên 0 (hiển thị trống trên web)
  const eligibleSettlementOrders = orders.filter(o => o.status === 'Hoàn thành' || o.status === 'Đã giao' || o.status === 'Hoàn trả' || o.status === 'Đã hủy');
  for (let i = 0; i < eligibleSettlementOrders.length; i += 5) {
    const chunk = eligibleSettlementOrders.slice(i, i + 5);
    await Promise.all(chunk.map(async (ord) => {
      try {
        const fin = await getOrderSettlementDetail(ord.order_id);
        if (fin && fin.settled) {
          const isLost = ord.status === 'Đã hủy' || ord.status === 'Hoàn trả';
          const netDeduct = isLost
            ? Math.abs(fin.settlement_amount < 0 ? fin.settlement_amount : (fin.total_fees || 0))
            : Math.max(0, ord.gmv - fin.settlement_amount);
          const totalAbsFee = netDeduct > 0 ? netDeduct : Math.abs(fin.total_fees || 0);
          if (totalAbsFee > 0) {
            let payFee = 0, affFee = 0, svcFee = 0;
            for (const f of fin.fee_items || []) {
              const absAmt = Math.abs(Number(f.amount) || 0);
              if (f.key === 'transaction_fee') payFee += absAmt;
              else if (f.key === 'affiliate_commission') affFee += absAmt;
              else if (f.key === 'voucher_xtra' || f.key === 'sfp_service_fee' || f.key === 'shipping_cost' || f.key === 'order_processing') svcFee += absAmt;
            }
            const knownSub = payFee + affFee + svcFee;
            let fixedFee = 0;
            if (knownSub <= totalAbsFee) {
              fixedFee = totalAbsFee - knownSub;
            } else {
              const sc = totalAbsFee / knownSub;
              payFee = Math.round(payFee * sc);
              affFee = Math.round(affFee * sc);
              svcFee = Math.max(0, totalAbsFee - payFee - affFee);
            }
            ord.fixed_fee = fixedFee;
            ord.pay_fee = payFee;
            ord.service_fee = svcFee;
            ord.aff_fee = affFee;
          }
        }
      } catch (_e) {
        const prev = existingTtById.get(String(ord.order_id));
        if (prev && ((prev.fixed_fee || 0) + (prev.pay_fee || 0) + (prev.service_fee || 0) + (prev.aff_fee || 0)) > 0) {
          ord.fixed_fee = prev.fixed_fee || 0;
          ord.pay_fee = prev.pay_fee || 0;
          ord.service_fee = prev.service_fee || 0;
          ord.aff_fee = prev.aff_fee || 0;
        }
      }
    }));
  }

  // Merge with existing DB orders on affected dates so partial syncs never overwrite full days
  const mergedOrderMap = new Map();
  for (const oldOrd of existingDb.orders || []) {
    if (oldOrd.shop_id === 'tiktok_api' && affectedDates[String(oldOrd.time || '').slice(0, 10)]) {
      mergedOrderMap.set(oldOrd.order_id, oldOrd);
    }
  }
  for (const newOrd of orders) {
    mergedOrderMap.set(newOrd.order_id, newOrd);
  }

  const rebuiltRecords = {};
  for (const dateStr of Object.keys(affectedDates)) {
    const prev = existingRecMap.get(`tiktok_api_${dateStr}`);
    const ads = adMap[dateStr] || null;
    rebuiltRecords[dateStr] = {
      id: `tiktok_api_${dateStr}`,
      shop_id: 'tiktok_api',
      date: dateStr,
      gmv: 0, fixed_fee: 0, pay_fee: 0, service_fee: 0, platform_fee: 0,
      affiliate_commission: prev ? Number(prev.affiliate_commission) || 0 : 0,
      ad_spend: ads ? ads.ad_spend : (prev ? Number(prev.ad_spend) || 0 : 0),
      ad_revenue: ads ? ads.ad_revenue : (prev ? Number(prev.ad_revenue) || 0 : 0),
      orders_completed: 0, orders_cancelled_returned: 0, units_sold: 0,
      impressions: prev ? Number(prev.impressions) || 0 : 0,
      clicks: prev ? Number(prev.clicks) || 0 : 0,
      sessions: prev ? Number(prev.sessions) || 0 : 0,
      unique_visitors: prev ? Number(prev.unique_visitors) || 0 : 0,
      repeat_buyers: prev ? Number(prev.repeat_buyers) || 0 : 0,
      sla_on_time_rate: 100
    };
  }
  for (const ord of mergedOrderMap.values()) {
    const ds = String(ord.time || '').slice(0, 10);
    const d = rebuiltRecords[ds];
    if (!d) continue;
    if (ord.status === 'Đã hủy' || ord.status === 'Hoàn trả') {
      d.orders_cancelled_returned += 1;
    } else if (ord.status !== 'Chưa thanh toán') {
      d.orders_completed += 1;
      d.gmv += Math.round(Number(ord.gmv) || 0);
      d.units_sold += Number(ord.qty) || 1;
    }
  }

  const records = Object.values(rebuiltRecords);
  const payload = { orders, records };
  let productsCount = 0;
  let productsError = '';
  if (options.includeProducts) {
    const skus = await syncProducts().catch((err) => {
      console.error('[Kéo sản phẩm]', err.message);
      productsError = err.message;
      return [];
    });
    if (skus.length > 0) {
      payload.skus = skus;
      productsCount = skus.length;
    }
  }

  await storage.syncFullState(payload);
  return {
    ordersCount: orders.length,
    daysCount: records.length,
    productsCount,
    ...(productsError ? { productsError } : {})
  };
}

module.exports = {
  syncDailyMetrics
};
