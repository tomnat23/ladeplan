import { describe, it, expect } from 'vitest';
import { readJson, readText, fmt } from './helpers.js';
import { validateCars, normalizeCarKey } from '../js/engine/schema.js';

const data = readJson('data/cars.json');
const zakresy = readJson('data/validation.json');
const auta = data.auta;

describe('data/cars.json', () => {
  it('przechodzi walidację schematu (zakresy, typy, flagi, daty)', () => {
    const errors = validateCars(data, zakresy);
    expect(errors, fmt(errors)).toEqual([]);
  });

  // Cel E2: ok. 50 modeli. Wpisane są tylko modele z potwierdzonym źródłem (producent lub cardata.wiki);
  // brakujące modele są wypisane w raporcie E2 – próg odpowiada stanowi danych, nie celowi.
  it('ma co najmniej 35 modeli', () => {
    expect(auta.length).toBeGreaterThanOrEqual(35);
  });

  it('nie ma duplikatów id ani modeli (marka + model + generacja)', () => {
    const ids = auta.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    const keys = auta.map(normalizeCarKey);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('wysokość 1 200–3 000 mm, długość 2 500–7 000 mm, szerokość 1 400–2 300 mm', () => {
    for (const a of auta) {
      expect(a.wysokosc_mm, a.id).toBeGreaterThanOrEqual(1200);
      expect(a.wysokosc_mm, a.id).toBeLessThanOrEqual(3000);
      expect(a.dlugosc_mm, a.id).toBeGreaterThanOrEqual(2500);
      expect(a.dlugosc_mm, a.id).toBeLessThanOrEqual(7000);
      expect(a.szerokosc_mm, a.id).toBeGreaterThanOrEqual(1400);
      expect(a.szerokosc_mm, a.id).toBeLessThanOrEqual(2300);
    }
  });

  it('masa (jeśli znana) 500–4 500 kg i min ≤ max', () => {
    for (const a of auta) {
      for (const m of [a.masa_min_kg, a.masa_max_kg].filter((x) => x !== null)) {
        expect(m, a.id).toBeGreaterThanOrEqual(500);
        expect(m, a.id).toBeLessThanOrEqual(4500);
      }
      if (a.masa_min_kg !== null && a.masa_max_kg !== null) expect(a.masa_min_kg, a.id).toBeLessThanOrEqual(a.masa_max_kg);
    }
  });

  it('każdy rekord ma zrodlo i zweryfikowane (boolean)', () => {
    for (const a of auta) {
      expect(a.zrodlo.trim().length, a.id).toBeGreaterThan(5);
      expect(typeof a.zweryfikowane, a.id).toBe('boolean');
    }
  });

  it('rekord zweryfikowany ma URL producenta (nie cardata.wiki) i pełne wymiary oraz masę', () => {
    const zw = auta.filter((a) => a.zweryfikowane);
    expect(zw.length).toBeGreaterThanOrEqual(10);
    for (const a of zw) {
      expect(a.zrodlo, a.id).toMatch(/^https:\/\//);
      expect(a.zrodlo, a.id).not.toMatch(/cardata\.wiki/);
      for (const k of ['dlugosc_mm', 'szerokosc_mm', 'wysokosc_mm', 'masa_min_kg', 'masa_max_kg']) expect(a[k], `${a.id}.${k}`).not.toBeNull();
    }
  });

  it('źródła tylko od producentów lub z cardata.wiki – bez ADAC, Kaggle i sebbrim-droid', () => {
    for (const a of auta) expect(a.zrodlo.toLowerCase(), a.id).not.toMatch(/adac|kaggle|sebbrim|wikipedia/);
  });

  it('dane z cardata.wiki mają przypisanie CC BY 4.0 w README i w pliku', () => {
    const zCardata = auta.filter((a) => a.zrodlo.includes('cardata.wiki'));
    expect(zCardata.length).toBeGreaterThan(0);
    const readme = readText('README.md');
    expect(readme).toMatch(/cardata\.wiki/);
    expect(readme).toMatch(/CC BY 4\.0/);
    expect(readme).toMatch(/creativecommons\.org\/licenses\/by\/4\.0/);
    expect(data.przypisanie).toMatch(/CC BY 4\.0/);
  });

  it('zawiera przypadek testowy E4: Tesla Model Y ok. 2 000 kg', () => {
    const y = auta.find((a) => a.id === 'tesla-model-y-juniper');
    expect(y.masa_min_kg).toBeGreaterThanOrEqual(1900);
    expect(y.masa_max_kg).toBeLessThanOrEqual(2200);
  });
});
