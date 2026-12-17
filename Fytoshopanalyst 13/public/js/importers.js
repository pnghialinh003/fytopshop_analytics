/**
 * IMPORTERS — Bộ đọc & xuất file mẫu Excel (.xlsx) khớp 100% 3 báo cáo Shopee Seller Centre:
 * 1. Order.all.*.xlsx (GMV tính theo cột AC "Tổng số tiền Người mua thanh toán")
 * 2. mass_update_basic_info_*.xlsx (Chỉ lấy Mã Sản phẩm & Tên Sản phẩm)
 * 3. shopee-shop-stats.*.xlsx (Phân tích bán hàng: Traffic, Click, Hiển thị, Nguồn doanh thu)
 */
window.OmniImporters = (function () {
  const Store = window.OmniStore;

  function toNum(v) {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    const n = Number(String(v || '').replace(/[^0-9.-]/g, ''));
    return isFinite(n) ? n : 0;
  }

  function parseVnNum(v) {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    const s = String(v || '').trim().replace(/%/g, '').replace(/\./g, '').replace(/,/g, '.');
    const n = Number(s);
    return isFinite(n) ? n : 0;
  }

  function dmyToYmd(v) {
    const m = String(v || '').trim().match(/^(\d{2})-(\d{2})-(\d{4})$/);
    return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
  }

  function getColExactFirst(row, names) {
    for (const c of names) {
      if (row[c] !== undefined) return row[c];
    }
    const keys = Object.keys(row);
    for (const c of names) {
      const target = c.normalize('NFC').toLowerCase().trim();
      const found = keys.find(k => k.normalize('NFC').toLowerCase().trim() === target);
      if (found !== undefined) return row[found];
    }
    return '';
  }

  function parseAnyDateTime(raw) {
    const s = String(raw || '').trim();
    // YYYY-MM-DD ...
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{2}:\d{2}))?/);
    if (m) return { date: `${m[1]}-${m[2]}-${m[3]}`, time: `${m[1]}-${m[2]}-${m[3]} ${m[4] || '00:00'}` };
    // DD/MM/YYYY HH:mm:ss (TikTok Shop format)
    m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}:\d{2}))?/);
    if (m) return { date: `${m[3]}-${m[2]}-${m[1]}`, time: `${m[3]}-${m[2]}-${m[1]} ${m[4] || '00:00'}` };
    return null;
  }

  function importOrdersXlsx(arrayBuffer, shopId) {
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

  function parseShopeeStockText(v) {
    if (typeof v === 'number') return isFinite(v) ? Math.round(v) : 0;
    const s = String(v || '').trim().toLowerCase().replace(/,/g, '.');
    if (!s) return 0;
    const km = s.match(/^([\d.]+)\s*k$/);
    if (km) return Math.round(Number(km[1]) * 1000);
    const n = Number(s.replace(/[^0-9.-]/g, ''));
    return isFinite(n) ? Math.round(n) : 0;
  }

  function importProductsXlsx(arrayBuffer, shopId) {
    if (typeof XLSX === 'undefined') throw new Error('Thư viện Excel chưa sẵn sàng.');
    const wb = XLSX.read(new Uint8Array(arrayBuffer), { type: 'array' });

    // Pick best sheet containing product headers (handles Shopee, TikTok Template, and custom sheets)
    let chosenSheet = wb.SheetNames[0];
    let aoa = [];
    let headerIdx = -1;
    let colIdx = {};

    const findHeaderInAoa = (rows) => {
      for (let i = 0; i < Math.min(rows.length, 15); i++) {
        const cells = (rows[i] || []).map(c => String(c || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim());
        const iProdId = cells.findIndex(c =>
          c === 'et_title_product_id' || c === 'product id' || c === 'mã sản phẩm' ||
          c.includes('id sản phẩm') || c.includes('product_id')
        );
        const iName = cells.findIndex(c =>
          c === 'et_title_product_name' || c === 'product name' || c === 'tên sản phẩm' ||
          c.includes('tên sản phẩm') || c.includes('product_name')
        );
        if (iProdId >= 0 && iName >= 0) {
          return {
            headerIdx: i,
            colIdx: {
              productId: iProdId,
              modelId: cells.findIndex(c =>
                c === 'et_title_variation_id' || c === 'sku id' || c === 'model id' ||
                c.includes('model id') || c.includes('mã phân loại') || c.includes('variation_id')
              ),
              name: iName,
              variant: cells.findIndex(c =>
                c === 'et_title_variation_name' || c === 'tên phân loại' || c === 'phân loại hàng' ||
                c === 'variation' || c === 'option' ||
                (c.includes('phân loại') && !c.includes('mã') && !c.includes('sku')) ||
                (c.includes('variation') && !c.includes('id') && !c.includes('sku') && !c.includes('price') && !c.includes('stock'))
              ),
              sellerSku: cells.findIndex(c =>
                c === 'et_title_variation_sku' || c === 'seller sku' || c === 'sku' || c === 'sku phân loại hàng'
              ),
              parentSku: cells.findIndex(c =>
                c === 'et_title_parent_sku' || c === 'sku sản phẩm'
              ),
              price: cells.findIndex(c =>
                c === 'et_title_variation_price' || c === 'giá' || c === 'price' ||
                c.includes('giá bán') || c.includes('retail price')
              ),
              stockNum: cells.findIndex(c =>
                c === 'et_title_variation_stock' || c === 'số lượng' || c === 'quantity' || c === 'stock' ||
                (c.includes('tồn kho') && c.includes('số lượng'))
              ),
              stockDisp: cells.findIndex(c => c.includes('tồn kho') && !c.includes('số lượng')),
              note: cells.findIndex(c => c.includes('ghi chú'))
            }
          };
        }
      }
      return null;
    };

    const preferredOrder = [
      ...wb.SheetNames.filter(n => /sản phẩm|template|product|sheet1/i.test(n)),
      ...wb.SheetNames.filter(n => !/sản phẩm|template|product|sheet1/i.test(n))
    ];
    for (const sn of preferredOrder) {
      const candidateAoa = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, defval: '' });
      const found = findHeaderInAoa(candidateAoa);
      if (found) {
        chosenSheet = sn;
        aoa = candidateAoa;
        headerIdx = found.headerIdx;
        colIdx = found.colIdx;
        break;
      }
    }
    if (!aoa.length) {
      chosenSheet = wb.SheetNames[0];
      aoa = XLSX.utils.sheet_to_json(wb.Sheets[chosenSheet], { header: 1, defval: '' });
    }

    // Auto-detect target shop from Shopee mass_update metadata (Row 2) or TikTok headers
    let targetShop = shopId;
    const metaText = aoa.slice(0, 4).map(r => (r || []).join(' ')).join(' ');
    if (metaText.includes('1148255286')) targetShop = 'shopee_api';
    else if (metaText.includes('760725242')) targetShop = 'shopee_manual';
    else if (/tiktok|product id.*product name/i.test(metaText) && !metaText.includes('et_title_product_id')) {
      if (wb.SheetNames.some(n => /template/i.test(n)) || /category|product description|seller sku/i.test(metaText)) {
        targetShop = 'tiktok_api';
      }
    }

    let count = 0;

    if (headerIdx >= 0) {
      for (let i = headerIdx + 1; i < aoa.length; i++) {
        const row = aoa[i] || [];
        const prodId = String(row[colIdx.productId] || '').trim();
        const pname = String(row[colIdx.name] || '').trim();
        if (!prodId || !pname || !/^\d+$/.test(prodId)) continue;

        const modelId = colIdx.modelId >= 0 ? String(row[colIdx.modelId] || '').trim() : '';
        const variant = colIdx.variant >= 0 ? String(row[colIdx.variant] || '').trim() : '';
        const sellerSku = (colIdx.sellerSku >= 0 ? String(row[colIdx.sellerSku] || '').trim() : '') ||
                          (colIdx.parentSku >= 0 ? String(row[colIdx.parentSku] || '').trim() : '');
        const price = colIdx.price >= 0 ? Math.round(toNum(row[colIdx.price])) : 0;
        let stockInit = 0;
        if (colIdx.stockNum >= 0 && row[colIdx.stockNum] !== '' && row[colIdx.stockNum] !== null && row[colIdx.stockNum] !== undefined) {
          stockInit = parseShopeeStockText(row[colIdx.stockNum]);
        } else if (colIdx.stockDisp >= 0) {
          stockInit = parseShopeeStockText(row[colIdx.stockDisp]);
        }
        const note = colIdx.note >= 0 ? String(row[colIdx.note] || '').trim() : '';
        const uniqueKey = modelId || prodId;

        const existing = Store.state.data.skus.find(s =>
          s.shop_id === targetShop && (
            (modelId && (s.model_id === modelId || s.sku_id === modelId)) ||
            (!modelId && s.product_id === prodId && (s.variant || '') === variant)
          )
        );
        if (existing) {
          existing.product_id = prodId;
          existing.model_id = modelId || existing.model_id || '';
          existing.sku_id = uniqueKey;
          if (sellerSku) existing.seller_sku = sellerSku;
          existing.name = pname;
          if (variant) existing.variant = variant;
          if (price > 0) existing.price = price;
          if (stockInit > 0) existing.stock_initial = stockInit;
          if (note) existing.note = note;
        } else {
          Store.state.data.skus.push({
            sku_id: uniqueKey,
            product_id: prodId,
            model_id: modelId,
            seller_sku: sellerSku,
            name: pname,
            variant,
            shop_id: targetShop,
            price,
            stock_initial: stockInit,
            note,
            master_id: '',
            pack_qty: Store.detectPackQty(pname, variant),
            sold: 0
          });
        }
        count++;
      }
    } else {
      // Fallback: Shopee mass_update_basic_info format without detected header
      for (let i = 0; i < aoa.length; i++) {
        const pid = String(aoa[i][0] || '').trim();
        const pname = String(aoa[i][2] || '').trim();
        if (!pid || !pname || !/^\d+$/.test(pid)) continue;
        const existing = Store.state.data.skus.find(s => s.sku_id === pid && s.shop_id === targetShop);
        if (existing) {
          existing.name = pname;
        } else {
          Store.state.data.skus.push({ sku_id: pid, product_id: pid, model_id: '', seller_sku: '', name: pname, variant: '', shop_id: targetShop, stock_initial: 0, price: 0, note: '', master_id: '', pack_qty: Store.detectPackQty(pname, ''), sold: 0 });
        }
        count++;
      }
    }

    Store.saveData(Store.state.data);
    return count;
  }

  function rebuildMonthlyFromDaily(shopId, affectedMonths) {
    const map = Store.state.data.channelSummary || {};
    const prefix = `${shopId}__`;
    for (const ym of affectedMonths) {
      const tot = { product_card: 0, video: 0, live: 0, live_aff: 0, live_seller: 0, video_aff: 0, video_seller: 0, affiliate: 0, ads: 0 };
      let hasSplit = false;
      for (const [k, v] of Object.entries(map)) {
        if (!v || !k.startsWith(prefix)) continue;
        const p = k.slice(prefix.length);
        if (/^\d{4}-\d{2}-\d{2}$/.test(p) && p.startsWith(ym)) {
          tot.product_card += Number(v.product_card) || 0;
          tot.video += Number(v.video) || 0;
          tot.live += Number(v.live) || 0;
          tot.affiliate += Number(v.affiliate) || 0;
          tot.ads += Number(v.ads) || 0;
          if (v.live_aff !== undefined || v.live_seller !== undefined || v.video_aff !== undefined || v.video_seller !== undefined) {
            hasSplit = true;
            tot.live_aff += Number(v.live_aff) || 0;
            tot.live_seller += Number(v.live_seller) || 0;
            tot.video_aff += Number(v.video_aff) || 0;
            tot.video_seller += Number(v.video_seller) || 0;
          }
        }
      }
      if (!hasSplit) {
        delete tot.live_aff; delete tot.live_seller; delete tot.video_aff; delete tot.video_seller;
      }
      map[`${shopId}__${ym}`] = tot;
    }
  }

  function extractYmdFromText(text) {
    const s = String(text || '').trim();
    if (!s) return null;
    // YYYY-MM-DD or YYYY/MM/DD
    let m = s.match(/(?:^|[^0-9])(20\d{2})[-/](0[1-9]|1[0-2])[-/](0[1-9]|[12]\d|3[01])(?:[^0-9]|$)/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    // DD-MM-YYYY or DD/MM/YYYY
    m = s.match(/(?:^|[^0-9])(0[1-9]|[12]\d|3[01])[-/](0[1-9]|1[0-2])[-/](20\d{2})(?:[^0-9]|$)/);
    if (m) return `${m[3]}-${m[2]}-${m[1]}`;
    // YYYYMMDD (e.g. 20261209-20261209 or Shop_Performance_20261209.xlsx)
    m = s.match(/(?:^|[^0-9])(20\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(?:[^0-9]|$)/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    return null;
  }

  function isHourlyLabel(raw) {
    const s = String(raw || '').trim().toLowerCase();
    if (!s) return false;
    // Matches 00:00, 00:00:00, 00:00-01:00, 00:00 - 01:00, 00:00~01:00, 0h, 00h-01h
    return /^\d{1,2}:\d{2}(?::\d{2})?(?:\s*[-~–]\s*\d{1,2}:\d{2}(?::\d{2})?)?$/.test(s)
      || /^\d{1,2}h(?:\s*[-~–]\s*\d{1,2}h)?$/.test(s);
  }

  function excelSerialToYmd(num) {
    if (typeof num !== 'number' || !isFinite(num) || num < 40000 || num > 60000) return null;
    const ms = Math.round((Math.floor(num) - 25569) * 86400 * 1000);
    const d = new Date(ms);
    if (isNaN(d.getTime())) return null;
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  }

  function parseStatsRowDate(raw, fallbackYmd) {
    if (typeof raw === 'number') return excelSerialToYmd(raw);
    const s = String(raw || '').trim();
    if (!s) return null;
    // HH:mm DD-MM-YYYY (Shopee 1-day hourly format: "00:00 09-12-2026")
    let m = s.match(/^\d{1,2}:\d{2}(?::\d{2})?\s+(\d{2})-(\d{2})-(\d{4})$/);
    if (m) return `${m[3]}-${m[2]}-${m[1]}`;
    // HH:mm YYYY-MM-DD or HH:mm DD/MM/YYYY
    m = s.match(/^\d{1,2}:\d{2}(?::\d{2})?\s+(\d{4})-(\d{2})-(\d{2})$/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    m = s.match(/^\d{1,2}:\d{2}(?::\d{2})?\s+(\d{2})\/(\d{2})\/(\d{4})$/);
    if (m) return `${m[3]}-${m[2]}-${m[1]}`;
    // DD-MM-YYYY (with optional time like "09-12-2026 00:00" or "09-12-2026 00:00-01:00")
    m = s.match(/^(\d{2})-(\d{2})-(\d{4})(?:\s+\d{1,2}:\d{2}.*)?$/);
    if (m) return `${m[3]}-${m[2]}-${m[1]}`;
    // YYYY-MM-DD (with optional time)
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[\sT]+\d{1,2}:\d{2}.*)?$/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    // DD/MM/YYYY (with optional time)
    m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+\d{1,2}:\d{2}.*)?$/);
    if (m) return `${m[3]}-${m[2]}-${m[1]}`;
    // Hour-only label (e.g. "00:00", "00:00 - 01:00") -> attach fallback date of the 1-day report
    if (fallbackYmd && isHourlyLabel(s)) return fallbackYmd;
    return null;
  }

  function findFallbackDate(aoa, fileName) {
    // 1. Scan top metadata rows (before data rows) for an explicit date
    for (let i = 0; i < Math.min(aoa.length, 6); i++) {
      const row = aoa[i] || [];
      for (const cell of row) {
        const ymd = extractYmdFromText(cell);
        if (ymd) return ymd;
      }
    }
    // 2. Extract date from filename (e.g. 20261209-20261209 or Shop_Performance_20261209.xlsx)
    const fromName = extractYmdFromText(fileName);
    if (fromName) return fromName;
    // 3. Fallback to currently selected date or today
    return Store.state.filters.selectedDate || new Date().toISOString().slice(0, 10);
  }

  function importStatsXlsx(arrayBuffer, shopId, fileName = '') {
    if (typeof XLSX === 'undefined') throw new Error('Thư viện Excel chưa sẵn sàng.');
    const wb = XLSX.read(new Uint8Array(arrayBuffer), { type: 'array' });
    const firstAoa = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });

    // Detect TikTok Shop_Performance_*.xlsx format (hỗ trợ cả file nhiều ngày lẫn file 1 ngày theo giờ)
    const ttTimeHeaders = new Set(['', 'ngày', 'giờ', 'khung giờ', 'thời gian', 'date', 'hour', 'time']);
    const ttHeaderIdx = firstAoa.findIndex(r =>
      Array.isArray(r) &&
      ttTimeHeaders.has(String(r[0] || '').normalize('NFC').toLowerCase().trim()) &&
      String(r[1] || '').trim() === 'GMV' &&
      r.some(c => String(c || '').toLowerCase().includes('lượt hiển thị sản phẩm'))
    );
    if (ttHeaderIdx >= 0) {
      const targetShop = 'tiktok_api';
      const hdrs = firstAoa[ttHeaderIdx].map(c => String(c || '').normalize('NFC').toLowerCase().trim());
      const ci = (pred) => hdrs.findIndex(pred);
      const cGmv = ci(h => h === 'gmv');
      const cOrd = ci(h => h === 'đơn hàng');
      const cUnits = ci(h => h.includes('số món bán ra'));
      const cVis = ci(h => h === 'khách truy cập');
      const cImp = ci(h => h === 'lượt hiển thị sản phẩm');
      const cClk = ci(h => h === 'lượt nhấp vào sản phẩm');
      const cCard = ci(h => h.includes('gmv thẻ sản phẩm'));
      const cAffVid = ci(h => h.includes('gmv nhờ video của nhà sáng tạo') || h.includes('gmv đến từ video liên kết') || h === 'gmv video của nhà sáng tạo');
      const cSellVid = ci(h => h === 'gmv video của người bán');
      const cConnVid = ci(h => h.includes('gmv nhờ video của tài khoản kết nối'));
      const cLive = ci(h => h === 'gmv live của người bán');
      const cConnLive = ci(h => h.includes('gmv nhờ buổi live của tài khoản kết nối'));
      const cCrLive = ci(h => h.includes('gmv nhờ buổi live của nhà sáng tạo') || h === 'gmv live của nhà sáng tạo');

      // Extract channel summary from "Tổng giá trị" row if present
      // Lưu ý: cột "tài khoản kết nối" của TikTok đã bao gồm "của người bán" (trực tiếp + gián tiếp), không cộng trùng.
      const sumRow = firstAoa.find(r => Array.isArray(r) && String(r[0] || '').trim() === 'Tổng giá trị');
      if (sumRow) {
        const sLiveAff = Math.round(toNum(cCrLive >= 0 ? sumRow[cCrLive] : 0));
        const sLiveSeller = Math.round(cConnLive >= 0 ? toNum(sumRow[cConnLive]) : toNum(cLive >= 0 ? sumRow[cLive] : 0));
        const sVidAff = Math.round(toNum(cAffVid >= 0 ? sumRow[cAffVid] : 0));
        const sVidSeller = Math.round(cConnVid >= 0 ? toNum(sumRow[cConnVid]) : toNum(cSellVid >= 0 ? sumRow[cSellVid] : 0));
        Store.state.data.channelSummary[targetShop] = {
          product_card: Math.round(toNum(cCard >= 0 ? sumRow[cCard] : 0)),
          video: sVidSeller,
          live: sLiveAff + sLiveSeller,
          live_aff: sLiveAff,
          live_seller: sLiveSeller,
          video_aff: sVidAff,
          video_seller: sVidSeller,
          affiliate: sVidAff,
          ads: 0
        };
      }

      const fallbackYmd = findFallbackDate(firstAoa.slice(0, ttHeaderIdx), fileName);
      const ttByDay = {};

      for (let i = ttHeaderIdx + 1; i < firstAoa.length; i++) {
        const row = firstAoa[i] || [];
        const c0 = String(row[0] || '').trim();
        if (!c0 || c0 === 'Tổng giá trị' || c0.toLowerCase() === 'total') continue;
        const ymd = parseStatsRowDate(row[0], fallbackYmd);
        if (!ymd) continue;
        if (!ttByDay[ymd]) {
          ttByDay[ymd] = {
            rowCount: 0, gmv: 0, orders: 0, units: 0,
            impressions: 0, clicks: 0, sessions: 0,
            product_card: 0, live_aff: 0, live_seller: 0, video_aff: 0, video_seller: 0
          };
        }
        const d = ttByDay[ymd];
        d.rowCount += 1;
        d.gmv += toNum(cGmv >= 0 ? row[cGmv] : 0);
        d.orders += toNum(cOrd >= 0 ? row[cOrd] : 0);
        d.units += toNum(cUnits >= 0 ? row[cUnits] : 0);
        d.impressions += toNum(cImp >= 0 ? row[cImp] : 0);
        d.clicks += toNum(cClk >= 0 ? row[cClk] : 0);
        d.sessions += toNum(cVis >= 0 ? row[cVis] : 0);
        d.product_card += toNum(cCard >= 0 ? row[cCard] : 0);
        d.live_aff += toNum(cCrLive >= 0 ? row[cCrLive] : 0);
        d.live_seller += cConnLive >= 0 ? toNum(row[cConnLive]) : toNum(cLive >= 0 ? row[cLive] : 0);
        d.video_aff += toNum(cAffVid >= 0 ? row[cAffVid] : 0);
        d.video_seller += cConnVid >= 0 ? toNum(row[cConnVid]) : toNum(cSellVid >= 0 ? row[cSellVid] : 0);
      }

      const dayKeys = Object.keys(ttByDay).sort();
      if (dayKeys.length === 0) throw new Error('Không tìm thấy dữ liệu ngày/giờ hợp lệ trong file TikTok.');

      // Nếu file 1 ngày theo giờ có dòng "Tổng giá trị", dùng đúng số Khách truy cập đã khử trùng lặp của cả ngày
      if (dayKeys.length === 1 && ttByDay[dayKeys[0]].rowCount > 1 && sumRow && cVis >= 0) {
        const sumVis = toNum(sumRow[cVis]);
        if (sumVis > 0) ttByDay[dayKeys[0]].sessions = sumVis;
      }

      const existingMap = new Map(Store.state.data.records.map(r => [`${r.shop_id}_${r.date}`, r]));
      const affectedMonths = new Set();

      for (const ymd of dayKeys) {
        const d = ttByDay[ymd];
        const prev = existingMap.get(`${targetShop}_${ymd}`);
        const rec = prev ? { ...prev } : {
          id: `${targetShop}_${ymd}`,
          shop_id: targetShop,
          date: ymd,
          gmv: Math.round(d.gmv),
          discount_and_refund: 0, fixed_fee: 0, pay_fee: 0, service_fee: 0, platform_fee: 0,
          affiliate_commission: 0, ad_spend: 0, ad_revenue: 0,
          orders_completed: Math.round(d.orders),
          orders_cancelled_returned: 0,
          units_sold: Math.round(d.units),
          impressions: 0, clicks: 0, sessions: 0, unique_visitors: 0, add_to_cart: 0, repeat_buyers: 0, sla_on_time_rate: 100
        };
        rec.impressions = Math.round(d.impressions);
        rec.clicks = Math.round(d.clicks);
        rec.sessions = Math.round(d.sessions);
        rec.unique_visitors = rec.sessions;
        const dLiveAff = Math.round(d.live_aff);
        const dLiveSeller = Math.round(d.live_seller);
        const dVidAff = Math.round(d.video_aff);
        const dVidSeller = Math.round(d.video_seller);
        rec.ch_product_card = Math.round(d.product_card);
        rec.ch_video = dVidSeller;
        rec.ch_live = dLiveAff + dLiveSeller;
        rec.ch_live_aff = dLiveAff;
        rec.ch_live_seller = dLiveSeller;
        rec.ch_video_aff = dVidAff;
        rec.ch_video_seller = dVidSeller;
        rec.ch_affiliate = dVidAff;
        rec.ch_estimated = false;
        Store.state.data.channelSummary[`${targetShop}__${ymd}`] = {
          product_card: rec.ch_product_card,
          video: rec.ch_video,
          live: rec.ch_live,
          live_aff: dLiveAff,
          live_seller: dLiveSeller,
          video_aff: dVidAff,
          video_seller: dVidSeller,
          affiliate: rec.ch_affiliate,
          ads: 0
        };
        affectedMonths.add(ymd.slice(0, 7));
        Store.upsertRecord(rec);
      }
      rebuildMonthlyFromDaily(targetShop, Array.from(affectedMonths));
      Store.saveData(Store.state.data);
      return dayKeys.length;
    }

    // Shopee shopee-shop-stats format (ưu tiên chuẩn 'Đơn đã xác nhận' giống mặc định Shopee Seller Centre)
    const mainName = wb.SheetNames.find(n => {
      const ln = n.toLowerCase();
      return ln.includes('đã xác nhận') && !ln.includes('nguồn') && !ln.includes('sản phẩm');
    }) || wb.SheetNames.find(n => {
      const ln = n.toLowerCase();
      return ln.includes('đã đặt') && !ln.includes('nguồn') && !ln.includes('sản phẩm');
    }) || wb.SheetNames[0];
    const mainAoa = XLSX.utils.sheet_to_json(wb.Sheets[mainName], { header: 1, defval: '' });
    const fallbackYmd = findFallbackDate(mainAoa, fileName);

    // Đọc dữ liệu chính xác theo từng ngày (tự động cộng dồn 24 giờ nếu file xuất 1 ngày) từ sheet '(đơn đã xác nhận)Theo nguồn...'
    const impMap = {};
    const dailyChanMap = {};
    const srcName = wb.SheetNames.find(n => {
      const ln = n.toLowerCase();
      return ln.includes('đã xác nhận') && ln.includes('theo nguồn');
    }) || wb.SheetNames.find(n => n.toLowerCase().includes('theo nguồn'));

    if (srcName) {
      const srcAoa = XLSX.utils.sheet_to_json(wb.Sheets[srcName], { header: 1, defval: '' });
      const MAIN_SECTIONS = new Set(['Thẻ sản phẩm', 'Live', 'Video', 'Tiếp thị liên kết', 'Dịch vụ Hiển thị Shopee']);
      let section = '';
      let inMainBlock = false;
      for (const row of srcAoa) {
        const c1 = String(row[0] ?? '').trim();
        const c2 = String(row[1] ?? '').trim();
        if (!c1) continue;
        if (MAIN_SECTIONS.has(c1) && !c2) {
          section = c1;
          inMainBlock = false;
          continue;
        }
        if (c1 === 'Nguồn lưu lượng') continue;
        const ymd = parseStatsRowDate(row[0], fallbackYmd);
        if (!ymd) {
          if (section === 'Dịch vụ Hiển thị Shopee') {
            inMainBlock = true;
          } else if (c1 === section) {
            inMainBlock = true;
          } else {
            inMainBlock = false;
          }
          continue;
        }
        if (!inMainBlock || !section) continue;
        if (!dailyChanMap[ymd]) {
          dailyChanMap[ymd] = { product_card: 0, live: 0, video: 0, affiliate: 0, ads: 0 };
        }
        const gmvVal = Math.round(parseVnNum(row[2]));
        if (section === 'Thẻ sản phẩm') {
          dailyChanMap[ymd].product_card += gmvVal;
          impMap[ymd] = (impMap[ymd] || 0) + Math.round(parseVnNum(row[3]));
        } else if (section === 'Live') {
          dailyChanMap[ymd].live += gmvVal;
        } else if (section === 'Video') {
          dailyChanMap[ymd].video += gmvVal;
        } else if (section === 'Tiếp thị liên kết') {
          dailyChanMap[ymd].affiliate += gmvVal;
        } else if (section === 'Dịch vụ Hiển thị Shopee') {
          dailyChanMap[ymd].ads += gmvVal;
        }
      }
    }

    const hasExactDailyChan = Object.keys(dailyChanMap).length > 0;

    // Fallback đọc sheet tổng hợp nguồn truy cập (ưu tiên dòng 'Đơn đã xác nhận') nếu file không có sheet theo ngày
    let shChanTotals = null;
    if (hasExactDailyChan) {
      shChanTotals = { product_card: 0, live: 0, video: 0, affiliate: 0, ads: 0 };
      const affectedMonths = new Set();
      for (const [ymd, ch] of Object.entries(dailyChanMap)) {
        Store.state.data.channelSummary[`${shopId}__${ymd}`] = { ...ch };
        shChanTotals.product_card += ch.product_card;
        shChanTotals.live += ch.live;
        shChanTotals.video += ch.video;
        shChanTotals.affiliate += ch.affiliate;
        shChanTotals.ads += ch.ads;
        affectedMonths.add(ymd.slice(0, 7));
      }
      rebuildMonthlyFromDaily(shopId, Array.from(affectedMonths));
      Store.state.data.channelSummary[shopId] = { ...shChanTotals };
    } else {
      const chanCandidates = wb.SheetNames.filter(n => {
        const ln = n.toLowerCase();
        return (ln.includes('nguồn lưu lượng') || ln.includes('nguồn truy cập')) && !ln.includes('theo nguồn');
      });
      let pickedAoa = null;
      for (const cn of chanCandidates) {
        const aoa = XLSX.utils.sheet_to_json(wb.Sheets[cn], { header: 1, defval: '' });
        if (aoa[1] && aoa[1].length >= 8) {
          if (!pickedAoa) pickedAoa = aoa;
          if (String(aoa[1][1] || '').toLowerCase().includes('xác nhận')) {
            pickedAoa = aoa;
            break;
          }
        }
      }
      if (pickedAoa) {
        shChanTotals = {
          product_card: Math.round(parseVnNum(pickedAoa[1][3])),
          live: Math.round(parseVnNum(pickedAoa[1][4])),
          video: Math.round(parseVnNum(pickedAoa[1][5])),
          affiliate: Math.round(parseVnNum(pickedAoa[1][6])),
          ads: Math.round(parseVnNum(pickedAoa[1][7]))
        };
        Store.state.data.channelSummary[shopId] = { ...shChanTotals };
      }
    }

    // Nhận diện đúng chỉ số cột Shopee theo tiêu đề (hỗ trợ cả file 1 ngày lẫn nhiều ngày)
    const shHdr = (mainAoa[0] || []).map(c => String(c || '').normalize('NFC').toLowerCase().trim());
    const shIdx = (pred, fallback) => {
      const i = shHdr.findIndex(pred);
      return i >= 0 ? i : fallback;
    };
    const cShGmv = shIdx(h => h.includes('tổng doanh số'), 1);
    const cShOrd = shIdx(h => h.includes('tổng số đơn hàng'), 2);
    const cShClk = shIdx(h => h.includes('lượt nhấp'), 4);
    const cShVis = shIdx(h => h.includes('số lượt truy cập') || h.includes('khách truy cập'), 5);
    const cShCan = shIdx(h => h === 'đơn đã hủy', 7);
    const cShRet = shIdx(h => h.includes('đơn đã hoàn trả') || h.includes('đơn hoàn trả'), 9);
    const cShRep = shIdx(h => h.includes('người mua hiện tại') || h.includes('khách mua lại'), 13);

    // Gom theo từng ngày (nếu file 1 ngày theo giờ -> tự cộng dồn 24 giờ thành 1 ngày; nếu nhiều ngày -> tách từng ngày)
    const shByDay = {};
    let shTotalGmv = 0;
    for (const row of mainAoa) {
      const ymd = parseStatsRowDate(row[0], fallbackYmd);
      if (!ymd) continue;
      const g = Math.round(parseVnNum(row[cShGmv]));
      if (!shByDay[ymd]) {
        shByDay[ymd] = {
          rowCount: 0, gmv: 0, orders_total: 0, orders_cancel: 0, orders_return: 0,
          clicks: 0, sessions: 0, repeat_buyers: 0
        };
      }
      const d = shByDay[ymd];
      d.rowCount += 1;
      d.gmv += g;
      d.orders_total += parseVnNum(row[cShOrd]);
      d.orders_cancel += parseVnNum(row[cShCan]);
      d.orders_return += parseVnNum(row[cShRet]);
      d.clicks += Math.round(parseVnNum(row[cShClk]));
      d.sessions += Math.round(parseVnNum(row[cShVis]));
      d.repeat_buyers += Math.round(parseVnNum(row[cShRep]));
      shTotalGmv += g;
    }

    const dayKeys = Object.keys(shByDay).sort();
    if (dayKeys.length === 0) throw new Error('Không tìm thấy dữ liệu ngày/giờ hợp lệ trong file phân tích.');

    // Nếu là file Shopee 1 ngày theo 24 giờ, dùng đúng dòng tổng hợp cả ngày (Row 1: "DD-MM-YYYY-DD-MM-YYYY")
    if (dayKeys.length === 1 && shByDay[dayKeys[0]].rowCount > 1 && mainAoa[1]) {
      const [yy, mm, dd] = dayKeys[0].split('-');
      const singleRange = `${dd}-${mm}-${yy}-${dd}-${mm}-${yy}`;
      if (String(mainAoa[1][0] || '').trim() === singleRange) {
        shByDay[dayKeys[0]].gmv = Math.round(parseVnNum(mainAoa[1][cShGmv]));
        shByDay[dayKeys[0]].orders_total = parseVnNum(mainAoa[1][cShOrd]);
        shByDay[dayKeys[0]].orders_cancel = parseVnNum(mainAoa[1][cShCan]);
        shByDay[dayKeys[0]].orders_return = parseVnNum(mainAoa[1][cShRet]);
        shByDay[dayKeys[0]].clicks = Math.round(parseVnNum(mainAoa[1][cShClk]));
        shByDay[dayKeys[0]].sessions = Math.round(parseVnNum(mainAoa[1][cShVis]));
        shByDay[dayKeys[0]].repeat_buyers = Math.round(parseVnNum(mainAoa[1][cShRep]));
      }
    }

    if (shChanTotals && dayKeys.length > 0) {
      Store.state.data.channelSummary[shopId].period_start = dayKeys[0];
      Store.state.data.channelSummary[shopId].period_end = dayKeys[dayKeys.length - 1];
      Store.state.data.channelSummary[shopId].period_gmv = shTotalGmv;
      if (!hasExactDailyChan) {
        if (dayKeys.length === 1) {
          // File 1 ngày không có sheet Theo nguồn -> lưu chính xác vào key ngày để không ghi đè các ngày khác trong tháng
          const onlyYmd = dayKeys[0];
          Store.state.data.channelSummary[`${shopId}__${onlyYmd}`] = { ...shChanTotals };
          rebuildMonthlyFromDaily(shopId, [onlyYmd.slice(0, 7)]);
        } else {
          const byMonthGmv = {};
          for (const ymd of dayKeys) {
            const ym = ymd.slice(0, 7);
            byMonthGmv[ym] = (byMonthGmv[ym] || 0) + (shByDay[ymd].gmv || 0);
          }
          const months = Object.keys(byMonthGmv);
          for (const ym of months) {
            const share = months.length === 1 ? 1 : (shTotalGmv > 0 ? byMonthGmv[ym] / shTotalGmv : (1 / months.length));
            Store.state.data.channelSummary[`${shopId}__${ym}`] = {
              product_card: Math.round(shChanTotals.product_card * share),
              live: Math.round(shChanTotals.live * share),
              video: Math.round(shChanTotals.video * share),
              affiliate: Math.round(shChanTotals.affiliate * share),
              ads: Math.round(shChanTotals.ads * share)
            };
          }
        }
      }
    }

    const existingMap = new Map(Store.state.data.records.map(r => [`${r.shop_id}_${r.date}`, r]));
    let daysCount = 0;

    for (const ymd of dayKeys) {
      const d = shByDay[ymd];
      const prev = existingMap.get(`${shopId}_${ymd}`);
      const completed = Math.max(0, Math.round(d.orders_total - d.orders_cancel - d.orders_return));
      const cancelled = Math.round(d.orders_cancel + d.orders_return);
      const rec = prev ? { ...prev } : {
        id: `${shopId}_${ymd}`,
        shop_id: shopId,
        date: ymd,
        gmv: Math.round(d.gmv),
        discount_and_refund: 0, fixed_fee: 0, pay_fee: 0, service_fee: 0, platform_fee: 0,
        affiliate_commission: 0, ad_spend: 0, ad_revenue: 0,
        orders_completed: completed,
        orders_cancelled_returned: cancelled,
        units_sold: completed,
        impressions: 0, clicks: 0, sessions: 0, unique_visitors: 0, add_to_cart: 0, repeat_buyers: 0, sla_on_time_rate: 0
      };
      rec.impressions = impMap[ymd] || rec.impressions || 0;
      rec.clicks = d.clicks;
      rec.sessions = d.sessions;
      rec.unique_visitors = d.sessions;
      rec.repeat_buyers = d.repeat_buyers;
      if (hasExactDailyChan && dailyChanMap[ymd]) {
        const ch = dailyChanMap[ymd];
        rec.ch_product_card = ch.product_card;
        rec.ch_live = ch.live;
        rec.ch_video = ch.video;
        rec.ch_affiliate = ch.affiliate;
        rec.ch_ads = ch.ads;
        rec.ch_estimated = false;
      } else if (shChanTotals) {
        const share = dayKeys.length === 1 ? 1 : (shTotalGmv > 0 ? (d.gmv / shTotalGmv) : (1 / dayKeys.length));
        rec.ch_product_card = Math.round(shChanTotals.product_card * share);
        rec.ch_live = Math.round(shChanTotals.live * share);
        rec.ch_video = Math.round(shChanTotals.video * share);
        rec.ch_affiliate = Math.round(shChanTotals.affiliate * share);
        rec.ch_ads = Math.round(shChanTotals.ads * share);
        rec.ch_estimated = dayKeys.length > 1;
      }
      Store.upsertRecord(rec);
      daysCount++;
    }
    Store.saveData(Store.state.data);
    return daysCount;
  }


  function parseCsvRows(text) {
    const clean = String(text || '').replace(/^\uFEFF/, '');
    const rows = [];
    let row = [], cell = '', inQuotes = false;
    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      if (inQuotes) {
        if (ch === '"' && clean[i + 1] === '"') { cell += '"'; i++; }
        else if (ch === '"') inQuotes = false;
        else cell += ch;
      } else {
        if (ch === '"') inQuotes = true;
        else if (ch === ',') { row.push(cell); cell = ''; }
        else if (ch === '\r') { /* ignore */ }
        else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
        else cell += ch;
      }
    }
    if (cell.length > 0 || row.length > 0) { row.push(cell); rows.push(row); }
    return rows;
  }

  function parseAdsDate(s) {
    const m = String(s || '').match(/(\d{2})\/(\d{2})\/(\d{4})/);
    return m ? `${m[3]}-${m[2]}-${m[1]}` : new Date().toISOString().slice(0, 10);
  }

  function parseAdsNum(v) {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    const s = String(v || '').trim().replace(/%/g, '').replace(/,/g, '');
    if (!s || s === '-') return 0;
    const n = Number(s);
    return isFinite(n) ? n : 0;
  }

  function importShopeeAdsFile(input, isCsv, shopIdOverride) {
    let aoa = [];
    if (isCsv) {
      aoa = parseCsvRows(input);
    } else {
      if (typeof XLSX === 'undefined') throw new Error('Thư viện Excel chưa sẵn sàng.');
      const wb = XLSX.read(new Uint8Array(input), { type: 'array' });
      aoa = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
    }
    if (!aoa.length) throw new Error('File quảng cáo trống.');

    // Detect TikTok Shop "Campaign overview data *.xlsx" format
    const ttAdsHdr = (aoa[0] || []).map(c => String(c || '').normalize('NFC').toLowerCase().trim());
    if (ttAdsHdr.some(h => h.includes('theo ngày')) && ttAdsHdr.some(h => h === 'chi phí') && ttAdsHdr.some(h => h.includes('doanh thu gộp'))) {
      const targetShop = shopIdOverride || 'tiktok_api';
      const cDate = ttAdsHdr.findIndex(h => h.includes('theo ngày'));
      const cSpend = ttAdsHdr.findIndex(h => h === 'chi phí');
      const cOrd = ttAdsHdr.findIndex(h => h.includes('số lượng đơn hàng'));
      const cRev = ttAdsHdr.findIndex(h => h.includes('doanh thu gộp'));

      if (!Array.isArray(Store.state.data.marketingLogs)) Store.state.data.marketingLogs = [];
      let count = 0;
      let lastDate = '';

      for (let i = 1; i < aoa.length; i++) {
        const r = aoa[i] || [];
        const dt = parseAnyDateTime(r[cDate]);
        if (!dt) continue; // skips summary row '-'
        lastDate = dt.date;
        const spend = Math.round(parseAdsNum(r[cSpend]));
        const revenue = Math.round(parseAdsNum(r[cRev]));
        const conv = Math.round(parseAdsNum(cOrd >= 0 ? r[cOrd] : 0));

        const rec = {
          id: `tt_ads_${targetShop}_${dt.date}`,
          date: dt.date,
          shop_id: targetShop,
          channel: 'TikTok GMV Max',
          campaign: 'TikTok Shop GMV Max theo ngày',
          product_id: '',
          status: 'Đang diễn ra',
          bid_type: 'GMV Max',
          impressions: 0,
          clicks: 0,
          add_to_cart: 0,
          conversions: conv,
          sold_units: conv,
          spend,
          revenue,
          direct_revenue: revenue,
          note: 'Nhập từ Campaign overview data TikTok'
        };

        const exIdx = Store.state.data.marketingLogs.findIndex(x =>
          x.shop_id === rec.shop_id && x.date === rec.date && x.channel === rec.channel && x.campaign === rec.campaign
        );
        if (exIdx >= 0) Store.state.data.marketingLogs[exIdx] = { ...Store.state.data.marketingLogs[exIdx], ...rec };
        else Store.state.data.marketingLogs.unshift(rec);
        count++;
      }

      if (lastDate) {
        Store.state.filters.selectedDate = lastDate;
        Store.state.filters.selectedYear = lastDate.slice(0, 4);
        Store.state.filters.selectedMonth = lastDate.slice(5, 7);
      }
      Store.saveData(Store.state.data);
      return { count, date: lastDate || new Date().toISOString().slice(0, 10), shopId: targetShop };
    }


    // Auto-read metadata rows (Mã Người bán & Khoảng thời gian)
    let detectedShop = shopIdOverride || 'shopee_manual';
    let reportDate = new Date().toISOString().slice(0, 10);
    let headerIdx = -1;

    for (let i = 0; i < Math.min(aoa.length, 15); i++) {
      const r = aoa[i] || [];
      const k = String(r[0] || '').normalize('NFC').toLowerCase().trim();
      const v = String(r[1] || '').trim();
      if (k.includes('mã người bán') && !shopIdOverride) {
        if (v === '760725242') detectedShop = 'shopee_manual';
        else if (v === '1148255286') detectedShop = 'shopee_api';
      }
      if (k.includes('khoảng thời gian') && v) {
        reportDate = parseAdsDate(v);
      }
      const normCells = r.map(c => String(c || '').normalize('NFC').toLowerCase().trim());
      if (normCells.some(c => c.includes('tên dịch vụ hiển thị')) && normCells.some(c => c === 'chi phí')) {
        headerIdx = i;
        break;
      }
    }

    if (headerIdx < 0) throw new Error('Không tìm thấy dòng tiêu đề chuẩn của báo cáo Quảng cáo Shopee.');

    const hdrs = aoa[headerIdx].map(c => String(c || '').normalize('NFC').toLowerCase().trim());
    const idx = (pred) => hdrs.findIndex(pred);
    const cName = idx(h => h.includes('tên dịch vụ hiển thị'));
    const cStatus = idx(h => h === 'trạng thái');
    const cProdId = idx(h => h === 'mã sản phẩm');
    const cBid = idx(h => h.includes('phương thức đấu thầu'));
    const cImp = idx(h => h === 'số lượt xem');
    const cClick = idx(h => h === 'số lượt click');
    const cAtc = idx(h => h === 'thêm vào giỏ hàng');
    const cConv = idx(h => h === 'lượt chuyển đổi');
    const cSold = idx(h => h === 'sản phẩm đã bán');
    const cRev = idx(h => h === 'doanh số');
    const cDirectRev = idx(h => h === 'doanh số trực tiếp');
    const cSpend = idx(h => h === 'chi phí');

    if (!Array.isArray(Store.state.data.marketingLogs)) Store.state.data.marketingLogs = [];
    let count = 0;

    for (let i = headerIdx + 1; i < aoa.length; i++) {
      const r = aoa[i] || [];
      const camp = cName >= 0 ? String(r[cName] || '').trim() : '';
      if (!camp) continue;

      const spend = Math.round(parseAdsNum(cSpend >= 0 ? r[cSpend] : 0));
      const revenue = Math.round(parseAdsNum(cRev >= 0 ? r[cRev] : 0));
      const directRevenue = Math.round(parseAdsNum(cDirectRev >= 0 ? r[cDirectRev] : 0));
      const impressions = Math.round(parseAdsNum(cImp >= 0 ? r[cImp] : 0));
      const clicks = Math.round(parseAdsNum(cClick >= 0 ? r[cClick] : 0));
      const addToCart = Math.round(parseAdsNum(cAtc >= 0 ? r[cAtc] : 0));
      const conversions = Math.round(parseAdsNum(cConv >= 0 ? r[cConv] : 0));
      const soldUnits = Math.round(parseAdsNum(cSold >= 0 ? r[cSold] : 0));
      const prodId = cProdId >= 0 ? String(r[cProdId] || '').trim() : '';
      const status = cStatus >= 0 ? String(r[cStatus] || '').trim() : '';
      const bidType = cBid >= 0 ? String(r[cBid] || '').trim() : '';

      const rec = {
        id: `ads_${detectedShop}_${reportDate}_${i}`,
        date: reportDate,
        shop_id: detectedShop,
        channel: 'Shopee Ads',
        campaign: camp,
        product_id: prodId === '-' ? '' : prodId,
        status,
        bid_type: bidType,
        impressions,
        clicks,
        add_to_cart: addToCart,
        conversions,
        sold_units: soldUnits,
        spend,
        revenue,
        direct_revenue: directRevenue,
        note: bidType
      };

      const exIdx = Store.state.data.marketingLogs.findIndex(x =>
        x.shop_id === rec.shop_id && x.date === rec.date && x.channel === 'Shopee Ads' && x.campaign === rec.campaign
      );
      if (exIdx >= 0) Store.state.data.marketingLogs[exIdx] = { ...Store.state.data.marketingLogs[exIdx], ...rec };
      else Store.state.data.marketingLogs.unshift(rec);
      count++;
    }

    // Move time filter to reportDate so newly imported ads appear immediately
    Store.state.filters.selectedDate = reportDate;
    Store.state.filters.selectedYear = reportDate.slice(0, 4);
    Store.state.filters.selectedMonth = reportDate.slice(5, 7);
    Store.saveData(Store.state.data);
    return { count, date: reportDate, shopId: detectedShop };
  }

  function downloadTemplate(kind) {
    if (typeof XLSX === 'undefined') return Store.showToast('Thư viện Excel chưa sẵn sàng.', 'error');
    const wb = XLSX.utils.book_new();
    if (kind === 'orders') {
      const h = ['Mã đơn hàng','Ngày đặt hàng','Trạng Thái Đơn Hàng','Lý do hủy','Ngày giao hàng dự kiến','Ngày gửi hàng','Trạng thái Trả hàng/Hoàn tiền','SKU sản phẩm','Tên sản phẩm','SKU phân loại hàng','Số lượng','Tổng số tiền Người mua thanh toán','Tổng giá trị đơn hàng (VND)','Mã giảm giá của Shop','Giảm giá từ Combo của Shop','Tổng số tiền được người bán trợ giá','Phí vận chuyển trả hàng (đơn Trả hàng/hoàn tiền)','Phương thức thanh toán','Phí cố định','Phí Dịch Vụ','Phí xử lý giao dịch','Người Mua','Tên Người nhận','Số điện thoại'];
      const r = ['2611015S8A1CU9','2026-11-01 09:22','Hoàn thành','','2026-11-02 23:59','2026-11-02 16:00','','SP-01','COMBO 2 Lọ Siro Kẽm Hữu Cơ Fytozinc','SP-01-A',1,686400,418897,0,0,93600,0,'Thẻ Tín dụng',123552,40752,41184,'61gos8p15x','P******h','******55'];
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([h, r]), 'orders');
      XLSX.writeFile(wb, 'Order.all.mau_chuan_shopee.xlsx');
    } else if (kind === 'products') {
      const rows = [
        ['DANH SÁCH SẢN PHẨM CÒN HÀNG & TỒN KHO SHOPEE', '', '', '', '', '', '', '', '', '', ''],
        ['Nhập ID Sản phẩm và Model ID dạng Text; hệ thống tự đọc tồn kho từ cột "Tồn kho (Số lượng)".', '', '', '', '', '', '', '', '', '', ''],
        ['', '', '', '', '', '', '', '', '', '', ''],
        ['', '', '', '', '', '', '', '', '', '', ''],
        ['', '', '', '', '', '', '', '', '', '', ''],
        ['', '', '', '', '', '', '', '', '', '', ''],
        ['STT', 'ID Sản phẩm', 'Model ID', 'Tên Sản phẩm (Đầy đủ)', 'Phân loại hàng', 'Giá bán (₫)', 'Tồn kho\n(Hiển thị Shopee)', 'Tồn kho\n(Số lượng)', 'Trạng thái', 'Doanh số', 'Ghi chú'],
        [1, '45809231315', '400615697965', 'Siro Ho Long Đờm BRONCHOKID FYTO Giảm Ho Khan Đau Rát Khàn Tiếng 100ml', '1 Hộp', 297000, '943', 943, '', 400, ''],
        [2, '44423280584', '277973914144', 'Siro Ho Cho Bé Bronchokid Fyto Giúp Giảm Ho Long Đờm Giảm Đau Rát Họng Thành Phần Thảo Dược Châu Âu Lọ 100ml', '1 chai siro', 297000, '9.9k', 9900, '', 34, 'Số lượng làm tròn trên Shopee (9.9k)'],
        [3, '44423280584', '277973914145', 'Siro Ho Cho Bé Bronchokid Fyto Giúp Giảm Ho Long Đờm Giảm Đau Rát Họng Thành Phần Thảo Dược Châu Âu Lọ 100ml', 'Hàng Tặng Tăm Bông', 63000, '777', 777, '', 157, 'Phân loại hàng tặng']
      ];
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Sản phẩm còn hàng');
      XLSX.writeFile(wb, 'Danh_sach_san_pham_ton_kho_mau.xlsx');
    } else {
      const rows = [
        ['Ngày','Tổng doanh số (VND)','Doanh số không bao gồm trợ giá bởi Shopee','Tổng số đơn hàng','Doanh số trên mỗi đơn hàng','Lượt nhấp vào sản phẩm','Số lượt truy cập','Tỷ lệ chuyển đổi đơn hàng','Đơn đã hủy','Doanh số đơn hủy','Đơn đã hoàn trả / hoàn tiền','Doanh số các đơn Trả hàng/Hoàn tiền','số người mua','số người mua mới','số người mua hiện tại','số người mua tiềm năng','Tỉ lệ quay lại của người mua'],
        ['01-11-2026','1.564.200','1.004.136','3','521.400,00','81','52','3,70%','1','297.000','0','0','3','0','3','4','0,00%']
      ];
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Đơn hàng đã đặt');
      XLSX.writeFile(wb, 'shopee-shop-stats-mau-chuan.xlsx');
    }
    Store.showToast('Đã tải file mẫu Excel chuẩn Shopee!');
  }

  return { importOrdersXlsx, importProductsXlsx, importStatsXlsx, importShopeeAdsFile, downloadTemplate };
})();
