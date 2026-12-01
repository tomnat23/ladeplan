// Teksty powodów i ostrzeżeń silnika w PL/DE/EN: liczby w metrach i kilogramach wg języka.
import { describe, it, expect } from 'vitest';
import { readJson } from './helpers.js';
import { formatujParametry, tekstKomunikatu, KODY_POWODOW, KODY_OSTRZEZEN, KODY_BLEDOW, STATUSY } from '../js/engine/format.js';
import { planujZaladunek } from '../js/engine/plan.js';
import { TYPY_JEDNOSTEK } from '../js/engine/schema.js';

const slowniki = { pl: readJson('lang/pl.json'), de: readJson('lang/de.json'), en: readJson('lang/en.json') };
const tekst = (lang, kom, rodzaj) => tekstKomunikatu(kom, rodzaj, slowniki[lang], lang);

const wysoko = { kod: 'height_total', params: { nr: 4, nazwa: 'Volkswagen Tiguan III', wysokosc_mm: 4030, limit_mm: 4000, pozycja: 'R1' } };
const prawny = { kod: 'height_legal', params: { nr: 1, nazwa: 'Test', wysokosc_mm: 4060, limit_mm: 4000, podstawa: '§ 32 StVZO', pozycja: 'R1' } };
const ladownosc = { kod: 'unit_payload', params: { nr: 8, nazwa: 'Tesla Model Y', jednostka: '@engine.unit.przyczepa', masa_kg: 10540, limit_kg: 9400 } };

describe('formatowanie liczb', () => {
  it('mm → metry z 2 miejscami, separator dziesiętny wg języka; kg z separatorem tysięcy', () => {
    const p = { wysokosc_mm: 4030, masa_kg: 2108, nr: 4, pozycja: 'R1' };
    expect(formatujParametry(p, 'pl')).toEqual({ wysokosc_mm: '4,03 m', masa_kg: '2 108 kg', nr: 4, pozycja: 'R1' });
    expect(formatujParametry(p, 'de')).toEqual({ wysokosc_mm: '4,03 m', masa_kg: '2.108 kg', nr: 4, pozycja: 'R1' });
    expect(formatujParametry(p, 'en')).toEqual({ wysokosc_mm: '4.03 m', masa_kg: '2,108 kg', nr: 4, pozycja: 'R1' });
  });

  it('długość zestawu i wysięg 0', () => {
    expect(formatujParametry({ dlugosc_mm: 20750, limit_mm: 0 }, 'pl')).toEqual({ dlugosc_mm: '20,75 m', limit_mm: '0,00 m' });
  });
});

describe('teksty komunikatów', () => {
  it('PL: wysokość z numerem i nazwą auta', () => {
    expect(tekst('pl', wysoko, 'reason')).toBe('Auto 4 (Volkswagen Tiguan III): wysokość 4,03 m > 4,00 m (pozycja R1)');
  });

  it('DE i EN', () => {
    expect(tekst('de', wysoko, 'reason')).toBe('Fahrzeug 4 (Volkswagen Tiguan III): Höhe 4,03 m > 4,00 m (Position R1)');
    expect(tekst('en', wysoko, 'reason')).toBe('Car 4 (Volkswagen Tiguan III): height 4.03 m > 4.00 m (position R1)');
  });

  it('ostrzeżenie o limicie prawnym (§ 32 StVZO) w trzech językach', () => {
    expect(tekst('pl', prawny, 'warning')).toBe('Auto 1 (Test): 4,06 m – powyżej limitu prawnego 4,00 m (§ 32 StVZO)');
    expect(tekst('de', prawny, 'warning')).toBe('Fahrzeug 1 (Test): 4,06 m – über der gesetzlichen Höchsthöhe 4,00 m (§ 32 StVZO)');
    expect(tekst('en', prawny, 'warning')).toBe('Car 1 (Test): 4.06 m – above the legal limit of 4.00 m (§ 32 StVZO)');
  });

  it('zagnieżdżony klucz (jednostka) też jest tłumaczony', () => {
    expect(tekst('pl', ladownosc, 'reason')).toBe('Auto 8 (Tesla Model Y): ładowność (przyczepa) 10 540 kg > 9 400 kg');
    expect(tekst('de', ladownosc, 'reason')).toBe('Fahrzeug 8 (Tesla Model Y): Nutzlast (Anhänger) 10.540 kg > 9.400 kg');
  });

  it('komunikat bez auta (stan lawety) – bez przedrostka', () => {
    expect(tekst('pl', { kod: 'gcw', params: { masa_kg: 41500, limit_kg: 40000 } }, 'reason')).toBe('masa zestawu 41 500 kg > DMC 40 000 kg');
  });
});

describe('kompletność tłumaczeń kodów silnika', () => {
  it('każdy kod powodu, ostrzeżenia, błędu i status ma klucz w pl/de/en', () => {
    const need = [
      'engine.car',
      'engine.label.plan_orientacyjny',
      ...KODY_POWODOW.map((k) => `engine.reason.${k}`),
      ...KODY_OSTRZEZEN.map((k) => `engine.warning.${k}`),
      ...KODY_BLEDOW.map((k) => `engine.error.${k}`),
      ...STATUSY.map((k) => `engine.status.${k}`),
      ...TYPY_JEDNOSTEK.map((k) => `engine.unit.${k}`),
    ];
    for (const lang of ['pl', 'de', 'en']) expect(need.filter((k) => !(k in slowniki[lang])), lang).toEqual([]);
  });

  it('silnik zgłasza tylko kody z tych list', () => {
    const rules = readJson('data/rules.json');
    const zakresy = readJson('data/validation.json');
    const P = readJson('data/trailers.json').profile;
    const a = (o) => ({ marka: 'X', model: 'Y', dlugosc_mm: 4500, szerokosc_mm: 1990, wysokosc_mm: 1500, masa_kg: 2108, postoj: 1, ilosc: 1, niejezdne: true, szacunkowe: true, ...o });
    const wyniki = [
      planujZaladunek({ auta: [a({ ilosc: 12 }), a({ masa_kg: null }), a({ trasa: 2 })], lawety: [P[0], {}], kraj: 'DE' }, { rules, zakresy }),
      planujZaladunek({ auta: [], lawety: [], kraj: 'XX' }, { rules, zakresy }),
      planujZaladunek({ auta: [a({ wysokosc_mm: 2010 })], lawety: [P[0]], kraj: 'DE', opcje: { limit_firmowy_mm: 4080 } }, { rules, zakresy }),
    ];
    for (const w of wyniki) {
      expect(STATUSY).toContain(w.status);
      for (const b of w.bledy) expect(KODY_BLEDOW).toContain(b.kod);
      for (const o of w.ostrzezenia) expect(KODY_OSTRZEZEN).toContain(o.kod);
      for (const n of w.nieprzydzielone) for (const p of n.powody) expect(KODY_POWODOW).toContain(p.kod);
    }
  });
});
