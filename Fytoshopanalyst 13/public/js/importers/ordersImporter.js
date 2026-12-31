/**
 * Nhập file đơn hàng Order.all.*.xlsx
 * (GMV tính theo cột AC "Tổng số tiền Người mua thanh toán").
 */
import { Store } from '../store/index.js';
import { parseAnyDateTime, toNum, getColExactFirst } from './parseHelpers.js';

export function importOrdersXlsx(arrayBuffer, shopId) {
  if (typeof XLSX === 'undefined') throw new Error('Thư viện Excel chưa sẵn sàng.');
  const wb = XLSX.read(new Uint8Array(arrayBuffer), { type: 'array' });
  const isTikTokSheet = wb.SheetNames.includes('OrderSKUList');
  const sheetName = isTikTokSheet ? 'OrderSKUList' : (wb.SheetNames.includes('orders') ? 'orders' : wb.SheetNames[0]);
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { defval: '' });
  if (!rows.length) throw new Error('File không có dòng đơn hàng nào.');

  const isTikTok = isTikTokSheet || rows.some(r => r['Order ID'] !== undefined && r['Created Time'] !== undefined);
  const targetShop = isTikTok ? 'tiktok_api' : shopId;

  const orderMap = new Map();
  const buyerOrders = new Map();

  for (const r of rows) {
    if (isTikTok) {
      const oid = String(r['Order ID'] || '').trim();
      if (!oid || !/^\d+$/.test(oid)) continue; // skips row 2 description text
      const dt = parseAnyDateTime(r['Created Time']);
      if (!dt) continue;

      const rawStatus = String(r['Order Status'] || '').trim().toLowerCase();
      let status = 'Đang giao';
      if (rawStatus.includes('hoàn thành') || rawStatus.includes('completed')) {
        status = 'Hoàn thành';
      } else if (rawStatus.includes('trả hàng') || rawStatus.includes('hoàn') || rawStatus.includes('return') || rawStatus.includes('refund')) {
        status = 'Hoàn trả';
      } else if (rawStatus.includes('hủy') || rawStatus.includes('huỷ') || rawStatus.includes('cancel')) {
        status = 'Đã hủy';
      }

      const qty = toNum(r['Quantity']) || 1;
      const lineSub = toNum(r['SKU Subtotal After Discount']);
      const ordAmt = toNum(r['Order Amount']);
      const lineGmv = lineSub > 0 ? lineSub : ordAmt;
      const sku = String(r['SKU ID'] || r['Seller SKU'] || '-').trim();
      const prodName = String(r['Product Name'] || 'Sản phẩm TikTok Shop').trim();
      const variantName = String(r['Variation'] || '').trim();
      const buyer = String(r['Buyer Username'] || '').trim() || 'Khách TikTok';
      const receiver = String(r['Recipient'] || '').trim();
      const cancelReason = String(r['Cancel Reason'] || '').trim();
      const source = String(r['Order Channel'] || r['Payment Method'] || 'TikTok Shop').trim();
      const creator = String(r['Creator Handle'] || '').trim();
      const sellerDisc = toNum(r['SKU Seller Discount']);
      const platDisc = toNum(r['SKU Platform Discount']);

      if (!orderMap.has(oid)) {
        orderMap.set(oid, {
          order_id: oid,
          shop_id: targetShop,
          date: dt.date,
          time: dt.time,
          buyer,
          customer: receiver ? `${buyer} · ${receiver}` : buyer,
          sku_id: sku,
          product: prodName,
          qty: 0,
          items: [],
          source,
          status,
          cancel_reason: cancelReason,
          gmv: 0,
          orderAmountFallback: ordAmt,
          discount: 0,
          seller_discount: 0,
          platform_discount: 0,
          creator,
          fixed_fee: 0,
          pay_fee: 0,
          service_fee: 0,
          aff_fee: 0,
          onTime: true
        });
      }
      const ord = orderMap.get(oid);
      ord.qty += qty;
      ord.gmv += lineGmv;
      ord.seller_discount += sellerDisc;
      ord.platform_discount += platDisc;
      ord.items.push({ sku_id: sku, product: prodName, variant: variantName, qty, gmv: Math.round(lineGmv) });

      if (status !== 'Đã hủy' && status !== 'Hoàn trả') {
        if (!buyerOrders.has(buyer)) buyerOrders.set(buyer, new Set());
        buyerOrders.get(buyer).add(oid);
      }
      continue;
    }

    // Shopee Order.all format
    const oid = String(getColExactFirst(r, ['Mã đơn hàng'])).trim();
    if (!oid) continue;
    const oTime = String(getColExactFirst(r, ['Ngày đặt hàng'])).trim();
    const dt = parseAnyDateTime(oTime);
    if (!dt) continue;

    const rawStatus = String(getColExactFirst(r, ['Trạng Thái Đơn Hàng'])).trim();
    const retStatus = String(getColExactFirst(r, ['Trạng thái Trả hàng/Hoàn tiền'])).trim();
    let status = 'Đang giao';
    if (rawStatus.includes('Hoàn thành')) status = 'Hoàn thành';
    else if (retStatus && retStatus !== '-') status = 'Hoàn trả';
    else if (rawStatus.toLowerCase().includes('hủy') || rawStatus.toLowerCase().includes('huỷ')) status = 'Đã hủy';

    const qty = toNum(getColExactFirst(r, ['Số lượng'])) || 1;
    const lineAc = toNum(getColExactFirst(r, ['Tổng số tiền Người mua thanh toán']));
    const sku = String(getColExactFirst(r, ['SKU phân loại hàng', 'SKU sản phẩm'])).trim() || '-';
    const prodName = String(getColExactFirst(r, ['Tên sản phẩm'])).trim() || 'Sản phẩm Shopee';
    const variantName = String(getColExactFirst(r, ['Tên phân loại hàng'])).trim();
    const buyer = String(getColExactFirst(r, ['Người Mua'])).trim() || 'Khách lẻ';
    const receiver = String(getColExactFirst(r, ['Tên Người nhận'])).trim();
    const phone = String(getColExactFirst(r, ['Số điện thoại'])).trim();

    if (!orderMap.has(oid)) {
      const due = String(getColExactFirst(r, ['Ngày giao hàng dự kiến'])).trim();
      const shipped = String(getColExactFirst(r, ['Ngày gửi hàng', 'Ngày gửi hàng'])).trim();
      const onTime = (due && shipped && shipped !== '-') ? (shipped <= due) : true;

      const fixedFee = toNum(getColExactFirst(r, ['Phí cố định']));
      const serviceFee = toNum(getColExactFirst(r, ['Phí Dịch Vụ'])) + toNum(getColExactFirst(r, ['Phí vận chuyển trả hàng (đơn Trả hàng/hoàn tiền)']));
      const payFee = toNum(getColExactFirst(r, ['Phí xử lý giao dịch']));
      const cancelReason = String(getColExactFirst(r, ['Lý do hủy'])).trim();

      orderMap.set(oid, {
        order_id: oid,
        shop_id: targetShop,
        date: dt.date,
        time: oTime,
        buyer,
        customer: receiver ? `${buyer} · ${receiver} ${phone}`.trim() : buyer,
        sku_id: sku,
        product: prodName,
        qty: 0,
        items: [],
        source: String(getColExactFirst(r, ['Phương thức thanh toán'])).trim() || 'Shopee',
        status,
        cancel_reason: cancelReason,
        gmv: 0,
        discount: 0,
        fixed_fee: fixedFee,
        pay_fee: payFee,
        service_fee: serviceFee,
        aff_fee: 0,
        onTime
      });
    }

    const ord = orderMap.get(oid);
    ord.qty += qty;
    ord.gmv += lineAc;
    ord.items.push({ sku_id: sku, product: prodName, variant: variantName, qty, gmv: Math.round(lineAc) });

    if (status !== 'Đã hủy' && status !== 'Hoàn trả') {
      if (!buyerOrders.has(buyer)) buyerOrders.set(buyer, new Set());
      buyerOrders.get(buyer).add(oid);
    }
  }

  if (orderMap.size === 0) throw new Error('Không tìm thấy dòng đơn hàng hợp lệ trong file.');

  const existingMap = new Map(Store.state.data.records.map(r => [`${r.shop_id}_${r.date}`, r]));
  const dailyAgg = {};
  let countOrders = 0;

  for (const ord of orderMap.values()) {
    Store.upsertOrder({
      order_id: ord.order_id,
      shop_id: ord.shop_id,
      time: ord.time,
      customer: ord.customer,
      sku_id: ord.sku_id,
      product: ord.product,
      qty: ord.qty,
      items: ord.items,
      source: ord.source,
      status: ord.status,
      cancel_reason: ord.cancel_reason,
      gmv: Math.round(ord.gmv),
      discount: Math.round(ord.seller_discount || 0),
      seller_discount: Math.round(ord.seller_discount || 0),
      platform_discount: Math.round(ord.platform_discount || 0),
      creator: ord.creator || '',
      fixed_fee: Math.round(ord.fixed_fee),
      pay_fee: Math.round(ord.pay_fee),
      service_fee: Math.round(ord.service_fee),
      aff_fee: 0
    });
    countOrders++;

    if (!dailyAgg[ord.date]) {
      const prev = existingMap.get(`${targetShop}_${ord.date}`);
      dailyAgg[ord.date] = {
        id: `${targetShop}_${ord.date}`,
        shop_id: targetShop,
        date: ord.date,
        gmv: 0, discount_and_refund: 0, fixed_fee: 0, pay_fee: 0, service_fee: 0, platform_fee: 0,
        affiliate_commission: prev ? prev.affiliate_commission : 0,
        ad_spend: prev ? prev.ad_spend : 0,
        ad_revenue: prev ? prev.ad_revenue : 0,
        orders_completed: 0, orders_cancelled_returned: 0, units_sold: 0,
        impressions: prev ? prev.impressions : 0,
        clicks: prev ? prev.clicks : 0,
        sessions: prev ? prev.sessions : 0,
        unique_visitors: prev ? prev.unique_visitors : 0,
        add_to_cart: prev ? prev.add_to_cart : 0,
        repeat_buyers: 0,
        sla_ok: 0, sla_tot: 0
      };
    }

    const d = dailyAgg[ord.date];
    if (ord.status === 'Đã hủy' || ord.status === 'Hoàn trả') {
      d.orders_cancelled_returned += 1;
      d.service_fee += ord.service_fee;
    } else {
      d.orders_completed += 1;
      d.gmv += Math.round(ord.gmv);
      d.fixed_fee += Math.round(ord.fixed_fee);
      d.pay_fee += Math.round(ord.pay_fee);
      d.service_fee += Math.round(ord.service_fee);
      d.units_sold += ord.qty;
      d.sla_tot += 1;
      if (ord.onTime) d.sla_ok += 1;
      if ((buyerOrders.get(ord.buyer)?.size || 0) >= 2) d.repeat_buyers += 1;
    }
  }

  const dates = Object.keys(dailyAgg).sort();
  dates.forEach(dt => {
    const d = dailyAgg[dt];
    d.platform_fee = d.fixed_fee + d.pay_fee + d.service_fee;
    d.sla_on_time_rate = d.sla_tot > 0 ? +(d.sla_ok / d.sla_tot * 100).toFixed(1) : 100;
    delete d.sla_ok;
    delete d.sla_tot;
    Store.upsertRecord(d);
  });

  if (dates.length) {
    const last = dates[dates.length - 1];
    Store.state.filters.selectedDate = last;
    Store.state.filters.selectedYear = last.slice(0, 4);
    Store.state.filters.selectedMonth = last.slice(5, 7);
    Store.state.filters.rangeStart = dates[0];
    Store.state.filters.rangeEnd = last;
  }

  return { ordersCount: countOrders, daysCount: dates.length };
}
