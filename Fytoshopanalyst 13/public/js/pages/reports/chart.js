/**
 * Vẽ biểu đồ của báo cáo.
 */
import { Store } from '../../store/index.js';
import { AGG_METRICS } from './options.js';
import { formatKpiVal } from './format.js';

export function renderChart(report, c) {
  const canvas = document.getElementById('custom-report-chart');
  if (!canvas || typeof Chart === 'undefined' || report.mode !== 'agg' || !report.rows.length) return;
  const defs = AGG_METRICS.filter(m => c.metrics.includes(m.id));
  if (!defs.length) return;

  const m1 = defs[0];
  const m2 = defs.find((m, idx) => idx > 0 && m.fmt === m1.fmt) || defs[1] || null;
  const useDualAxis = Boolean(m2 && m2.fmt !== m1.fmt);

  let chartRows = [...report.rows];
  if (['day', 'week', 'month'].includes(c.groupBy)) {
    chartRows.sort((a, b) => String(a.key).localeCompare(String(b.key)));
  } else {
    chartRows.sort((a, b) => (Number(b[m1.id]) || 0) - (Number(a[m1.id]) || 0));
    chartRows = chartRows.slice(0, 12);
  }

  const shortChartLabel = (raw) => {
    let out = String(raw || '').trim();
    if (c.groupBy === 'master_product') {
      out = out.replace(/^\[[^\]]+\]\s*/, '');
      out = out.replace(/^(?:thực\s*phẩm\s*bảo\s*v[ệếe]\s*sức\s*kh[ỏo]e|tpbvsk|thực\s*phẩm\s*chức\s*năng|tpcn)\s+/i, '');
      out = out.replace(/\s+(\d+)\s*(ml|g|mg|viên|lọ|hộp)\b/gi, ' $1$2');
      out = out.replace(/\s+/g, ' ').trim();
    }
    return out.length > 22 ? `${out.slice(0, 22)}…` : out;
  };
  const labels = chartRows.map(r => shortChartLabel(r.label));
  const datasets = [{
    label: m1.label,
    data: chartRows.map(r => Number(r[m1.id]) || 0),
    backgroundColor: c.chartType === 'line' ? `${m1.color}22` : `${m1.color}cc`,
    borderColor: m1.color, borderWidth: 2, borderRadius: c.chartType === 'bar' ? 6 : 0,
    tension: 0.3, fill: c.chartType === 'line', yAxisID: 'y'
  }];
  if (m2) {
    datasets.push({
      label: m2.label,
      data: chartRows.map(r => Number(r[m2.id]) || 0),
      type: useDualAxis ? 'line' : c.chartType,
      backgroundColor: useDualAxis ? `${m2.color}22` : `${m2.color}cc`,
      borderColor: m2.color, borderWidth: 2, borderRadius: !useDualAxis && c.chartType === 'bar' ? 6 : 0,
      tension: 0.3, yAxisID: useDualAxis ? 'y1' : 'y'
    });
  }

  const fmtTick = (fmt) => (val) => fmt === 'vnd' ? Store.fmtVND(val) : fmt === 'pct' ? `${val}%` : fmt === 'dec' ? `${val}x` : Number(val).toLocaleString('vi-VN');
  Store.state.charts.customReport = new Chart(canvas, {
    type: c.chartType,
    data: { labels, datasets },
    options: {
      responsive: true, maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { position: 'top', labels: { usePointStyle: true, boxWidth: 8, font: { size: 11 } } },
        tooltip: {
          callbacks: {
            title: (items) => chartRows[items[0]?.dataIndex]?.label || '',
            label: (ctx) => `${ctx.dataset.label}: ${formatKpiVal(ctx.parsed.y, (ctx.datasetIndex === 0 ? m1 : m2).fmt)}`
          }
        }
      },
      scales: {
        x: { grid: { display: false }, ticks: { font: { size: 11 }, maxRotation: c.groupBy === 'master_product' ? 0 : 30, minRotation: 0 } },
        y: { position: 'left', beginAtZero: true, grid: { color: '#f1f5f9' }, ticks: { font: { size: 11 }, callback: fmtTick(m1.fmt) } },
        ...(useDualAxis ? { y1: { position: 'right', beginAtZero: true, grid: { drawOnChartArea: false }, ticks: { font: { size: 11 }, callback: fmtTick(m2.fmt) } } } : {})
      }
    }
  });
}
