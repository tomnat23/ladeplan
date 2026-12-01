// Ustawienia firmy i wybór lawet (E5): wartości domyślne z data/, walidacja zakresów, odporność na uszkodzony zapis.
import { describe, it, expect } from 'vitest';
import { readJson } from './helpers.js';
import {
  domyslneUstawienia,
  walidujUstawienia,
  wczytajUstawienia,
  zapiszUstawienia,
  wczytajWybor,
  zapiszWybor,
  rozwinLawety,
  SETTINGS_KEY,
  PLAN_KEY,
} from '../js/settings.js';

const rules = readJson('data/rules.json');
const zakresy = readJson('data/validation.json');
const profile = readJson('data/trailers.json').profile;

const pamiec = (start = {}) => {
  const m = new Map(Object.entries(start));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m };
};

describe('ustawienia firmy', () => {
  it('domyślne: pierwszy kraj z rules.json, limit firmowy z rules.json', () => {
    expect(domyslneUstawienia(rules)).toEqual({ kraj: 'DE', limit_firmowy_mm: 4000 });
  });

  it('limit w zakresie z validation.json – poza zakresem błąd', () => {
    expect(walidujUstawienia({ kraj: 'PL', limit_firmowy_mm: 4100 }, rules, zakresy).bledy).toEqual([]);
    const { bledy } = walidujUstawienia({ kraj: 'DE', limit_firmowy_mm: 5200 }, rules, zakresy);
    expect(bledy).toEqual([{ pole: 'limit_firmowy_mm', kod: 'out_of_range', params: { value: 5200, min: 3500, max: 4500 } }]);
    expect(walidujUstawienia({ kraj: 'DE', limit_firmowy_mm: 4000.5 }, rules, zakresy).bledy[0].kod).toBe('not_integer');
  });

  it('nieznany kraj → błąd', () => {
    expect(walidujUstawienia({ kraj: 'XX', limit_firmowy_mm: 4000 }, rules, zakresy).bledy[0]).toMatchObject({ pole: 'kraj', kod: 'country_unknown' });
  });

  it('zapis i odczyt', () => {
    const s = pamiec();
    zapiszUstawienia(s, { kraj: 'PL', limit_firmowy_mm: 4050 });
    expect(wczytajUstawienia(s, rules, zakresy)).toEqual({ kraj: 'PL', limit_firmowy_mm: 4050 });
  });

  it('uszkodzony albo błędny zapis → wartości domyślne', () => {
    expect(wczytajUstawienia(pamiec({ [SETTINGS_KEY]: '{zly json' }), rules, zakresy)).toEqual({ kraj: 'DE', limit_firmowy_mm: 4000 });
    expect(wczytajUstawienia(pamiec({ [SETTINGS_KEY]: '{"kraj":"DE","limit_firmowy_mm":99}' }), rules, zakresy)).toEqual({ kraj: 'DE', limit_firmowy_mm: 4000 });
    expect(wczytajUstawienia({ getItem: () => { throw new Error('brak'); } }, rules, zakresy)).toEqual({ kraj: 'DE', limit_firmowy_mm: 4000 });
  });
});

describe('wybór lawet do zlecenia', () => {
  it('domyślnie 1 × pierwszy profil', () => {
    expect(wczytajWybor(pamiec(), profile, zakresy)).toEqual([{ profilId: profile[0].id, ilosc: 1 }]);
  });

  it('zapis i odczyt; nieznane profile i złe ilości pomijane', () => {
    const s = pamiec();
    zapiszWybor(s, [{ profilId: 'rolfo-ego-539', ilosc: 2 }, { profilId: 'nie-ma', ilosc: 1 }, { profilId: 'lohr-eurolohr-200', ilosc: 0 }]);
    expect(wczytajWybor(s, profile, zakresy)).toEqual([{ profilId: 'rolfo-ego-539', ilosc: 2 }]);
    expect(JSON.parse(s.m.get(PLAN_KEY)).lawety).toHaveLength(3);
  });

  it('rozwinLawety: profil × ilość, w kolejności wyboru', () => {
    const l = rozwinLawety([{ profilId: 'lohr-eurolohr-200', ilosc: 2 }, { profilId: 'rolfo-ego-539', ilosc: 1 }], profile);
    expect(l.map((p) => p.id)).toEqual(['lohr-eurolohr-200', 'lohr-eurolohr-200', 'rolfo-ego-539']);
  });
});
