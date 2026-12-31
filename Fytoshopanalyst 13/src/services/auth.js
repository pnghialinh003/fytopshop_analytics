const crypto = require('crypto');
const storage = require('../storage');

const COOKIE_NAME = 'fyto_session';
const SESSION_SECRET = resolveSessionSecret();
const MIN_PASSWORD_LENGTH = 8;

// Dấu vân tay (SHA-256) của các mật khẩu cũ từng nằm công khai trong mã nguồn: không cho dùng nữa.
const RETIRED_PASSWORDS = new Set([
  '6b73a7f0f4077c740cbe98808e5683988b9e8817212ac2672cef8edf356c0bd4',
  'ef9360385e8a90ebeb39b64ab41311d786194d0f8fb34118fdf6110803ba58eb'
]);
const CACHE_TTL_MS = 30 * 1000;

let _usersCache = null;
let _usersCacheAt = 0;

/**
 * Khóa ký phiên đăng nhập. Ưu tiên AUTH_SESSION_SECRET; chưa đặt thì suy ra từ khóa Supabase (cũng là bí mật
 * chỉ có trên máy chủ); chạy trên máy không có cả hai thì tạo ngẫu nhiên mỗi lần khởi động.
 */
function resolveSessionSecret() {
  const own = String(process.env.AUTH_SESSION_SECRET || '').trim();
  if (own) return own;
  const base = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (base) return crypto.createHmac('sha256', base).update('fyto-session-v2').digest('hex');
  return crypto.randomBytes(32).toString('hex');
}

function isRetiredPassword(password) {
  return RETIRED_PASSWORDS.has(crypto.createHash('sha256').update(String(password || '')).digest('hex'));
}

function assertGoodPassword(password) {
  if (String(password).length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Mật khẩu cần tối thiểu ${MIN_PASSWORD_LENGTH} ký tự.`);
  }
  if (isRetiredPassword(password)) {
    throw new Error('Mật khẩu này đã bị lộ trước đây, hãy chọn mật khẩu khác.');
  }
}

/** Đổi mật khẩu là dấu này đổi theo, nên mọi phiên đăng nhập cũ hết hiệu lực. */
function passwordStamp(passwordHash) {
  return crypto.createHash('sha256').update(String(passwordHash || '')).digest('hex').slice(0, 16);
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyPassword(password, storedHash) {
  const raw = String(storedHash || '');
  if (!raw.startsWith('scrypt$')) return false;
  const parts = raw.split('$');
  if (parts.length !== 3) return false;
  const [, salt, hex] = parts;
  if (!salt || !hex) return false;
  const derived = crypto.scryptSync(String(password || ''), salt, 64).toString('hex');
  return safeEqual(derived, hex);
}

const adminUserFromEnv = () => String(process.env.AUTH_ADMIN_USER || 'admin').trim().toLowerCase();
const viewerUserFromEnv = () => String(process.env.AUTH_VIEWER_USER || 'admin1').trim().toLowerCase();

function makeSeedUser(username, name, role, password) {
  const now = new Date().toISOString();
  return { username, name, role, active: true, password_hash: hashPassword(password), created_at: now, updated_at: now };
}

/**
 * Tài khoản đầu tiên khi chưa có ai: lấy mật khẩu từ biến môi trường AUTH_ADMIN_PASS / AUTH_VIEWER_PASS.
 * Không ghi mật khẩu vào mã nguồn. Chạy thử trên máy mà chưa đặt biến thì tạo mật khẩu ngẫu nhiên và in ra màn hình.
 */
function buildSeedUsers() {
  const users = [];
  let adminPass = String(process.env.AUTH_ADMIN_PASS || '');
  const viewerPass = String(process.env.AUTH_VIEWER_PASS || '');
  if (!adminPass && !storage.isUsingSupabase()) {
    adminPass = crypto.randomBytes(9).toString('base64url');
    console.log(`[Đăng nhập] Tài khoản chạy thử: ${adminUserFromEnv()} / ${adminPass}`);
  }
  if (adminPass) users.push(makeSeedUser(adminUserFromEnv(), 'Quản trị viên', 'admin', adminPass));
  if (viewerPass) users.push(makeSeedUser(viewerUserFromEnv(), 'Xem báo cáo', 'viewer', viewerPass));
  return users;
}

let _memorySeedUsers = null;

function getMemorySeedUsers() {
  if (!_memorySeedUsers) _memorySeedUsers = buildSeedUsers();
  return _memorySeedUsers;
}

function invalidateCache() {
  _usersCache = null;
  _usersCacheAt = 0;
}

async function loadUsers(forceFresh = false, allowMemoryFallback = false) {
  if (!forceFresh && _usersCache && Date.now() - _usersCacheAt < CACHE_TTL_MS) {
    return _usersCache;
  }
  let users;
  try {
    users = await storage.getUsers();
  } catch (err) {
    if (allowMemoryFallback && err && err.code === 'MISSING_APP_USERS_TABLE') {
      return getMemorySeedUsers();
    }
    throw err;
  }
  if (!Array.isArray(users) || users.length === 0) {
    users = getMemorySeedUsers();
    if (users.length === 0) return users;
    try {
      await storage.saveUsers(users);
    } catch (err) {
      if (allowMemoryFallback && err && err.code === 'MISSING_APP_USERS_TABLE') {
        return users;
      }
      throw err;
    }
  }
  _usersCache = users;
  _usersCacheAt = Date.now();
  return users;
}

function sanitizeUser(u) {
  return {
    username: u.username,
    name: u.name || u.username,
    role: u.role === 'admin' ? 'admin' : 'viewer',
    active: u.active !== false,
    created_at: u.created_at || '',
    updated_at: u.updated_at || ''
  };
}

function publicUser(u) {
  return { username: u.username, role: u.role === 'admin' ? 'admin' : 'viewer', name: u.name || u.username };
}

/**
 * Mật khẩu trong AUTH_ADMIN_PASS luôn mở được tài khoản quản trị chính (dùng khi quên hoặc mật khẩu cũ bị khóa).
 * Dùng xong nên đổi mật khẩu trong web rồi xóa biến này.
 */
async function recoverAdminFromEnv(found, users, password) {
  const envPass = String(process.env.AUTH_ADMIN_PASS || '');
  if (!envPass || found.role !== 'admin' || String(found.username).toLowerCase() !== adminUserFromEnv()) return null;
  if (!safeEqual(envPass, password)) return null;
  const updated = { ...found, password_hash: hashPassword(password), updated_at: new Date().toISOString() };
  await storage.saveUsers(users.map((u) => (u === found ? updated : u)));
  invalidateCache();
  return updated;
}

/** Trả về tài khoản nếu đúng mật khẩu, null nếu sai. */
async function authenticate(username, password) {
  const u = String(username || '').trim().toLowerCase();
  const p = String(password || '');
  if (!u || !p) return null;

  const users = await loadUsers(false, true);
  const found = users.find((acc) => String(acc.username || '').toLowerCase() === u);
  if (!found || found.active === false) return null;
  if (isRetiredPassword(p)) {
    if (!verifyPassword(p, found.password_hash)) return null;
    const err = new Error('Mật khẩu này đã bị lộ nên không dùng được nữa. Nhờ quản trị viên đặt mật khẩu mới (quản trị viên: đặt biến AUTH_ADMIN_PASS trên Render rồi đăng nhập bằng mật khẩu đó).');
    err.code = 'PASSWORD_RETIRED';
    throw err;
  }
  if (verifyPassword(p, found.password_hash)) return found;
  return recoverAdminFromEnv(found, users, p);
}

/** Đăng nhập: trả về { user, token } hoặc null nếu sai. */
async function login(username, password, remember = true) {
  const found = await authenticate(username, password);
  if (!found) return null;
  return { user: publicUser(found), token: createSessionToken(found, remember) };
}

/** Cấp lại phiên cho chính người vừa đổi mật khẩu của mình. */
async function renewToken(username) {
  const users = await loadUsers(true, true);
  const found = users.find((u) => String(u.username || '').toLowerCase() === String(username || '').toLowerCase());
  return found ? createSessionToken(found) : null;
}

async function listUsers() {
  const users = await loadUsers(true);
  return users.map(sanitizeUser);
}

async function createUser({ username, name, password, role }) {
  const cleanUser = String(username || '').trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,32}$/.test(cleanUser)) {
    throw new Error('Tên đăng nhập chỉ gồm chữ thường, số, dấu chấm/gạch dưới (3–32 ký tự).');
  }
  const cleanPass = String(password || '');
  assertGoodPassword(cleanPass);
  const cleanRole = role === 'admin' ? 'admin' : 'viewer';
  const cleanName = String(name || '').trim() || (cleanRole === 'admin' ? 'Quản trị viên' : 'Xem báo cáo');

  const users = (await loadUsers(true)).slice();
  if (users.some((u) => String(u.username || '').toLowerCase() === cleanUser)) {
    throw new Error(`Tài khoản "${cleanUser}" đã tồn tại.`);
  }

  const now = new Date().toISOString();
  const record = {
    username: cleanUser,
    name: cleanName,
    role: cleanRole,
    active: true,
    password_hash: hashPassword(cleanPass),
    created_at: now,
    updated_at: now
  };
  users.push(record);
  await storage.saveUsers(users);
  invalidateCache();
  return sanitizeUser(record);
}

async function updateUser(targetUsername, updates = {}, actorUsername = '') {
  const target = String(targetUsername || '').trim().toLowerCase();
  const actor = String(actorUsername || '').trim().toLowerCase();
  const users = (await loadUsers(true)).slice();
  const idx = users.findIndex((u) => String(u.username || '').toLowerCase() === target);
  if (idx < 0) throw new Error('Không tìm thấy tài khoản.');

  const cur = { ...users[idx] };
  const nextRole = updates.role !== undefined ? (updates.role === 'admin' ? 'admin' : 'viewer') : cur.role;
  const nextActive = updates.active !== undefined ? Boolean(updates.active) : (cur.active !== false);

  if (target === actor && (nextRole !== 'admin' || !nextActive)) {
    throw new Error('Không thể tự hạ quyền hoặc tự khóa tài khoản đang đăng nhập.');
  }

  const otherActiveAdmins = users.filter((u, i) => i !== idx && u.role === 'admin' && u.active !== false).length;
  if (cur.role === 'admin' && (nextRole !== 'admin' || !nextActive) && otherActiveAdmins === 0) {
    throw new Error('Hệ thống phải còn ít nhất 1 tài khoản Quản trị viên đang hoạt động.');
  }

  if (updates.name !== undefined) {
    const n = String(updates.name || '').trim();
    if (n) cur.name = n;
  }
  cur.role = nextRole;
  cur.active = nextActive;

  if (updates.password !== undefined && String(updates.password).length > 0) {
    assertGoodPassword(updates.password);
    cur.password_hash = hashPassword(String(updates.password));
  }
  cur.updated_at = new Date().toISOString();

  users[idx] = cur;
  await storage.saveUsers(users);
  invalidateCache();
  return sanitizeUser(cur);
}

async function deleteUser(targetUsername, actorUsername = '') {
  const target = String(targetUsername || '').trim().toLowerCase();
  const actor = String(actorUsername || '').trim().toLowerCase();
  if (target === actor) {
    throw new Error('Không thể tự xóa tài khoản đang đăng nhập.');
  }

  const users = (await loadUsers(true)).slice();
  const idx = users.findIndex((u) => String(u.username || '').toLowerCase() === target);
  if (idx < 0) throw new Error('Không tìm thấy tài khoản.');

  const otherActiveAdmins = users.filter((u, i) => i !== idx && u.role === 'admin' && u.active !== false).length;
  if (users[idx].role === 'admin' && otherActiveAdmins === 0) {
    throw new Error('Không thể xóa tài khoản Quản trị viên cuối cùng.');
  }

  users.splice(idx, 1);
  await storage.saveUsers(users);
  invalidateCache();
  return { deleted: target };
}

function signPayload(b64) {
  return crypto.createHmac('sha256', SESSION_SECRET).update(b64).digest('base64url');
}

function createSessionToken(user, remember = true) {
  const ttlMs = remember ? 30 * 24 * 3600 * 1000 : 24 * 3600 * 1000;
  const payload = {
    u: user.username,
    p: passwordStamp(user.password_hash),
    exp: Date.now() + ttlMs
  };
  const b64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signPayload(b64);
  return `${b64}.${sig}`;
}

function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [b64, sig] = parts;
  const expected = signPayload(b64);
  if (!safeEqual(sig, expected)) return null;

  try {
    const payload = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8'));
    if (!payload || !payload.u || !payload.p || !payload.exp) return null;
    if (Date.now() > Number(payload.exp)) return null;
    return { username: payload.u, stamp: payload.p };
  } catch (_e) {
    return null;
  }
}

function parseCookies(req) {
  const raw = req.headers && req.headers.cookie ? String(req.headers.cookie) : '';
  const out = {};
  if (!raw) return out;
  raw.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx <= 0) return;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try {
      out[k] = decodeURIComponent(v);
    } catch (_e) {
      out[k] = v;
    }
  });
  return out;
}

/**
 * Người đang đăng nhập, luôn đối chiếu lại với danh sách tài khoản (nhớ tạm 30 giây):
 * bị khóa, bị xóa, đổi quyền hay đổi mật khẩu đều có tác dụng ngay.
 */
async function getSessionUser(req) {
  const session = verifySessionToken(parseCookies(req)[COOKIE_NAME]);
  if (!session) return null;
  let users;
  try {
    users = await loadUsers(false, true);
  } catch (err) {
    if (!_usersCache) throw err;
    users = _usersCache; // Cơ sở dữ liệu chập chờn: dùng danh sách gần nhất
  }
  const found = users.find((u) => u.username === session.username);
  if (!found || found.active === false) return null;
  if (!safeEqual(passwordStamp(found.password_hash), session.stamp)) return null;
  return publicUser(found);
}

function isSecureRequest(req) {
  return Boolean(req.secure || String(req.headers['x-forwarded-proto'] || '').includes('https'));
}

function setSessionCookie(res, req, token, remember = true) {
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax'
  ];
  if (remember) {
    parts.push(`Max-Age=${30 * 24 * 3600}`);
  }
  if (isSecureRequest(req)) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(res, req) {
  const parts = [
    `${COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0'
  ];
  if (isSecureRequest(req)) {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function makeGuard(adminOnly) {
  return async (req, res, next) => {
    let user;
    try {
      user = await getSessionUser(req);
    } catch (_err) {
      return res.status(503).json({ error: 'Chưa kiểm tra được tài khoản, vui lòng thử lại sau ít phút.' });
    }
    if (!user) {
      return res.status(401).json({ error: 'Chưa đăng nhập hoặc phiên đã hết hạn.' });
    }
    if (adminOnly && user.role !== 'admin') {
      return res.status(403).json({ error: 'Tài khoản chỉ xem báo cáo không có quyền thực hiện thao tác này.' });
    }
    req.user = user;
    return next();
  };
}

const requireAuth = makeGuard(false);
const requireAdmin = makeGuard(true);

module.exports = {
  safeEqual,
  login,
  renewToken,
  listUsers,
  createUser,
  updateUser,
  deleteUser,
  getSessionUser,
  setSessionCookie,
  clearSessionCookie,
  requireAuth,
  requireAdmin
};
