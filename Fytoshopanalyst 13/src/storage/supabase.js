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

async function fetchAllRows(table, orderCol = null, ascending = true, pageSize = 1000) {
  const all = [];
  for (let from = 0; from < 50000; from += pageSize) {
    let q = supabase.from(table).select('*').range(from, from + pageSize - 1);
    if (orderCol) q = q.order(orderCol, { ascending });
    const { data, error } = await q;
    if (error) throw new Error(`Supabase ${table}: ${error.message}`);
    if (!data || data.length === 0) break;
    all.push(...data);
    if (data.length < pageSize) break;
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
