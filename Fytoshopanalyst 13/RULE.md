# Luật của web báo cáo doanh thu

File này ghi những luật mà web phải luôn giữ đúng. Ai sửa web (người hay AI) cũng đọc trước khi làm.
Nếu code và file này nói khác nhau thì phải dừng lại hỏi, không tự chọn một bên.
Muốn đổi luật: sửa file này và sửa code trong cùng một lần.

## Năm luật quan trọng nhất

1. **Thà báo lỗi hoặc để trống còn hơn hiện một con số sai.**
2. **Không bao giờ ghi đè số đã có bằng 0** chỉ vì lần này không lấy được dữ liệu.
3. **Một chỉ số chỉ có một công thức**, dùng giống nhau ở mọi trang và mọi file Excel xuất ra.
4. **Mật khẩu, khóa và token không nằm trong mã nguồn.**
5. **Tài khoản "Chỉ xem" không sửa được gì** và không tải được địa chỉ, số điện thoại của khách.

## 1. Đơn nào được tính vào doanh thu

- **Đơn hợp lệ** là mọi đơn, trừ ba trạng thái: `Đã hủy`, `Hoàn trả`, `Chưa thanh toán`. Đơn đang giao vẫn là đơn hợp lệ.
- GMV, số lượng bán, phí và doanh thu ròng chỉ tính trên đơn hợp lệ.
- Đơn hủy và đơn hoàn được đếm riêng. Tiền của chúng vào "GMV mất", không cộng vào GMV.
- Ngoại lệ: báo cáo "Từng đơn hàng" liệt kê cả đơn hủy, đơn hoàn, nên dòng tổng GMV và phí là tổng các dòng đang hiện. Muốn chỉ tính đơn hợp lệ thì chọn bộ lọc "Đơn hợp lệ".
- Đơn thuộc về **ngày khách đặt**, không phải ngày thanh toán, ngày giao hay ngày sàn trả tiền.
- Mỗi mã đơn chỉ tính một lần, dù được kéo về nhiều lần.
- Một đơn đổi trạng thái (ví dụ thành Hoàn trả) thì số liệu của ngày đặt đơn đó phải được tính lại.

## 2. Ngày và giờ

- Mọi ngày giờ đều theo **giờ Việt Nam (UTC+7)**.
- Tuần bắt đầu **thứ Hai** và kết thúc **Chủ nhật**.
- "7 ngày qua" và "30 ngày qua" kết thúc ở **hôm qua**, vì hôm nay chưa đủ ngày.
- Khi viết code, không dùng `toISOString()` để lấy ngày trên máy người dùng, vì sẽ bị lùi một ngày. Dùng `toYmd()`.

## 3. Công thức

| Chỉ số | Cách tính |
|---|---|
| GMV | Tiền hàng **sau** khi trừ giảm giá do shop chịu, **trước** khi trừ mã giảm giá của sàn, không gồm phí vận chuyển |
| Tổng phí sàn | Phí cố định + phí thanh toán + phí dịch vụ + hoa hồng liên kết |
| Doanh thu ròng (trang Báo cáo) | GMV − tổng phí sàn − chi phí quảng cáo |
| Doanh thu ròng của từng đơn hoặc từng sản phẩm | GMV − tổng phí sàn. Không trừ quảng cáo, vì tiền quảng cáo không chia được cho từng đơn |
| Quyết toán (tab Nhật ký ngày) | GMV − tổng phí sàn. Không trừ quảng cáo |
| AOV | GMV ÷ số đơn hợp lệ |
| Tỷ lệ hủy + hoàn | (Đơn hủy + đơn hoàn) ÷ (đơn hợp lệ + đơn hủy + đơn hoàn) |
| ROAS | Doanh thu từ quảng cáo ÷ chi phí quảng cáo |
| CIR | Chi phí quảng cáo ÷ GMV |
| CVR | Số đơn hợp lệ ÷ số lượt truy cập |

- Mẫu số bằng 0 thì hiện 0 hoặc dấu gạch, không hiện `NaN` hay `Infinity`.
- **Doanh thu ròng không phải lợi nhuận**: chưa trừ giá vốn, vận chuyển, nhân sự. Không đặt tên là "lợi nhuận".
- Phí của đơn **chưa quyết toán** có thể chưa có hoặc còn thay đổi, nên doanh thu ròng của những ngày gần đây thường cao hơn thực tế.
- Tính bằng số đầy đủ. Chỉ làm tròn khi hiển thị, không cộng các số đã làm tròn.
- Dòng tổng của phần trăm phải tính lại từ tổng, không lấy trung bình các dòng.

## 4. Giữ dữ liệu đúng

- **Lấy lỗi thì giữ số cũ.** Sàn không trả phí của một đơn thì giữ phí, GMV và giảm giá đã lưu.
- **Không cắt bớt âm thầm.** Kéo đơn, đọc bảng hay xuất Excel phải đi hết các trang. Nếu buộc phải dừng giữa chừng thì phải báo.
- **Không giấu lỗi.** Không viết `catch` rỗng ở chỗ ảnh hưởng tới số liệu. Lỗi phải được ghi lại hoặc hiện cho người dùng.
- **Chỉ gửi dòng đã đổi.** Trình duyệt không gửi lại toàn bộ dữ liệu, để không ghi đè số mới hơn của người khác.
- **Máy chủ là bản gốc.** Dữ liệu trong trình duyệt chỉ là bản nhớ tạm.
- **Mỗi con số có một nguồn chính:** đơn và phí lấy từ sàn; hoa hồng liên kết lấy theo từng đơn đã quyết toán, ngày nào chưa có thì mới dùng số nhập theo ngày; tồn kho ban đầu, chi phí KOC do người nhập.
- **Xóa là xóa thật trên máy chủ**, luôn hỏi lại trước khi xóa. Xóa sản phẩm không được làm mất đơn hàng cũ.
- Nạp cùng một file hai lần không được làm số liệu tăng gấp đôi.

## 5. Sản phẩm, combo và quà tặng

- Tồn kho và số đã bán tính theo **Sản phẩm chính**, đơn vị là **Hộp**. Combo 3 bán 1 bộ là trừ 3 hộp.
- Hệ số combo do người dùng sửa tay được ưu tiên hơn hệ số tự nhận diện. Kéo sản phẩm từ sàn không được ghi đè hệ số và liên kết Sản phẩm chính đã đặt.
- Chưa biết chắc sản phẩm thuộc mã nào thì để "Chưa gắn", không đoán.
- **Quà tặng trong file MISA:** sản phẩm có tên chứa "hàng tặng", "quà tặng", "tăm bông", "bàn chải" hoặc "Dr.Obok" được ghi là quà tặng, giá 0đ. **Đây là cách làm đã được chủ web xác nhận, không phải lỗi, đừng sửa.**

## 6. Ai được làm gì

| Việc | Quản trị viên | Chỉ xem |
|---|---|---|
| Xem báo cáo, biểu đồ | Có | Có |
| Xuất đơn gốc có tên, số điện thoại, địa chỉ khách | Có | **Không** |
| Sửa sản phẩm, tồn kho, chi phí, nạp Excel, kéo dữ liệu | Có | **Không** |
| Kết nối sàn, quản lý tài khoản | Có | **Không** |

- Quyền phải được chặn ở **máy chủ**. Ẩn nút trên giao diện chỉ để dễ nhìn, không phải để bảo vệ.
- Khóa tài khoản, đổi quyền hoặc đổi mật khẩu phải có tác dụng ngay với người đang đăng nhập.
- Mỗi người một tài khoản, không dùng chung. Người nghỉ việc thì khóa tài khoản trong ngày.

## 7. Bảo mật và thông tin khách hàng

- Mật khẩu, khóa API, token chỉ đặt ở biến môi trường trên Render. Lỡ đưa lên GitHub thì coi như đã lộ và **phải đổi ngay**, xóa khỏi file là chưa đủ.
- Mật khẩu dài ít nhất 8 ký tự và không dùng lại mật khẩu ở nơi khác.
- Bảng nào trong Supabase cũng phải bật Row Level Security. Chỉ máy chủ được đọc và ghi.
- Thông báo đơn hàng gửi tới web phải có chữ ký đúng của sàn, nếu không thì bỏ qua.
- Chữ lấy từ sàn, từ file Excel hoặc do người dùng nhập phải đi qua `Store.esc()` trước khi đưa vào trang.
- Không đưa file có thông tin khách hàng lên GitHub. Tải về máy thì xóa khi dùng xong.

## 8. Cách trình bày báo cáo

- Mọi con số phải đi kèm **khoảng thời gian** và **gian hàng** đang xem.
- So sánh thì so hai kỳ **dài bằng nhau**.
- Tiền ghi theo kiểu Việt Nam, ví dụ `1.250.000đ`. Số rút gọn dùng "tr" và "tỷ".
- Phân biệt "bằng 0" với "chưa có dữ liệu".
- Tổng của các dòng phải khớp dòng Tổng cộng. Số trong Excel phải khớp số trên màn hình.
- Tên chỉ số giống nhau ở mọi trang. Màu xanh là tốt, màu đỏ là cần chú ý.

## 9. Khi sửa web

1. Mỗi lần chỉ sửa một việc và nói rõ sẽ làm số nào thay đổi.
2. Sửa công thức thì tìm tất cả nơi dùng chỉ số đó: `store/metrics.js`, `pages/reports/computeReport.js`, trang Tổng quan và file xuất Excel.
3. Trước khi đưa lên, chọn **một ngày đã chốt** và so GMV, số đơn với Shopee Seller Centre và TikTok Seller Center.
4. Thử bằng cả tài khoản Quản trị viên và tài khoản Chỉ xem.
5. Thêm đường dẫn API mới thì khai báo quyền trong `src/middleware/accessControl.js`.
6. Thay đổi bảng Supabase thì viết thành file `.sql` trong thư mục `supabase/`, chạy lại nhiều lần vẫn an toàn và không xóa dữ liệu.
7. Không thử trên dữ liệu thật. Sao lưu Supabase trước khi làm việc không hoàn tác được.
8. Không đổi tên thư mục gốc của web khi chưa kiểm tra cài đặt trên Render.

## 10. Kiểm tra định kỳ

- **Mỗi ngày:** xem giờ đồng bộ gần nhất trong cửa sổ Kết Nối. Quá lâu chưa cập nhật thì đừng dùng số liệu của hôm nay để ra quyết định.
- **Mỗi tuần:** gắn các mã sàn còn "Chưa gắn" vào Sản phẩm chính.
- **Mỗi tháng:** so GMV và phí của tháng trước với báo cáo của sàn sau khi quyết toán xong; xem lại danh sách tài khoản.
