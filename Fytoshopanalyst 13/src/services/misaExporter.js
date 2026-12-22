const path = require('path');
const ExcelJS = require('exceljs');

const TEMPLATE_PATH = path.join(__dirname, '..', '..', 'assets', 'Mau_ban_hang_da_tien_te_template.xlsx');

const SHOP_CONFIG = {
  shopee_manual: {
    prefix: 'Mall',
    label: 'Shopee Mall',
    customerCode: 'FYTO.KH160',
    customerName: 'FYTO SHOPEE MALL',
    orderRank: 1
  },
  shopee_api: {
    prefix: 'SHOP',
    label: 'Shopee Thường',
    customerCode: 'FYTO.KH0004',
    customerName: 'Shopee FYTO',
    orderRank: 2
  },
  tiktok_api: {
    prefix: 'TIK',
    label: 'TikTok Shop',
    customerCode: 'FYTO.KK037',
    customerName: 'FYTO TIKTOK FYTO',
    orderRank: 3
  }
};

function normText(s) {
  return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function isGiftItem(it) {
  const combined = normText(`${it.product || ''} ${it.variant || ''}`);
  if (
    combined.includes('quà tặng') ||
    combined.includes('qua tang') ||
    combined.includes('hàng tặng') ||
    combined.includes('hang tang') ||
    combined.includes('tăm bông') ||
    combined.includes('tam bong') ||
    combined.includes('bàn chải') ||
    combined.includes('ban chai')
  ) {
    return true;
  }
  const g = Number(it.gmv) || 0;
  const og = Number(it.orig_gmv) || 0;
  return g === 0 && og === 0;
}

function mapMisaProduct(it) {
  const combined = normText(`${it.product || ''} ${it.variant || ''}`);
  // Check gifts / accessories FIRST (Shopee gift items often carry main product title + gift variant)
  if (combined.includes('tăm bông') || combined.includes('tam bong')) {
    return { code: 'HB0222', name: 'Tăm Bông Fyto+' };
  }
  if (combined.includes('bàn chải') || combined.includes('ban chai')) {
    return { code: 'KK-08', name: 'Bàn chải cho bé từ 1-3 tuổi Dr.Obok' };
  }
  if (combined.includes('rhamnofit')) {
    return { code: 'HB0210', name: 'Thực phẩm bảo vế sức khỏe Rhamnofit 10 ml' };
  }
  if (combined.includes('fytozinc') || combined.includes('kẽm hữu cơ')) {
    return { code: 'HB0209', name: 'Thực phẩm bảo vệ sức khỏe Fytozinc 100ml' };
  }
  if (combined.includes('bronchokid')) {
    return { code: 'HB0206', name: 'Thực phẩm bảo vệ sức khỏe Bronchokid 100 ml' };
  }
  if (combined.includes('appetit')) {
    return { code: 'HB0205', name: 'Thực phẩm bảo vệ sức khỏe Appetit+ 100 ml' };
  }
  if (combined.includes('lactofibre')) {
    return { code: 'HB0211', name: 'Thực phẩm bảo vế sức khỏe Lactofibre 100ml' };
  }
  return {
    code: String(it.sku_id || '').trim() || 'CHUA_MAP',
    name: String(it.product || 'Sản phẩm chưa gắn mã MISA').trim()
  };
}

function detectComboPack(product, variant) {
  const text = `${variant || ''} ${product || ''}`;
  const mCombo = text.match(/combo\s*(?:liệu\s*trình\s*)?(\d+)/i);
  if (mCombo) {
    const n = parseInt(mCombo[1], 10);
    if (n >= 2 && n <= 20) return n;
  }
  const mUnit = text.match(/(?:^|[\s(\[-])(\d+)\s*(?:hộp|hop|lọ|lo|chai|tuýp|tuyp)(?:$|[\s)\],.-])/i);
  if (mUnit) {
    const n = parseInt(mUnit[1], 10);
    if (n >= 2 && n <= 20) return n;
  }
  const mMult = text.match(/(?:^|\s)[x×]\s*(\d+)(?:\s|$|\)|\]|,)/i);
  if (mMult) {
    const n = parseInt(mMult[1], 10);
    if (n >= 2 && n <= 20) return n;
  }
  return 1;
}

function formatDdMmYyyy(ymd) {
  const m = String(ymd || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  return `${m[3]}/${m[2]}/${m[1]}`;
}

function formatDdMm(ymd) {
  const m = String(ymd || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '0000';
  return `${m[3]}${m[2]}`;
}

function cleanCustomerDesc(orderId, customer) {
  const c = String(customer || '').trim();
  if (!c || /^\*+$/.test(c) || c.includes('***') || /^Khách (Shopee|TikTok)/i.test(c)) {
    return String(orderId || '').trim();
  }
  return `${orderId} - ${c}`;
}

/**
 * Compute per-line MISA amounts & discounts WITHOUT mutating the original order object.
 * - Gifts always get thanhTien = 0, isGift = true, sl = qty.
 * - Shopee Mall / Shopee Thuong: allocates order.gmv strictly across non-gift items
 *   (so gift items never steal revenue from main products), and applies seller_discount once on main line.
 * - TikTok Shop: uses orig_gmv (SKU Unit Original Price * Qty) as thanhTien and distributes seller_discount across non-gift lines.
 */
function buildOrderLines(order) {
  const rawItems = Array.isArray(order.items) && order.items.length > 0
    ? order.items
    : [{
        sku_id: order.sku_id || '',
        product: order.product || '',
        variant: order.variant || '',
        qty: Number(order.qty) || 1,
        gmv: Number(order.gmv) || 0,
        orig_gmv: Number(order.gmv) || 0
      }];

  const isTikTok = order.shop_id === 'tiktok_api';
  const orderGmv = Math.round(Number(order.gmv) || 0);
  const orderSellerDiscount = Math.round(Number(order.seller_discount ?? order.discount ?? 0) || 0);

  const lines = rawItems.map((it) => {
    const gift = isGiftItem(it);
    const qty = Math.max(1, Math.round(Number(it.qty) || 1));
    const pack = gift ? 1 : detectComboPack(it.product, it.variant);
    const sl = qty * pack;
    const prod = mapMisaProduct(it);
    const origGmv = Math.round(Number(it.orig_gmv) || 0);
    const lineGmv = Math.round(Number(it.gmv) || 0);
    return {
      productCode: prod.code,
      productName: prod.name,
      isGift: gift,
      sl,
      origGmv,
      lineGmv,
      thanhTien: 0,
      chietKhau: 0
    };
  });

  const nonGiftLines = lines.filter(l => !l.isGift);

  if (isTikTok) {
    for (const l of nonGiftLines) {
      l.thanhTien = l.origGmv > 0 ? l.origGmv : l.lineGmv;
    }
    if (orderSellerDiscount > 0 && nonGiftLines.length > 0) {
      if (nonGiftLines.length === 1) {
        nonGiftLines[0].chietKhau = orderSellerDiscount;
      } else {
        const sumTt = nonGiftLines.reduce((s, l) => s + l.thanhTien, 0);
        let allocated = 0;
        nonGiftLines.forEach((l, idx) => {
          if (idx === nonGiftLines.length - 1) {
            l.chietKhau = Math.max(0, orderSellerDiscount - allocated);
          } else {
            const part = sumTt > 0 ? Math.round(orderSellerDiscount * (l.thanhTien / sumTt)) : Math.round(orderSellerDiscount / nonGiftLines.length);
            l.chietKhau = part;
            allocated += part;
          }
        });
      }
    }
  } else {
    // Shopee Mall & Shopee Thuong: allocate 100% of orderGmv across non-gift items only
    if (nonGiftLines.length === 1) {
      const only = nonGiftLines[0];
      only.thanhTien = orderGmv > 0 ? orderGmv : (only.origGmv > 0 ? only.origGmv : only.lineGmv);
    } else if (nonGiftLines.length > 1) {
      const weights = nonGiftLines.map(l => (l.origGmv > 0 ? l.origGmv : (l.lineGmv > 0 ? l.lineGmv : 1)));
      const weightSum = weights.reduce((s, w) => s + w, 0);
      const targetTotal = orderGmv > 0 ? orderGmv : weightSum;
      let allocated = 0;
      nonGiftLines.forEach((l, idx) => {
        if (idx === nonGiftLines.length - 1) {
          l.thanhTien = Math.max(0, targetTotal - allocated);
        } else {
          const part = weightSum > 0 ? Math.round(targetTotal * (weights[idx] / weightSum)) : Math.round(targetTotal / nonGiftLines.length);
          l.thanhTien = part;
          allocated += part;
        }
      });
    }

    // Apply Shopee seller voucher once on the largest non-gift line
    if (orderSellerDiscount > 0 && nonGiftLines.length > 0) {
      let mainLine = nonGiftLines[0];
      for (const l of nonGiftLines) {
        if (l.thanhTien > mainLine.thanhTien) mainLine = l;
      }
      mainLine.chietKhau = orderSellerDiscount;
    }
  }

  return lines;
}

function getOrderPaidDate(o) {
  const pt = String((o && o.paid_time) || '').slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(pt)) return pt;
  return String((o && o.time) || '').slice(0, 10);
}

async function buildMisaWorkbook({ orders = [], shopIds, startDate, endDate, voucherDate }) {
  const allowedShops = Array.isArray(shopIds) && shopIds.length > 0
    ? new Set(shopIds)
    : new Set(['shopee_manual', 'shopee_api', 'tiktok_api']);

  const validOrders = (orders || [])
    .filter((o) => {
      if (!o || !o.order_id) return false;
      if (!allowedShops.has(o.shop_id)) return false;
      const st = String(o.status || '').trim();
      if (st === 'Đã hủy' || st === 'Hoàn trả' || st === 'Chưa thanh toán') return false;
      const d = getOrderPaidDate(o);
      if (startDate && d < startDate) return false;
      if (endDate && d > endDate) return false;
      return true;
    })
    .sort((a, b) => {
      const ra = SHOP_CONFIG[a.shop_id]?.orderRank || 9;
      const rb = SHOP_CONFIG[b.shop_id]?.orderRank || 9;
      if (ra !== rb) return ra - rb;
      const ta = String(a.paid_time || a.time || '');
      const tb = String(b.paid_time || b.time || '');
      if (ta !== tb) return ta.localeCompare(tb);
      return String(a.order_id).localeCompare(String(b.order_id));
    });

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(TEMPLATE_PATH);
  const ws = wb.getWorksheet('Ban hang');
  if (!ws) throw new Error('Không tìm thấy sheet "Ban hang" trong file mẫu MISA');

  // Clear any leftover rows below header row 8
  if (ws.rowCount > 8) {
    ws.spliceRows(9, ws.rowCount - 8);
  }

  const counters = {}; // key: `${shop_id}_${effectiveYmd}`
  const byShop = {};
  let rowIdx = 9;
  let totalAmount = 0;

  const fixedVoucherYmd = /^\d{4}-\d{2}-\d{2}$/.test(String(voucherDate || '')) ? String(voucherDate) : '';

  for (const order of validOrders) {
    const cfg = SHOP_CONFIG[order.shop_id];
    if (!cfg) continue;

    const orderYmd = getOrderPaidDate(order);
    const effectiveYmd = fixedVoucherYmd || orderYmd;
    const dateDisp = formatDdMmYyyy(effectiveYmd);
    const ddmm = formatDdMm(effectiveYmd);

    const counterKey = `${order.shop_id}_${effectiveYmd}`;
    counters[counterKey] = (counters[counterKey] || 0) + 1;
    const seq = String(counters[counterKey]).padStart(5, '0');
    const voucherNo = `${cfg.prefix}${seq}.${ddmm}`;

    const desc = cleanCustomerDesc(order.order_id, order.customer);
    const lines = buildOrderLines(order);

    if (!byShop[order.shop_id]) {
      byShop[order.shop_id] = { label: cfg.label, orders: 0, rows: 0, total: 0 };
    }
    byShop[order.shop_id].orders += 1;

    for (const line of lines) {
      const r = ws.getRow(rowIdx);
      const isPromo = line.isGift || line.thanhTien === 0;
      const unitPrice = line.sl > 0 ? Math.round((line.thanhTien / line.sl) * 100) / 100 : 0;

      r.getCell(1).value = 'Bán hàng hóa trong nước';
      r.getCell(2).value = 'Chưa thu tiền';
      r.getCell(3).value = 'Có';
      r.getCell(4).value = 'Không';
      r.getCell(6).value = dateDisp;
      r.getCell(7).value = dateDisp;
      r.getCell(8).value = voucherNo;
      r.getCell(9).value = voucherNo;
      r.getCell(14).value = cfg.customerCode;
      r.getCell(15).value = cfg.customerName;
      r.getCell(22).value = desc;
      r.getCell(24).value = 'FYTO.KK095';
      r.getCell(31).value = line.productCode;
      r.getCell(33).value = line.productName;
      if (isPromo) {
        r.getCell(35).value = 'Có';
      }

      // Text-formatted account & warehouse codes
      const textAccounts = [
        [37, '131'],
        [38, '5111'],
        [49, '5111'],
        [58, '33311'],
        [72, '156'],
        [73, '632'],
        [74, '156']
      ];
      for (const [colIdx, codeVal] of textAccounts) {
        const cell = r.getCell(colIdx);
        cell.value = codeVal;
        cell.numFmt = '@';
      }

      r.getCell(39).value = 'Hộp';
      r.getCell(40).value = line.sl;
      r.getCell(41).value = {
        formula: `IF(AN${rowIdx}>0,AP${rowIdx}/AN${rowIdx},0)`,
        result: unitPrice
      };
      r.getCell(41).numFmt = '#,##0';
      r.getCell(42).value = line.thanhTien;
      r.getCell(42).numFmt = '#,##0';

      if (line.chietKhau > 0) {
        r.getCell(46).value = line.chietKhau;
        r.getCell(46).numFmt = '#,##0';
      }

      r.commit();
      totalAmount += line.thanhTien;
      byShop[order.shop_id].rows += 1;
      byShop[order.shop_id].total += line.thanhTien;
      rowIdx += 1;
    }
  }

  const buffer = await wb.xlsx.writeBuffer();
  const sTag = startDate ? formatDdMm(startDate) : 'all';
  const eTag = endDate ? formatDdMm(endDate) : sTag;
  const datePart = sTag === eTag ? sTag : `${sTag}_${eTag}`;
  const shopPart = allowedShops.size === 1
    ? (SHOP_CONFIG[Array.from(allowedShops)[0]]?.prefix || 'San')
    : `${allowedShops.size}san`;
  const filename = `Mau_ban_hang_MISA_${shopPart}_${datePart}.xlsx`;

  return {
    buffer: Buffer.from(buffer),
    filename,
    stats: {
      orderCount: validOrders.length,
      rowCount: rowIdx - 9,
      totalAmount,
      byShop
    }
  };
}

module.exports = {
  buildMisaWorkbook,
  buildOrderLines,
  mapMisaProduct,
  detectComboPack
};
