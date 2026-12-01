// Testy „negatywne”: walidator musi odrzucać zepsute dane, inaczej testy danych przechodziłyby przez pomyłkę.
import { describe, it, expect } from 'vitest';
import { readJson } from './helpers.js';
import { validateTrailers, validateTrailerProfile, validateRules, validateCars, findBareNumbers } from '../js/engine/schema.js';

const zakresy = readJson('data/validation.json');
const trailers = () => structuredClone(readJson('data/trailers.json'));
const rules = () => structuredClone(readJson('data/rules.json'));

const codes = (errors) => errors.map((e) => e.code);

const auto = (over = {}) => ({
  id: 'test-auto',
  marka: 'Testmarke',
  model: 'Modell',
  generacja: 'I',
  lata: '2024–',
  nadwozie: 'suv',
  dlugosc_mm: 4500,
  szerokosc_mm: 1850,
  szerokosc_lusterka_mm: 2050,
  wysokosc_mm: 1650,
  masa_min_kg: 1500,
  masa_max_kg: 1700,
  rozstaw_osi_mm: 2700,
  przeswit_mm: 170,
  ev: false,
  relingi: false,
  niejezdne: false,
  zrodlo: 'https://example.com/dane-techniczne',
  zweryfikowane: true,
  data_weryfikacji: '2026-11-29',
  ...over,
});

describe('walidator profili lawet', () => {
  it('odrzuca limit bez pola zrodlo', () => {
    const d = trailers();
    delete d.profile[0].jednostki[0].pozycje[0].max_masa_kg.zrodlo;
    expect(codes(validateTrailers(d, zakresy))).toContain('zrodlo_invalid');
  });

  it('odrzuca nieznaną wartość zrodlo', () => {
    const d = trailers();
    d.profile[0].jednostki[0].ladownosc_kg.zrodlo = 'z_internetu';
    expect(codes(validateTrailers(d, zakresy))).toContain('zrodlo_invalid');
  });

  it('odrzuca „gołą” liczbę zamiast obiektu limitu', () => {
    const d = trailers();
    d.profile[0].jednostki[0].pozycje[0].max_wysokosc_mm = 1600;
    expect(codes(validateTrailers(d, zakresy))).toContain('limit_object');
    expect(findBareNumbers(d)).toContain('profile.0.jednostki.0.pozycje.0.max_wysokosc_mm');
  });

  it('odrzuca wartość ujemną i spoza realnego zakresu', () => {
    const d = trailers();
    d.profile[0].jednostki[0].pozycje[0].max_masa_kg.wartosc = -100;
    d.profile[0].jednostki[0].pozycje[1].max_wysokosc_mm.wartosc = 3500;
    const e = validateTrailers(d, zakresy).filter((x) => x.code === 'out_of_range');
    expect(e).toHaveLength(2);
  });

  it('odrzuca parę wskazującą nieistniejącą pozycję i parę niewzajemną', () => {
    const d = trailers();
    const poz = d.profile[0].jednostki[1].pozycje; // R1..R6
    poz[0].para = 'X9';
    expect(codes(validateTrailers(d, zakresy))).toContain('pair_missing');
    const d2 = trailers();
    d2.profile[0].jednostki[1].pozycje[3].para = 'R2'; // R4 -> R2, a R1 -> R4
    expect(codes(validateTrailers(d2, zakresy))).toContain('pair_not_symmetric');
  });

  it('odrzuca parę na tym samym poziomie', () => {
    const d = trailers();
    const [r1, r2] = d.profile[0].jednostki[1].pozycje;
    d.profile[0].jednostki[1].pozycje[3].para = null; // R4 bez pary
    d.profile[0].jednostki[1].pozycje[3].max_suma_wysokosci_pary_mm = null;
    d.profile[0].jednostki[1].pozycje[4].para = null; // R5 bez pary
    d.profile[0].jednostki[1].pozycje[4].max_suma_wysokosci_pary_mm = null;
    r1.para = 'R2';
    r2.para = 'R1';
    expect(codes(validateTrailers(d, zakresy))).toContain('pair_same_level');
  });

  it('odrzuca nieznany poziom, zły typ jednostki i złą regułę', () => {
    const d = trailers();
    d.profile[0].jednostki[0].pozycje[0].poziom = 'dach';
    d.profile[0].regula_wysokich = 'losowo';
    const c = codes(validateTrailers(d, zakresy));
    expect(c.filter((x) => x === 'enum_invalid').length).toBeGreaterThanOrEqual(2);
  });

  it('odrzuca zdublowany kod pozycji i kolejność rozładunku', () => {
    const d = trailers();
    const poz = d.profile[0].jednostki[0].pozycje;
    poz[1].kod = poz[0].kod;
    poz[2].kolejnosc_rozladunku = poz[3].kolejnosc_rozladunku;
    const e = validateTrailers(d, zakresy).filter((x) => x.code === 'duplicate');
    expect(e.length).toBeGreaterThanOrEqual(2);
  });

  it('odrzuca niezgodną pojemność', () => {
    const d = trailers();
    d.profile[1].pojemnosc_aut = 11;
    expect(codes(validateTrailers(d, zakresy))).toContain('capacity_mismatch');
  });

  it('odrzuca zdublowane id profilu', () => {
    const d = trailers();
    d.profile[1].id = d.profile[0].id;
    expect(codes(validateTrailers(d, zakresy))).toContain('duplicate');
  });

  it('wysokość platformy jest limitem ze źródłem i w zakresie', () => {
    const d = trailers();
    delete d.profile[0].jednostki[0].pozycje[0].wysokosc_pokladu_mm;
    d.profile[0].jednostki[1].pozycje[0].wysokosc_pokladu_mm.wartosc = 3900;
    const e = validateTrailerProfile(d.profile[0], zakresy);
    expect(e.find((x) => x.path === 'jednostki.0.pozycje.0.wysokosc_pokladu_mm')?.code).toBe('required');
    expect(e.find((x) => x.path === 'jednostki.1.pozycje.0.wysokosc_pokladu_mm.wartosc')?.code).toBe('out_of_range');
  });

  it('wysięg przyjmuje tylko „przod” albo „tyl”', () => {
    const d = trailers();
    d.profile[0].jednostki[0].pozycje[0].wysieg = 'bok';
    expect(codes(validateTrailerProfile(d.profile[0], zakresy))).toContain('enum_invalid');
  });

  it('ciągnik + naczepa bez masy ciągnika jest błędem', () => {
    const d = trailers();
    delete d.profile[3].masa_ciagnika_kg;
    expect(codes(validateTrailerProfile(d.profile[3], zakresy))).toContain('required');
  });
});

describe('walidator przepisów', () => {
  it('odrzuca brak wysokości i wysokość spoza zakresu', () => {
    const d = rules();
    delete d.kraje.PL.limit_prawny_mm;
    d.kraje.DE.limit_prawny_mm = 6000;
    const c = codes(validateRules(d, zakresy));
    expect(c).toContain('type_integer');
    expect(c).toContain('out_of_range');
  });

  it('limit firmowy i progi reguły wysokich są wymagane i w zakresie', () => {
    const d = rules();
    d.wspolne.limit_firmowy_mm = 5200;
    delete d.wspolne.prog_wysokiego_auta_mm;
    const e = validateRules(d, zakresy);
    expect(e.find((x) => x.path === 'wspolne.limit_firmowy_mm')?.code).toBe('out_of_range');
    expect(e.find((x) => x.path === 'wspolne.prog_wysokiego_auta_mm')?.code).toBe('type_integer');
  });

  it('brak podstawy prawnej limitu wysokości jest błędem', () => {
    const d = rules();
    delete d.kraje.PL.limit_prawny_podstawa;
    expect(validateRules(d, zakresy).map((x) => x.path)).toContain('kraje.PL.limit_prawny_podstawa');
  });

  it('wysięg z tyłu null wymaga opisu w uwagach', () => {
    const d = rules();
    d.kraje.PL.wysieg_tyl_mm = null;
    expect(codes(validateRules(d, zakresy))).toContain('required');
  });
});

describe('walidator aut', () => {
  it('przyjmuje poprawny rekord', () => {
    expect(validateCars({ auta: [auto()] }, zakresy)).toEqual([]);
  });

  it('odrzuca wysokość poza 1 200–3 000 mm', () => {
    expect(codes(validateCars({ auta: [auto({ wysokosc_mm: 1100 })] }, zakresy))).toContain('out_of_range');
    expect(codes(validateCars({ auta: [auto({ wysokosc_mm: 3100 })] }, zakresy))).toContain('out_of_range');
  });

  it('odrzuca masę min > max', () => {
    expect(codes(validateCars({ auta: [auto({ masa_min_kg: 1800 })] }, zakresy))).toContain('min_gt_max');
  });

  it('odrzuca duplikat modelu niezależnie od wielkości liter i spacji', () => {
    const d = { auta: [auto(), auto({ id: 'inne-id', marka: ' TESTMARKE ', model: 'modell' })] };
    expect(codes(validateCars(d, zakresy))).toContain('duplicate');
  });

  it('odrzuca zdublowane id', () => {
    const d = { auta: [auto(), auto({ generacja: 'II' })] };
    expect(codes(validateCars(d, zakresy))).toContain('duplicate');
  });

  it('rekord zweryfikowany wymaga URL w zrodlo', () => {
    expect(codes(validateCars({ auta: [auto({ zrodlo: 'producent' })] }, zakresy))).toContain('url_required');
    expect(validateCars({ auta: [auto({ zrodlo: 'producent', zweryfikowane: false })] }, zakresy)).toEqual([]);
  });

  it('odrzuca brak flagi zweryfikowane i złą datę', () => {
    const c = codes(validateCars({ auta: [auto({ zweryfikowane: 'tak', data_weryfikacji: '29.11.2026' })] }, zakresy));
    expect(c).toContain('type_boolean');
    expect(c).toContain('date_format');
  });

  it('masa może być nieznana (null), ale wtedy rekord nie może być zweryfikowany', () => {
    expect(validateCars({ auta: [auto({ masa_max_kg: null, zweryfikowane: false })] }, zakresy)).toEqual([]);
    expect(codes(validateCars({ auta: [auto({ masa_max_kg: null })] }, zakresy))).toContain('verified_incomplete');
  });

  it('szerokość z lusterkami musi być większa niż bez lusterek', () => {
    expect(codes(validateCars({ auta: [auto({ szerokosc_lusterka_mm: 1800 })] }, zakresy))).toContain('mirrors_not_wider');
  });
});

describe('E3: dodatek boxu dachowego i zakresy zlecenia', () => {
  it('rules.json bez dodatku boxu albo z wartością spoza zakresu jest odrzucany', () => {
    const d = rules();
    delete d.wspolne.dodatek_box_dachowy_mm;
    expect(codes(validateRules(d, zakresy))).toContain('type_integer');
    const e = rules();
    e.wspolne.dodatek_box_dachowy_mm = 5000;
    expect(codes(validateRules(e, zakresy))).toContain('out_of_range');
  });

  it('box dachowy = 400 mm, zakresy postoju i ilości są zdefiniowane', () => {
    expect(rules().wspolne.dodatek_box_dachowy_mm).toBe(400);
    expect(zakresy.zlecenie.postoj).toEqual({ min: 1, max: 14 });
    expect(zakresy.zlecenie.ilosc).toEqual({ min: 1, max: 14 });
  });
});
