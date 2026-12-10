/**
 * MISA AMIS SALES IMPORT EXPORTER
 * Tích hợp quy trình tạo file mẫu chứng từ bán hàng đa tiền tệ (.xlsx) chuẩn nhập MISA AMIS Accounting
 * cho 3 sàn: Shopee Mall (Mall), Shopee Thường (SHOP), TikTok Shop (TIK).
 * Hỗ trợ xuất trực tiếp từ sổ đơn hàng trên Fyto Ecom HOẶC chuyển đổi trực tiếp từ file Excel xuất từ sàn.
 */
window.OmniMisaExporter = (function () {
  const BAN_HANG_HEADERS = [
    'Hình thức bán hàng', 'Phương thức thanh toán', 'Kiêm phiếu xuất kho', 'Lập kèm hóa đơn',
    'Đã lập hóa đơn', 'Ngày hạch toán (*)', 'Ngày chứng từ (*)', 'Số chứng từ (*)',
    'Số phiếu xuất', 'Mẫu số HĐ', 'Ký hiệu HĐ', 'Số hóa đơn', 'Ngày hóa đơn',
    'Mã khách hàng', 'Tên khách hàng', 'Địa chỉ', 'Mã số thuế', 'Đơn vị giao đại lý',
    'Người nộp', 'Nộp vào TK', 'Tên ngân hàng', 'Diễn giải/Lý do nộp', 'Lý do xuất',
    'Mã nhân viên bán hàng', 'Số chứng từ kèm theo (Phiếu thu)', 'Số chứng từ kèm theo (Phiếu xuất)',
    'Hạn thanh toán', 'Loại tiền', 'Tỷ giá', 'Tỷ giá hải quan', 'Mã hàng (*)', 'Thuộc combo',
    'Tên hàng', 'Là dòng ghi chú', 'Hàng khuyến mại', 'Chiết khấu thương mại',
    'TK Tiền/Chi phí/Nợ (*)', 'TK Doanh thu/Có (*)', 'ĐVT', 'Số lượng', 'Đơn giá',
    'Thành tiền', 'Thành tiền quy đổi', 'Thành tiền quy đổi theo TGHQ', 'Tỷ lệ CK (%)',
    'Tiền chiết khấu', 'Tiền chiết khấu quy đổi', 'Tiền CK quy đổi theo TGHQ', 'TK chiết khấu',
    'Giá tính thuế XK', '% thuế xuất khẩu', 'Tiền thuế xuất khẩu', 'TK thuế xuất khẩu',
    '% thuế GTGT', '% thuế suất KHAC', 'Tiền thuế GTGT', 'Tiền thuế GTGT quy đổi', 'TK thuế GTGT',
    'Biển kiểm soát ', 'Điểm đi', 'Điểm đến', 'HH không TH trên tờ khai thuế GTGT',
    'Mã khoản mục chi phí', 'Mã đơn vị', 'Mã đối tượng THCP', 'Mã công trình',
    'Số đơn đặt hàng', 'Số hợp đồng bán', 'Mã thống kê', 'Số khế ước cho vay',
    'CP không hợp lý', 'Mã kho', 'TK giá vốn', 'TK Kho', 'Đơn giá vốn', 'Tiền vốn',
    'Hàng hóa giữ hộ/bán hộ'
  ];

  // Bảng tra cứu chuẩn từ sheet "Bảo vệ trang tính2"
  const MISA_CATALOG = [
    { code: 'HB0222', name: 'Tăm Bông Fyto+', keys: ['tăm bông', 'tam bong', 'hàng tặng tăm bông', '[quà tặng] tăm bông'], isGift: true },
    { code: 'HB0210', name: 'Thực phẩm bảo vế sức khỏe Rhamnofit 10 ml', keys: ['rhamnofit'] },
    { code: 'HB0209', name: 'Thực phẩm bảo vệ sức khỏe Fytozinc 100ml', keys: ['fytozinc'] },
    { code: 'HB0206', name: 'Thực phẩm bảo vệ sức khỏe Bronchokid 100 ml', keys: ['bronchokid'] },
    { code: 'HB0205', name: 'Thực phẩm bảo vệ sức khỏe Appetit+ 100 ml', keys: ['appetit'] },
    { code: 'HB0211', name: 'Thực phẩm bảo vế sức khỏe Lactofibre 100ml', keys: ['lactofibre'] }
  ];

  const SHOP_RULES = {
    shopee_manual: {
      prefix: 'Mall',
      customerCode: 'FYTO.KH160',
      customerName: 'FYTO SHOPEE MALL',
      fileSlug: 'Shopee_Mall',
      label: 'Shopee Mall'
    },
    shopee_api: {
      prefix: 'SHOP',
      customerCode: 'FYTO.KH0004',
      customerName: 'Shopee FYTO',
      fileSlug: 'Shopee_Thuong',
      label: 'Shopee Thường'
    },
    tiktok_api: {
      prefix: 'TIK',
      customerCode: 'FYTO.KK037',
      customerName: 'FYTO TIKTOK FYTO',
      fileSlug: 'TikTok',
      label: 'TikTok Shop'
    }
  };

  function norm(s) {
    return String(s || '').toLowerCase().normalize('NFC').trim();
  }

  function formatDateDDMMYYYY(ymd) {
    const m = String(ymd || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
  }

  function formatDDMM(ymd) {
    const m = String(ymd || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[3]}${m[2]}`;
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${p(d.getDate())}${p(d.getMonth() + 1)}`;
  }

  function detectComboMultiplier(productName, variantName, fallbackPackQty = 1) {
    const combined = `${productName || ''} ${variantName || ''}`;
    const m = combined.match(/combo\s*x?\s*(\d+)/i);
    if (m) return Math.max(1, parseInt(m[1], 10));
    return Math.max(1, Math.round(Number(fallbackPackQty) || 1));
  }

  /**
   * Tra mã hàng MISA: kiểm tra từ khóa "tăm bông" ở cả phân loại & tên sản phẩm TRƯỚC Bronchokid
   */
  function mapProductToMisa(productName, variantName, customOverrides = {}) {
    const pNorm = norm(productName);
    const vNorm = norm(variantName);
    const combined = `${vNorm} ${pNorm}`.trim();

    // 1. Luôn kiểm tra Tăm Bông / Hàng tặng trước
    if (combined.includes('tăm bông') || combined.includes('tam bong')) {
      return { code: 'HB0222', name: 'Tăm Bông Fyto+', isGift: true, matched: true };
    }

    // 2. Kiểm tra các sản phẩm chuẩn HB0205–HB0211
    for (const item of MISA_CATALOG) {
      if (item.code === 'HB0222') continue;
      if (item.keys.some(k => combined.includes(k))) {
        const isGift = vNorm.includes('quà tặng') || vNorm.includes('hàng tặng') || pNorm.includes('[quà tặng]');
        return { code: item.code, name: item.name, isGift, matched: true };
      }
    }

    // 3. Kiểm tra bảng ánh xạ người dùng nhập bổ sung (nếu có sản phẩm mới)
    const key = `${productName || ''}${variantName ? ` | ${variantName}` : ''}`.trim();
    if (customOverrides[key] && customOverrides[key].code) {
      return {
        code: customOverrides[key].code.trim(),
        name: (customOverrides[key].name || productName || '').trim(),
        isGift: vNorm.includes('quà tặng') || vNorm.includes('hàng tặng'),
        matched: true
      };
    }

    return {
      code: '',
      name: productName || '',
      isGift: vNorm.includes('quà tặng') || vNorm.includes('hàng tặng'),
      matched: false,
      unmatchedKey: key
    };
  }

  function cleanTikTokAddress(parts) {
    return parts
      .map(s => String(s || '').trim())
      .filter(s => s && !/^[\*\s\-\.,]+$/.test(s))
      .join(', ');
  }

  function buildWorkbookFromRows(dataRows) {
    const aoa = [];
    aoa.push(['FILE MẪU CHỨNG TỪ BÁN HÀNG ĐỂ NHẬP VÀO PHẦN MỀM AMIS ACCOUNTING']);
    aoa.push(['Hướng dẫn:']);
    aoa.push(['- Điền dữ liệu vào các cột tương ứng trên file này']);
    aoa.push(['- Các cột có dấu (*) là những cột bắt buộc']);
    aoa.push(['- Nếu muốn nhập nhiều thông tin hơn người dùng có thể tải mẫu đầy đủ/hoặc tự thêm cột trên mẫu cơ bản']);
    aoa.push(['- Các dòng dữ liệu phía dưới chỉ là ví dụ minh họa']);
    const row7 = new Array(77).fill('');
    row7[30] = 'Chi tiết hàng tiền';
    row7[71] = 'Chi tiết giá vốn';
    aoa.push(row7);
    aoa.push(BAN_HANG_HEADERS);

    for (const r of dataRows) {
      aoa.push(r);
    }

    const ws = XLSX.utils.aoa_to_sheet(aoa);

    // Gán công thức Đơn giá (cột AO / index 40) & định dạng văn bản '@' cho các cột tài khoản / kho
    const textCols = [5, 6, 7, 8, 13, 23, 30, 36, 37, 48, 57, 71, 72, 73];
    for (let i = 0; i < dataRows.length; i++) {
      const excelRow = 9 + i;
      const qty = Number(dataRows[i][39]) || 0;
      const amt = Number(dataRows[i][41]) || 0;
      const unitPrice = qty > 0 ? Math.round((amt / qty) * 100) / 100 : 0;

      // Cột AO (col index 40): công thức =IF(AN{row}>0,AP{row}/AN{row},0)
      const aoRef = XLSX.utils.encode_cell({ r: excelRow - 1, c: 40 });
      ws[aoRef] = { t: 'n', f: `IF(AN${excelRow}>0,AP${excelRow}/AN${excelRow},0)`, v: unitPrice };

      // Ép kiểu text '@' cho các cột tài khoản kế toán & mã kho
      for (const cIdx of textCols) {
        const ref = XLSX.utils.encode_cell({ r: excelRow - 1, c: cIdx });
        if (ws[ref] && ws[ref].v !== '' && ws[ref].v !== undefined && ws[ref].v !== null) {
          ws[ref].t = 's';
          ws[ref].v = String(ws[ref].v);
          ws[ref].z = '@';
        }
      }
    }

    ws['!cols'] = BAN_HANG_HEADERS.map((h, idx) => {
      if (idx === 21 || idx === 32) return { wch: 38 };
      if (idx === 0 || idx === 14) return { wch: 24 };
      if (idx === 7 || idx === 8) return { wch: 18 };
      return { wch: 15 };
    });

    // Sheet 2: Bảo vệ trang tính2
    const wsRef = XLSX.utils.aoa_to_sheet([
      ['Thực phẩm bảo vế sức khỏe Rhamnofit 10 ml', 'HB0210'],
      ['Tăm Bông Fyto+', 'HB0222'],
      ['Thực phẩm bảo vệ sức khỏe Fytozinc 100ml', 'HB0209'],
      ['Thực phẩm bảo vệ sức khỏe Bronchokid 100 ml', 'HB0206'],
      ['Thực phẩm bảo vệ sức khỏe Appetit+ 100 ml', 'HB0205'],
      ['Thực phẩm bảo vế sức khỏe Lactofibre 100ml', 'HB0211']
    ]);
    wsRef['!cols'] = [{ wch: 44 }, { wch: 14 }];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Ban hang');
    XLSX.utils.book_append_sheet(wb, wsRef, 'Bảo vệ trang tính2');
    return wb;
  }

  function makeMisaRow({
    dateDDMMYYYY, voucherNo, customerCode, customerName, desc,
    itemCode, itemName, isPromo, qty, amount, discount
  }) {
    const row = new Array(77).fill('');
    row[0] = 'Bán hàng hóa trong nước';      // A: Hình thức bán hàng
    row[1] = 'Chưa thu tiền';                // B: Phương thức thanh toán
    row[2] = 'Có';                           // C: Kiêm phiếu xuất kho
    row[3] = 'Không';                        // D: Lập kèm hóa đơn
    row[5] = dateDDMMYYYY;                   // F: Ngày hạch toán (*)
    row[6] = dateDDMMYYYY;                   // G: Ngày chứng từ (*)
    row[7] = voucherNo;                      // H: Số chứng từ (*)
    row[8] = voucherNo;                      // I: Số phiếu xuất
    row[13] = customerCode;                  // N: Mã khách hàng
    row[14] = customerName;                  // O: Tên khách hàng
    row[21] = desc;                          // V: Diễn giải/Lý do nộp
    row[23] = 'FYTO.KK095';                  // X: Mã nhân viên bán hàng
    row[30] = itemCode;                      // AE: Mã hàng (*)
    row[32] = itemName;                      // AG: Tên hàng
    row[34] = isPromo ? 'Có' : '';           // AI: Hàng khuyến mại
    row[36] = '131';                         // AK: TK Tiền/Chi phí/Nợ (*)
    row[37] = '5111';                        // AL: TK Doanh thu/Có (*)
    row[38] = 'Hộp';                         // AM: ĐVT
    row[39] = qty;                           // AN: Số lượng
    row[40] = qty > 0 ? Math.round(amount / qty) : 0; // AO: Đơn giá (sẽ ghi công thức)
    row[41] = Math.round(amount);            // AP: Thành tiền
    row[45] = discount > 0 ? Math.round(discount) : ''; // AT: Tiền chiết khấu
    row[48] = '5111';                        // AW: TK chiết khấu
    row[57] = '33311';                       // BF: TK thuế GTGT
    row[71] = '156';                         // BT: Mã kho
    row[72] = '632';                         // BU: TK giá vốn
    row[73] = '156';                         // BV: TK Kho
    return row;
  }

  /**
   * Chuẩn bị dữ liệu MISA từ danh sách đơn hàng trên Fyto Ecom (tách riêng từng sàn)
   */
  function prepareFromDashboardOrders(orders, shopId, accountingDateYmd, customOverrides = {}) {
    const Store = window.OmniStore;
    const rule = SHOP_RULES[shopId];
    if (!rule) return { shopId, rows: [], orderCount: 0, totalAmount: 0, unmatched: [] };

    const dateDDMMYYYY = formatDateDDMMYYYY(accountingDateYmd);
    const ddmm = formatDDMM(accountingDateYmd);

    // Lọc bỏ đơn Đã hủy / Hoàn trả / Chưa thanh toán & sắp xếp theo thời gian tăng dần để đánh số chứng từ đẹp
    const validOrders = orders
      .filter(o => o.shop_id === shopId && o.status !== 'Đã hủy' && o.status !== 'Hoàn trả' && o.status !== 'Chưa thanh toán')
      .sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')));

    const rows = [];
    const unmatchedSet = new Map();
    let totalAmount = 0;

    validOrders.forEach((o, idx) => {
      const seq = String(idx + 1).padStart(5, '0');
      const voucherNo = `${rule.prefix}${seq}.${ddmm}`;
      const desc = `${o.order_id}${o.customer ? ` - ${o.customer}` : ''}`;
      const items = (Array.isArray(o.items) && o.items.length > 0)
        ? o.items
        : [{ sku_id: o.sku_id, product: o.product || '', variant: o.variant || '', qty: o.qty || 1, gmv: o.gmv || 0 }];

      const orderDiscount = Math.round(Number(o.seller_discount ?? o.discount ?? 0) || 0);
      let discountApplied = false;

      // Tính tỷ lệ phân bổ GMV theo số lượng nếu item không có line gmv; ưu tiên orig_gmv (giá trước CK) nếu có
      const sumItemGmv = items.reduce((s, it) => s + (Number(it.orig_gmv) || Number(it.gmv) || 0), 0);
      const nonGiftItems = items.filter(it => !mapProductToMisa(it.product, it.variant, customOverrides).isGift);
      const nonGiftQtySum = nonGiftItems.reduce((s, it) => s + Math.max(1, Math.round(Number(it.qty) || 1)), 0) || 1;

      items.forEach((it) => {
        const mapped = mapProductToMisa(it.product, it.variant, customOverrides);
        if (!mapped.matched) {
          unmatchedSet.set(mapped.unmatchedKey, { key: mapped.unmatchedKey, product: it.product || '', variant: it.variant || '' });
        }

        const matchedSku = Store && Store.findMatchingSku ? Store.findMatchingSku(shopId, it.sku_id, it.product, it.variant) : null;
        const baseQty = Math.max(1, Math.round(Number(it.qty) || 1));
        const mult = mapped.isGift ? 1 : detectComboMultiplier(it.product, it.variant, matchedSku?.pack_qty || 1);
        const finalQty = baseQty * mult;

        let lineAmt = Math.round((Number(it.orig_gmv) > 0 ? Number(it.orig_gmv) : Number(it.gmv)) || 0);
        if (sumItemGmv === 0 && !mapped.isGift && nonGiftItems.length > 0) {
          lineAmt = Math.round((Number(o.gmv) || 0) * (baseQty / nonGiftQtySum));
        }
        const isPromo = mapped.isGift || lineAmt === 0;

        let lineDiscount = 0;
        if (orderDiscount > 0 && !discountApplied && !isPromo) {
          lineDiscount = orderDiscount;
          discountApplied = true;
        }

        totalAmount += lineAmt;
        rows.push(makeMisaRow({
          dateDDMMYYYY,
          voucherNo,
          customerCode: rule.customerCode,
          customerName: rule.customerName,
          desc,
          itemCode: mapped.code || 'CHUA_CO_MA',
          itemName: mapped.name,
          isPromo,
          qty: finalQty,
          amount: lineAmt,
          discount: lineDiscount
        }));
      });
    });

    return {
      shopId,
      rule,
      fileName: `Mau_ban_hang_${rule.fileSlug}_${ddmm}.xlsx`,
      rows,
      orderCount: validOrders.length,
      totalAmount,
      unmatched: Array.from(unmatchedSet.values())
    };
  }

  /**
   * Đọc trực tiếp file Excel xuất từ sàn Shopee hoặc TikTok Shop và chuyển sang định dạng MISA
   */
  function parseRawPlatformExcel(fileBuffer, shopId, accountingDateYmd, customOverrides = {}) {
    const rule = SHOP_RULES[shopId];
    if (!rule) throw new Error('Gian hàng không hợp lệ.');
    const wb = XLSX.read(fileBuffer, { type: 'array' });
    const dateDDMMYYYY = formatDateDDMMYYYY(accountingDateYmd);
    const ddmm = formatDDMM(accountingDateYmd);

    const rows = [];
    const unmatchedSet = new Map();
    let totalAmount = 0;
    const voucherByOrder = new Map();
    let orderSeq = 0;
    const getVoucher = (oid) => {
      if (!voucherByOrder.has(oid)) {
        orderSeq += 1;
        voucherByOrder.set(oid, `${rule.prefix}${String(orderSeq).padStart(5, '0')}.${ddmm}`);
      }
      return voucherByOrder.get(oid);
    };

    if (shopId === 'tiktok_api') {
      const sheetName = wb.SheetNames.find(n => n.toLowerCase().includes('orderskulist')) || wb.SheetNames[0];
      const ws = wb.Sheets[sheetName];
      const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
      if (matrix.length < 3) throw new Error('File TikTok Shop không có dữ liệu đơn hàng.');

      const headers = matrix[0].map(h => String(h || '').trim());
      const colIdx = (name) => headers.findIndex(h => h.toLowerCase() === name.toLowerCase());
      const iOrder = colIdx('Order ID');
      const iStatus = colIdx('Order Status');
      const iProd = colIdx('Product Name');
      const iVar = colIdx('Variation');
      const iQty = colIdx('Quantity');
      const iUnitPrice = colIdx('SKU Unit Original Price');
      const iSellerDisc = colIdx('SKU Seller Discount');
      const iDistrict = colIdx('District');
      const iProvince = colIdx('Province');
      const iDetailAddr = colIdx('Detail Address');

      // Bỏ qua dòng 2 (index 1) vì là dòng mô tả tiếng Anh của TikTok Shop
      for (let r = 2; r < matrix.length; r++) {
        const line = matrix[r];
        const oid = String(line[iOrder] || '').trim();
        if (!oid) continue;
        const st = String(line[iStatus] || '').trim().toLowerCase();
        if (st.includes('cancel') || st.includes('hủy') || st.includes('unpaid')) continue;

        const prodName = String(line[iProd] || '').trim();
        const varName = iVar >= 0 ? String(line[iVar] || '').trim() : '';
        const mapped = mapProductToMisa(prodName, varName, customOverrides);
        if (!mapped.matched) {
          unmatchedSet.set(mapped.unmatchedKey, { key: mapped.unmatchedKey, product: prodName, variant: varName });
        }

        const baseQty = Math.max(1, parseInt(line[iQty], 10) || 1);
        const mult = mapped.isGift ? 1 : detectComboMultiplier(prodName, varName, 1);
        const finalQty = baseQty * mult;

        const parseNum = (v) => {
          if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
          let s = String(v || '0').trim().replace(/[^\d.,-]/g, '');
          if (!s) return 0;
          if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) {
            s = s.replace(/\./g, '').replace(',', '.');
          } else {
            s = s.replace(/,/g, '');
          }
          return Number(s) || 0;
        };
        const unitOrig = parseNum(line[iUnitPrice]);
        const amount = Math.round(unitOrig * baseQty);
        const sellerDisc = iSellerDisc >= 0 ? Math.round(parseNum(line[iSellerDisc])) : 0;
        const isPromo = mapped.isGift || amount === 0;

        const addr = cleanTikTokAddress([
          iDetailAddr >= 0 ? line[iDetailAddr] : '',
          iDistrict >= 0 ? line[iDistrict] : '',
          iProvince >= 0 ? line[iProvince] : ''
        ]);
        const desc = addr ? `${oid} - ${addr}` : oid;

        totalAmount += amount;
        rows.push(makeMisaRow({
          dateDDMMYYYY,
          voucherNo: getVoucher(oid),
          customerCode: rule.customerCode,
          customerName: rule.customerName,
          desc,
          itemCode: mapped.code || 'CHUA_CO_MA',
          itemName: mapped.name,
          isPromo,
          qty: finalQty,
          amount,
          discount: sellerDisc
        }));
      }
    } else {
      // Shopee Mall hoặc Shopee Thường
      const sheetName = wb.SheetNames.find(n => n.toLowerCase() === 'orders') || wb.SheetNames[0];
      const ws = wb.Sheets[sheetName];
      const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
      if (matrix.length < 2) throw new Error('File Shopee không có dữ liệu đơn hàng.');

      const headers = matrix[0].map(h => String(h || '').trim());
      const findCol = (exact) => headers.findIndex(h => h === exact);
      const findColCI = (name) => headers.findIndex(h => h.toLowerCase() === name.toLowerCase());

      const iOrder = findColCI('Mã đơn hàng');
      const iStatus = findColCI('Trạng Thái Đơn Hàng');
      const iProd = findColCI('Tên sản phẩm');
      const iVar = findColCI('Tên phân loại hàng');
      const iQty = findColCI('Số lượng');
      // Cột AC: 'Tổng số tiền Người mua thanh toán' (viết hoa chữ Người) — phân biệt với cột AT tổng đơn
      let iLinePay = findCol('Tổng số tiền Người mua thanh toán');
      if (iLinePay < 0) iLinePay = headers.findIndex(h => h.toLowerCase().includes('tổng số tiền người mua thanh toán'));
      const iVoucherShop = findColCI('Mã giảm giá của Shop');
      const iAddr = findColCI('Địa chỉ nhận hàng');
      const iBuyer = findColCI('Người Mua');

      const discountUsedForOrder = new Set();

      for (let r = 1; r < matrix.length; r++) {
        const line = matrix[r];
        const oid = String(line[iOrder] || '').trim();
        if (!oid) continue;
        const st = String(line[iStatus] || '').trim().toLowerCase();
        if (st === 'đã hủy' || st === 'cancelled' || st.includes('chưa thanh toán')) continue;

        const prodName = String(line[iProd] || '').trim();
        const varName = iVar >= 0 ? String(line[iVar] || '').trim() : '';
        const mapped = mapProductToMisa(prodName, varName, customOverrides);
        if (!mapped.matched) {
          unmatchedSet.set(mapped.unmatchedKey, { key: mapped.unmatchedKey, product: prodName, variant: varName });
        }

        const baseQty = Math.max(1, parseInt(line[iQty], 10) || 1);
        const mult = mapped.isGift ? 1 : detectComboMultiplier(prodName, varName, 1);
        const finalQty = baseQty * mult;

        const parseNum = (v) => {
          if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
          let s = String(v || '0').trim().replace(/[^\d.,-]/g, '');
          if (!s) return 0;
          if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) {
            s = s.replace(/\./g, '').replace(',', '.');
          } else {
            s = s.replace(/,/g, '');
          }
          return Number(s) || 0;
        };
        const amount = iLinePay >= 0 ? Math.round(parseNum(line[iLinePay])) : 0;
        const shopVoucher = iVoucherShop >= 0 ? Math.round(parseNum(line[iVoucherShop])) : 0;
        const isPromo = mapped.isGift || amount === 0;

        let lineDiscount = 0;
        if (shopVoucher > 0 && !isPromo && !discountUsedForOrder.has(oid)) {
          lineDiscount = shopVoucher;
          discountUsedForOrder.add(oid);
        }

        const addr = String((iAddr >= 0 ? line[iAddr] : '') || (iBuyer >= 0 ? line[iBuyer] : '') || '').trim();
        const desc = addr ? `${oid} - ${addr}` : oid;

        totalAmount += amount;
        rows.push(makeMisaRow({
          dateDDMMYYYY,
          voucherNo: getVoucher(oid),
          customerCode: rule.customerCode,
          customerName: rule.customerName,
          desc,
          itemCode: mapped.code || 'CHUA_CO_MA',
          itemName: mapped.name,
          isPromo,
          qty: finalQty,
          amount,
          discount: lineDiscount
        }));
      }
    }

    return {
      shopId,
      rule,
      fileName: `Mau_ban_hang_${rule.fileSlug}_${ddmm}.xlsx`,
      rows,
      orderCount: voucherByOrder.size,
      totalAmount,
      unmatched: Array.from(unmatchedSet.values())
    };
  }

  function downloadPrepared(prepared) {
    if (!prepared || !prepared.rows.length) {
      window.OmniStore.showToast(`Không có dòng dữ liệu hợp lệ cho ${prepared?.rule?.label || 'sàn này'}.`, 'error');
      return false;
    }
    if (typeof XLSX === 'undefined') {
      window.OmniStore.showToast('Thư viện XLSX chưa sẵn sàng.', 'error');
      return false;
    }
    const wb = buildWorkbookFromRows(prepared.rows);
    XLSX.writeFile(wb, prepared.fileName);
    return true;
  }

  function downloadCombined(preparedList, accountingDateYmd) {
    const allRows = [];
    let totalOrders = 0;
    for (const p of preparedList || []) {
      if (p && Array.isArray(p.rows) && p.rows.length > 0) {
        allRows.push(...p.rows);
        totalOrders += Number(p.orderCount) || 0;
      }
    }
    if (allRows.length === 0) {
      window.OmniStore.showToast('Không có đơn hàng hợp lệ nào để xuất file MISA.', 'error');
      return false;
    }
    if (typeof XLSX === 'undefined') {
      window.OmniStore.showToast('Thư viện XLSX chưa sẵn sàng.', 'error');
      return false;
    }
    const ddmm = formatDDMM(accountingDateYmd);
    const wb = buildWorkbookFromRows(allRows);
    const fileName = `Mau_ban_hang_Tong_hop_${ddmm}.xlsx`;
    XLSX.writeFile(wb, fileName);
    return { fileName, orderCount: totalOrders, rowCount: allRows.length };
  }

  return {
    SHOP_RULES,
    MISA_CATALOG,
    prepareFromDashboardOrders,
    parseRawPlatformExcel,
    downloadPrepared,
    downloadCombined
  };
})();
