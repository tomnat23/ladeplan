// Rozpoznawanie nagłówków tabeli (PL/DE/EN) i podpowiedź mapowania kolumn na pola zlecenia.
import { fold, cleanText } from './normalize.js';

const UNIT_RE = /[\[(]\s*(mm|cm|m|kg|t)\s*[\])]|(?:^|[\s,/])(?:in\s+)?(mm|cm|kg)\s*$/i;

// „Wysokość [cm]” → { key: 'wysokosc', unit: 'cm' }
export function parseHeader(raw) {
  const text = cleanText(raw);
  const m = text.match(UNIT_RE);
  const unit = m ? (m[1] || m[2]).toLowerCase() : null;
  const bez = m ? text.replace(m[0], ' ') : text;
  const key = fold(bez)
    .replace(/[\[\](){}:;*#"'.]/g, ' ')
    .replace(/[-_/+]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return { key, unit };
}

const tokens = (s) => s.split(' ').filter(Boolean);

// Ocena dopasowania nagłówka do synonimu: pełna zgodność > synonim jako ciąg słów w nagłówku.
function score(key, synonym) {
  const syn = parseHeader(synonym).key;
  if (!syn) return 0;
  if (key === syn) return 1000 + syn.length;
  const k = tokens(key);
  const s = tokens(syn);
  for (let i = 0; i + s.length <= k.length; i++) {
    if (s.every((t, j) => k[i + j] === t)) return syn.length;
  }
  return 0;
}

export function matchHeader(raw, slowniki) {
  const { key, unit } = parseHeader(raw);
  if (!key) return null;
  let best = null;
  for (const pole of slowniki.pola) {
    for (const syn of slowniki.naglowki[pole] ?? []) {
      const sc = score(key, syn);
      if (sc > 0 && (!best || sc > best.score)) best = { pole, score: sc, unit };
    }
  }
  return best;
}

// Wiersz nagłówka: pierwszy z co najmniej 2 rozpoznanymi kolumnami (pomija tytuł i puste wiersze nad tabelą).
export function findHeaderRow(rows, slowniki, maxScan = 15) {
  for (let i = 0; i < Math.min(rows.length, maxScan); i++) {
    const hits = (rows[i] ?? []).filter((c) => matchHeader(c, slowniki)).length;
    if (hits >= 2) return i;
  }
  return 0;
}

// Mapowanie: dla każdej kolumny { pole | null, unit | null }. Jedno pole = jedna kolumna (wygrywa lepszy wynik).
export function suggestMapping(headerRow, slowniki) {
  const hits = (headerRow ?? []).map((c) => matchHeader(c, slowniki));
  const out = hits.map((h) => ({ pole: h?.pole ?? null, unit: h?.unit ?? null }));
  const bestFor = new Map();
  hits.forEach((h, i) => {
    if (!h) return;
    const prev = bestFor.get(h.pole);
    if (prev === undefined || h.score > hits[prev].score) bestFor.set(h.pole, i);
  });
  out.forEach((m, i) => {
    if (m.pole && bestFor.get(m.pole) !== i) m.pole = null;
  });
  return out;
}

// Pole → { col, unit } na podstawie mapowania kolumn.
export function fieldColumns(mapping) {
  const out = {};
  mapping.forEach((m, col) => {
    if (m.pole && !(m.pole in out)) out[m.pole] = { col, unit: m.unit };
  });
  return out;
}
