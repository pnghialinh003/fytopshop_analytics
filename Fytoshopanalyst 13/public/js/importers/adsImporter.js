/**
 * Nhập file quảng cáo Shopee Ads.
 */
import { Store } from '../store/index.js';
import { parseCsvRows, parseAnyDateTime } from './parseHelpers.js';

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

export function importShopeeAdsFile(input, isCsv, shopIdOverride) {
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
