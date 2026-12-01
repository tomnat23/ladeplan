// Odczyt plików zlecenia. CSV: własny parser (kodowanie UTF-8 albo windows-1250, separator ; , tab).
// XLSX/XLS: SheetJS – biblioteka przekazywana jako parametr (w przeglądarce js/vendor/xlsx.mjs, w testach pakiet xlsx).

// Dekodowanie: UTF-8 (z BOM lub bez), a gdy bajty nie są poprawnym UTF-8 – windows-1250 (Excel PL/DE na Windows;
// zawiera polskie znaki i niemieckie umlauty).
export function decodeText(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(u8).replace(/^﻿/, ''), encoding: 'utf-8' };
  } catch {
    return { text: new TextDecoder('windows-1250').decode(u8), encoding: 'windows-1250' };
  }
}

// Separator: ten z ; , tab, który daje najwięcej i najbardziej równych kolumn w pierwszych wierszach.
export function detectDelimiter(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 10);
  let best = ';';
  let bestScore = -1;
  for (const d of [';', '\t', ',']) {
    const counts = lines.map((l) => parseCsvLine(l, d).length);
    const max = Math.max(...counts, 0);
    if (max < 2) continue;
    const same = counts.filter((c) => c === max).length;
    const score = same * 100 + max;
    if (score > bestScore) [best, bestScore] = [d, score];
  }
  return best;
}

function parseCsvLine(line, d) {
  return parseCsv(line, d)[0] ?? [];
}

// Parser CSV z obsługą cudzysłowów ("a;b", "" jako znak cudzysłowu, nowa linia w polu).
export function parseCsv(text, d = ';') {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') field += '"', i++;
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"' && field === '') quoted = true;
    else if (ch === d) row.push(field), (field = '');
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  if (field !== '' || row.length) row.push(field), rows.push(row);
  return rows.map((r) => r.map((c) => (c === '' ? null : c)));
}

export const isCsvName = (name) => /\.(csv|txt)$/i.test(name ?? '');

// Wynik: { sheets: [{ name, rows: [[...]] }], encoding? }
export function readWorkbook(buffer, name, XLSX) {
  if (isCsvName(name)) {
    const { text, encoding } = decodeText(buffer);
    const rows = parseCsv(text, detectDelimiter(text));
    return { sheets: [{ name: 'CSV', rows }], encoding };
  }
  if (!XLSX) throw new Error('xlsx: brak biblioteki SheetJS');
  const wb = XLSX.read(buffer, { type: 'array', cellDates: false });
  const sheets = wb.SheetNames.map((sheetName) => ({
    name: sheetName,
    rows: XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, raw: true, defval: null, blankrows: true }),
  }));
  return { sheets };
}
