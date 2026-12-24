const path = require('path');
const ExcelJS = require('exceljs');

const TEMPLATE_PATH = path.join(__dirname, '..', 'assets', 'Mau_ban_hang_da_tien_te_template.xlsx');

const SHOP_META = {
  shopee_manual: { name: 'Shopee Mall', prefix: 'Mall', khCode: 'FYTO.KH160', khName: 'FYTO SHOPEE MALL' },
  shopee_api: { name: 'Shopee Thường', prefix: 'SHOP', khCode: 'FYTO.KH0004', khName: 'Shopee FYTO' },
  tiktok_api: { name: 'TikTok Shop', prefix: 'TIK', khCode: 'FYTO.KK037', khName: 'FYTO TIKTOK FYTO' }
};

const MISA_CATALOG = [
  { kw: 'tăm bông', code: 'HB0222', name: 'Tăm Bông Fyto+', isGift: true, unit: 'Hộp' },
  { kw: 'bàn chải', code: 'KK-08', name: 'Bàn chải cho bé từ 1-3 tuổi Dr.Obok', isGift: true, unit: 'Cái' },
  { kw: 'dr.obok', code: 'KK-08', name: 'Bàn chải cho bé từ 1-3 tuổi Dr.Obok', isGift: true, unit: 'Cái' },
  { kw: 'rhamnofit', code: 'HB0210', name: 'Thực phẩm bảo vế sức khỏe Rhamnofit 10 ml', isGift: false, unit: 'Hộp' },
  { kw: 'fytozinc', code: 'HB0209', name: 'Thực phẩm bảo vệ sức khỏe Fytozinc 100ml', isGift: false, unit: 'Hộp' },
  { kw: 'bronchokid', code: 'HB0206', name: 'Thực phẩm bảo vệ sức khỏe Bronchokid 100 ml', isGift: false, unit: 'Hộp' },
  { kw: 'appetit', code: 'HB0205', name: 'Thực phẩm bảo vệ sức khỏe Appetit+ 100 ml', isGift: false, unit: 'Hộp' },
  { kw: 'lactofibre', code: 'HB0211', name: 'Thực phẩm bảo vế sức khỏe Lactofibre 100ml', isGift: false, unit: 'Hộp' }
];

function isGiftText(prod, variant) {
  const txt = `${prod || ''} ${variant || ''}`.toLowerCase();
  return ['hàng tặng', 'quà tặng', 'tăm bông', 'bàn chải', 'dr.obok'].some(k => txt.includes(k));
}

function detectCombo(prod, variant) {
  const txt = `${prod || ''} ${variant || ''}`;
  const m = txt.match(/combo\s*(\d+)/i);
  if (m) return Math.max(1, parseInt(m[1], 10) || 1);
  return 1;
}

function mapMisaItem(prod, variant) {
  const txt = `${prod || ''} ${variant || ''}`.toLowerCase();
  for (const entry of MISA_CATALOG) {
    if (txt.includes(entry.kw)) return entry;
  }
  return { code: 'CHUA_CO_MA', name: String(prod || 'Sản phẩm'), isGift: false, unit: 'Hộp' };
}

async function buildMisaPackedDayWorkbook(allOrders, targetDate, shopFilter = 'all') {
  const ymd = String(targetDate || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) {
    throw new Error('Ngày xuất MISA không hợp lệ (định dạng YYYY-MM-DD).');
  }
  const [yyyy, mm, dd] = ymd.split('-');
  const ddmmyyyy = `${dd}/${mm}/${yyyy}`;
  const ddmmyyyyDash = `${dd}-${mm}-${yyyy}`;
  const ddmm = `${dd}${mm}`;

  const orders = (allOrders || []).filter((o) => {
    if (!o) return false;
    const pt = String(o.prepared_time || '').trim();
    if (!pt.startsWith(ymd)) return false;
    if (o.status === 'Đã hủy' || o.status === 'Hoàn trả') return false;
    if (shopFilter && shopFilter !== 'all' && o.shop_id !== shopFilter) return false;
    return Boolean(SHOP_META[o.shop_id]);
  });

  if (orders.length === 0) {
    throw new Error(`Không có đơn hàng nào ghi nhận đã đóng trong ngày ${ddmmyyyy}.`);
  }

  // Aggregate by (shop_id, code, isPromo)
  const agg = new Map();
  const shopOrderCounts = { shopee_manual: 0, shopee_api: 0, tiktok_api: 0 };

  const getBucket = (sid, code, isPromo, name, unit) => {
    const key = `${sid}|${code}|${isPromo ? '1' : '0'}`;
    if (!agg.has(key)) {
      agg.set(key, { sid, code, isPromo, name, unit, qty: 0, amount: 0, discount: 0 });
    }
    return agg.get(key);
  };

  for (const o of orders) {
    const sid = o.shop_id;
    shopOrderCounts[sid] = (shopOrderCounts[sid] || 0) + 1;
    const items = (Array.isArray(o.items) && o.items.length > 0)
      ? o.items
      : [{ product: o.product, variant: '', qty: o.qty || 1, gmv: o.gmv || 0, orig_gmv: o.gmv || 0 }];
    const orderDisc = Number(o.discount) || 0;

    const mainItems = [];
    let giftGmvPool = 0;

    for (const it of items) {
      const prod = it.product || '';
      const variant = it.variant || '';
      const qtyRaw = Math.max(1, Number(it.qty) || 1);
      const mapped = mapMisaItem(prod, variant);
      if (isGiftText(prod, variant) || mapped.isGift) {
        giftGmvPool += Number(it.gmv) || 0;
        const b = getBucket(sid, mapped.code, true, mapped.name, mapped.unit);
        b.qty += qtyRaw;
      } else {
        mainItems.push({ it, mapped, qtyRaw });
      }
    }

    mainItems.forEach(({ it, mapped, qtyRaw }, idx) => {
      const qtyFinal = qtyRaw * detectCombo(it.product, it.variant);
      let amt = 0;
      if (sid === 'tiktok_api') {
        amt = Number(it.orig_gmv) || Number(it.gmv) || 0;
      } else {
        amt = (Number(it.gmv) || 0) + (idx === 0 ? giftGmvPool : 0);
      }
      const disc = idx === 0 ? orderDisc : 0;
      const b = getBucket(sid, mapped.code, false, mapped.name, mapped.unit);
      b.qty += qtyFinal;
      b.amount += amt;
      b.discount += disc;
    });
  }

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(TEMPLATE_PATH);
  const ws = wb.getWorksheet('Ban hang');
  if (!ws) throw new Error('File mẫu MISA thiếu sheet "Ban hang".');

  // Remove any template sample rows from row 9 onward
  while (ws.rowCount >= 9) {
    ws.spliceRows(9, 1);
  }

  let rowIdx = 9;
  const shopSequence = ['shopee_manual', 'shopee_api', 'tiktok_api'];
  let totalRows = 0;

  for (const sid of shopSequence) {
    const rows = Array.from(agg.values())
      .filter(b => b.sid === sid)
      .sort((a, b) => Number(a.isPromo) - Number(b.isPromo) || a.code.localeCompare(b.code));
    if (rows.length === 0) continue;

    const meta = SHOP_META[sid];
    const docNo = `${meta.prefix}00001.${ddmm}`;
    const reason = `Bán hàng ${meta.name} ngày ${ddmmyyyy} (gộp ${shopOrderCounts[sid]} đơn chuẩn bị hàng)`;

    for (const rec of rows) {
      const r = rowIdx;
      const row = ws.getRow(r);
      const finalAmt = rec.isPromo ? 0 : Math.round(rec.amount);
      const finalDisc = rec.isPromo ? 0 : Math.round(rec.discount);

      row.getCell(1).value = 'Bán hàng hóa trong nước';
      row.getCell(2).value = 'Chưa thu tiền';
      row.getCell(3).value = 'Có';
      row.getCell(4).value = 'Không';
      row.getCell(6).value = ddmmyyyy;
      row.getCell(7).value = ddmmyyyy;
      row.getCell(8).value = docNo;
      row.getCell(9).value = docNo;
      row.getCell(14).value = meta.khCode;
      row.getCell(15).value = meta.khName;
      row.getCell(22).value = reason;
      row.getCell(24).value = 'FYTO.KK095';
      row.getCell(31).value = rec.code;
      row.getCell(33).value = rec.name;
      row.getCell(35).value = (rec.isPromo || finalAmt === 0) ? 'Có' : 'Không';

      const textAccounts = [
        [37, '131'], [38, '5111'], [49, '5111'], [58, '33311'],
        [72, '156'], [73, '632'], [74, '156']
      ];
      for (const [col, val] of textAccounts) {
        const cell = row.getCell(col);
        cell.value = val;
        cell.numFmt = '@';
      }

      row.getCell(39).value = rec.unit || 'Hộp';
      row.getCell(40).value = rec.qty;
      row.getCell(41).value = {
        formula: `IF(AN${r}>0,AP${r}/AN${r},0)`,
        result: rec.qty > 0 ? +(finalAmt / rec.qty).toFixed(2) : 0
      };
      row.getCell(42).value = finalAmt;
      if (finalDisc > 0) {
        row.getCell(46).value = finalDisc;
      }

      row.commit();
      rowIdx += 1;
      totalRows += 1;
    }
  }

  const buffer = await wb.xlsx.writeBuffer();
  const filename = `Mẫu Bán hàng Misa ${ddmmyyyyDash}.xlsx`;
  return { buffer, filename, orderCount: orders.length, rowCount: totalRows };
}

module.exports = { buildMisaPackedDayWorkbook };
