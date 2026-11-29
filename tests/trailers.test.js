import { describe, it, expect } from 'vitest';
import { readJson, fmt } from './helpers.js';
import { validateTrailers, findBareNumbers, ZRODLA } from '../js/engine/schema.js';

const data = readJson('data/trailers.json');
const zakresy = readJson('data/validation.json');

const allLimits = (node, path = '', out = []) => {
  if (Array.isArray(node)) node.forEach((v, i) => allLimits(v, `${path}.${i}`, out));
  else if (node && typeof node === 'object') {
    if ('wartosc' in node) out.push({ path, limit: node });
    else Object.entries(node).forEach(([k, v]) => allLimits(v, `${path}.${k}`, out));
  }
  return out;
};

describe('data/trailers.json', () => {
  it('przechodzi walidację schematu', () => {
    const errors = validateTrailers(data, zakresy);
    expect(errors, fmt(errors)).toEqual([]);
  });

  it('ma dokładnie 4 profile startowe', () => {
    expect(data.profile.map((p) => p.id)).toEqual([
      'lohr-eurolohr-200',
      'rolfo-ego-539',
      'kassbohrer-metago-pro',
      'ciagnik-naczepa-ogolny',
    ]);
  });

  it('nie ma żadnej „gołej” liczby – każdy limit jest obiektem z polem zrodlo', () => {
    expect(findBareNumbers(data)).toEqual([]);
  });

  it('każdy limit ma zrodlo z dozwolonej listy, a na starcie wszystkie to „szacunek”', () => {
    const limits = allLimits(data);
    expect(limits.length).toBeGreaterThan(100);
    for (const { path, limit } of limits) {
      expect(ZRODLA, path).toContain(limit.zrodlo);
      expect(limit.zrodlo, path).toBe('szacunek');
    }
  });

  it('każda pozycja ma limity długości, wysokości i masy', () => {
    for (const p of data.profile) {
      for (const j of p.jednostki) {
        for (const poz of j.pozycje) {
          for (const k of ['max_dlugosc_mm', 'max_wysokosc_mm', 'max_masa_kg']) {
            expect(poz[k]?.zrodlo, `${p.id}/${poz.kod}/${k}`).toBeTruthy();
          }
        }
      }
    }
  });

  it('Rolfo EGO 539 ma 3 000 kg na każdą platformę', () => {
    const rolfo = data.profile.find((p) => p.id === 'rolfo-ego-539');
    const masy = rolfo.jednostki.flatMap((j) => j.pozycje.map((p) => p.max_masa_kg.wartosc));
    expect(new Set(masy)).toEqual(new Set([3000]));
  });

  it('Eurolohr 200 ma łączną ładowność poniżej 20 t (przypadek 10× Tesla Model Y w E4)', () => {
    const lohr = data.profile.find((p) => p.id === 'lohr-eurolohr-200');
    const suma = lohr.jednostki.reduce((s, j) => s + j.ladownosc_kg.wartosc, 0);
    expect(suma).toBeLessThan(20000);
    expect(suma).toBeGreaterThan(15000);
  });

  it('ciągnik + naczepa ma masę ciągnika, a zestawy z przyczepą jej nie mają', () => {
    for (const p of data.profile) {
      if (p.rodzaj_zestawu === 'ciagnik_naczepa') expect(p.masa_ciagnika_kg.zrodlo).toBe('szacunek');
      else expect(p.masa_ciagnika_kg).toBeUndefined();
    }
  });

  it('reguła wysokich aut jest ustawiona osobno dla każdego profilu', () => {
    const reguly = new Set(data.profile.map((p) => p.regula_wysokich));
    expect(reguly.size).toBe(2);
  });
});
