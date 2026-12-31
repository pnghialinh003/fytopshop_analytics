/**
 * Lưu dữ liệu vào trình duyệt, đồng bộ với máy chủ và tự làm mới định kỳ.
 */
import { STORAGE_KEY } from '../config.js';
import { showToast } from './ui.js';
import { state } from './state.js';
import { clearSkuCache } from './skuMatching.js';
import { clearRecordsCache } from './metrics.js';

export function saveData(data) {
  invalidateSkuCache();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (_e) {
    // Ignore storage quota errors
  }
  scheduleCloudSync(data);
}

let syncTimer = null;

let cloudMode = 'local';

function canUseApi() {
  return typeof window !== 'undefined' && (window.location.protocol === 'http:' || window.location.protocol === 'https:') && window.location.hostname !== '';
}

function scheduleCloudSync(data) {
  if (!canUseApi() || cloudMode === 'offline') return;
  if (window.OmniAuth && window.OmniAuth.role !== 'admin') return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    fetch('/api/v1/state/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        masterProducts: data.masterProducts || [],
        skus: data.skus || [],
        records: data.records || [],
        channelSummary: data.channelSummary || {},
        marketingLogs: data.marketingLogs || []
      })
    }).then(async (res) => {
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        showToast(`Lỗi lưu lên Cloud: ${j.error || res.status}`, 'error');
      }
    }).catch(() => {
      showToast('Không kết nối được server để lưu dữ liệu lên Cloud.', 'error');
    });
  }, 700);
}

export async function initCloudSync(onHydrated) {
  if (!canUseApi()) { cloudMode = 'offline'; return; }
  try {
    const res = await fetch('/api/v1/dashboard');
    if (res.status === 401) { window.location.href = '/login'; return; }
    if (!res.ok) { cloudMode = 'offline'; return; }
    const remote = await res.json();
    cloudMode = remote.storageMode || 'local_json';

    const hasRemoteData = (remote.records && remote.records.length) || (remote.orders && remote.orders.length) || (remote.skus && remote.skus.length) || (remote.masterProducts && remote.masterProducts.length);
    if (hasRemoteData) {
      state.data.masterProducts = Array.isArray(remote.masterProducts) ? remote.masterProducts.map(m => ({ ...m, unit: 'Hộp' })) : state.data.masterProducts;
      state.data.skus = Array.isArray(remote.skus) && remote.skus.length ? remote.skus : state.data.skus;
      state.data.orders = Array.isArray(remote.orders) ? remote.orders : state.data.orders;
      state.data.records = Array.isArray(remote.records) ? remote.records : state.data.records;
      state.data.channelSummary = remote.channelSummary && Object.keys(remote.channelSummary).length ? remote.channelSummary : state.data.channelSummary;
      if (Array.isArray(remote.marketingLogs) && remote.marketingLogs.length) state.data.marketingLogs = remote.marketingLogs;
      if (remote.connected) state.connected = remote.connected;
      if (remote.lastSync) state.data.lastSync = remote.lastSync;
      invalidateSkuCache();
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.data)); } catch (_e) {}
      if (typeof onHydrated === 'function') onHydrated(cloudMode);
    } else {
      // First deploy with empty DB: push seed/local state up to Supabase once
      scheduleCloudSync(state.data);
      if (typeof onHydrated === 'function') onHydrated(cloudMode);
    }
  } catch (_e) {
    cloudMode = 'offline';
  }
}

let livePollTimer = null;

let lastDataFingerprint = '';

function computeFingerprint(d) {
  const oLen = (d.orders || []).length;
  const oTop = oLen ? `${d.orders[0].order_id}:${d.orders[0].status}:${d.orders[0].gmv}` : '';
  const rGmv = (d.records || []).reduce((s, r) => s + (Number(r.gmv) || 0), 0);
  const sLen = (d.skus || []).length;
  return `${oLen}|${oTop}|${rGmv}|${sLen}`;
}

export function startLivePolling(onUpdated, intervalMs = 60000) {
  if (!canUseApi() || livePollTimer) return;
  lastDataFingerprint = computeFingerprint(state.data);
  livePollTimer = setInterval(async () => {
    if (document.hidden || cloudMode === 'offline') return;
    const modalRoot = document.getElementById('modal-root');
    if (modalRoot && !modalRoot.classList.contains('hidden')) return;
    const activeTag = document.activeElement?.tagName;
    if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') return;
    try {
      const res = await fetch('/api/v1/dashboard');
      if (res.status === 401) { window.location.href = '/login'; return; }
      if (!res.ok) return;
      const remote = await res.json();
      const fp = computeFingerprint(remote);
      if (fp !== lastDataFingerprint) {
        lastDataFingerprint = fp;
        if (Array.isArray(remote.masterProducts)) state.data.masterProducts = remote.masterProducts.map(m => ({ ...m, unit: 'Hộp' }));
        if (Array.isArray(remote.skus) && remote.skus.length) state.data.skus = remote.skus;
        if (Array.isArray(remote.orders)) state.data.orders = remote.orders;
        if (Array.isArray(remote.records)) state.data.records = remote.records;
        if (remote.channelSummary && Object.keys(remote.channelSummary).length) state.data.channelSummary = remote.channelSummary;
        if (Array.isArray(remote.marketingLogs) && remote.marketingLogs.length) state.data.marketingLogs = remote.marketingLogs;
        if (remote.connected) state.connected = remote.connected;
        if (remote.lastSync) state.data.lastSync = remote.lastSync;
        invalidateSkuCache();
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.data)); } catch (_e) {}
        if (typeof onUpdated === 'function') onUpdated();
      }
    } catch (_e) {}
  }, intervalMs);
}

// Xóa kết quả đã tính sẵn mỗi khi dữ liệu thay đổi
function invalidateSkuCache() {
  clearSkuCache();
  clearRecordsCache();
}
