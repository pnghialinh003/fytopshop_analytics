/**
 * Đổi giờ Việt Nam, đổi tên trạng thái đơn Shopee sang tiếng Việt, nhận diện combo.
 */

const VN_OFFSET_SEC = 7 * 3600;

function toVnDateTime(unixSec) {
  const vnDate = new Date((Number(unixSec) + VN_OFFSET_SEC) * 1000);
  const iso = vnDate.toISOString();
  return { dateStr: iso.slice(0, 10), timeStr: `${iso.slice(0, 10)} ${iso.slice(11, 16)}` };
}

function startOfVnDaySec(daysAgo) {
  const nowVn = new Date(Date.now() + VN_OFFSET_SEC * 1000);
  const y = nowVn.getUTCFullYear();
  const m = nowVn.getUTCMonth();
  const d = nowVn.getUTCDate() - Math.max(0, daysAgo);
  const midnightVnUtcMs = Date.UTC(y, m, d, 0, 0, 0) - VN_OFFSET_SEC * 1000;
  return Math.floor(midnightVnUtcMs / 1000);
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
  const fromSec = startOfVnDaySec(Math.min(fallbackDays, 14));
  return {
    fromSec,
    toSec: nowSec,
    startDate: toVnDateTime(fromSec).dateStr,
    endDate: toVnDateTime(nowSec).dateStr
  };
}

function mapShopeeStatus(raw) {
  const s = String(raw || '').trim().toUpperCase();
  const STATUS_MAP = {
    UNPAID: 'Chưa thanh toán',
    READY_TO_SHIP: 'Chờ xử lý',
    PROCESSED: 'Đã xử lý',
    RETRY_SHIP: 'Chờ xử lý',
    SHIPPED: 'Đang giao',
    TO_CONFIRM_RECEIVE: 'Đã giao',
    COMPLETED: 'Hoàn thành',
    IN_CANCEL: 'Đang yêu cầu hủy',
    CANCELLED: 'Đã hủy',
    TO_RETURN: 'Hoàn trả'
  };
  return STATUS_MAP[s] || (s || 'Đang giao');
}

function detectPackQty(name, variant) {
  const text = String(`${name || ''} ${variant || ''}`).normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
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

/**
 * Khi Shopee không trả phí của một đơn: lấy lại phí, GMV và giảm giá đã lưu từ lần trước.
 * Trả về null nếu đơn chưa từng được lưu. Tiền từng món trong items được chia lại theo GMV đã lưu.
 */
function keepKnownFees(prevOrder, items, itemsGmv) {
  if (!prevOrder) return null;
  const savedGmv = Number(prevOrder.gmv) || 0;
  const orderGmv = savedGmv > 0 ? savedGmv : itemsGmv;
  if (itemsGmv > 0 && Math.abs(orderGmv - itemsGmv) > 1) {
    items.forEach(it => { it.gmv = Math.round(it.gmv * orderGmv / itemsGmv); });
  }
  return {
    fixedFee: Number(prevOrder.fixed_fee) || 0,
    serviceFee: Number(prevOrder.service_fee) || 0,
    payFee: Number(prevOrder.pay_fee) || 0,
    sellerDiscount: Number(prevOrder.seller_discount ?? prevOrder.discount) || 0,
    orderGmv
  };
}

module.exports = {
  toVnDateTime,
  parseVnDateRangeSec,
  mapShopeeStatus,
  detectPackQty,
  keepKnownFees
};
