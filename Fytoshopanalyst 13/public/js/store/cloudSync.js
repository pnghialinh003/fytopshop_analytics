/**
 * Lưu dữ liệu vào trình duyệt, đồng bộ với máy chủ và tự làm mới định kỳ.
 */
import { STORAGE_KEY } from '../config.js';
import { showToast } from './ui.js';
import { state } from './state.js';
import { clearSkuCache } from './skuMatching.js';
import { clearRecordsCache } from './metrics.js';

/**
 * Lưu dữ liệu: nhớ tạm trong trình duyệt và gửi NHỮNG DÒNG ĐÃ ĐỔI lên máy chủ.
 * Dòng không đổi thì không gửi, để không ghi đè số liệu mới hơn của người khác hoặc của lần đồng bộ tự động.
 */
export function saveData(data) {
  invalidateSkuCache();
  cacheInBrowser(data);
  scheduleCloudSync();
}

const TABLES = [
  { key: 'masterProducts', idOf: (r) => String(r.id || '') },
  { key: 'skus', idOf: (r) => String(r.sku_id || '') },
  { key: 'records', idOf: (r) => `${r.shop_id}_${r.date}` },
  { key: 'marketingLogs', idOf: (r) => String(r.id || '') }
];

let syncTimer = null;
let sending = null;
let unsaved = false;
let lastOfflineWarningAt = 0;
let cloudMode = 'local';

// Bản chụp dữ liệu trên máy chủ ở lần tải gần nhất; null = chưa tải xong
let baseline = null;

function cacheInBrowser(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (_e) {
    // Trình duyệt hết chỗ: bỏ qua, máy chủ vẫn là nơi lưu chính
  }
}

function canUseApi() {
  return typeof window !== 'undefined' && (window.location.protocol === 'http:' || window.location.protocol === 'https:') && window.location.hostname !== '';
}

function snapshotRow(row) {
  const { updated_at: _ignored, ...rest } = row;
  return JSON.stringify(rest);
}

function takeBaseline(data) {
  const snap = { channelSummary: new Map(Object.entries(data.channelSummary || {}).map(([k, v]) => [k, JSON.stringify(v)])) };
  for (const { key, idOf } of TABLES) {
    snap[key] = new Map((data[key] || []).filter(Boolean).map((r) => [idOf(r), snapshotRow(r)]));
  }
  return snap;
}

/** So với bản chụp, trả về { payload, sent } chỉ gồm dòng mới hoặc đã sửa; null nếu không có gì đổi. */
function collectChanges(data) {
  const payload = {};
  const sent = [];
  for (const { key, idOf } of TABLES) {
    const rows = [];
    for (const row of data[key] || []) {
      if (!row) continue;
      const id = idOf(row);
      const now = snapshotRow(row);
      if (baseline[key].get(id) === now) continue;
      rows.push(row);
      sent.push([key, id, now]);
    }
    if (rows.length) payload[key] = rows;
  }
  for (const [k, v] of Object.entries(data.channelSummary || {})) {
    const now = JSON.stringify(v);
    if (baseline.channelSummary.get(k) === now) continue;
    payload.channelSummary = { ...(payload.channelSummary || {}), [k]: v };
    sent.push(['channelSummary', k, now]);
  }
  return sent.length ? { payload, sent } : null;
}

function scheduleCloudSync() {
  if (!canUseApi()) return;
  if (window.OmniAuth && window.OmniAuth.role !== 'admin') return;
  if (cloudMode === 'offline' || !baseline) {
    // Nạp file gọi hàm này nhiều lần liên tiếp nên chỉ báo một lần
    if (Date.now() - lastOfflineWarningAt > 5000) {
      lastOfflineWarningAt = Date.now();
      showToast('Chưa kết nối được máy chủ nên thay đổi này chưa được lưu. Hãy tải lại trang rồi làm lại.', 'error');
    }
    return;
  }
  unsaved = true;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(flushChanges, 700);
}

/** Gửi ngay phần chưa lưu. Trả về true nếu máy chủ đã có đủ dữ liệu. */
async function flushChanges() {
  if (syncTimer) { clearTimeout(syncTimer); syncTimer = null; }
  if (sending) await sending;
  if (!baseline || !unsaved) return true;
  const changes = collectChanges(state.data);
  unsaved = false;
  if (!changes) return true;
  sending = (async () => {
    try {
      const res = await fetch('/api/v1/state/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(changes.payload)
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(`Lỗi lưu lên máy chủ: ${j.error || res.status}`);
      }
      for (const [key, id, now] of changes.sent) baseline[key].set(id, now);
      return true;
    } catch (err) {
      unsaved = true; // giữ lại để lần sau gửi tiếp
      showToast(err instanceof TypeError ? 'Không kết nối được máy chủ để lưu dữ liệu.' : err.message, 'error');
      return false;
    }
  })();
  const ok = await sending;
  sending = null;
  return ok;
}

/** Xóa một dòng trên máy chủ. Trả về true nếu xóa được; lỗi thì báo và trả về false. */
export async function deleteOnServer(resource, id) {
  if (!canUseApi()) return true;
  try {
    if (!(await flushChanges())) return false;
    const res = await fetch(`/api/v1/${resource}/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      throw new Error(j.error || `Không xóa được (${res.status})`);
    }
    return true;
  } catch (err) {
    showToast(err instanceof TypeError ? 'Không kết nối được máy chủ, chưa xóa được.' : err.message, 'error');
    return false;
  }
}

function applyRemote(remote) {
  if (Array.isArray(remote.masterProducts)) state.data.masterProducts = remote.masterProducts.map(m => ({ ...m, unit: 'Hộp' }));
  for (const key of ['skus', 'orders', 'records', 'marketingLogs']) {
    if (Array.isArray(remote[key])) state.data[key] = remote[key];
  }
  if (remote.channelSummary) state.data.channelSummary = remote.channelSummary;
  if (remote.connected) state.connected = remote.connected;
  if (remote.lastSync) state.data.lastSync = remote.lastSync;
  baseline = takeBaseline(state.data);
  lastDataFingerprint = computeFingerprint(remote);
  invalidateSkuCache();
  cacheInBrowser(state.data);
}

export async function initCloudSync(onHydrated) {
  if (!canUseApi()) { cloudMode = 'offline'; return; }
  try {
    if (!(await flushChanges())) return; // còn thay đổi chưa lưu được: không tải đè lên
    const res = await fetch('/api/v1/dashboard');
    if (res.status === 401) { window.location.href = '/login'; return; }
    if (!res.ok) { cloudMode = 'offline'; return; }
    const remote = await res.json();
    cloudMode = remote.storageMode || 'local_json';

    const hasRemoteData = ['records', 'orders', 'skus', 'masterProducts', 'marketingLogs'].some((k) => remote[k] && remote[k].length);
    if (hasRemoteData) {
      applyRemote(remote);
    } else {
      // Cơ sở dữ liệu còn trống: đưa dữ liệu đang có trong trình duyệt lên một lần
      baseline = takeBaseline({});
      if (collectChanges(state.data)) scheduleCloudSync();
    }
    if (typeof onHydrated === 'function') onHydrated(cloudMode);
  } catch (_e) {
    cloudMode = 'offline';
  }
}

let livePollTimer = null;

let lastDataFingerprint = '';

/** Dấu nhận biết dữ liệu có đổi hay không (bỏ qua giờ cập nhật). */
function computeFingerprint(d) {
  let h = 5381;
  const add = (s) => { for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) | 0; };
  for (const o of d.orders || []) add(`${o.order_id}|${o.status}|${o.gmv}|${o.fixed_fee}|${o.pay_fee}|${o.service_fee}|${o.aff_fee}|${o.prepared_time}`);
  for (const { key } of TABLES) for (const r of d[key] || []) add(snapshotRow(r));
  add(JSON.stringify(d.channelSummary || {}));
  return String(h);
}

export function startLivePolling(onUpdated, intervalMs = 60000) {
  if (!canUseApi() || livePollTimer) return;
  livePollTimer = setInterval(async () => {
    if (document.hidden) return;
    // Mất kết nối lúc mở trang, hoặc lần lưu trước bị lỗi: thử lại
    if (cloudMode === 'offline' || !baseline) { await initCloudSync(onUpdated); return; }
    if (unsaved && !(await flushChanges())) return;
    const modalRoot = document.getElementById('modal-root');
    if (modalRoot && !modalRoot.classList.contains('hidden')) return;
    const activeTag = document.activeElement?.tagName;
    if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') return;
    try {
      const res = await fetch('/api/v1/dashboard');
      if (res.status === 401) { window.location.href = '/login'; return; }
      if (!res.ok) return;
      const remote = await res.json();
      if (unsaved || sending) return; // vừa sửa trong lúc tải: đợi lượt sau
      if (computeFingerprint(remote) === lastDataFingerprint) return;
      applyRemote(remote);
      if (typeof onUpdated === 'function') onUpdated();
    } catch (_e) {}
  }, intervalMs);
}

// Xóa kết quả đã tính sẵn mỗi khi dữ liệu thay đổi
function invalidateSkuCache() {
  clearSkuCache();
  clearRecordsCache();
}
