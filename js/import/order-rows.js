// Ocena wierszy zlecenia (z pliku albo z formularza): parsowanie, rozpoznanie modelu, uzupełnienie z bazy,
// błędy i ostrzeżenia z kodami import.msg.<kod>. Czysta logika, bez DOM.
import { cleanText, fold, parseLength, parseMass, parseFlag, parseInteger } from './normalize.js';
import { matchModel } from './matcher.js';
import { fieldColumns } from './headers.js';

export const WYMIARY = [
  ['dlugosc', 'dlugosc_mm', 'dlugosc_mm'],
  ['szerokosc', 'szerokosc_mm', 'szerokosc_mm'],
  ['wysokosc', 'wysokosc_mm', 'wysokosc_mm'],
  ['masa', 'masa_kg', 'masa_max_kg'], // masa z bazy: wartość maksymalna (wariant ostrożny)
];
export const FLAGI = ['relingi', 'box', 'niejezdne'];

export const MSG_CODES = [
  // błędy
  'not_a_number', 'wrong_unit', 'unit_ambiguous', 'out_of_range', 'not_integer', 'flag_invalid',
  'model_required', 'model_unknown', 'model_ambiguous', 'missing_value', 'stop_required', 'select_model',
  // ostrzeżenia
  'model_fuzzy', 'generation_check', 'differs_from_db', 'unit_corrected', 'duplicate_row', 'duplicate_kept',
  // informacje
  'estimated_data', 'manual_data', 'box_added', 'wide_car',
];

const ROZNICA_PROC = 3; // od ilu % różnicy wymiar z pliku różni się od bazy (ostrzeżenie)

// Tabela z pliku (tablica wierszy) → surowe wiersze { nr, raw: { pole: wartość } }. nr = numer wiersza w arkuszu.
export function tableToRawRows(rows, headerIndex, mapping) {
  const cols = fieldColumns(mapping);
  const out = [];
  for (let i = headerIndex + 1; i < rows.length; i++) {
    const row = rows[i] ?? [];
    const raw = {};
    for (const [pole, { col }] of Object.entries(cols)) raw[pole] = row[col] ?? null;
    const empty = Object.values(raw).every((v) => v === null || cleanText(v) === '');
    if (!empty) out.push({ nr: i + 1, raw });
  }
  return out;
}

export function unitsFromMapping(mapping) {
  const out = {};
  for (const [pole, { unit }] of Object.entries(fieldColumns(mapping))) if (unit) out[pole] = unit;
  return out;
}

const fieldRef = (pole) => `@field.car.${pole}`;

// raw: { marka, model, postoj, trasa, ilosc, dlugosc, szerokosc, wysokosc, masa, relingi, box, niejezdne, uwagi }
// opts.units: jednostki z nagłówków; opts.wybor: undefined (rozpoznaj) | { carId } | 'reczne'
// ctx: { index, cars, slowniki, zakresy, rules }
export function evaluateRow(raw, opts, ctx) {
  const { units = {}, wybor } = opts ?? {};
  const { slowniki, zakresy, rules } = ctx;
  const msgs = [];
  const add = (typ, kod, params = {}) => msgs.push({ typ, kod, params });
  const parsed = {};

  for (const [pole, , ] of WYMIARY) {
    const range = zakresy.auta[pole === 'masa' ? 'masa_kg' : `${pole}_mm`];
    const fn = pole === 'masa' ? parseMass : parseLength;
    const r = fn(raw[pole], { unit: units[pole], range, slowniki });
    if (r.error) add('blad', r.error, { ...r.params, pole: fieldRef(pole) });
    else {
      parsed[pole] = r.value;
      if (r.corrected) add('ostrzezenie', 'unit_corrected', { pole: fieldRef(pole), unit: units[pole], value: r.value });
    }
  }

  const postoj = parseInteger(raw.postoj, { range: zakresy.zlecenie.postoj, slowniki });
  if (postoj.error) add('blad', postoj.error, { ...postoj.params, pole: fieldRef('postoj') });
  else if (postoj.value === null) add('blad', 'stop_required', { pole: fieldRef('postoj') });
  const trasa = parseInteger(raw.trasa, { range: zakresy.zlecenie.trasa, slowniki, fallback: 1 });
  if (trasa.error) add('blad', trasa.error, { ...trasa.params, pole: fieldRef('trasa') });
  const ilosc = parseInteger(raw.ilosc, { range: zakresy.zlecenie.ilosc, slowniki, fallback: 1 });
  if (ilosc.error) add('blad', ilosc.error, { ...ilosc.params, pole: fieldRef('ilosc') });

  const flagi = {};
  for (const f of FLAGI) {
    const r = parseFlag(raw[f], slowniki);
    if (r.error) add('blad', r.error, { ...r.params, pole: fieldRef(f) });
    flagi[f] = r.value ?? false;
  }

  // Model: wybór użytkownika albo rozpoznanie z tekstu.
  const marka = cleanText(raw.marka);
  const modelText = cleanText(raw.model);
  const tekst = cleanText(`${marka} ${modelText}`);
  let car = null;
  let match = null;
  if (wybor && wybor !== 'reczne' && wybor.carId) {
    car = ctx.cars.find((c) => c.id === wybor.carId) ?? null;
  } else if (wybor !== 'reczne' && tekst) {
    match = matchModel(tekst, ctx.index);
    car = match.car;
    if (match.pewnosc === 'przyblizone') {
      add('ostrzezenie', 'model_fuzzy', { wpisano: tekst, rozpoznano: carLabel(car) });
    }
    if (car && match.generacja_inna) add('ostrzezenie', 'generation_check', { generacja: car.generacja });
  }

  const wymiary = {};
  const nadpisane = [];
  let zBazy = false;
  for (const [pole, key, dbKey] of WYMIARY) {
    const plik = parsed[pole];
    const baza = car ? car[dbKey] : null;
    if (plik !== undefined && plik !== null) {
      wymiary[key] = plik;
      if (Number.isFinite(baza) && Math.abs(plik - baza) / baza > ROZNICA_PROC / 100) {
        add('ostrzezenie', 'differs_from_db', { pole: fieldRef(pole), plik, baza });
      }
      if (Number.isFinite(baza) && plik !== baza) nadpisane.push(pole);
    } else if (Number.isFinite(baza)) {
      wymiary[key] = baza;
      zBazy = true;
    } else {
      wymiary[key] = null;
    }
  }
  // Brakujące wartości (bez tych, które już mają błąd parsowania).
  const maBlad = (pole) => msgs.some((m) => m.typ === 'blad' && m.params.pole === fieldRef(pole));
  const brakujace = WYMIARY.filter(([pole, key]) => wymiary[key] === null && !maBlad(pole));

  if (!car) {
    if (!tekst) add('blad', 'model_required', { pole: fieldRef('model') });
    else if (brakujace.length > 0 && wybor !== 'reczne' && match?.pewnosc === 'niejednoznaczne') {
      add('blad', 'model_ambiguous', { wpisano: tekst });
    } else if (brakujace.length > 0 && wybor !== 'reczne') {
      add('blad', 'model_unknown', { wpisano: tekst });
    } else if (brakujace.length > 0) {
      brakujace.forEach(([pole]) => add('blad', 'missing_value', { pole: fieldRef(pole) }));
    } else {
      add('info', 'manual_data');
    }
  } else {
    brakujace.forEach(([pole]) => add('blad', 'missing_value', { pole: fieldRef(pole) }));
  }

  const szacunkowe = Boolean(car && car.zweryfikowane === false && zBazy);
  if (szacunkowe) add('info', 'estimated_data');
  if (flagi.box) add('info', 'box_added', { mm: rules.wspolne.dodatek_box_dachowy_mm });
  if (wymiary.szerokosc_mm > rules.wspolne.ostrzezenie_szerokosc_mm) {
    add('info', 'wide_car', { value: wymiary.szerokosc_mm, max: rules.wspolne.ostrzezenie_szerokosc_mm });
  }

  const status = msgs.some((m) => m.typ === 'blad') ? 'blad' : msgs.some((m) => m.typ === 'ostrzezenie') ? 'ostrzezenie' : 'ok';
  const pozycja =
    status === 'blad'
      ? null
      : {
          carId: car?.id ?? null,
          marka: car ? car.marka : marka,
          model: car ? car.model : modelText,
          generacja: car?.generacja ?? '',
          ...wymiary,
          postoj: postoj.value,
          trasa: trasa.value,
          ilosc: ilosc.value,
          ...flagi,
          uwagi: cleanText(raw.uwagi),
          zrodlo_danych: car ? 'baza' : 'reczne',
          szacunkowe,
          nadpisane,
        };
  return { status, komunikaty: msgs, pozycja, match, car };
}

export const carLabel = (c) => (c ? `${c.marka} ${c.model} ${c.generacja}`.trim() : '');

// Klucz do wykrywania duplikatów: ten sam model, postój, wymiary i flagi.
export function duplicateKey(p) {
  return [
    p.carId ?? fold(`${p.marka} ${p.model}`),
    p.postoj,
    p.trasa ?? 1,
    ...WYMIARY.map(([, key]) => p[key]),
    ...FLAGI.map((f) => p[f]),
  ].join('|');
}

// Ocena wszystkich wierszy importu + duplikaty. rows: [{ nr, raw, wybor?, pominiety?, duplikat_ok? }]
export function evaluateRows(rows, units, ctx) {
  const seen = new Map();
  return rows.map((row) => {
    const ev = evaluateRow(row.raw, { units, wybor: row.wybor }, ctx);
    const out = { ...row, ...ev };
    if (row.pominiety || !ev.pozycja) return out;
    const key = duplicateKey(ev.pozycja);
    if (seen.has(key) && !row.duplikat_ok) {
      // Duplikat wymaga świadomej decyzji (połącz / zostaw / pomiń) – do tego czasu nie trafia do zlecenia.
      out.komunikaty = [...ev.komunikaty, { typ: 'decyzja', kod: 'duplicate_row', params: { nr: seen.get(key) } }];
      out.duplikat_z = seen.get(key);
      out.status = 'decyzja';
      out.pozycja_duplikatu = ev.pozycja;
      out.pozycja = null;
    } else if (seen.has(key)) {
      out.komunikaty = [...ev.komunikaty, { typ: 'info', kod: 'duplicate_kept', params: { nr: seen.get(key) } }];
    }
    if (!seen.has(key)) seen.set(key, row.nr);
    return out;
  });
}

// „Połącz”: sztuki duplikatu dodane do pierwszego wiersza, duplikat pominięty.
export function mergeDuplicate(rows, nr, evaluated) {
  const dup = evaluated.find((r) => r.nr === nr);
  if (!dup?.duplikat_z) return rows;
  return rows.map((r) => {
    if (r.nr === dup.duplikat_z) {
      const base = evaluated.find((e) => e.nr === r.nr).pozycja.ilosc;
      return { ...r, raw: { ...r.raw, ilosc: base + dup.pozycja_duplikatu.ilosc } };
    }
    if (r.nr === nr) return { ...r, pominiety: true };
    return r;
  });
}

export function summarize(evaluated) {
  const aktywne = evaluated.filter((r) => !r.pominiety);
  return {
    ok: aktywne.filter((r) => r.status === 'ok').length,
    ostrzezenie: aktywne.filter((r) => r.status === 'ostrzezenie').length,
    blad: aktywne.filter((r) => r.status === 'blad').length,
    decyzja: aktywne.filter((r) => r.status === 'decyzja').length,
    pominiete: evaluated.length - aktywne.length,
    do_dodania: aktywne.filter((r) => r.pozycja).length,
  };
}
