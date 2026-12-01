// Walidacja danych LadePlan (trailers / rules / cars). Czysta logika: bez DOM i bez localStorage.
// Zakresy liczbowe przychodzą z data/validation.json (zasada: limity tylko w data/*.json).
//
// Każdy błąd: { path: 'profile.0.jednostki.1.pozycje.2.max_masa_kg', code: 'out_of_range', params: {...} }.
// Kod błędu odpowiada kluczowi i18n `error.<code>`.

export const ZRODLA = ['zmierzone', 'z_zaladunkow', 'szacunek'];
export const POZIOMY = ['nad_kabina', 'gora', 'dol'];
export const TYPY_JEDNOSTEK = ['ciezarowka', 'przyczepa', 'naczepa'];
export const REGULY_WYSOKICH = ['wysokie_na_gore', 'ciezkie_na_dol'];
export const RODZAJE_ZESTAWU = ['z_przyczepa', 'ciagnik_naczepa'];
export const WYSIEGI = ['przod', 'tyl'];
export const NADWOZIA = ['hatchback', 'sedan', 'liftback', 'kombi', 'suv', 'van', 'minivan', 'coupe', 'kabriolet'];

export const LIMITY_JEDNOSTKI = [
  ['ladownosc_kg', 'jednostka_ladownosc_kg'],
  ['masa_wlasna_kg', 'jednostka_masa_wlasna_kg'],
  ['dlugosc_mm', 'jednostka_dlugosc_mm'],
  ['szerokosc_przejazdu_mm', 'szerokosc_przejazdu_mm'],
];
export const LIMITY_POZYCJI = [
  ['max_dlugosc_mm', 'pozycja_max_dlugosc_mm'],
  ['max_wysokosc_mm', 'pozycja_max_wysokosc_mm'],
  ['max_masa_kg', 'pozycja_max_masa_kg'],
  ['wysokosc_pokladu_mm', 'pozycja_wysokosc_pokladu_mm'],
];

const join = (...parts) => parts.filter((p) => p !== '' && p !== undefined).join('.');
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isNonEmptyStr = (v) => typeof v === 'string' && v.trim() !== '';

// Każdy kod ma klucz i18n `error.<kod>` w lang/*.json (sprawdza tests/i18n.test.js).
export const ERROR_CODES = [
  'required',
  'type_object',
  'type_number',
  'type_integer',
  'type_boolean',
  'enum_invalid',
  'limit_object',
  'zrodlo_invalid',
  'out_of_range',
  'duplicate',
  'pair_missing',
  'pair_not_symmetric',
  'pair_same_level',
  'pair_sum_mismatch',
  'pair_sum_without_pair',
  'capacity_mismatch',
  'order_gap',
  'units_mismatch',
  'not_allowed',
  'country_code',
  'min_gt_max',
  'mirrors_not_wider',
  'url_required',
  'verified_incomplete',
  'date_format',
];

function err(errors, path, code, params = {}) {
  if (!ERROR_CODES.includes(code)) throw new Error(`schema: nieznany kod błędu "${code}"`);
  errors.push({ path, code, params });
}

function checkRange(errors, path, value, range) {
  if (!range) return;
  if (value < range.min || value > range.max) {
    err(errors, path, 'out_of_range', { value, min: range.min, max: range.max });
  }
}

function checkString(errors, obj, key, base) {
  if (!isNonEmptyStr(obj[key])) err(errors, join(base, key), 'required');
}

function checkEnum(errors, obj, key, allowed, base) {
  if (!allowed.includes(obj[key])) {
    err(errors, join(base, key), 'enum_invalid', { value: String(obj[key]), allowed: allowed.join(', ') });
  }
}

function checkInt(errors, obj, key, base, range) {
  const v = obj[key];
  if (!Number.isInteger(v)) return err(errors, join(base, key), 'type_integer');
  checkRange(errors, join(base, key), v, range);
}

// Limit lawety: { wartosc: liczba, zrodlo: 'zmierzone' | 'z_zaladunkow' | 'szacunek' }
export function checkLimit(errors, obj, key, base, range, { optional = false } = {}) {
  const path = join(base, key);
  const lim = obj[key];
  if (lim === undefined || lim === null) {
    if (!optional) err(errors, path, 'required');
    return;
  }
  if (!isObj(lim)) return err(errors, path, 'limit_object');
  if (!isNum(lim.wartosc)) err(errors, join(path, 'wartosc'), 'type_number');
  else checkRange(errors, join(path, 'wartosc'), lim.wartosc, range);
  if (!ZRODLA.includes(lim.zrodlo)) {
    err(errors, join(path, 'zrodlo'), 'zrodlo_invalid', { value: String(lim.zrodlo), allowed: ZRODLA.join(', ') });
  }
}

// ---------- Profile lawet ----------

export function validateTrailerProfile(profile, zakresy, base = '') {
  const errors = [];
  const z = zakresy.przyczepy;
  if (!isObj(profile)) {
    err(errors, base, 'type_object');
    return errors;
  }
  ['id', 'nazwa', 'producent', 'konfiguracja'].forEach((k) => checkString(errors, profile, k, base));
  checkEnum(errors, profile, 'rodzaj_zestawu', RODZAJE_ZESTAWU, base);
  checkEnum(errors, profile, 'regula_wysokich', REGULY_WYSOKICH, base);
  checkInt(errors, profile, 'pojemnosc_aut', base, z.pojemnosc_aut);

  if (!Array.isArray(profile.jednostki) || profile.jednostki.length === 0) {
    err(errors, join(base, 'jednostki'), 'required');
    return errors;
  }

  // Skład zestawu: z_przyczepa = ciężarówka + przyczepa; ciagnik_naczepa = naczepa + masa ciągnika.
  const typy = profile.jednostki.map((j) => j?.typ).join('+');
  if (profile.rodzaj_zestawu === 'z_przyczepa' && typy !== 'ciezarowka+przyczepa') {
    err(errors, join(base, 'jednostki'), 'units_mismatch', { value: typy, expected: 'ciezarowka+przyczepa' });
  }
  if (profile.rodzaj_zestawu === 'ciagnik_naczepa') {
    if (typy !== 'naczepa') err(errors, join(base, 'jednostki'), 'units_mismatch', { value: typy, expected: 'naczepa' });
    checkLimit(errors, profile, 'masa_ciagnika_kg', base, z.masa_ciagnika_kg);
  } else if (profile.masa_ciagnika_kg !== undefined) {
    err(errors, join(base, 'masa_ciagnika_kg'), 'not_allowed');
  }

  const kody = new Map(); // kod -> { pozycja, path }
  const kolejnosci = new Map();
  let liczbaPozycji = 0;

  profile.jednostki.forEach((j, ji) => {
    const jb = join(base, 'jednostki', ji);
    if (!isObj(j)) return err(errors, jb, 'type_object');
    checkEnum(errors, j, 'typ', TYPY_JEDNOSTEK, jb);
    LIMITY_JEDNOSTKI.forEach(([key, rangeKey]) => checkLimit(errors, j, key, jb, z[rangeKey]));
    if (!Array.isArray(j.pozycje)) return err(errors, join(jb, 'pozycje'), 'required');

    j.pozycje.forEach((p, pi) => {
      const pb = join(jb, 'pozycje', pi);
      if (!isObj(p)) return err(errors, pb, 'type_object');
      liczbaPozycji += 1;
      checkString(errors, p, 'kod', pb);
      checkEnum(errors, p, 'poziom', POZIOMY, pb);
      LIMITY_POZYCJI.forEach(([key, rangeKey]) => checkLimit(errors, p, key, pb, z[rangeKey]));
      checkLimit(errors, p, 'szerokosc_przejazdu_mm', pb, z.szerokosc_przejazdu_mm, { optional: true });
      checkInt(errors, p, 'kolejnosc_rozladunku', pb, z.kolejnosc_rozladunku);
      if (p.wysieg !== undefined && p.wysieg !== null) checkEnum(errors, p, 'wysieg', WYSIEGI, pb);

      if (isNonEmptyStr(p.kod)) {
        if (kody.has(p.kod)) err(errors, join(pb, 'kod'), 'duplicate', { value: p.kod });
        else kody.set(p.kod, { pozycja: p, path: pb, jednostka: ji });
      }
      if (Number.isInteger(p.kolejnosc_rozladunku)) {
        if (kolejnosci.has(p.kolejnosc_rozladunku)) {
          err(errors, join(pb, 'kolejnosc_rozladunku'), 'duplicate', { value: p.kolejnosc_rozladunku });
        } else kolejnosci.set(p.kolejnosc_rozladunku, true);
      }
      if (p.para === null || p.para === undefined) {
        if (p.max_suma_wysokosci_pary_mm !== null && p.max_suma_wysokosci_pary_mm !== undefined) {
          err(errors, join(pb, 'max_suma_wysokosci_pary_mm'), 'pair_sum_without_pair');
        }
      } else {
        checkLimit(errors, p, 'max_suma_wysokosci_pary_mm', pb, z.pozycja_max_suma_wysokosci_pary_mm);
      }
    });
  });

  // Pary: istniejąca pozycja w tej samej jednostce, wzajemność, różne poziomy, ta sama suma.
  for (const [kod, { pozycja: p, path, jednostka }] of kody) {
    if (p.para === null || p.para === undefined) continue;
    const drugi = kody.get(p.para);
    if (!drugi || drugi.jednostka !== jednostka) {
      err(errors, join(path, 'para'), 'pair_missing', { value: String(p.para) });
      continue;
    }
    if (drugi.pozycja.para !== kod) {
      err(errors, join(path, 'para'), 'pair_not_symmetric', { value: p.para });
      continue;
    }
    const dolny = [p.poziom, drugi.pozycja.poziom].filter((x) => x === 'dol').length;
    if (dolny !== 1) err(errors, join(path, 'para'), 'pair_same_level', { value: p.para });
    const a = p.max_suma_wysokosci_pary_mm?.wartosc;
    const b = drugi.pozycja.max_suma_wysokosci_pary_mm?.wartosc;
    if (isNum(a) && isNum(b) && a !== b) {
      err(errors, join(path, 'max_suma_wysokosci_pary_mm'), 'pair_sum_mismatch', { value: p.para });
    }
  }

  if (Number.isInteger(profile.pojemnosc_aut) && liczbaPozycji !== profile.pojemnosc_aut) {
    err(errors, join(base, 'pojemnosc_aut'), 'capacity_mismatch', {
      expected: profile.pojemnosc_aut,
      actual: liczbaPozycji,
    });
  }
  // Kolejność rozładunku: 1..N bez dziur.
  for (let k = 1; k <= liczbaPozycji; k += 1) {
    if (!kolejnosci.has(k)) {
      err(errors, join(base, 'jednostki'), 'order_gap', { value: k });
      break;
    }
  }
  return errors;
}

export function validateTrailers(data, zakresy) {
  const errors = [];
  if (!isObj(data) || !Array.isArray(data.profile)) {
    err(errors, 'profile', 'required');
    return errors;
  }
  const ids = new Set();
  data.profile.forEach((p, i) => {
    errors.push(...validateTrailerProfile(p, zakresy, join('profile', i)));
    if (isObj(p) && isNonEmptyStr(p.id)) {
      if (ids.has(p.id)) err(errors, join('profile', i, 'id'), 'duplicate', { value: p.id });
      ids.add(p.id);
    }
  });
  return errors;
}

// Wyszukuje w danych wszystkie „gołe” liczby, które nie są w obiekcie limitu { wartosc, zrodlo }.
// Dozwolone są tylko pola strukturalne (wersja, pojemność, kolejność).
const LICZBY_STRUKTURALNE = new Set(['wersja', 'pojemnosc_aut', 'kolejnosc_rozladunku']);
export function findBareNumbers(node, path = '') {
  const found = [];
  if (Array.isArray(node)) {
    node.forEach((v, i) => found.push(...findBareNumbers(v, join(path, i))));
  } else if (isObj(node)) {
    for (const [k, v] of Object.entries(node)) {
      if (k === 'wartosc' && isObj(node) && 'zrodlo' in node) continue;
      if (typeof v === 'number' && !LICZBY_STRUKTURALNE.has(k)) found.push(join(path, k));
      else found.push(...findBareNumbers(v, join(path, k)));
    }
  }
  return found;
}

// ---------- Przepisy krajowe ----------

export function validateRules(data, zakresy) {
  const errors = [];
  const z = zakresy.przepisy;
  if (!isObj(data)) {
    err(errors, '', 'type_object');
    return errors;
  }
  const w = data.wspolne;
  if (!isObj(w)) err(errors, 'wspolne', 'required');
  else {
    checkInt(errors, w, 'limit_firmowy_mm', 'wspolne', z.limit_wysokosci_mm);
    checkInt(errors, w, 'prog_wysokiego_auta_mm', 'wspolne', z.prog_wysokiego_auta_mm);
    checkInt(errors, w, 'prog_ciezkiego_auta_kg', 'wspolne', z.prog_ciezkiego_auta_kg);
    checkInt(errors, w, 'ostrzezenie_szerokosc_mm', 'wspolne', z.ostrzezenie_szerokosc_mm);
    checkInt(errors, w, 'ostrzezenie_masa_auta_kg', 'wspolne', z.ostrzezenie_masa_auta_kg);
    checkInt(errors, w, 'dodatek_box_dachowy_mm', 'wspolne', z.dodatek_box_dachowy_mm);
  }
  if (!isObj(data.kraje) || Object.keys(data.kraje).length === 0) {
    err(errors, 'kraje', 'required');
    return errors;
  }
  for (const [kod, k] of Object.entries(data.kraje)) {
    const b = join('kraje', kod);
    if (!/^[A-Z]{2}$/.test(kod)) err(errors, b, 'country_code');
    if (!isObj(k)) {
      err(errors, b, 'type_object');
      continue;
    }
    checkString(errors, k, 'nazwa_klucz', b);
    checkInt(errors, k, 'limit_prawny_mm', b, z.limit_wysokosci_mm);
    checkString(errors, k, 'limit_prawny_podstawa', b);
    ['max_dlugosc_z_przyczepa_mm', 'max_dlugosc_ciagnik_naczepa_mm', 'max_dlugosc_z_ladunkiem_mm'].forEach((key) =>
      checkInt(errors, k, key, b, z.max_dlugosc_mm),
    );
    checkInt(errors, k, 'wysieg_przod_mm', b, z.wysieg_mm);
    if (k.wysieg_tyl_mm !== null) checkInt(errors, k, 'wysieg_tyl_mm', b, z.wysieg_mm);
    else if (!isNonEmptyStr(k.uwagi)) err(errors, join(b, 'uwagi'), 'required');
    checkInt(errors, k, 'max_dmc_zestawu_kg', b, z.max_dmc_zestawu_kg);
    if (k.wysieg_tyl_krotka_trasa_mm !== undefined) {
      checkInt(errors, k, 'wysieg_tyl_krotka_trasa_mm', b, z.wysieg_mm);
      checkInt(errors, k, 'krotka_trasa_max_km', b, z.krotka_trasa_km);
    }
    if (k.wysokosc_alternatywna_mm !== undefined) {
      checkInt(errors, k, 'wysokosc_alternatywna_mm', b, z.limit_wysokosci_mm);
      ['wysokosc_alternatywna_aktywna', 'wysokosc_alternatywna_zweryfikowana'].forEach((key) => {
        if (typeof k[key] !== 'boolean') err(errors, join(b, key), 'type_boolean');
      });
    }
  }
  return errors;
}

// ---------- Auta ----------

export const normalizeCarKey = (c) =>
  [c.marka, c.model, c.generacja].map((s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim()).join('|');

export function validateCars(data, zakresy) {
  const errors = [];
  const z = zakresy.auta;
  if (!isObj(data) || !Array.isArray(data.auta)) {
    err(errors, 'auta', 'required');
    return errors;
  }
  const ids = new Set();
  const keys = new Set();
  data.auta.forEach((c, i) => {
    const b = join('auta', i);
    if (!isObj(c)) return err(errors, b, 'type_object');
    ['id', 'marka', 'model', 'generacja', 'lata', 'zrodlo'].forEach((k) => checkString(errors, c, k, b));
    checkEnum(errors, c, 'nadwozie', NADWOZIA, b);
    checkInt(errors, c, 'dlugosc_mm', b, z.dlugosc_mm);
    checkInt(errors, c, 'szerokosc_mm', b, z.szerokosc_mm);
    checkInt(errors, c, 'wysokosc_mm', b, z.wysokosc_mm);
    // Masa może być nieznana (null) – wtedy rekord nie może być oznaczony jako zweryfikowany.
    if (c.masa_min_kg !== null) checkInt(errors, c, 'masa_min_kg', b, z.masa_kg);
    if (c.masa_max_kg !== null) checkInt(errors, c, 'masa_max_kg', b, z.masa_kg);
    if (c.zweryfikowane === true && (c.masa_min_kg === null || c.masa_max_kg === null)) {
      err(errors, join(b, 'zweryfikowane'), 'verified_incomplete');
    }
    if (Number.isInteger(c.masa_min_kg) && Number.isInteger(c.masa_max_kg) && c.masa_min_kg > c.masa_max_kg) {
      err(errors, join(b, 'masa_min_kg'), 'min_gt_max', { min: c.masa_min_kg, max: c.masa_max_kg });
    }
    [
      ['szerokosc_lusterka_mm', z.szerokosc_lusterka_mm],
      ['rozstaw_osi_mm', z.rozstaw_osi_mm],
      ['przeswit_mm', z.przeswit_mm],
    ].forEach(([key, range]) => {
      if (c[key] !== null) checkInt(errors, c, key, b, range);
    });
    if (Number.isInteger(c.szerokosc_lusterka_mm) && Number.isInteger(c.szerokosc_mm) && c.szerokosc_lusterka_mm <= c.szerokosc_mm) {
      err(errors, join(b, 'szerokosc_lusterka_mm'), 'mirrors_not_wider');
    }
    ['ev', 'relingi', 'niejezdne', 'zweryfikowane'].forEach((key) => {
      if (typeof c[key] !== 'boolean') err(errors, join(b, key), 'type_boolean');
    });
    if (c.zweryfikowane === true && !/https?:\/\//.test(c.zrodlo ?? '')) {
      err(errors, join(b, 'zrodlo'), 'url_required');
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(c.data_weryfikacji ?? '')) err(errors, join(b, 'data_weryfikacji'), 'date_format');
    if (isNonEmptyStr(c.id)) {
      if (ids.has(c.id)) err(errors, join(b, 'id'), 'duplicate', { value: c.id });
      ids.add(c.id);
    }
    const key = normalizeCarKey(c);
    if (keys.has(key)) err(errors, b, 'duplicate', { value: `${c.marka} ${c.model} ${c.generacja}` });
    keys.add(key);
  });
  return errors;
}
