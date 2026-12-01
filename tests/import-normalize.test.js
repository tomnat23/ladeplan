// Brudne wartości z Excela/CSV: separatory, jednostki, spacje, puste pola, flagi, ilości.
import { describe, it, expect } from 'vitest';
import { readJson } from './helpers.js';
import { parseNumber, parseLength, parseMass, parseFlag, parseInteger, cleanText, fold } from '../js/import/normalize.js';

const sl = readJson('data/import.json');
const z = readJson('data/validation.json');
const H = { range: z.auta.wysokosc_mm, slowniki: sl };
const L = { range: z.auta.dlugosc_mm, slowniki: sl };
const M = { range: z.auta.masa_kg, slowniki: sl };

describe('wysokość: separatory i jednostki → mm', () => {
  it.each([
    ['1,47', 1470], // metry z przecinkiem
    ['1.47', 1470], // metry z kropką
    ['1470', 1470], // milimetry
    ['147 cm', 1470],
    ['147cm', 1470],
    ['1 470 mm', 1470], // spacja jako separator tysięcy
    ['1 470', 1470], // twarda spacja z Excela
    ['1.470', 1470], // niejednoznaczne, ale 1,47 m = 1470 mm
    ['1.470 mm', 1470], // kropka jako separator tysięcy przy mm
    ['1,47 m', 1470],
    ['  1,47  ', 1470], // spacje na brzegach
    ['1,470.5', 1471], // format angielski z tysiącami
    [1.47, 1470], // liczba z komórki Excela
    [1650, 1650],
    ['165 CM', 1650], // wielkie litery jednostki
  ])('%j → %i mm', (raw, mm) => {
    expect(parseLength(raw, H)).toEqual({ value: mm });
  });

  it('jednostka z nagłówka („Wysokość [cm]”) ma pierwszeństwo przed zgadywaniem', () => {
    expect(parseLength('165', { ...H, unit: 'cm' })).toEqual({ value: 1650 });
  });

  it('wartość sprzeczna z jednostką z nagłówka zostaje poprawiona z ostrzeżeniem', () => {
    expect(parseLength('1,65', { ...H, unit: 'mm' })).toEqual({ value: 1650, corrected: true });
  });
});

describe('długość i masa', () => {
  it.each([
    ['4 709', 4709],
    ["4'709", 4709], // apostrof jako separator (CH)
    ['4,709 m', 4709],
    ['470,9 cm', 4709],
  ])('długość %j → %i mm', (raw, mm) => expect(parseLength(raw, L)).toEqual({ value: mm }));

  it.each([
    ['1,9 t', 1900],
    ['1.9t', 1900],
    ['1.900 kg', 1900], // kropka tysięcy (DE)
    ['1 900 kg', 1900],
    ['1900', 1900],
    ['2,149', 2149], // bez jednostki < 10 → tony
    [1680, 1680],
  ])('masa %j → %i kg', (raw, kg) => expect(parseMass(raw, M)).toEqual({ value: kg }));
});

describe('błędy wartości', () => {
  it.each([
    ['45', 'unit_ambiguous'], // ani m, ani cm, ani mm
    ['14700', 'out_of_range'], // pomyłka – 10× za dużo
    ['-1470', 'out_of_range'],
    ['abc', 'not_a_number'],
    ['1,47 kg', 'wrong_unit'],
    ['1.4.7', 'not_a_number'],
  ])('wysokość %j → %s', (raw, code) => {
    expect(parseLength(raw, H).error).toBe(code);
  });

  it('błąd zakresu podaje wartość w mm i zakres', () => {
    expect(parseLength('14700', H)).toEqual({ error: 'out_of_range', params: { value: 14700, min: 1200, max: 3000 } });
  });

  it.each([[''], [null], [undefined], ['-'], ['n/a'], ['   '], ['brak']])('puste pole %j → null', (raw) => {
    expect(parseLength(raw, H)).toEqual({ value: null });
  });

  it('masa 50 bez jednostki jest niejednoznaczna', () => expect(parseMass('50', M).error).toBe('unit_ambiguous'));
});

describe('flagi tak/nie (PL/DE/EN)', () => {
  it.each([['tak'], ['TAK'], ['ja'], ['Yes'], ['x'], ['X'], ['1'], [1], [true], ['✓']])('%j → tak', (raw) => {
    expect(parseFlag(raw, sl)).toEqual({ value: true });
  });
  it.each([['nie'], ['nein'], ['no'], ['0'], [0], [''], [null], ['-']])('%j → nie', (raw) => {
    expect(parseFlag(raw, sl)).toEqual({ value: false });
  });
  it('nieznane słowo → błąd', () => expect(parseFlag('może', sl).error).toBe('flag_invalid'));
});

describe('ilość i numer postoju', () => {
  const Q = { range: z.zlecenie.ilosc, slowniki: sl, fallback: 1 };
  it.each([
    ['2', 2],
    ['2 szt.', 2],
    ['x3', 3],
    ['3x', 3],
    ['3 Stk.', 3],
    ['2 pcs', 2],
    [4, 4],
    ['', 1], // puste = 1 sztuka
  ])('ilość %j → %i', (raw, n) => expect(parseInteger(raw, Q)).toEqual({ value: n }));

  it.each([
    ['Postój 2', 2],
    ['Stop 3', 3],
    ['Entladestelle 1', 1],
    ['#2', 2],
    ['2.', 2],
  ])('postój %j → %i', (raw, n) => expect(parseInteger(raw, { range: z.zlecenie.postoj, slowniki: sl })).toEqual({ value: n }));

  it('ułamek i liczba spoza zakresu to błędy', () => {
    expect(parseInteger('2,5', Q).error).toBe('not_integer');
    expect(parseInteger('40', Q).error).toBe('out_of_range');
    expect(parseInteger('dużo', Q).error).toBe('not_a_number');
  });
});

describe('teksty', () => {
  it('cleanText usuwa twarde spacje i wielokrotne odstępy', () => {
    expect(cleanText('  VW  Golf   8 ')).toBe('VW Golf 8');
  });
  it('fold porównuje bez akcentów i wielkości liter', () => {
    expect(fold('Škoda')).toBe('skoda');
    expect(fold('Höhe')).toBe('hohe');
    expect(fold('Długość')).toBe('dlugosc');
  });
  it('parseNumber zwraca odczyt alternatywny dla „1.470”', () => {
    expect(parseNumber('1.470')).toEqual({ value: 1.47, unit: null, alt: 1470 });
  });
});
