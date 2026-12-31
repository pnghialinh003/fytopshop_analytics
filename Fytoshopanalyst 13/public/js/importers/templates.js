/**
 * Tải file Excel mẫu.
 */
import { Store } from '../store/index.js';

export function downloadTemplate(kind) {
  if (typeof XLSX === 'undefined') return Store.showToast('Thư viện Excel chưa sẵn sàng.', 'error');
  const wb = XLSX.utils.book_new();
  if (kind === 'orders') {
    const h = ['Mã đơn hàng','Ngày đặt hàng','Trạng Thái Đơn Hàng','Lý do hủy','Ngày giao hàng dự kiến','Ngày gửi hàng','Trạng thái Trả hàng/Hoàn tiền','SKU sản phẩm','Tên sản phẩm','SKU phân loại hàng','Số lượng','Tổng số tiền Người mua thanh toán','Tổng giá trị đơn hàng (VND)','Mã giảm giá của Shop','Giảm giá từ Combo của Shop','Tổng số tiền được người bán trợ giá','Phí vận chuyển trả hàng (đơn Trả hàng/hoàn tiền)','Phương thức thanh toán','Phí cố định','Phí Dịch Vụ','Phí xử lý giao dịch','Người Mua','Tên Người nhận','Số điện thoại'];
    const r = ['2611015S8A1CU9','2026-11-01 09:22','Hoàn thành','','2026-11-02 23:59','2026-11-02 16:00','','SP-01','COMBO 2 Lọ Siro Kẽm Hữu Cơ Fytozinc','SP-01-A',1,686400,418897,0,0,93600,0,'Thẻ Tín dụng',123552,40752,41184,'61gos8p15x','P******h','******55'];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([h, r]), 'orders');
    XLSX.writeFile(wb, 'Order.all.mau_chuan_shopee.xlsx');
  } else if (kind === 'products') {
    const rows = [
      ['DANH SÁCH SẢN PHẨM CÒN HÀNG & TỒN KHO SHOPEE', '', '', '', '', '', '', '', '', '', ''],
      ['Nhập ID Sản phẩm và Model ID dạng Text; hệ thống tự đọc tồn kho từ cột "Tồn kho (Số lượng)".', '', '', '', '', '', '', '', '', '', ''],
      ['', '', '', '', '', '', '', '', '', '', ''],
      ['', '', '', '', '', '', '', '', '', '', ''],
      ['', '', '', '', '', '', '', '', '', '', ''],
      ['', '', '', '', '', '', '', '', '', '', ''],
      ['STT', 'ID Sản phẩm', 'Model ID', 'Tên Sản phẩm (Đầy đủ)', 'Phân loại hàng', 'Giá bán (₫)', 'Tồn kho\n(Hiển thị Shopee)', 'Tồn kho\n(Số lượng)', 'Trạng thái', 'Doanh số', 'Ghi chú'],
      [1, '45809231315', '400615697965', 'Siro Ho Long Đờm BRONCHOKID FYTO Giảm Ho Khan Đau Rát Khàn Tiếng 100ml', '1 Hộp', 297000, '943', 943, '', 400, ''],
      [2, '44423280584', '277973914144', 'Siro Ho Cho Bé Bronchokid Fyto Giúp Giảm Ho Long Đờm Giảm Đau Rát Họng Thành Phần Thảo Dược Châu Âu Lọ 100ml', '1 chai siro', 297000, '9.9k', 9900, '', 34, 'Số lượng làm tròn trên Shopee (9.9k)'],
      [3, '44423280584', '277973914145', 'Siro Ho Cho Bé Bronchokid Fyto Giúp Giảm Ho Long Đờm Giảm Đau Rát Họng Thành Phần Thảo Dược Châu Âu Lọ 100ml', 'Hàng Tặng Tăm Bông', 63000, '777', 777, '', 157, 'Phân loại hàng tặng']
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Sản phẩm còn hàng');
    XLSX.writeFile(wb, 'Danh_sach_san_pham_ton_kho_mau.xlsx');
  } else {
    const rows = [
      ['Ngày','Tổng doanh số (VND)','Doanh số không bao gồm trợ giá bởi Shopee','Tổng số đơn hàng','Doanh số trên mỗi đơn hàng','Lượt nhấp vào sản phẩm','Số lượt truy cập','Tỷ lệ chuyển đổi đơn hàng','Đơn đã hủy','Doanh số đơn hủy','Đơn đã hoàn trả / hoàn tiền','Doanh số các đơn Trả hàng/Hoàn tiền','số người mua','số người mua mới','số người mua hiện tại','số người mua tiềm năng','Tỉ lệ quay lại của người mua'],
      ['01-11-2026','1.564.200','1.004.136','3','521.400,00','81','52','3,70%','1','297.000','0','0','3','0','3','4','0,00%']
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Đơn hàng đã đặt');
    XLSX.writeFile(wb, 'shopee-shop-stats-mau-chuan.xlsx');
  }
  Store.showToast('Đã tải file mẫu Excel chuẩn Shopee!');
}
