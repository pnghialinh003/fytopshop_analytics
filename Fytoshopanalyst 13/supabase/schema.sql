-- ============================================================================
-- OMNISHOP ANALYTICS — SUPABASE (POSTGRESQL) SCHEMA v2
-- Khớp 100% cấu trúc web OmniShop (Sản phẩm chính, Quy đổi Combo, 3 Gian hàng)
-- Dán toàn bộ file này vào Supabase -> SQL Editor -> bấm "Run"
-- ============================================================================

-- 1. Bảng Danh mục Gian hàng (3 Shop)
CREATE TABLE IF NOT EXISTS shops (
  shop_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  platform TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO shops (shop_id, name, platform) VALUES
  ('shopee_api', 'Shopee Thường', 'Shopee'),
  ('shopee_manual', 'Shopee Mall', 'Shopee'),
  ('tiktok_api', 'TikTok Shop', 'TikTok')
ON CONFLICT (shop_id) DO UPDATE SET name = EXCLUDED.name;

-- 2. Bảng OAuth Token & Trạng thái Đồng bộ API (1:1 với shops)
CREATE TABLE IF NOT EXISTS shop_tokens (
  shop_id TEXT PRIMARY KEY REFERENCES shops(shop_id) ON DELETE CASCADE,
  external_shop_id TEXT,
  access_token TEXT,
  refresh_token TEXT,
  shop_cipher TEXT,
  expire_at BIGINT,
  last_sync_label TEXT DEFAULT 'Chưa kết nối',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Bảng Sản phẩm chính & Kho chung 3 Shop
CREATE TABLE IF NOT EXISTS master_products (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  unit TEXT DEFAULT 'Hộp',
  stock_initial INTEGER DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Bảng Danh mục Sản phẩm sàn & Hệ số Quy đổi Combo (N:1 shops, N:1 master_products)
CREATE TABLE IF NOT EXISTS skus (
  sku_id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(shop_id) ON DELETE CASCADE,
  product_id TEXT NOT NULL,
  model_id TEXT,
  name TEXT NOT NULL,
  variant TEXT DEFAULT '',
  price NUMERIC DEFAULT 0,
  master_id TEXT REFERENCES master_products(id) ON DELETE SET NULL,
  pack_qty INTEGER NOT NULL DEFAULT 1 CHECK (pack_qty >= 1),
  note TEXT DEFAULT '',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_skus_shop ON skus (shop_id);
CREATE INDEX IF NOT EXISTS idx_skus_master ON skus (master_id);

-- 5. Bảng Sổ Đơn hàng (N:1 shops) — GMV theo Cột AC, không có DT thuần / Lợi nhuận ròng
CREATE TABLE IF NOT EXISTS orders (
  order_id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(shop_id) ON DELETE CASCADE,
  time TEXT NOT NULL,
  paid_time TEXT DEFAULT '',
  prepared_time TEXT DEFAULT '',
  order_date DATE,
  customer TEXT,
  source TEXT,
  status TEXT NOT NULL,
  cancel_reason TEXT DEFAULT '',
  gmv NUMERIC DEFAULT 0,
  seller_discount NUMERIC DEFAULT 0,
  fixed_fee NUMERIC DEFAULT 0,
  pay_fee NUMERIC DEFAULT 0,
  service_fee NUMERIC DEFAULT 0,
  aff_fee NUMERIC DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_shop_date ON orders (shop_id, order_date DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders (status);

-- 6. Bảng Chi tiết Dòng sản phẩm trong Đơn (N:1 orders, N:1 skus)
-- Phục vụ bóc tách từng phân loại, quà tặng 0đ và trừ tồn kho chung theo hệ số pack_qty
CREATE TABLE IF NOT EXISTS order_items (
  id BIGSERIAL PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(order_id) ON DELETE CASCADE,
  shop_id TEXT NOT NULL REFERENCES shops(shop_id) ON DELETE CASCADE,
  sku_id TEXT REFERENCES skus(sku_id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  variant TEXT DEFAULT '',
  qty INTEGER NOT NULL DEFAULT 1,
  line_gmv NUMERIC DEFAULT 0,
  orig_gmv NUMERIC DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items (order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_sku ON order_items (sku_id);

-- 7. Bảng Tổng hợp Báo cáo Ngày (N:1 shops) — Gộp từ Order.all & shopee-shop-stats
CREATE TABLE IF NOT EXISTS daily_records (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(shop_id) ON DELETE CASCADE,
  date DATE NOT NULL,
  gmv NUMERIC DEFAULT 0,
  fixed_fee NUMERIC DEFAULT 0,
  pay_fee NUMERIC DEFAULT 0,
  service_fee NUMERIC DEFAULT 0,
  platform_fee NUMERIC DEFAULT 0,
  affiliate_commission NUMERIC DEFAULT 0,
  ad_spend NUMERIC DEFAULT 0,
  ad_revenue NUMERIC DEFAULT 0,
  orders_completed INTEGER DEFAULT 0,
  orders_cancelled_returned INTEGER DEFAULT 0,
  units_sold INTEGER DEFAULT 0,
  impressions BIGINT DEFAULT 0,
  clicks BIGINT DEFAULT 0,
  sessions BIGINT DEFAULT 0,
  unique_visitors BIGINT DEFAULT 0,
  repeat_buyers INTEGER DEFAULT 0,
  sla_on_time_rate NUMERIC DEFAULT 100.0,
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (shop_id, date)
);

CREATE INDEX IF NOT EXISTS idx_daily_records_shop_date ON daily_records (shop_id, date DESC);

-- 8. Bảng Doanh thu theo Nguồn lưu lượng (N:1 shops) — Từ file shopee-shop-stats
CREATE TABLE IF NOT EXISTS channel_revenue_summary (
  id TEXT PRIMARY KEY,
  shop_id TEXT NOT NULL REFERENCES shops(shop_id) ON DELETE CASCADE,
  period_label TEXT DEFAULT 'latest',
  product_card NUMERIC DEFAULT 0,
  video NUMERIC DEFAULT 0,
  live NUMERIC DEFAULT 0,
  affiliate NUMERIC DEFAULT 0,
  ads NUMERIC DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_channel_rev_shop ON channel_revenue_summary (shop_id);

-- 9. Bảng Chi phí Quảng cáo & KOC / Affiliate (N:1 shops)
CREATE TABLE IF NOT EXISTS marketing_logs (
  id TEXT PRIMARY KEY,
  date DATE NOT NULL,
  shop_id TEXT NOT NULL REFERENCES shops(shop_id) ON DELETE CASCADE,
  channel TEXT NOT NULL DEFAULT 'Shopee Ads',
  campaign TEXT NOT NULL,
  product_id TEXT DEFAULT '',
  status TEXT DEFAULT '',
  bid_type TEXT DEFAULT '',
  impressions BIGINT DEFAULT 0,
  clicks BIGINT DEFAULT 0,
  add_to_cart BIGINT DEFAULT 0,
  conversions INTEGER DEFAULT 0,
  sold_units INTEGER DEFAULT 0,
  spend NUMERIC DEFAULT 0,
  revenue NUMERIC DEFAULT 0,
  direct_revenue NUMERIC DEFAULT 0,
  note TEXT DEFAULT '',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_marketing_logs_shop_date ON marketing_logs (shop_id, date DESC);

-- Quyền truy cập: chỉ máy chủ của web (service_role) được đọc / ghi.
-- Chạy tiếp file supabase/bao_mat_va_bo_sung.sql để khóa các quyền còn lại và tạo bảng tài khoản.
GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
