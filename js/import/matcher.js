// Rozpoznawanie modelu auta z tekstu („VW Tigaun”, „Golf VIII”, „skoda octavia 4”) i wyszukiwarka z podpowiedziami.
import { fold } from './normalize.js';

const ROMAN = { ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9' };

// Tekst → tokeny: małe litery, bez diakrytyków, separatory jako spacje, cyfry rzymskie jako arabskie.
export function nameTokens(raw) {
  return fold(raw)
    .replace(/[!?]/g, '')
    .replace(/[-_/.,()+]/g, ' ')
    .replace(/([a-z])(\d)/g, (m, a, b) => `${a} ${b}`) // „id4” = „id 4”, „rav4” = „rav 4”
    .split(' ')
    .filter(Boolean)
    .map((t) => ROMAN[t] ?? t);
}

// Odległość Damerau-Levenshteina (wariant OSA): przestawienie dwóch liter („Tigaun”) kosztuje 1.
export function editDistance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

// Ile literówek dopuszczamy dla nazwy o danej długości (krótkie nazwy – tylko dokładnie).
const allowed = (len) => (len >= 7 ? 2 : len >= 4 ? 1 : 0);

// Indeks bazy: dla każdego auta tokeny marki, warianty nazwy modelu (z aliasami) i tokeny generacji.
export function buildIndex(cars, slowniki) {
  const brands = new Map(); // alias (tokeny złączone spacją) → marka (fold)
  for (const c of cars) brands.set(nameTokens(c.marka).join(' '), fold(c.marka));
  for (const [marka, aliasy] of Object.entries(slowniki?.marki_aliasy ?? {})) {
    for (const a of aliasy) brands.set(nameTokens(a).join(' '), fold(marka));
  }
  const pomijane = new Set((slowniki?.slowa_pomijane ?? []).map((w) => fold(w)));
  const entries = cars.map((car) => {
    const modelNames = [car.model, ...(slowniki?.modele_aliasy?.[car.id] ?? [])].map((n) => nameTokens(n));
    return {
      car,
      brand: fold(car.marka),
      brandTokens: nameTokens(car.marka),
      modelNames,
      genTokens: new Set(nameTokens(car.generacja)),
      label: nameTokens(`${car.marka} ${car.model} ${car.generacja}`).join(' '),
    };
  });
  return { brands, entries, pomijane };
}

// Marka na początku tekstu (najdłuższy alias). Zwraca { brand, rest }.
function splitBrand(tokens, index) {
  for (let n = Math.min(3, tokens.length); n >= 1; n--) {
    const key = tokens.slice(0, n).join(' ');
    if (index.brands.has(key)) return { brand: index.brands.get(key), rest: tokens.slice(n) };
  }
  return { brand: null, rest: tokens };
}

// Token wyglądający na oznaczenie generacji: „8”, „3”, „b9”, „g60”, „x254”.
const isGenToken = (t) => /^\d{1,2}$/.test(t) || /^[a-z]{1,2}\d{1,3}$/.test(t);

// Najlepsze dopasowanie nazwy modelu do początku `rest`. Zwraca { dist, used } albo null.
function modelDistance(rest, modelTokens) {
  const target = modelTokens.join('');
  let best = null;
  for (let k = 1; k <= Math.min(rest.length, modelTokens.length + 1); k++) {
    const cand = rest.slice(0, k).join('');
    const dist = editDistance(cand, target);
    if (!best || dist < best.dist || (dist === best.dist && k > best.used)) best = { dist, used: k };
  }
  return best;
}

function scoreEntry(entry, brand, rest, index) {
  if (brand && brand !== entry.brand) return null;
  let best = null;
  for (const model of entry.modelNames) {
    const m = modelDistance(rest, model);
    if (!m) continue;
    const target = model.join('');
    if (m.dist > allowed(target.length)) continue;
    const extra = rest.slice(m.used).filter((t) => !index.pomijane.has(t) && !/^(19|20)\d\d$/.test(t));
    const genHits = extra.filter((t) => entry.genTokens.has(t)).length;
    const genMismatch = extra.some((t) => isGenToken(t) && !entry.genTokens.has(t));
    const s = { dist: m.dist, genMismatch, genHits };
    if (!best || s.dist < best.dist || (s.dist === best.dist && s.genHits > best.genHits)) best = s;
  }
  return best;
}

// Wynik: { car, pewnosc: 'dokladne' | 'przyblizone' | 'niejednoznaczne' | 'brak', generacja_inna, alternatywy: [car] }
export function matchModel(text, index) {
  const tokens = nameTokens(text);
  if (tokens.length === 0) return { car: null, pewnosc: 'brak', alternatywy: [] };
  const { brand, rest } = splitBrand(tokens, index);
  const scoreAll = (b, r, penalty = 0) => {
    const out = [];
    if (r.length === 0) return out;
    for (const e of index.entries) {
      const s = scoreEntry(e, b, r, index);
      if (s) out.push({ e, ...s, dist: s.dist + penalty });
    }
    return out;
  };
  let scored = scoreAll(brand, rest);
  // Nieznana albo przekręcona marka („Volksagen Tiguan”): próbujemy bez pierwszego słowa – wynik tylko przybliżony.
  if (scored.length === 0 && !brand && tokens.length > 1) scored = scoreAll(null, tokens.slice(1), 1);
  scored.sort((a, b) => a.dist - b.dist || Number(a.genMismatch) - Number(b.genMismatch) || b.genHits - a.genHits);
  const alternatywy = scored.slice(0, 5).map((s) => s.e.car);
  if (scored.length === 0) {
    // Podpowiedzi dla pola wyboru: auta tej marki albo najbliższe wyniki wyszukiwarki.
    const fallback = brand ? index.entries.filter((e) => e.brand === brand).map((e) => e.car) : searchCars(text, index, 5);
    return { car: null, pewnosc: 'brak', alternatywy: fallback.slice(0, 8) };
  }
  const [a, b] = scored;
  if (b && b.dist === a.dist && b.genMismatch === a.genMismatch && b.genHits === a.genHits) {
    return { car: null, pewnosc: 'niejednoznaczne', alternatywy };
  }
  const pewnosc = a.dist === 0 && !a.genMismatch ? 'dokladne' : 'przyblizone';
  return { car: a.e.car, pewnosc, generacja_inna: a.genMismatch, alternatywy };
}

// Wyszukiwarka z podpowiedziami (formularz): prefiks > fragment > literówka w prefiksie.
export function searchCars(text, index, limit = 8) {
  const q = nameTokens(text).join(' ');
  if (!q) return [];
  const qCompact = q.replace(/ /g, '');
  const results = [];
  for (const e of index.entries) {
    const names = [
      e.label,
      ...e.modelNames.map((m) => [...m, ...e.genTokens].join(' ')),
      ...e.modelNames.map((m) => [...e.brandTokens, ...m].join(' ')),
    ];
    let best = Infinity;
    for (const n of names) {
      const compact = n.replace(/ /g, '');
      if (n.startsWith(q) || compact.startsWith(qCompact)) best = Math.min(best, 0);
      else if (n.includes(q)) best = Math.min(best, 1);
      else {
        const d = editDistance(qCompact, compact.slice(0, qCompact.length));
        if (d <= allowed(qCompact.length)) best = Math.min(best, 2 + d);
      }
    }
    // Sama marka („vw”, „mercedes”) → wszystkie auta tej marki.
    if (best === Infinity && index.brands.get(q) === e.brand) best = 1;
    if (best < Infinity) results.push({ car: e.car, score: best, label: e.label });
  }
  results.sort((a, b) => a.score - b.score || a.label.localeCompare(b.label));
  return results.slice(0, limit).map((r) => r.car);
}
