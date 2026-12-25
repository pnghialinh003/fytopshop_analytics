const crypto = require('crypto');

const COOKIE_NAME = 'fyto_session';
const SESSION_SECRET = process.env.AUTH_SESSION_SECRET || 'fyto_ecom_hmac_v1_9c8f4e2a7b1d6c0f3a5e8b2d4c7f1a9e';

function getUsers() {
  return [
    {
      username: String(process.env.AUTH_ADMIN_USER || 'admin').trim(),
      password: String(process.env.AUTH_ADMIN_PASS || 'Fyto@2026!'),
      role: 'admin',
      name: 'Quản trị viên'
    },
    {
      username: String(process.env.AUTH_VIEWER_USER || 'admin1').trim(),
      password: String(process.env.AUTH_VIEWER_PASS || 'FytoView@2026'),
      role: 'viewer',
      name: 'Xem báo cáo'
    }
  ];
}

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a || ''), 'utf8');
  const bufB = Buffer.from(String(b || ''), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function authenticate(username, password) {
  const u = String(username || '').trim().toLowerCase();
  const p = String(password || '');
  if (!u || !p) return null;

  for (const acc of getUsers()) {
    if (acc.username.toLowerCase() === u && safeEqual(acc.password, p)) {
      return { username: acc.username, role: acc.role, name: acc.name };
    }
  }
  return null;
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
  authenticate,
  createSessionToken,
  verifySessionToken,
  getSessionUser,
  setSessionCookie,
  clearSessionCookie,
  requireAuth,
  requireAdmin
};
