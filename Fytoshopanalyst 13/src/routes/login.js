/**
 * Trang đăng nhập, trang chính và phiên đăng nhập.
 */
const express = require('express');
const auth = require('../services/auth');
const path = require('path');

const router = express.Router();

router.get('/login', (req, res) => {
  if (auth.getSessionUser(req)) return res.redirect('/');
  return res.sendFile(path.join(__dirname, '..', '..', 'public', 'login.html'));
});

router.get(['/', '/index.html'], (req, res) => {
  if (!auth.getSessionUser(req)) return res.redirect('/login');
  return res.sendFile(path.join(__dirname, '..', '..', 'public', 'index.html'));
});

router.post('/api/v1/auth/login', async (req, res) => {
  try {
    const { username, password, remember } = req.body || {};
    const user = await auth.authenticate(username, password);
    if (!user) {
      return res.status(401).json({ ok: false, error: 'Sai tên đăng nhập hoặc mật khẩu.' });
    }
    const token = auth.createSessionToken(user, remember !== false);
    auth.setSessionCookie(res, req, token, remember !== false);
    return res.json({ ok: true, user });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message || 'Lỗi xác thực.' });
  }
});

router.post('/api/v1/auth/logout', (req, res) => {
  auth.clearSessionCookie(res, req);
  return res.json({ ok: true });
});

router.get('/api/v1/auth/me', (req, res) => {
  const user = auth.getSessionUser(req);
  if (!user) return res.status(401).json({ authenticated: false });
  return res.json({ authenticated: true, user });
});

module.exports = router;
