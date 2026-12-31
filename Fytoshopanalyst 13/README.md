# Fyto Ecom — Fullstack Node.js + Supabase (Sẵn sàng Deploy Render)

Hệ thống quản trị 3 gian hàng (**Shopee Thường**, **Shopee Mall**, **TikTok Shop**) với kho chung theo **Sản phẩm chính**, tự động quy đổi hệ số Combo và lưu trữ vĩnh viễn trên **Supabase PostgreSQL**.

## Hướng dẫn Deploy miễn phí lên Render + Supabase (3 bước)

### Bước 1: Tạo Database 8 bảng trên Supabase
1. Đăng nhập [Supabase](https://supabase.com) → bấm **New Project**.
2. Vào menu **SQL Editor** → dán toàn bộ nội dung file `supabase/schema.sql` → bấm **Run**, rồi làm tương tự với `supabase/bao_mat_va_bo_sung.sql`.
3. Vào **Project Settings → API** và copy 2 giá trị:
   - **Project URL** (`SUPABASE_URL`)
   - **service_role secret key** (`SUPABASE_SERVICE_ROLE_KEY`)

### Bước 2: Đẩy mã nguồn lên GitHub
1. Tạo 1 repository mới (Private hoặc Public) trên GitHub.
2. Upload toàn bộ thư mục `Fytoshopanalyst` này lên repo đó (hoặc dùng `git init && git add . && git commit -m "init" && git push`).

### Bước 3: Deploy 1 chạm trên Render
1. Đăng nhập [Render](https://render.com) → chọn **New + → Blueprint** (hoặc **Web Service**) → chọn repo GitHub vừa tạo.
2. Render tự nhận cấu hình từ file `render.yaml` (`npm install` / `npm start` / health check `/api/v1/health`).
3. Điền 2 biến môi trường **`SUPABASE_URL`** và **`SUPABASE_SERVICE_ROLE_KEY`**, cùng **`AUTH_ADMIN_PASS`** (mật khẩu bạn tự chọn cho tài khoản `admin`), rồi bấm **Deploy**.
4. Khi trạng thái chuyển sang **Live**, mở đường link HTTPS của bạn — mọi file Excel bạn nạp và mọi thay đổi sản phẩm chính/tồn kho sẽ tự động lưu thẳng vào Supabase, không bao giờ bị mất dữ liệu.

## Luật của web

Đọc [`RULE.md`](RULE.md) trước khi sửa: cách tính từng con số, cách giữ dữ liệu đúng, ai được xem gì.

## Biến môi trường (đặt trên Render → Environment)

| Tên | Dùng để làm gì | Bắt buộc? |
|---|---|---|
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Kết nối cơ sở dữ liệu | Có |
| `AUTH_ADMIN_PASS` | Mật khẩu tài khoản `admin` khi web chưa có tài khoản nào, hoặc khi quên mật khẩu. Đăng nhập được rồi thì đổi mật khẩu trong web và xóa biến này | Lần đầu |
| `AUTH_ADMIN_USER` | Đổi tên tài khoản quản trị chính (mặc định `admin`) | Không |
| `AUTH_SESSION_SECRET` | Khóa ký phiên đăng nhập, là một chuỗi dài ngẫu nhiên. Đổi khóa thì mọi người phải đăng nhập lại | Nên có |
| `CRON_SECRET` | Mã bí mật cho dịch vụ gọi `/api/v1/cron/sync?key=...`. Chưa đặt thì mỗi 8 phút chỉ chạy một lần | Nên có |
| `SHOPEE_PARTNER_ID`, `SHOPEE_PARTNER_KEY`, `SHOPEE_REDIRECT_URL` | Kết nối Shopee | Khi dùng Shopee |
| `SHOPEE_PUSH_PARTNER_KEY` | Khóa riêng cho phần Push, nếu trang Shopee Open Platform hiện khóa khác với khóa trên | Không |
| `TIKTOK_APP_KEY`, `TIKTOK_APP_SECRET`, `TIKTOK_SERVICE_ID` | Kết nối TikTok Shop | Khi dùng TikTok |
| `TIKTOK_ADS_APP_ID`, `TIKTOK_ADS_SECRET`, `TIKTOK_ADS_REDIRECT_URI` | Kết nối quảng cáo TikTok | Khi dùng |

## Muốn sửa gì thì mở file nào

Mỗi file có một dòng mô tả bằng tiếng Việt ở đầu. Mỗi thư mục có `index.js` là "cửa vào": liệt kê các phần bên trong.

### Giao diện (`public/`)

| Muốn sửa | Mở file |
|---|---|
| Tên, màu gian hàng | `public/js/config.js` (một số trang còn ghi tên gian hàng riêng, tìm thêm chữ "Shopee Mall") |
| Tên / thứ tự mục menu bên trái | `public/js/layout/menuConfig.js` |
| Bộ lọc mặc định khi mở web | `public/js/store/state.js` |
| Công thức chỉ số (GMV, AOV, CVR, ROAS...) và đơn nào được tính | `public/js/store/metrics.js` |
| Cách ghép đơn với SKU, nhận diện combo, quà tặng | `public/js/store/skuMatching.js` |
| Cách tính tồn kho, số đã bán | `public/js/store/stock.js` |
| Cách hiển thị tiền, phần trăm | `public/js/store/format.js` |
| Gửi thay đổi lên máy chủ, tự làm mới | `public/js/store/cloudSync.js` |
| Bộ lọc thời gian và loại đơn | `public/js/layout/timeFilter.js` |
| Cửa sổ Kết Nối / Tài Khoản | `public/js/layout/connectionsModal.js`, `usersModal.js` |
| Đọc file Excel tải lên | `public/js/importers/` (mỗi loại file một file mã) |
| Trang Tổng quan / Khách hàng | `public/js/pages/overview.js`, `customers.js` |
| Trang Đơn hàng | `public/js/pages/orders/` (mỗi tab một file) |
| Trang Phân tích bán hàng | `public/js/pages/analytics/` |
| Trang Phân tích sản phẩm | `public/js/pages/productAnalytics/` |
| Trang Quảng cáo & KOC | `public/js/pages/marketing/` |
| Trang Sản phẩm | `public/js/pages/products/` |
| Trang Báo cáo: chỉ số, cột, mẫu có sẵn | `public/js/pages/reports/options.js` |
| Trang đăng nhập | `public/login.html` |

### Máy chủ (`src/`)

| Muốn sửa | Mở file |
|---|---|
| Ai được xem / được sửa gì | `src/middleware/accessControl.js` |
| Đăng nhập, mật khẩu, số lần nhập sai | `src/services/auth.js`, `loginLimiter.js` |
| Tần suất tự đồng bộ | `src/jobs/autoSync.js` |
| Các đường dẫn API | `src/routes/` |
| Kéo dữ liệu Shopee | `src/services/shopee/` |
| Kéo dữ liệu TikTok Shop | `src/services/tiktokShop/` |
| Kéo dữ liệu quảng cáo TikTok | `src/services/tiktokAds/` |
| File Excel xuất cho MISA / đơn hàng gốc | `src/services/misaExporter.js`, `orderExporter.js` |
| Đọc / ghi Supabase | `src/storage/` |
| Bảng và quyền trong Supabase | `supabase/schema.sql`, `supabase/bao_mat_va_bo_sung.sql` |

### Thêm một trang mới

1. Tạo file trong `public/js/pages/`, xem `overview.js` làm mẫu.
2. Thêm trang vào `public/js/pages/index.js`.
3. Thêm mục menu cùng tên `id` vào `public/js/layout/menuConfig.js`.
