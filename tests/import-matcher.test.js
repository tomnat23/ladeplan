// Rozpoznawanie modeli z literówkami, aliasami marek i cyframi rzymskimi; wyszukiwarka z podpowiedziami.
import { describe, it, expect } from 'vitest';
import { makeCtx } from './import-ctx.js';
import { matchModel, searchCars, editDistance, nameTokens } from '../js/import/matcher.js';

const { index } = makeCtx();

describe('matchModel', () => {
  it.each([
    ['VW Golf VIII', 'vw-golf-8', 'dokladne'],
    ['Volkswagen Golf 8', 'vw-golf-8', 'dokladne'],
    ['golf', 'vw-golf-8', 'dokladne'],
    ['VW Tigaun', 'vw-tiguan-iii', 'przyblizone'], // przestawione litery
    ['Tiguan III', 'vw-tiguan-iii', 'dokladne'],
    ['Skoda Octavia', 'skoda-octavia-iv', 'dokladne'],
    ['ŠKODA OCTAVIA IV', 'skoda-octavia-iv', 'dokladne'],
    ['skoda octavia 4 combi', 'skoda-octavia-iv', 'dokladne'], // „combi” to słowo pomijane
    ['Octavai', 'skoda-octavia-iv', 'przyblizone'],
    ['vw id4', 'vw-id4', 'dokladne'],
    ['ID.4', 'vw-id4', 'dokladne'],
    ['Mercedes GLC', 'mercedes-glc-x254', 'dokladne'],
    ['MB GLC', 'mercedes-glc-x254', 'dokladne'],
    ['BMW 5er', 'bmw-5-g60', 'dokladne'],
    ['Toyota RAV 4', 'toyota-rav4-v', 'dokladne'],
    ['Tesla Model Y', 'tesla-model-y-juniper', 'dokladne'],
    ['  kuga  ', 'ford-kuga-iii', 'dokladne'],
    ['Volksagen Tiguan', 'vw-tiguan-iii', 'przyblizone'], // literówka w marce
    ['Hyundai Tuscon', 'hyundai-tucson-iv', 'przyblizone'],
  ])('%j → %s (%s)', (text, id, pewnosc) => {
    const m = matchModel(text, index);
    expect(m.car?.id).toBe(id);
    expect(m.pewnosc).toBe(pewnosc);
  });

  it('inna generacja niż w bazie → przybliżone z ostrzeżeniem', () => {
    const m = matchModel('VW Golf 7', index);
    expect(m.car.id).toBe('vw-golf-8');
    expect(m.pewnosc).toBe('przyblizone');
    expect(m.generacja_inna).toBe(true);
  });

  it('model spoza bazy → brak', () => {
    expect(matchModel('Lada Niva Legend', index).pewnosc).toBe('brak');
    expect(matchModel('', index).pewnosc).toBe('brak');
  });

  it('marka bez modelu nie zgaduje modelu, ale podsuwa auta tej marki', () => {
    const m = matchModel('VW ID', index);
    expect(m.car).toBeNull();
    expect(m.alternatywy.every((c) => c.marka === 'Volkswagen')).toBe(true);
    expect(m.alternatywy.length).toBeGreaterThan(3);
  });

  it('marka zawęża wynik: „Fiat 500” nie trafia w BMW serii 5', () => {
    expect(matchModel('Fiat 500', index).car.id).toBe('fiat-500-hybrid');
  });
});

describe('searchCars (podpowiedzi po wpisaniu)', () => {
  it('„tig” podpowiada Tiguana jako pierwszego', () => {
    expect(searchCars('tig', index)[0].id).toBe('vw-tiguan-iii');
  });
  it('sama marka pokazuje modele tej marki', () => {
    const ids = searchCars('mercedes', index).map((c) => c.id);
    expect(ids).toEqual(expect.arrayContaining(['mercedes-glc-x254', 'mercedes-eqs-suv-x296']));
  });
  it('literówka w prefiksie też znajduje model', () => {
    expect(searchCars('octva', index).map((c) => c.id)).toContain('skoda-octavia-iv');
  });
  it('puste zapytanie → brak podpowiedzi', () => expect(searchCars('  ', index)).toEqual([]));
});

describe('narzędzia', () => {
  it('editDistance liczy przestawienie liter jako 1', () => {
    expect(editDistance('tigaun', 'tiguan')).toBe(1);
    expect(editDistance('golf', 'golf')).toBe(0);
  });
  it('nameTokens: cyfry rzymskie, diakrytyki, separatory', () => {
    expect(nameTokens('Škoda Octavia IV (NX)')).toEqual(['skoda', 'octavia', '4', 'nx']);
    expect(nameTokens('ID.4')).toEqual(['id', '4']);
  });
});
