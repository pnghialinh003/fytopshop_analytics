-- ============================================================================
-- KHÓA QUYỀN TRUY CẬP TRỰC TIẾP + BỔ SUNG CỘT / BẢNG CÒN THIẾU
-- Cách dùng: Supabase -> SQL Editor -> dán toàn bộ file này -> bấm "Run".
-- Chạy lại nhiều lần cũng không sao. File này KHÔNG xóa và KHÔNG sửa số liệu nào.
-- Web vẫn chạy bình thường vì máy chủ dùng khóa service_role.
-- ============================================================================

-- 1. Bảng tài khoản đăng nhập (nếu chưa có)
CREATE TABLE IF NOT EXISTS public.app_users (
  username TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'viewer' CHECK (role IN ('admin', 'viewer')),
  active BOOLEAN NOT NULL DEFAULT true,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Cột còn thiếu: giảm giá do shop chịu, giá trước khi giảm của từng món
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS seller_discount NUMERIC DEFAULT 0;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS paid_time TEXT DEFAULT '';
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS prepared_time TEXT DEFAULT '';
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS orig_gmv NUMERIC DEFAULT 0;

-- 3. Chỉ máy chủ của web được đọc / ghi
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'shops', 'shop_tokens', 'master_products', 'skus', 'orders', 'order_items',
    'daily_records', 'channel_revenue_summary', 'marketing_logs', 'app_users'
  ] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated', t);
      EXECUTE format('GRANT ALL ON TABLE public.%I TO service_role', t);
    END IF;
  END LOOP;
END $$;

REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- Bảng tạo sau này cũng không tự mở cho bên ngoài
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;

-- Báo cho Supabase nhận cột mới
NOTIFY pgrst, 'reload schema';
