/**
 * Lưu mã kết nối (token) của Shopee / TikTok.
 */
const { useSupabase, supabase } = require('./supabase');
const { readLocalDb, writeLocalDb } = require('./localDb');

async function saveToken(shopId, tokenPayload) {
  if (!useSupabase) {
    const db = readLocalDb();
    db.tokens[shopId] = { ...tokenPayload, updated_at: new Date().toISOString() };
    if (tokenPayload.last_sync_label) db.lastSync[shopId] = tokenPayload.last_sync_label;
    writeLocalDb(db);
    return db.tokens[shopId];
  }
  if (shopId === 'tiktok_ads') {
    await supabase.from('shops').upsert(
      { shop_id: 'tiktok_ads', name: 'TikTok Ads & GMV Max', platform: 'TikTokAds' },
      { onConflict: 'shop_id' }
    );
  }
  const extId = tokenPayload.external_shop_id
    ? String(tokenPayload.external_shop_id)
    : (tokenPayload.shop_id ? String(tokenPayload.shop_id) : null);
  const row = {
    shop_id: shopId,
    external_shop_id: extId,
    access_token: tokenPayload.access_token || null,
    refresh_token: tokenPayload.refresh_token || null,
    shop_cipher: tokenPayload.shop_cipher || null,
    expire_at: tokenPayload.expire_at ? Number(tokenPayload.expire_at) : null,
    updated_at: new Date().toISOString()
  };
  if (tokenPayload.last_sync_label) row.last_sync_label = String(tokenPayload.last_sync_label);
  const { error } = await supabase.from('shop_tokens').upsert(row, { onConflict: 'shop_id' });
  if (error) throw new Error(`Supabase saveToken: ${error.message}`);
  return tokenPayload;
}

async function getToken(shopId) {
  if (!useSupabase) return readLocalDb().tokens[shopId] || null;
  const { data, error } = await supabase.from('shop_tokens').select('*').eq('shop_id', shopId).maybeSingle();
  if (error) throw new Error(`Supabase getToken: ${error.message}`);
  if (!data || !data.access_token) return null;
  return {
    shop_id: data.external_shop_id ? Number(data.external_shop_id) : undefined,
    external_shop_id: data.external_shop_id || '',
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    shop_cipher: data.shop_cipher,
    expire_at: data.expire_at ? Number(data.expire_at) : 0,
    updated_at: data.updated_at
  };
}

module.exports = {
  saveToken,
  getToken
};
