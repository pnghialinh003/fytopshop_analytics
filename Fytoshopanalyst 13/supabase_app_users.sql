-- Bảng lưu tài khoản đăng nhập Fyto Ecom (tùy chọn — nếu chưa chạy SQL này hệ thống vẫn tự lưu an toàn vào Supabase qua shop_tokens)
CREATE TABLE IF NOT EXISTS public.app_users (
  username TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'viewer' CHECK (role IN ('admin', 'viewer')),
  active BOOLEAN NOT NULL DEFAULT true,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
