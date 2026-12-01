// Parsowanie „brudnych” wartości z formularza i z plików Excel/CSV. Czysta logika, bez DOM.
// Każda funkcja zwraca { value } albo { error: kod, params }. Kody błędów mają klucze import.msg.<kod>.

export const PARSE_ERRORS = ['not_a_number', 'wrong_unit', 'unit_ambiguous', 'out_of_range', 'not_integer', 'flag_invalid'];

const SPACES = /[\s   ]+/g;

export function cleanText(raw) {
  if (raw === null || raw === undefined) return '';
  return String(raw).replace(SPACES, ' ').trim();
}

// Porównywanie tekstów: małe litery, bez znaków diakrytycznych (ł → l, ß → ss).
export function fold(raw) {
  return cleanText(raw)
    .toLowerCase()
    .replace(/ł/g, 'l')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

function isEmptyToken(s, slowniki) {
  if (s === '') return true;
  const puste = slowniki?.puste ?? [];
  return puste.some((p) => fold(p) === fold(s));
}

// Liczba z tekstu. Separator dziesiętny: przecinek albo kropka. Pojedynczy separator przed dokładnie
// trzema cyframi jest niejednoznaczny („1.470” = 1,47 albo 1470) – wtedy w `alt` jest odczyt jako tysiące
// i o wyborze decyduje zakres w parseLength/parseMass.
export function parseNumber(raw, slowniki) {
  if (raw === null || raw === undefined) return { value: null };
  if (typeof raw === 'number') return Number.isFinite(raw) ? { value: raw, unit: null } : { error: 'not_a_number' };
  const s = cleanText(raw);
  if (isEmptyToken(s, slowniki)) return { value: null };
  const m = s.match(/^([+-]?)\s*(\d[\d\s'’.,]*)\s*([a-zA-Zł.]*)$/);
  if (!m) return { error: 'not_a_number', params: { value: s } };
  const sign = m[1] === '-' ? -1 : 1;
  const body = m[2].replace(/[\s'’]/g, '').replace(/[.,]$/, '');
  const unit = m[3].replace(/\.$/, '').toLowerCase() || null;
  const dots = (body.match(/\./g) || []).length;
  const commas = (body.match(/,/g) || []).length;
  let value;
  let alt;
  if (dots && commas) {
    // Ostatni separator jest dziesiętny, pozostałe to separatory tysięcy.
    const dec = body.lastIndexOf('.') > body.lastIndexOf(',') ? '.' : ',';
    const thou = dec === '.' ? ',' : '.';
    value = Number(body.split(thou).join('').replace(dec, '.'));
  } else if (dots + commas > 1) {
    const sep = dots ? '.' : ',';
    const parts = body.split(sep);
    if (parts.slice(1).some((p) => p.length !== 3)) return { error: 'not_a_number', params: { value: s } };
    value = Number(parts.join(''));
  } else if (dots + commas === 1) {
    const [int, frac] = body.split(/[.,]/);
    value = Number(`${int}.${frac}`);
    if (frac.length === 3) alt = Number(`${int}${frac}`);
  } else {
    value = Number(body);
  }
  if (!Number.isFinite(value)) return { error: 'not_a_number', params: { value: s } };
  return alt === undefined ? { value: sign * value, unit } : { value: sign * value, unit, alt: sign * alt };
}

const LENGTH_UNITS = { mm: 1, cm: 10, m: 1000, mtr: 1000 };
const MASS_UNITS = { kg: 1, t: 1000, to: 1000 };

// Jednostka zgadywana po wielkości liczby (gdy brak jej w komórce i w nagłówku).
function guessLength(v) {
  if (v > 0 && v < 10) return 'm';
  if (v >= 100 && v < 1000) return 'cm';
  if (v >= 1000) return 'mm';
  return null;
}

function guessMass(v) {
  if (v > 0 && v < 10) return 't';
  if (v >= 100) return 'kg';
  return null;
}

const inRange = (v, r) => !r || (v >= r.min && v <= r.max);

// Wspólny algorytm: kolejno próbujemy odczytu (wartość, wartość jako tysiące) z jednostką z komórki,
// z nagłówka, a w ostateczności zgadniętą. Wygrywa pierwszy odczyt mieszczący się w zakresie.
function parseMeasure(raw, { unit: headerUnit, range, slowniki } = {}, units, guess) {
  const n = parseNumber(raw, slowniki);
  if (n.error || n.value === null) return n;
  if (n.unit && !(n.unit in units)) return { error: 'wrong_unit', params: { value: cleanText(raw), unit: n.unit } };
  const header = headerUnit && headerUnit in units ? headerUnit : null;
  const values = n.alt === undefined ? [n.value] : [n.value, n.alt];
  const tries = [];
  for (const v of values) {
    if (n.unit) tries.push([v, n.unit]);
    else {
      if (header) tries.push([v, header]);
      const g = guess(Math.abs(v));
      if (g && g !== header) tries.push([v, g, true]);
    }
  }
  if (tries.length === 0) return { error: 'unit_ambiguous', params: { value: cleanText(raw) } };
  let first;
  for (const [v, u, guessed] of tries) {
    const out = Math.round(v * units[u]);
    first ??= out;
    // Zgadnięta jednostka sprzeczna z nagłówkiem: przyjmujemy ją tylko, gdy nagłówek daje bzdurę.
    if (inRange(out, range)) return guessed && header ? { value: out, corrected: true } : { value: out };
  }
  return { error: 'out_of_range', params: { value: first, min: range.min, max: range.max } };
}

export function parseLength(raw, opts) {
  return parseMeasure(raw, opts, LENGTH_UNITS, guessLength);
}

export function parseMass(raw, opts) {
  return parseMeasure(raw, opts, MASS_UNITS, guessMass);
}

// Flaga tak/nie. Puste pole = nie.
export function parseFlag(raw, slowniki) {
  if (raw === null || raw === undefined || raw === '') return { value: false };
  if (typeof raw === 'boolean') return { value: raw };
  if (typeof raw === 'number') {
    if (raw === 1) return { value: true };
    if (raw === 0) return { value: false };
    return { error: 'flag_invalid', params: { value: String(raw) } };
  }
  const s = fold(raw);
  if (s === '') return { value: false };
  if ((slowniki?.flagi_tak ?? []).some((w) => fold(w) === s)) return { value: true };
  if ((slowniki?.flagi_nie ?? []).some((w) => fold(w) === s)) return { value: false };
  return { error: 'flag_invalid', params: { value: cleanText(raw) } };
}

// Liczba całkowita z dopiskami: „2 szt.”, „x3”, „3x”, „3 Stk.”, „Postój 2”, „Stop 3”, „#2”, „2.”.
export function parseInteger(raw, { range, slowniki, fallback = null } = {}) {
  let v;
  if (raw === null || raw === undefined) return { value: fallback };
  if (typeof raw === 'number') v = raw;
  else {
    const s = cleanText(raw);
    if (isEmptyToken(s, slowniki)) return { value: fallback };
    const m =
      s.match(/^[x×]?\s*(\d+(?:[.,]\d+)?)\s*(?:x|×|szt|sztuk|stk|stück|st|pcs|pc|pieces|units)?\.?$/i) ||
      s.match(/^[\p{L}#\s.:]{0,20}?\s*(\d+(?:[.,]\d+)?)\.?$/u);
    if (!m) return { error: 'not_a_number', params: { value: s } };
    v = Number(m[1].replace(',', '.'));
  }
  if (!Number.isInteger(v)) return { error: 'not_integer', params: { value: String(raw) } };
  if (range && !inRange(v, range)) return { error: 'out_of_range', params: { value: v, min: range.min, max: range.max } };
  return { value: v };
}
