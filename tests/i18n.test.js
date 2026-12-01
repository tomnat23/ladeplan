import { describe, it, expect } from 'vitest';
import { readJson, readText, listFiles } from './helpers.js';

const LANGS = ['pl', 'de', 'en'];
const dicts = Object.fromEntries(LANGS.map((l) => [l, readJson(`lang/${l}.json`)]));
const keys = new Set(Object.keys(dicts.pl));

describe('pliki językowe', () => {
  it('pl, de i en mają identyczny zestaw kluczy', () => {
    for (const l of LANGS) expect(Object.keys(dicts[l]).sort(), l).toEqual([...keys].sort());
  });

  it('żadna wartość nie jest pusta', () => {
    for (const l of LANGS) {
      for (const [k, v] of Object.entries(dicts[l])) {
        expect(typeof v === 'string' && v.trim() !== '', `${l}:${k}`).toBe(true);
      }
    }
  });

  it('parametry {nazwa} są takie same we wszystkich językach', () => {
    const params = (s) => (s.match(/\{\w+\}/g) || []).sort().join(',');
    for (const k of keys) {
      expect(params(dicts.de[k]), `de:${k}`).toBe(params(dicts.pl[k]));
      expect(params(dicts.en[k]), `en:${k}`).toBe(params(dicts.pl[k]));
    }
  });
});

describe('użycie kluczy w kodzie', () => {
  it('każdy data-i18n i data-i18n-attr w index.html ma klucz', () => {
    const html = readText('index.html');
    const used = [
      ...[...html.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]),
      ...[...html.matchAll(/data-i18n-attr="([^"]+)"/g)].flatMap((m) => m[1].split(';').map((p) => p.split(':')[1].trim())),
    ];
    expect(used.length).toBeGreaterThan(10);
    expect(used.filter((k) => !keys.has(k))).toEqual([]);
  });

  it("każde t('…') z dosłownym kluczem w js/** ma klucz", () => {
    const missing = [];
    for (const file of listFiles('js', '.js')) {
      const src = readText(file)
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '');
      const literal = /\b(?:t|bindText\([^,]+,)\(?\s*'([a-z0-9_.]+)'/gi;
      for (const m of src.matchAll(literal)) if (!keys.has(m[1])) missing.push(`${file}: ${m[1]}`);
      for (const m of src.matchAll(/i18n:\s*\['([a-z0-9_.]+)'/gi)) if (!keys.has(m[1])) missing.push(`${file}: ${m[1]}`);
      for (const m of src.matchAll(/'(?:aria-label|title):([a-z0-9_.]+)'/gi)) if (!keys.has(m[1])) missing.push(`${file}: ${m[1]}`);
      // klucze składane z wartości wyliczanych (enum.*, error.*) sprawdza test poniżej
    }
    expect(missing).toEqual([]);
  });

  it('każdy nazwa_klucz w data/*.json ma tłumaczenie', () => {
    const trailers = readJson('data/trailers.json');
    const rules = readJson('data/rules.json');
    const need = [
      ...trailers.profile.filter((p) => p.nazwa_klucz).map((p) => p.nazwa_klucz),
      ...Object.values(rules.kraje).map((k) => k.nazwa_klucz),
    ];
    expect(need.length).toBeGreaterThan(5);
    expect(need.filter((k) => !keys.has(k))).toEqual([]);
  });

  it('kolumny i pola edytora mają tłumaczenia', async () => {
    const s = await import('../js/engine/schema.js');
    const need = [
      ...s.LIMITY_JEDNOSTKI.map(([k]) => `field.${k}`),
      ...['kod', 'poziom', 'para', 'kolejnosc_rozladunku', ...s.LIMITY_POZYCJI.map(([k]) => k), 'max_suma_wysokosci_pary_mm', 'szerokosc_przejazdu_mm', 'wysieg'].map(
        (c) => `col.${c}`,
      ),
    ];
    expect(need.filter((k) => !keys.has(k))).toEqual([]);
  });

  it('każda wartość wyliczana (poziom, typ, źródło, reguła, rodzaj zestawu, kod błędu) ma tłumaczenie', async () => {
    const s = await import('../js/engine/schema.js');
    const need = [
      ...s.ZRODLA.map((v) => `enum.zrodlo.${v}`),
      ...s.POZIOMY.map((v) => `enum.poziom.${v}`),
      ...s.TYPY_JEDNOSTEK.map((v) => `enum.typ.${v}`),
      ...s.REGULY_WYSOKICH.map((v) => `enum.regula.${v}`),
      ...s.RODZAJE_ZESTAWU.map((v) => `enum.rodzaj.${v}`),
      ...s.WYSIEGI.map((v) => `enum.wysieg.${v}`),
    ];
    // err() w schema.js rzuca wyjątek dla kodu spoza ERROR_CODES, więc ta lista jest pełna.
    for (const c of s.ERROR_CODES) need.push(`error.${c}`);
    expect(s.ERROR_CODES.length).toBeGreaterThan(15);
    expect(need.filter((k) => !keys.has(k))).toEqual([]);
  });

  it('klucze składane w imporcie i zleceniu (komunikaty, statusy, pola, jednostki) mają tłumaczenie', async () => {
    const { MSG_CODES, FLAGI } = await import('../js/import/order-rows.js');
    const { PARSE_ERRORS } = await import('../js/import/normalize.js');
    const slowniki = readJson('data/import.json');
    const need = [
      ...MSG_CODES.map((c) => `import.msg.${c}`),
      ...PARSE_ERRORS.map((c) => `import.msg.${c}`),
      ...['ok', 'ostrzezenie', 'blad', 'decyzja', 'pominiety'].map((s) => `import.status.${s}`),
      ...slowniki.pola.map((p) => `field.car.${p}`),
      ...FLAGI.flatMap((f) => [`order.flag_${f}`, `order.flag_short_${f}`]),
      ...['model', 'dlugosc', 'szerokosc', 'wysokosc_ef', 'masa', 'ilosc', 'flagi', 'akcje'].map((k) => `order.col.${k}`),
      ...['column', 'samples', 'field', 'unit', 'status', 'row', 'actions'].map((k) => `import.col.${k}`),
      ...['mm', 'cm', 'm', 'kg', 't'].map((u) => `unit.${u}`),
    ];
    expect(need.filter((k) => !keys.has(k))).toEqual([]);
  });
});
