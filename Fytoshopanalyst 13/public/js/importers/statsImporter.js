/**
 * Nhập file phân tích bán hàng shopee-shop-stats.*.xlsx
 * (Traffic, Click, Hiển thị, Nguồn doanh thu).
 */
import { Store } from '../store/index.js';
import { toNum, parseVnNum } from './parseHelpers.js';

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

export function importStatsXlsx(arrayBuffer, shopId, fileName = '') {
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
