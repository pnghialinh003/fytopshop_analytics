/**
 * Lưu tài khoản đăng nhập.
 */
const { useSupabase, supabase } = require('./supabase');
const { readLocalDb, writeLocalDb } = require('./localDb');

function isMissingTableError(err) {
  const msg = String((err && err.message) || err || '').toLowerCase();
  const code = String((err && err.code) || '');
  return code === '42P01' || code === 'PGRST205' || (msg.includes('app_users') && (msg.includes('does not exist') || msg.includes('schema cache') || msg.includes('could not find')));
}

async function getUsers() {
  if (!useSupabase) {
    const db = readLocalDb();
    return Array.isArray(db.users) ? db.users : [];
  }
  const { data, error } = await supabase.from('app_users').select('*').order('created_at', { ascending: true });
  if (!error) {
    return Array.isArray(data) ? data : [];
  }
  if (isMissingTableError(error)) {
    const e = new Error('Chưa tạo bảng app_users trên Supabase. Hãy chạy lệnh SQL tạo bảng app_users trong Supabase SQL Editor.');
    e.code = 'MISSING_APP_USERS_TABLE';
    throw e;
  }
  throw new Error(`Supabase getUsers: ${error.message}`);
}

async function saveUsers(users) {
  const list = Array.isArray(users) ? users : [];
  if (!useSupabase) {
    const db = readLocalDb();
    db.users = list;
    writeLocalDb(db);
    return list;
  }
  const existing = await supabase.from('app_users').select('username');
  if (existing.error) {
    if (isMissingTableError(existing.error)) {
      const e = new Error('Chưa tạo bảng app_users trên Supabase. Hãy chạy lệnh SQL tạo bảng app_users trong Supabase SQL Editor.');
      e.code = 'MISSING_APP_USERS_TABLE';
      throw e;
    }
    throw new Error(`Supabase saveUsers: ${existing.error.message}`);
  }
  const keepSet = new Set(list.map((u) => String(u.username || '').toLowerCase()));
  const toDelete = (existing.data || []).map((r) => r.username).filter((u) => !keepSet.has(String(u || '').toLowerCase()));
  if (toDelete.length > 0) {
    const delRes = await supabase.from('app_users').delete().in('username', toDelete);
    if (delRes.error) throw new Error(`Supabase saveUsers delete: ${delRes.error.message}`);
  }
  if (list.length > 0) {
    const rows = list.map((u) => ({
      username: String(u.username || '').trim().toLowerCase(),
      name: String(u.name || ''),
      role: u.role === 'admin' ? 'admin' : 'viewer',
      active: u.active !== false,
      password_hash: String(u.password_hash || ''),
      created_at: u.created_at || new Date().toISOString(),
      updated_at: u.updated_at || new Date().toISOString()
    }));
    const upRes = await supabase.from('app_users').upsert(rows, { onConflict: 'username' });
    if (upRes.error) throw new Error(`Supabase saveUsers upsert: ${upRes.error.message}`);
  }
  return list;
}

module.exports = {
  getUsers,
  saveUsers
};
