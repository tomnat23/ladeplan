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

  it('każdy limit ma zrodlo z dozwolonej listy; poza kalibracją z załadunków wszystkie to „szacunek”', () => {
    const limits = allLimits(data);
    expect(limits.length).toBeGreaterThan(100);
    for (const { path, limit } of limits) {
      expect(ZRODLA, path).toContain(limit.zrodlo);
      if (limit.zrodlo !== 'szacunek') {
        expect(limit.zrodlo, path).toBe('z_zaladunkow');
        expect(limit.uwaga, path).toBeTruthy();
      }
    }
  });

  it('kalibracja z praktyki: Eurolohr T4 – długość 4 600 mm (6x Model Y, 9x Octavia)', () => {
    const lohr = data.profile.find((p) => p.id === 'lohr-eurolohr-200');
    const t4 = lohr.jednostki[0].pozycje.find((p) => p.kod === 'T4');
    expect(t4.max_dlugosc_mm).toEqual({ wartosc: 4600, zrodlo: 'z_zaladunkow', uwaga: '6x Model Y + 9x Octavia nie wchodzi – praktyka dyspozytora' });
    const kalibrowane = allLimits(data).filter(({ limit }) => limit.zrodlo === 'z_zaladunkow');
    expect(kalibrowane.map(({ path }) => path)).toEqual(['.profile.0.jednostki.0.pozycje.3.max_dlugosc_mm']);
  });

  it('każda pozycja ma limity długości, wysokości i masy', () => {
    for (const p of data.profile) {
      for (const j of p.jednostki) {
        for (const poz of j.pozycje) {
          for (const k of ['max_dlugosc_mm', 'max_wysokosc_mm', 'max_masa_kg', 'wysokosc_pokladu_mm']) {
            expect(poz[k]?.zrodlo, `${p.id}/${poz.kod}/${k}`).toBeTruthy();
          }
        }
      }
    }
  });

  it('górne pozycje: platforma + maks. wysokość pozycji sięga linii 4,00 m (decyduje linia, nie konstrukcja)', () => {
    for (const p of data.profile) {
      for (const j of p.jednostki) {
        for (const poz of j.pozycje.filter((x) => x.poziom !== 'dol')) {
          if (p.id === 'kassbohrer-metago-pro' && poz.kod === 'M1') continue; // wysokość wjazdu 2 050 mm (dane producenta)
          expect(poz.wysokosc_pokladu_mm.wartosc + poz.max_wysokosc_mm.wartosc, `${p.id}/${poz.kod}`).toBeGreaterThanOrEqual(4000);
        }
      }
    }
  });

  it('pozycje skrajne mają oznaczony wysięg (przód / tył)', () => {
    const wysiegi = Object.fromEntries(
      data.profile.map((p) => [p.id, p.jednostki.flatMap((j) => j.pozycje.filter((x) => x.wysieg).map((x) => `${x.kod}:${x.wysieg}`))]),
    );
    expect(wysiegi).toEqual({
      'lohr-eurolohr-200': ['T1:przod', 'R3:tyl', 'R6:tyl'],
      'rolfo-ego-539': ['T1:przod', 'R4:tyl', 'R7:tyl'],
      'kassbohrer-metago-pro': ['M1:przod', 'A2:tyl', 'A4:tyl'],
      'ciagnik-naczepa-ogolny': ['N4:tyl', 'N8:tyl'],
    });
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

describe('zmiany użytkownika zapisane przed E4 (migracja)', () => {
  it('profil bez wysokości platformy i wysięgu dostaje je z danych domyślnych, zmiany zostają', async () => {
    const { mergeTrailerProfiles } = await import('../js/engine/trailers.js');
    const stary = structuredClone(data.profile[0]);
    for (const j of stary.jednostki) {
      for (const p of j.pozycje) {
        delete p.wysokosc_pokladu_mm;
        delete p.wysieg;
      }
    }
    stary.jednostki[0].ladownosc_kg = { wartosc: 7100, zrodlo: 'zmierzone' };
    const { profile, odrzucone } = mergeTrailerProfiles(data, { [stary.id]: stary }, zakresy);
    expect(odrzucone).toEqual([]);
    const p = profile[0];
    expect(p.zmieniony).toBe(true);
    expect(p.profil.jednostki[0].ladownosc_kg.wartosc).toBe(7100);
    expect(p.profil.jednostki[0].pozycje[0].wysokosc_pokladu_mm).toEqual(data.profile[0].jednostki[0].pozycje[0].wysokosc_pokladu_mm);
    expect(p.profil.jednostki[0].pozycje[0].wysieg).toBe('przod');
  });
});
