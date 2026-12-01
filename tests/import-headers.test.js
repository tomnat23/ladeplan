// Nagłówki PL/DE/EN i podpowiedź mapowania kolumn.
import { describe, it, expect } from 'vitest';
import { readJson } from './helpers.js';
import { matchHeader, parseHeader, findHeaderRow, suggestMapping } from '../js/import/headers.js';

const sl = readJson('data/import.json');
const pola = (row) => suggestMapping(row, sl).map((m) => m.pole);

describe('rozpoznawanie nagłówków', () => {
  it.each([
    ['Model', 'model'],
    ['Modell', 'model'],
    ['Fahrzeug', 'model'],
    ['Marka + model', 'model'],
    ['Marke/Modell', 'model'],
    ['Marka', 'marka'],
    ['Hersteller', 'marka'],
    ['Make', 'marka'],
    ['Postój', 'postoj'],
    ['POSTOJ', 'postoj'],
    ['Nr postoju', 'postoj'],
    ['Entladestelle', 'postoj'],
    ['Stop', 'postoj'],
    ['Ilość', 'ilosc'],
    ['Anzahl', 'ilosc'],
    ['Qty', 'ilosc'],
    ['Höhe', 'wysokosc'],
    ['height', 'wysokosc'],
    ['Wysokość całkowita', 'wysokosc'],
    ['Länge (mm)', 'dlugosc'],
    ['Breite', 'szerokosc'],
    ['Leergewicht', 'masa'],
    ['Waga', 'masa'],
    ['Dachbox', 'box'],
    ['Box dachowy', 'box'],
    ['Dachreling', 'relingi'],
    ['Auto niejezdne', 'niejezdne'],
    ['nicht fahrbereit', 'niejezdne'],
    ['Non-runner', 'niejezdne'],
    ['Bemerkung', 'uwagi'],
  ])('%j → %s', (h, pole) => {
    expect(matchHeader(h, sl)?.pole).toBe(pole);
  });

  it('nieznana kolumna nie jest mapowana', () => {
    expect(matchHeader('Nr zlecenia', sl)).toBeNull();
    expect(matchHeader('Auftrag', sl)).toBeNull();
    expect(matchHeader('', sl)).toBeNull();
  });

  it.each([
    ['Wysokość [cm]', 'wysokosc', 'cm'],
    ['Höhe (m)', 'hohe', 'm'],
    ['Length mm', 'length', 'mm'],
    ['Masa (t)', 'masa', 't'],
    ['Gewicht in kg', 'gewicht', 'kg'],
  ])('jednostka w nagłówku %j', (h, key, unit) => {
    expect(parseHeader(h)).toEqual({ key, unit });
  });
});

describe('wiersz nagłówka i mapowanie', () => {
  it('pomija tytuł i puste wiersze nad tabelą', () => {
    const rows = [['Zlecenie testowe'], [], [null, null], ['Lp.', 'Model', 'Postój', 'Wysokość [m]'], [1, 'Golf', 1, '1,48']];
    expect(findHeaderRow(rows, sl)).toBe(3);
  });

  it('nagłówki polskie, niemieckie i angielskie dają to samo mapowanie', () => {
    expect(pola(['Model', 'Postój', 'Ilość', 'Wysokość', 'Masa'])).toEqual(['model', 'postoj', 'ilosc', 'wysokosc', 'masa']);
    expect(pola(['Modell', 'Entladestelle', 'Anzahl', 'Höhe', 'Gewicht'])).toEqual(['model', 'postoj', 'ilosc', 'wysokosc', 'masa']);
    expect(pola(['Model', 'Stop', 'Qty', 'Height', 'Weight'])).toEqual(['model', 'postoj', 'ilosc', 'wysokosc', 'masa']);
  });

  it('to samo pole w dwóch kolumnach → mapowana tylko lepiej pasująca', () => {
    expect(pola(['Auto', 'Model'])).toEqual([null, 'model']);
  });

  it('jednostka z nagłówka trafia do mapowania', () => {
    expect(suggestMapping(['Model', 'Długość [mm]', 'Höhe (cm)'], sl)).toEqual([
      { pole: 'model', unit: null },
      { pole: 'dlugosc', unit: 'mm' },
      { pole: 'wysokosc', unit: 'cm' },
    ]);
  });
});
