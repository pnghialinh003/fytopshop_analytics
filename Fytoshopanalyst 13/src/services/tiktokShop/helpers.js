/**
 * Đổi giờ Việt Nam, đổi tên trạng thái đơn TikTok sang tiếng Việt, nhận diện combo.
 */

const VN_OFFSET_SEC = 7 * 3600;

function toVnDateTime(unixSec) {
  const vnDate = new Date((Number(unixSec) + VN_OFFSET_SEC) * 1000);
  const iso = vnDate.toISOString();
  return { dateStr: iso.slice(0, 10), timeStr: `${iso.slice(0, 10)} ${iso.slice(11, 16)}` };
}

function parseVnDateRangeSec(startDate, endDate, fallbackDays = 7) {
  const nowSec = Math.floor(Date.now() / 1000);
  if (startDate && endDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate) && /^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    const [sy, sm, sd] = startDate.split('-').map(Number);
    const [ey, em, ed] = endDate.split('-').map(Number);
    const fromSec = Math.floor((Date.UTC(sy, sm - 1, sd, 0, 0, 0) - VN_OFFSET_SEC * 1000) / 1000);
    const rawToSec = Math.floor((Date.UTC(ey, em - 1, ed, 23, 59, 59) - VN_OFFSET_SEC * 1000) / 1000);
    const toSec = Math.min(rawToSec, nowSec);
    if (fromSec <= toSec) return { fromSec, toSec, startDate, endDate };
  }
  const nowVn = new Date(Date.now() + VN_OFFSET_SEC * 1000);
  const midnightVnUtcMs = Date.UTC(nowVn.getUTCFullYear(), nowVn.getUTCMonth(), nowVn.getUTCDate() - Math.max(0, fallbackDays - 1), 0, 0, 0) - VN_OFFSET_SEC * 1000;
  const fromSec = Math.floor(midnightVnUtcMs / 1000);
  return {
    fromSec,
    toSec: nowSec,
    startDate: toVnDateTime(fromSec).dateStr,
    endDate: toVnDateTime(nowSec).dateStr
  };
}

function mapTikTokStatus(raw) {
  const s = String(raw || '').trim().toUpperCase();
  const MAP = {
    UNPAID: 'Chưa thanh toán',
    ON_HOLD: 'Chờ xử lý',
    AWAITING_SHIPMENT: 'Chờ xử lý',
    AWAITING_COLLECTION: 'Đã xử lý',
    PARTIALLY_SHIPPING: 'Đã xử lý',
    IN_TRANSIT: 'Đang giao',
    DELIVERED: 'Đã giao',
    COMPLETED: 'Hoàn thành',
    CANCELLED: 'Đã hủy'
  };
  return MAP[s] || (s || 'Đang giao');
}

function detectPackQty(pname, variant) {
  const text = String(`${pname || ''} ${variant || ''}`).normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
  const mCombo = text.match(/comb[o]?\s*(\d+)/);
  if (mCombo) return Math.max(1, Math.min(99, parseInt(mCombo[1], 10) || 1));
  const mUnit = text.match(/(?:^|[\s\[\(])(\d+)\s*(?:lọ|hộp|chai|tuýp|gói|túi|set|sản phẩm)\b/);
  if (mUnit) {
    const n = parseInt(mUnit[1], 10);
    if (n >= 2 && n <= 20) return n;
  }
  const mMult = text.match(/(?:^|[\s\[\(])[x×]\s*(\d+)\b/);
  if (mMult) {
    const n = parseInt(mMult[1], 10);
    if (n >= 2 && n <= 20) return n;
  }
  return 1;
}

module.exports = {
  toVnDateTime,
  parseVnDateRangeSec,
  mapTikTokStatus,
  detectPackQty
};
