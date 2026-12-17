const ExcelJS = require('exceljs');

function formatDdMm(ymd) {
  const m = String(ymd || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}${m[2]}` : 'all';
}

function fmtVnDateTime(sec) {
  const n = Number(sec) || 0;
  if (!n) return '';
  const d = new Date((n + 7 * 3600) * 1000);
  const pad = (x) => String(x).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

function styleHeaderRow(row, bgArgb) {
  row.font = { bold: true, size: 11, color: { argb: 'FFFFFFFF' } };
  row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgArgb } };
  row.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  row.height = 28;
}

/**
 * Xuất file Excel đơn hàng Shopee đầy đủ cột (chuẩn sheet `orders` giống Order.all Shopee Seller Center)
 */
async function buildShopeeOrdersWorkbook(rawOrders = [], shopSlot = 'shopee_manual', startDate = '', endDate = '') {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('orders');

  const headers = [
    'Mã đơn hàng',
    'Trạng Thái Đơn Hàng',
    'Lý do hủy',
    'Mã vận đơn',
    'Đơn vị vận chuyển',
    'Ngày đặt hàng',
    'Thời gian thanh toán',
    'SKU sản phẩm',
    'Tên sản phẩm',
    'SKU phân loại hàng',
    'Tên phân loại hàng',
    'Giá gốc',
    'Giá ưu đãi',
    'Số lượng',
    'Tổng giá bán (sản phẩm)',
    'Tổng số tiền Người mua thanh toán',
    'Mã giảm giá của Shop',
    'Mã giảm giá của Shopee',
    'Phí vận chuyển (dự kiến)',
    'Phí vận chuyển Người mua trả',
    'Phí cố định',
    'Phí Dịch Vụ',
    'Phí thanh toán',
    'Tiền quyết toán thực nhận',
    'Người mua',
    'Tên Người nhận',
    'Số điện thoại',
    'Tỉnh/Thành phố',
    'Quận/Huyện',
    'Phường/Xã',
    'Địa chỉ nhận hàng',
    'Phương thức thanh toán',
    'Ghi chú của người mua',
    'Ghi chú của Shop'
  ];

  ws.addRow(headers);
  styleHeaderRow(ws.getRow(1), 'FFEE4D2D');

  let rowCount = 0;
  for (const o of rawOrders) {
    const items = Array.isArray(o.items) && o.items.length > 0 ? o.items : [{}];
    const addr = o.recipient_address || {};
    const isCancelled = o.status === 'Đã hủy';

    items.forEach((it, idx) => {
      const isFirst = idx === 0;
      const qty = Math.max(1, Number(it.qty) || 1);
      const origPrice = Math.round(Number(it.original_price) || 0);
      const discPrice = Math.round(Number(it.discounted_price) || 0);
      const lineTotal = Math.round(Number(it.line_total) || (discPrice * qty));

      const row = ws.addRow([
        String(o.order_sn || ''),
        String(o.status || ''),
        String(o.cancel_reason || ''),
        String(o.tracking_number || ''),
        String(o.shipping_carrier || ''),
        String(o.create_time_str || ''),
        String(o.pay_time_str || ''),
        String(it.item_sku || ''),
        String(it.item_name || ''),
        String(it.model_sku || ''),
        String(it.model_name || ''),
        origPrice,
        discPrice,
        qty,
        origPrice * qty,
        lineTotal,
        isFirst ? Math.round(Number(o.voucher_from_seller) || 0) : 0,
        isFirst ? Math.round(Number(o.voucher_from_shopee) || 0) : 0,
        isFirst ? Math.round(Number(o.estimated_shipping_fee) || 0) : 0,
        isFirst ? Math.round(Number(o.buyer_paid_shipping_fee) || 0) : 0,
        isFirst ? Math.round(Number(o.commission_fee) || 0) : 0,
        isFirst ? Math.round(Number(o.service_fee) || 0) : 0,
        isFirst ? Math.round(Number(o.seller_transaction_fee) || 0) : 0,
        isFirst ? (isCancelled ? 0 : Math.round(Number(o.escrow_amount) || 0)) : 0,
        String(o.buyer_username || ''),
        String(addr.name || ''),
        String(addr.phone || ''),
        String(addr.state || ''),
        String(addr.city || ''),
        String(addr.district || addr.town || ''),
        String(addr.full_address || ''),
        String(o.payment_method || ''),
        String(o.message_to_seller || ''),
        String(o.note || '')
      ]);

      // Format money columns cleanly
      [12, 13, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24].forEach(c => {
        row.getCell(c).numFmt = '#,##0';
      });
      // Keep phone & order_sn as text
      row.getCell(1).numFmt = '@';
      row.getCell(4).numFmt = '@';
      row.getCell(27).numFmt = '@';
      rowCount += 1;
    });
  }

  ws.columns.forEach((col, i) => {
    col.width = i === 8 || i === 30 ? 38 : (i === 0 || i === 3 || i === 5 ? 20 : 16);
  });
  ws.views = [{ state: 'frozen', ySplit: 1 }];

  const buffer = await wb.xlsx.writeBuffer();
  const tag = shopSlot === 'shopee_manual' ? 'Shopee_Mall' : 'Shopee_Thuong';
  const sTag = formatDdMm(startDate);
  const eTag = formatDdMm(endDate || startDate);
  const datePart = sTag === eTag ? sTag : `${sTag}_${eTag}`;
  return {
    buffer: Buffer.from(buffer),
    filename: `Order_${tag}_${datePart}.xlsx`,
    orderCount: rawOrders.length,
    rowCount
  };
}

/**
 * Xuất file Excel đơn hàng TikTok Shop đầy đủ cột (chuẩn sheet `OrderSKUList` giống TikTok Seller Center)
 */
async function buildTikTokOrdersWorkbook(rawOrders = [], startDate = '', endDate = '') {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('OrderSKUList');

  const headers = [
    'Order ID',
    'Order Status',
    'Cancelation/Return Type',
    'Cancel Reason',
    'SKU ID',
    'Seller SKU',
    'Product Name',
    'Variation',
    'Quantity',
    'SKU Unit Original Price',
    'SKU Subtotal Before Discount',
    'SKU Platform Discount',
    'SKU Seller Discount',
    'SKU Subtotal After Discount',
    'Shipping Fee After Discount',
    'Original Shipping Fee',
    'Order Amount',
    'Created Time',
    'Paid Time',
    'RTS Time',
    'Delivered Time',
    'Tracking ID',
    'Shipping Provider Name',
    'Buyer Username',
    'Recipient',
    'Phone #',
    'Province',
    'District',
    'Ward',
    'Detail Address',
    'Payment Method',
    'Buyer Message'
  ];

  const descRow = [
    'Platform unique order ID.',
    'Current status of the order.',
    'Cancellation or return type if applicable.',
    'Reason for order cancellation.',
    'TikTok Shop unique SKU ID.',
    'Seller-defined SKU code.',
    'Product title.',
    'SKU variation / option.',
    'Quantity purchased.',
    'Original unit price before discounts.',
    'Original unit price multiplied by quantity.',
    'Discount funded by TikTok Shop platform.',
    'Discount funded by seller.',
    'Subtotal after platform and seller discounts.',
    'Shipping fee paid by buyer after discount.',
    'Original shipping fee before discount.',
    'Total order payment amount.',
    'Order creation timestamp (UTC+7).',
    'Order payment timestamp (UTC+7).',
    'Ready to ship timestamp (UTC+7).',
    'Delivery timestamp (UTC+7).',
    'Logistics tracking number.',
    'Shipping carrier name.',
    'Buyer account email or handle.',
    'Recipient full name.',
    'Recipient phone number.',
    'Recipient province / city.',
    'Recipient district.',
    'Recipient ward / commune.',
    'Full delivery address.',
    'Payment method name.',
    'Message left by buyer.'
  ];

  ws.addRow(headers);
  styleHeaderRow(ws.getRow(1), 'FF0F172A');
  const r2 = ws.addRow(descRow);
  r2.font = { italic: true, size: 9, color: { argb: 'FF64748B' } };
  r2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };

  let rowCount = 0;
  for (const o of rawOrders) {
    const addr = o.recipient_address || {};
    const districts = Array.isArray(addr.district_info) ? addr.district_info : [];
    const getLevel = (lvl) => {
      const f = districts.find(d => String(d.address_level_name || '').toLowerCase().includes(lvl) || String(d.address_level || '') === lvl);
      return f ? String(f.address_name || '') : '';
    };
    const province = getLevel('province') || getLevel('L1') || (districts[1]?.address_name || '');
    const district = getLevel('district') || getLevel('L2') || (districts[2]?.address_name || '');
    const ward = getLevel('ward') || getLevel('L3') || (districts[3]?.address_name || '');

    // Group line_items by sku_id + sku_name (just like OrderSKUList)
    const grouped = new Map();
    for (const li of o.line_items || []) {
      const key = `${li.sku_id || li.product_id || ''}__${li.sku_name || ''}`;
      if (!grouped.has(key)) {
        grouped.set(key, {
          sku_id: String(li.sku_id || li.product_id || ''),
          seller_sku: String(li.seller_sku || ''),
          product_name: String(li.product_name || ''),
          sku_name: String(li.sku_name || ''),
          qty: 0,
          orig_unit: Math.round(Number(li.original_price) || Number(li.sale_price) || 0),
          orig_sub: 0,
          plat_disc: 0,
          sell_disc: 0,
          after_sub: 0
        });
      }
      const g = grouped.get(key);
      g.qty += 1;
      const origP = Math.round(Number(li.original_price) || Number(li.sale_price) || 0);
      const saleP = Math.round(Number(li.sale_price) || origP);
      g.orig_sub += origP;
      g.plat_disc += Math.round(Number(li.platform_discount) || 0);
      g.sell_disc += Math.round(Number(li.seller_discount) || 0);
      g.after_sub += saleP;
    }

    const lines = grouped.size > 0 ? Array.from(grouped.values()) : [{
      sku_id: '', seller_sku: '', product_name: '', sku_name: '', qty: 1,
      orig_unit: 0, orig_sub: 0, plat_disc: 0, sell_disc: 0, after_sub: 0
    }];

    const pay = o.payment || {};
    lines.forEach((ln, idx) => {
      const isFirst = idx === 0;
      // Fallback to order-level seller/platform discount if line-level fields were 0 on single-SKU order
      const sellerDisc = ln.sell_disc > 0 ? ln.sell_disc : (isFirst && lines.length === 1 ? Math.round(Number(pay.seller_discount) || 0) : 0);
      const platDisc = ln.plat_disc > 0 ? ln.plat_disc : (isFirst && lines.length === 1 ? Math.round(Number(pay.platform_discount) || 0) : 0);

      const row = ws.addRow([
        String(o.id || ''),
        String(o.status_vn || o.status || ''),
        String(o.cancel_order_sla_time ? 'Cancel' : (o.cancellation_initiator || '')),
        String(o.cancel_reason || ''),
        ln.sku_id,
        ln.seller_sku,
        ln.product_name,
        ln.sku_name,
        ln.qty,
        ln.orig_unit,
        ln.orig_sub,
        platDisc,
        sellerDisc,
        ln.after_sub,
        isFirst ? Math.round(Number(pay.shipping_fee) || 0) : 0,
        isFirst ? Math.round(Number(pay.original_shipping_fee) || 0) : 0,
        isFirst ? Math.round(Number(pay.total_amount) || 0) : 0,
        fmtVnDateTime(o.create_time),
        fmtVnDateTime(o.paid_time),
        fmtVnDateTime(o.rts_time),
        fmtVnDateTime(o.delivery_time),
        String(o.tracking_number || ''),
        String(o.shipping_provider || ''),
        String(o.buyer_email || ''),
        String(addr.name || ''),
        String(addr.phone_number || ''),
        province,
        district,
        ward,
        String(addr.full_address || ''),
        String(o.payment_method_name || ''),
        String(o.buyer_message || '')
      ]);

      [10, 11, 12, 13, 14, 15, 16, 17].forEach(c => {
        row.getCell(c).numFmt = '#,##0';
      });
      row.getCell(1).numFmt = '@';
      row.getCell(5).numFmt = '@';
      row.getCell(22).numFmt = '@';
      row.getCell(26).numFmt = '@';
      rowCount += 1;
    });
  }

  ws.columns.forEach((col, i) => {
    col.width = i === 6 || i === 29 ? 38 : (i === 0 || i === 17 || i === 21 ? 22 : 16);
  });
  ws.views = [{ state: 'frozen', ySplit: 2 }];

  const buffer = await wb.xlsx.writeBuffer();
  const sTag = formatDdMm(startDate);
  const eTag = formatDdMm(endDate || startDate);
  const datePart = sTag === eTag ? sTag : `${sTag}_${eTag}`;
  return {
    buffer: Buffer.from(buffer),
    filename: `Order_TikTok_Shop_${datePart}.xlsx`,
    orderCount: rawOrders.length,
    rowCount
  };
}

module.exports = {
  buildShopeeOrdersWorkbook,
  buildTikTokOrdersWorkbook
};
