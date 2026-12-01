// „Wczytaj przykład” (E5): fikcyjne zlecenie 10 × Tesla Model Y na Eurolohr 200 → 6 wchodzi, 4 nie.
import { describe, it, expect } from 'vitest';
import { readJson } from './helpers.js';
import { pozycjeZPrzykladu } from '../js/result/example.js';
import { rozwinLawety } from '../js/settings.js';
import { planujZaladunek } from '../js/engine/plan.js';

const rules = readJson('data/rules.json');
const zakresy = readJson('data/validation.json');
const cars = readJson('data/cars.json').auta;
const profile = readJson('data/trailers.json').profile;
const przyklad = readJson('data/examples/przyklad_tesla_eurolohr.json');

describe('przykład Tesla / Eurolohr', () => {
  it('opisany jako fikcyjny, bez VIN i numerów rejestracyjnych', () => {
    expect(przyklad.fikcyjne).toBe(true);
    for (const a of przyklad.auta) expect(Object.keys(a).sort()).toEqual(['carId', 'ilosc', 'postoj', 'trasa']);
  });

  it('modele i profile istnieją w danych', () => {
    for (const a of przyklad.auta) expect(cars.some((c) => c.id === a.carId), a.carId).toBe(true);
    for (const l of przyklad.lawety) expect(profile.some((p) => p.id === l.profilId), l.profilId).toBe(true);
  });

  it('pozycje w kształcie zlecenia E3 (wymiary z bazy, masa maks.)', () => {
    const [p] = pozycjeZPrzykladu(przyklad, cars);
    expect(p).toMatchObject({
      carId: 'tesla-model-y-juniper',
      marka: 'Tesla',
      model: 'Model Y',
      dlugosc_mm: 4796,
      szerokosc_mm: 1982,
      wysokosc_mm: 1624,
      masa_kg: 2108,
      postoj: 1,
      trasa: 1,
      ilosc: 10,
      zrodlo_danych: 'baza',
      szacunkowe: false,
    });
  });

  it('silnik: nie mieści się – 6 wchodzi, 4 nie, każde z powodem', () => {
    const w = planujZaladunek(
      { auta: pozycjeZPrzykladu(przyklad, cars), lawety: rozwinLawety(przyklad.lawety, profile), kraj: przyklad.kraj },
      { rules, zakresy },
    );
    expect(w.status).toBe('nie_miesci_sie');
    expect(w.lawety[0].przydzial).toHaveLength(6);
    expect(w.nieprzydzielone).toHaveLength(4);
    expect(w.nieprzydzielone.every((n) => n.powody.length > 0)).toBe(true);
  });
});
