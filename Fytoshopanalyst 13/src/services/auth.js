const crypto = require('crypto');
const storage = require('../storage');

const COOKIE_NAME = 'fyto_session';
const SESSION_SECRET = process.env.AUTH_SESSION_SECRET || 'fyto_ecom_hmac_v1_9c8f4e2a7b1d6c0f3a5e8b2d4c7f1a9e';
const CACHE_TTL_MS = 30 * 1000;

let _usersCache = null;
let _usersCacheAt = 0;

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

function buildDefaultSeedUsers() {
  const now = new Date().toISOString();
  return [
    {
      username: String(process.env.AUTH_ADMIN_USER || 'admin').trim().toLowerCase(),
      name: 'Quản trị viên',
      role: 'admin',
      active: true,
      password_hash: hashPassword(String(process.env.AUTH_ADMIN_PASS || 'Fyto@2026!')),
      created_at: now,
      updated_at: now
    },
    {
      username: String(process.env.AUTH_VIEWER_USER || 'admin1').trim().toLowerCase(),
      name: 'Xem báo cáo',
      role: 'viewer',
      active: true,
      password_hash: hashPassword(String(process.env.AUTH_VIEWER_PASS || 'FytoView@2026')),
      created_at: now,
      updated_at: now
    }
  ];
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
      return buildDefaultSeedUsers();
    }
    throw err;
  }
  if (!Array.isArray(users) || users.length === 0) {
    users = buildDefaultSeedUsers();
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

async function authenticate(username, password) {
  const u = String(username || '').trim().toLowerCase();
  const p = String(password || '');
  if (!u || !p) return null;

  const users = await loadUsers(false, true);
  const found = users.find((acc) => String(acc.username || '').toLowerCase() === u);
  if (!found || found.active === false) return null;
  if (!verifyPassword(p, found.password_hash)) return null;

  return {
    username: found.username,
    role: found.role === 'admin' ? 'admin' : 'viewer',
    name: found.name || found.username
  };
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
  if (cleanPass.length < 6) {
    throw new Error('Mật khẩu cần tối thiểu 6 ký tự.');
  }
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
    if (String(updates.password).length < 6) {
      throw new Error('Mật khẩu mới cần tối thiểu 6 ký tự.');
    }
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
    r: user.role,
    n: user.name,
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
    if (!payload || !payload.u || !payload.r || !payload.exp) return null;
    if (Date.now() > Number(payload.exp)) return null;
    return { username: payload.u, role: payload.r, name: payload.n || payload.u };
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

function getSessionUser(req) {
  const cookies = parseCookies(req);
  return verifySessionToken(cookies[COOKIE_NAME]);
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

function requireAuth(req, res, next) {
  const user = getSessionUser(req);
  if (!user) {
    return res.status(401).json({ error: 'Chưa đăng nhập hoặc phiên đã hết hạn.' });
  }
  req.user = user;
  return next();
}

function requireAdmin(req, res, next) {
  const user = getSessionUser(req);
  if (!user) {
    return res.status(401).json({ error: 'Chưa đăng nhập hoặc phiên đã hết hạn.' });
  }
  if (user.role !== 'admin') {
    return res.status(403).json({ error: 'Tài khoản chỉ xem báo cáo không có quyền thực hiện thao tác này.' });
  }
  req.user = user;
  return next();
}

module.exports = {
  COOKIE_NAME,
  hashPassword,
  verifyPassword,
  authenticate,
  listUsers,
  createUser,
  updateUser,
  deleteUser,
  createSessionToken,
  verifySessionToken,
  getSessionUser,
  setSessionCookie,
  clearSessionCookie,
  requireAuth,
  requireAdmin
};
