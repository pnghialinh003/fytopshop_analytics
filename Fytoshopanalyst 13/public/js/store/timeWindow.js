/**
 * Đổi lựa chọn thời gian (hôm nay, 7 ngày, tháng...) thành ngày bắt đầu và ngày kết thúc.
 */
import { state } from './state.js';

function getWeekBounds(dateStr) {
  const d = new Date(`${dateStr}T00:00:00`);
  const day = d.getDay();
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(d);
  mon.setDate(d.getDate() + diffToMon);
  const sun = new Date(mon);
  sun.setDate(mon.getDate() + 6);
  const fmt = (dt) => dt.toISOString().slice(0, 10);
  return { start: fmt(mon), end: fmt(sun) };
}

export function getActiveTimeWindow() {
  const { timeMode, rangeStart, rangeEnd, selectedDate, selectedMonth, selectedYear } = state.filters;
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const toYmd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const shift = (baseDate, delta) => { const d = new Date(baseDate); d.setDate(d.getDate() + delta); return toYmd(d); };
  const f = (ds) => ds.split('-').reverse().join('/');

  if (timeMode === 'today') {
    const td = toYmd(now);
    return { start: td, end: td, label: `Hôm nay · ${f(td)}` };
  }
  if (timeMode === 'yesterday') {
    const yd = shift(now, -1);
    return { start: yd, end: yd, label: `Hôm qua · ${f(yd)}` };
  }
  if (timeMode === 'last7') {
    const end = shift(now, -1);
    const start = shift(now, -7);
    return { start, end, label: `7 ngày qua · ${f(start)} – ${f(end)}` };
  }
  if (timeMode === 'last30') {
    const end = shift(now, -1);
    const start = shift(now, -30);
    return { start, end, label: `30 ngày qua · ${f(start)} – ${f(end)}` };
  }
  if (timeMode === 'range') {
    const s = rangeStart <= rangeEnd ? rangeStart : rangeEnd;
    const e = rangeStart <= rangeEnd ? rangeEnd : rangeStart;
    return { start: s, end: e, label: `${f(s)} – ${f(e)}` };
  }
  if (timeMode === 'day') {
    return { start: selectedDate, end: selectedDate, label: `Ngày ${f(selectedDate)}` };
  }
  if (timeMode === 'week') {
    const cur = getWeekBounds(selectedDate);
    const fs = (ds) => ds.slice(5).split('-').reverse().join('/');
    return { start: cur.start, end: cur.end, label: `Tuần ${fs(cur.start)} – ${fs(cur.end)}/${cur.end.slice(0, 4)}` };
  }
  if (timeMode === 'year') {
    return { start: `${selectedYear}-01-01`, end: `${selectedYear}-12-31`, label: `Năm ${selectedYear}` };
  }
  // Default: month
  const y = Number(selectedYear), m = Number(selectedMonth);
  const lastDay = new Date(y, m, 0).getDate();
  return {
    start: `${selectedYear}-${selectedMonth}-01`,
    end: `${selectedYear}-${selectedMonth}-${String(lastDay).padStart(2, '0')}`,
    label: `Tháng ${m}/${y}`
  };
}
