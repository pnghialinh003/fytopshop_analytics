/**
 * Trang đăng nhập, trang chính và phiên đăng nhập.
 */
const express = require('express');
const auth = require('../services/auth');
const loginLimiter = require('../services/loginLimiter');
const path = require('path');

const router = express.Router();

router.get('/login', async (req, res) => {
  const user = await auth.getSessionUser(req).catch(() => null);
  if (user) return res.redirect('/');
  return res.sendFile(path.join(__dirname, '..', '..', 'public', 'login.html'));
});

router.get(['/', '/index.html'], async (req, res) => {
  const user = await auth.getSessionUser(req).catch(() => null);
  if (!user) return res.redirect('/login');
  return res.sendFile(path.join(__dirname, '..', '..', 'public', 'index.html'));
});

router.post('/api/v1/auth/login', async (req, res) => {
  const { username, password, remember } = req.body || {};
  try {
    const wait = loginLimiter.minutesToWait(req.ip, username);
    if (wait > 0) {
      return res.status(429).json({ ok: false, error: `Nhập sai quá nhiều lần. Vui lòng thử lại sau ${wait} phút.` });
    }
    const session = await auth.login(username, password, remember !== false);
    if (!session) {
      loginLimiter.recordFail(req.ip, username);
      return res.status(401).json({ ok: false, error: 'Sai tên đăng nhập hoặc mật khẩu.' });
    }
    loginLimiter.recordSuccess(req.ip, username);
    auth.setSessionCookie(res, req, session.token, remember !== false);
    return res.json({ ok: true, user: session.user });
  } catch (err) {
    if (err.code === 'PASSWORD_RETIRED') {
      loginLimiter.recordFail(req.ip, username);
      return res.status(403).json({ ok: false, error: err.message });
    }
    return res.status(500).json({ ok: false, error: err.message || 'Lỗi xác thực.' });
  }
});

router.post('/api/v1/auth/logout', (req, res) => {
  auth.clearSessionCookie(res, req);
  return res.json({ ok: true });
});

router.get('/api/v1/auth/me', async (req, res) => {
  let user;
  try {
    user = await auth.getSessionUser(req);
  } catch (_err) {
    return res.status(503).json({ error: 'Chưa kiểm tra được tài khoản, vui lòng thử lại sau ít phút.' });
  }
  if (!user) return res.status(401).json({ authenticated: false });
  return res.json({ authenticated: true, user });
});

module.exports = router;
