/**
 * Quản lý tài khoản đăng nhập (chỉ admin, lưu vào Supabase).
 */
const express = require('express');
const storage = require('../storage');
const auth = require('../services/auth');

const router = express.Router();

router.get('/api/v1/users', async (_req, res) => {
  try {
    const users = await auth.listUsers();
    res.json({ users, storageMode: storage.isUsingSupabase() ? 'supabase' : 'local_json' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/api/v1/users', async (req, res) => {
  try {
    const created = await auth.createUser(req.body || {});
    res.status(201).json({ ok: true, user: created });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.patch('/api/v1/users/:username', async (req, res) => {
  try {
    const updated = await auth.updateUser(req.params.username, req.body || {}, req.user?.username || '');
    if (req.body?.password && updated.username === req.user?.username) {
      const token = await auth.renewToken(updated.username);
      if (token) auth.setSessionCookie(res, req, token);
    }
    res.json({ ok: true, user: updated });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.delete('/api/v1/users/:username', async (req, res) => {
  try {
    const result = await auth.deleteUser(req.params.username, req.user?.username || '');
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
