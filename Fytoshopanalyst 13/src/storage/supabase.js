/**
 * Kết nối Supabase. Thiếu biến môi trường thì web dùng file data/db.json trên máy.
 */
const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = (process.env.SUPABASE_URL || '').trim().replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');

const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

const useSupabase = Boolean(SUPABASE_URL && SUPABASE_KEY);

const supabase = useSupabase
  ? createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } })
  : null;

function isUsingSupabase() {
  return useSupabase;
}

/**
 * Đọc HẾT một bảng, không giới hạn số dòng. Luôn sắp xếp thêm theo khóa chính (idCol) để các trang
 * không bị trùng hoặc sót dòng.
 */
async function fetchAllRows(table, idCol, orderCol = null, ascending = true, pageSize = 1000) {
  const all = [];
  let total = null;
  while (total === null || all.length < total) {
    const from = all.length;
    let q = supabase.from(table).select('*', from === 0 ? { count: 'exact' } : undefined).range(from, from + pageSize - 1);
    if (orderCol && orderCol !== idCol) q = q.order(orderCol, { ascending });
    q = q.order(idCol, { ascending: true });
    const { data, error, count } = await q;
    if (error) throw new Error(`Supabase ${table}: ${error.message}`);
    if (!data || data.length === 0) break;
    for (const row of data) all.push(row);
    if (from === 0) total = typeof count === 'number' ? count : Infinity;
  }
  return all;
}

async function batchUpsert(table, rows, onConflict) {
  if (!rows.length) return;
  const CHUNK = 300;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const chunk = rows.slice(i, i + CHUNK);
    const { error } = await supabase.from(table).upsert(chunk, { onConflict });
    if (error) throw new Error(`Supabase upsert ${table}: ${error.message}`);
  }
}

module.exports = {
  useSupabase,
  supabase,
  isUsingSupabase,
  fetchAllRows,
  batchUpsert
};
