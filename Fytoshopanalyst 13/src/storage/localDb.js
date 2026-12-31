/**
 * Lưu dữ liệu vào file data/db.json khi không có Supabase.
 */
const path = require('path');
const fs = require('fs');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');

const DB_FILE = path.join(DATA_DIR, 'db.json');

function emptyLocalDb() {
  return {
    tokens: { shopee_api: null, shopee_manual: null, tiktok_api: null, tiktok_ads: null },
    lastSync: { shopee_api: 'Chưa kết nối', shopee_manual: 'Chưa kết nối', tiktok_api: 'Chưa kết nối', tiktok_ads: 'Chưa kết nối' },
    masterProducts: [],
    skus: [],
    orders: [],
    records: [],
    channelSummary: {},
    marketingLogs: []
  };
}

function ensureLocalDb() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(emptyLocalDb(), null, 2), 'utf8');
  }
}

function readLocalDb() {
  ensureLocalDb();
  const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  return { ...emptyLocalDb(), ...parsed };
}

function writeLocalDb(data) {
  ensureLocalDb();
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf8');
}

module.exports = {
  readLocalDb,
  writeLocalDb
};
