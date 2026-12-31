/**
 * Xuất báo cáo ra Excel.
 */
import { Store } from '../../store/index.js';
import { ORDER_COLUMNS, GROUP_OPTIONS, AGG_METRICS } from './options.js';
import { fmtDateVN } from './format.js';

export function exportExcel(report, c) {
  if (typeof XLSX === 'undefined') { Store.showToast('Thư viện XLSX chưa sẵn sàng.', 'error'); return; }
  const isOrder = report.mode === 'order';
  const cols = isOrder
    ? [{ id: 'label', label: 'Mã đơn hàng', fmt: 'text' }, ...ORDER_COLUMNS.filter(col => c.orderCols.includes(col.id))]
    : [{ id: 'label', label: GROUP_OPTIONS.find(g => g.id === c.groupBy)?.label || 'Nhóm', fmt: 'text' }, ...AGG_METRICS.filter(m => c.metrics.includes(m.id))];

  const selProd = (c.productFilter && c.productFilter !== 'all')
    ? (Store.state.data.masterProducts || []).find(m => String(m.id) === String(c.productFilter))
    : null;
  const prodTag = selProd ? `_${(selProd.code || selProd.name).replace(/[^a-zA-Z0-9_-]+/g, '')}` : '';
  const title = `Bao_cao_${c.groupBy}${prodTag}_${c.startDate}_${c.endDate}`;
  const aoa = [
    ['BÁO CÁO — FYTO ECOM'],
    [`Kỳ: ${fmtDateVN(c.startDate)} – ${fmtDateVN(c.endDate)}${selProd ? ` · Sản phẩm: ${selProd.code ? `[${selProd.code}] ` : ''}${selProd.name}` : ''}`],
    [],
    cols.map(col => col.label)
  ];
  for (const r of report.rows) {
    aoa.push(cols.map(col => {
      const v = r[col.id];
      return typeof v === 'number' ? (col.fmt === 'pct' || col.fmt === 'dec' ? Number(v.toFixed(2)) : Math.round(v)) : (v ?? '');
    }));
  }
  if (!isOrder && report.rows.length > 0) {
    aoa.push(cols.map((col, idx) => idx === 0 ? 'TỔNG CỘNG' : (typeof report.totals[col.id] === 'number' ? (col.fmt === 'pct' || col.fmt === 'dec' ? Number(report.totals[col.id].toFixed(2)) : Math.round(report.totals[col.id])) : '')));
  }
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = cols.map((col, i) => ({ wch: i === 0 ? 28 : (col.id === 'product_summary' ? 40 : 16) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'BaoCao');
  XLSX.writeFile(wb, `${title}.xlsx`);
  Store.showToast(`Đã xuất ${title}.xlsx (${report.rows.length} dòng)`);
}
