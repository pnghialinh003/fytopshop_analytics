/**
 * Chặn dò mật khẩu: nhập sai quá nhiều lần thì phải chờ.
 * Muốn nới / siết: sửa 3 con số bên dưới.
 */
const WINDOW_MS = 15 * 60 * 1000;
const MAX_PER_ACCOUNT = 10;
const MAX_PER_IP = 50;

const _fails = new Map();

function keysOf(ip, username) {
  const addr = String(ip || '-');
  const name = String(username || '').trim().toLowerCase().slice(0, 64);
  return [[`${addr}|${name}`, MAX_PER_ACCOUNT], [`${addr}|*`, MAX_PER_IP]];
}

function read(key) {
  const rec = _fails.get(key);
  if (rec && Date.now() > rec.until) {
    _fails.delete(key);
    return null;
  }
  return rec || null;
}

/** Số phút còn phải chờ; 0 là được thử đăng nhập. */
function minutesToWait(ip, username) {
  let wait = 0;
  for (const [key, max] of keysOf(ip, username)) {
    const rec = read(key);
    if (rec && rec.count >= max) wait = Math.max(wait, Math.ceil((rec.until - Date.now()) / 60000));
  }
  return wait;
}

function recordFail(ip, username) {
  if (_fails.size > 5000) {
    for (const key of [..._fails.keys()]) read(key);
    if (_fails.size > 5000) _fails.clear();
  }
  for (const [key] of keysOf(ip, username)) {
    const rec = read(key) || { count: 0, until: Date.now() + WINDOW_MS };
    rec.count += 1;
    _fails.set(key, rec);
  }
}

function recordSuccess(ip, username) {
  _fails.delete(keysOf(ip, username)[0][0]);
}

module.exports = { minutesToWait, recordFail, recordSuccess };
