// Teksty wyniku silnika: kody → klucze i18n (lang/*.json), liczby w metrach i kilogramach wg języka.
// Czysta logika: słownik przekazywany jako argument (w przeglądarce ten sam co w js/i18n.js).

export const KODY_POWODOW = [
  'height_total',
  'height_position',
  'length_position',
  'overhang_front',
  'overhang_rear',
  'mass_position',
  'width_passage',
  'unit_payload',
  'gcw',
  'pair_height_sum',
  'length_with_load',
  'lifo',
  'no_free_position',
  'no_trailer_for_route',
];
export const KODY_OSTRZEZEN = ['height_legal', 'wide_car', 'heavy_car', 'non_runner', 'estimated_data'];
export const KODY_BLEDOW = ['no_cars', 'no_trailers', 'trailer_invalid', 'country_unknown', 'car_missing_value', 'internal'];
export const STATUSY = ['miesci_sie', 'nie_miesci_sie', 'blad_danych'];

const RODZAJE = { reason: 'engine.reason', warning: 'engine.warning', error: 'engine.error' };
const SEPARATORY = {
  pl: { dziesietny: ',', tysiace: ' ' },
  de: { dziesietny: ',', tysiace: '.' },
  en: { dziesietny: '.', tysiace: ',' },
};

const tysiace = (n, sep) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, sep);

// { wysokosc_mm: 4030, masa_kg: 2108 } → { wysokosc_mm: '4,03 m', masa_kg: '2 108 kg' } (pl)
export function formatujParametry(params, lang) {
  const s = SEPARATORY[lang] ?? SEPARATORY.pl;
  const out = {};
  for (const [k, v] of Object.entries(params ?? {})) {
    if (typeof v === 'number' && k.endsWith('_mm')) out[k] = `${(v / 1000).toFixed(2).replace('.', s.dziesietny)} m`;
    else if (typeof v === 'number' && k.endsWith('_kg')) out[k] = `${tysiace(v, s.tysiace)} kg`;
    else out[k] = v;
  }
  return out;
}

// Podstawienie {nazwa}; wartość '@klucz' jest kluczem i dostaje te same parametry (jak t() w js/i18n.js).
function podstaw(slownik, key, params) {
  const text = slownik[key];
  if (text === undefined) return key;
  return text.replace(/\{(\w+)\}/g, (m, name) => {
    if (!(name in params)) return m;
    const v = params[name];
    return typeof v === 'string' && v.startsWith('@') ? podstaw(slownik, v.slice(1), params) : String(v);
  });
}

// Klucz i parametry do bindText (E5): przedrostek „Auto N (nazwa): ” dla powodów i ostrzeżeń dotyczących auta.
export function kluczKomunikatu(komunikat, rodzaj) {
  return `${RODZAJE[rodzaj]}.${komunikat.kod}`;
}

export function tekstKomunikatu(komunikat, rodzaj, slownik, lang) {
  const params = formatujParametry(komunikat.params, lang);
  const tresc = podstaw(slownik, kluczKomunikatu(komunikat, rodzaj), params);
  const zAutem = rodzaj !== 'error' && komunikat.params?.nr !== undefined;
  return zAutem ? podstaw(slownik, 'engine.car', params) + tresc : tresc;
}
