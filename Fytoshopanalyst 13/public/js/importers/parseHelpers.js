/**
 * Hàm đọc số, ngày giờ và tên cột trong file Excel/CSV.
 */

export function toNum(v) {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  const n = Number(String(v || '').replace(/[^0-9.-]/g, ''));
  return isFinite(n) ? n : 0;
}

export function parseVnNum(v) {
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  const s = String(v || '').trim().replace(/%/g, '').replace(/\./g, '').replace(/,/g, '.');
  const n = Number(s);
  return isFinite(n) ? n : 0;
}

function dmyToYmd(v) {
  const m = String(v || '').trim().match(/^(\d{2})-(\d{2})-(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

export function getColExactFirst(row, names) {
  for (const c of names) {
    if (row[c] !== undefined) return row[c];
  }
  const keys = Object.keys(row);
  for (const c of names) {
    const target = c.normalize('NFC').toLowerCase().trim();
    const found = keys.find(k => k.normalize('NFC').toLowerCase().trim() === target);
    if (found !== undefined) return row[found];
  }
  return '';
}

export function parseAnyDateTime(raw) {
  const s = String(raw || '').trim();
  // YYYY-MM-DD ...
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{2}:\d{2}))?/);
  if (m) return { date: `${m[1]}-${m[2]}-${m[3]}`, time: `${m[1]}-${m[2]}-${m[3]} ${m[4] || '00:00'}` };
  // DD/MM/YYYY HH:mm:ss (TikTok Shop format)
  m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}:\d{2}))?/);
  if (m) return { date: `${m[3]}-${m[2]}-${m[1]}`, time: `${m[3]}-${m[2]}-${m[1]} ${m[4] || '00:00'}` };
  return null;
}

export function parseCsvRows(text) {
  const clean = String(text || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [], cell = '', inQuotes = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else cell += ch;
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === ',') { row.push(cell); cell = ''; }
      else if (ch === '\r') { /* ignore */ }
      else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) { row.push(cell); rows.push(row); }
  return rows;
}
