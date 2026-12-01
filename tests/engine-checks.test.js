// Reguły twarde silnika (E4): auto na pozycji, stan lawety, ostrzeżenia. Limity tylko z data/*.json.
import { describe, it, expect } from 'vitest';
import { readJson } from './helpers.js';
import { kontekstKraju, sprawdzAutoNaPozycji, sprawdzPrzydzial, wysokoscCalkowita } from '../js/engine/checks.js';

const rules = readJson('data/rules.json');
const profile = Object.fromEntries(readJson('data/trailers.json').profile.map((p) => [p.id, p]));
const LOHR = profile['lohr-eurolohr-200'];
const ROLFO = profile['rolfo-ego-539'];
const KASS = profile['kassbohrer-metago-pro'];

const ctx = (kraj = 'DE', opcje = {}) => kontekstKraju(rules, kraj, opcje);
let nr = 0;
const car = (over = {}) => ({
  nr: (nr += 1),
  nazwa: 'Testauto',
  postoj: 1,
  trasa: '1',
  dlugosc_mm: 4500,
  szerokosc_mm: 1800,
  wysokosc_mm: 1500,
  masa_kg: 1500,
  box: false,
  niejezdne: false,
  szacunkowe: false,
  ...over,
});
const poz = (profil, kod) => {
  for (const j of profil.jednostki) {
    const p = j.pozycje.find((x) => x.kod === kod);
    if (p) return [p, j];
  }
  throw new Error(kod);
};
const naPozycji = (profil, kod, auto, c = ctx()) => sprawdzAutoNaPozycji(auto, ...poz(profil, kod), c);
const kody = (lista) => lista.map((r) => r.kod);

describe('kontekst kraju', () => {
  it('nieznany kraj → null (silnik zgłasza czytelny błąd zamiast wyjątku)', () => {
    expect(kontekstKraju(rules, 'XX', {})).toBeNull();
  });
  it('limit firmowy z rules.json, opcja nadpisuje (np. 4 080 mm ustawione przez firmę)', () => {
    expect(ctx().limitFirmowy).toBe(4000);
    expect(ctx('DE', { limit_firmowy_mm: 4080 }).limitFirmowy).toBe(4080);
    expect(ctx().limitPrawny).toBe(4000);
  });
});

describe('wysokość całkowita = platforma + auto (+ box)', () => {
  it('3,71 m na górnej pozycji przyczepy → OK', () => {
    expect(naPozycji(LOHR, 'R1', car({ wysokosc_mm: 1660 }))).toEqual([]);
    expect(wysokoscCalkowita(car({ wysokosc_mm: 1660 }), poz(LOHR, 'R1')[0], ctx())).toBe(3710);
  });

  it('4,03 m > 4,00 m → błąd z wartościami i pozycją', () => {
    const r = naPozycji(LOHR, 'R1', car({ nr: 4, wysokosc_mm: 1980 }));
    expect(r).toEqual([{ kod: 'height_total', params: { nr: 4, nazwa: 'Testauto', wysokosc_mm: 4030, limit_mm: 4000, pozycja: 'R1' } }]);
  });

  it('limit firmowy 4 080 mm: 4,06 m mieści się, 4,09 m nie', () => {
    const c = ctx('DE', { limit_firmowy_mm: 4080 });
    expect(naPozycji(LOHR, 'R1', car({ wysokosc_mm: 2010 }), c)).toEqual([]);
    expect(kody(naPozycji(LOHR, 'R1', car({ wysokosc_mm: 2040 }), c))).toEqual(['height_total']);
  });

  it('4,06 m przy limicie firmowym 4 080 → ostrzeżenie o limicie prawnym (§ 32 StVZO)', () => {
    const auto = car({ wysokosc_mm: 2010 });
    const { bledy, ostrzezenia } = sprawdzPrzydzial(LOHR, { R1: auto }, ctx('DE', { limit_firmowy_mm: 4080 }));
    expect(bledy).toEqual([]);
    expect(ostrzezenia).toContainEqual({
      kod: 'height_legal',
      params: { nr: auto.nr, nazwa: 'Testauto', wysokosc_mm: 4060, limit_mm: 4000, podstawa: '§ 32 StVZO', pozycja: 'R1' },
    });
  });

  it('dolna pozycja: wysokość auta ponad prześwit pod górną platformą', () => {
    expect(naPozycji(LOHR, 'R4', car({ wysokosc_mm: 1750 }))).toEqual([
      { kod: 'height_position', params: expect.objectContaining({ wysokosc_mm: 1750, limit_mm: 1700, pozycja: 'R4' }) },
    ]);
  });

  it('box dachowy (+400 mm z rules.json) → za wysoko na górną pozycję', () => {
    const tiguan = car({ wysokosc_mm: 1658, box: true });
    expect(naPozycji(LOHR, 'R1', tiguan)[0]).toMatchObject({ kod: 'height_total', params: { wysokosc_mm: 4108 } });
    expect(naPozycji(LOHR, 'R1', { ...tiguan, box: false })).toEqual([]);
  });
});

describe('długość i wysięg wg kraju', () => {
  it('pozycja bez wysięgu: auto dłuższe niż pozycja → błąd', () => {
    expect(naPozycji(LOHR, 'T4', car({ dlugosc_mm: 4900 }))).toEqual([
      { kod: 'length_position', params: expect.objectContaining({ dlugosc_mm: 4900, limit_mm: 4600, pozycja: 'T4' }) },
    ]);
  });

  it('DE: wysięg z tyłu 1,6 m > 1,5 m; PL: 2,0 m dozwolone', () => {
    const dlugie = car({ dlugosc_mm: 6400 });
    expect(naPozycji(LOHR, 'R3', dlugie)).toEqual([
      { kod: 'overhang_rear', params: expect.objectContaining({ wysieg_mm: 1600, limit_mm: 1500, pozycja: 'R3' }) },
    ]);
    expect(naPozycji(LOHR, 'R3', dlugie, ctx('PL'))).toEqual([]);
    expect(sprawdzPrzydzial(LOHR, { R3: dlugie }, ctx('PL')).bledy).toEqual([]);
  });

  it('DE krótka trasa (≤ 100 km): wysięg 2,0 m dozwolony, ale długość z ładunkiem nadal ≤ 20,75 m', () => {
    const c = ctx('DE', { krotka_trasa: true });
    expect(kody(naPozycji(LOHR, 'R3', car({ dlugosc_mm: 6800 })))).toEqual(['overhang_rear']);
    expect(sprawdzPrzydzial(LOHR, { R3: car({ dlugosc_mm: 6800 }) }, c).bledy).toEqual([]);
    expect(sprawdzPrzydzial(LOHR, { R3: car({ dlugosc_mm: 7300 }) }, c).bledy).toEqual([
      { kod: 'length_with_load', params: { dlugosc_mm: 21250, limit_mm: 20750 } },
    ]);
  });

  it('FR: wysięg z przodu niedozwolony', () => {
    expect(naPozycji(LOHR, 'T1', car({ dlugosc_mm: 4500 }), ctx('FR'))).toEqual([
      { kod: 'overhang_front', params: expect.objectContaining({ wysieg_mm: 200, limit_mm: 0, pozycja: 'T1' }) },
    ]);
  });

  it('FR: wysięg z tyłu bez osobnej granicy, ale długość z ładunkiem 20,35 m', () => {
    const auto = car({ dlugosc_mm: 6700 });
    expect(naPozycji(LOHR, 'R3', auto, ctx('FR'))).toEqual([]);
    expect(sprawdzPrzydzial(LOHR, { R3: auto }, ctx('FR')).bledy).toEqual([
      { kod: 'length_with_load', params: { dlugosc_mm: 20650, limit_mm: 20350 } },
    ]);
    expect(sprawdzPrzydzial(LOHR, { R3: auto }, ctx('PL')).bledy).toEqual([]);
  });
});

describe('masy', () => {
  it('masa na platformę (Rolfo: 3 000 kg)', () => {
    expect(naPozycji(ROLFO, 'T1', car({ masa_kg: 3100 }))).toEqual([
      { kod: 'mass_position', params: expect.objectContaining({ masa_kg: 3100, limit_kg: 3000, pozycja: 'T1' }) },
    ]);
  });

  it('ładowność ciężarówki przekroczona przy wolnej ładowności przyczepy', () => {
    const a = () => car({ masa_kg: 2400 });
    const { bledy } = sprawdzPrzydzial(LOHR, { T2: a(), T3: a(), T4: a(), R1: car() }, ctx());
    expect(bledy).toEqual([{ kod: 'unit_payload', params: { jednostka: '@engine.unit.ciezarowka', masa_kg: 7200, limit_kg: 6900 } }]);
  });

  it('ładowność przyczepy liczona osobno (suma zestawu zmieściłaby się)', () => {
    const a = () => car({ masa_kg: 2000 });
    const { bledy } = sprawdzPrzydzial(LOHR, { T2: car({ masa_kg: 2400 }), T4: car({ masa_kg: 2400 }), R4: a(), R5: a(), R6: a(), R1: a(), R2: a() }, ctx());
    expect(bledy).toEqual([{ kod: 'unit_payload', params: { jednostka: '@engine.unit.przyczepa', masa_kg: 10000, limit_kg: 9400 } }]);
  });

  it('DMC zestawu 40 t (Rolfo: masa własna 25,3 t + 12 aut)', () => {
    const kodyRolfo = ROLFO.jednostki.flatMap((j) => j.pozycje.map((p) => p.kod));
    const przydzial = Object.fromEntries(kodyRolfo.map((k) => [k, car({ masa_kg: 1350, wysokosc_mm: 1450, dlugosc_mm: 4100 })]));
    expect(sprawdzPrzydzial(ROLFO, przydzial, ctx()).bledy).toEqual([{ kod: 'gcw', params: { masa_kg: 41500, limit_kg: 40000 } }]);
  });
});

describe('para góra–dół', () => {
  it('suma wysokości pary przekroczona', () => {
    const { bledy } = sprawdzPrzydzial(LOHR, { R1: car({ wysokosc_mm: 1850 }), R4: car({ wysokosc_mm: 1600 }) }, ctx());
    expect(bledy).toEqual([{ kod: 'pair_height_sum', params: { pozycja: 'R1', para: 'R4', wysokosc_mm: 3450, limit_mm: 3400 } }]);
  });

  it('jedna pozycja pary pusta → bez limitu sumy', () => {
    expect(sprawdzPrzydzial(LOHR, { R1: car({ wysokosc_mm: 1850 }) }, ctx()).bledy).toEqual([]);
  });
});

describe('szerokość i ostrzeżenia', () => {
  it('szerokość > 1 950 mm → ostrzeżenie, nie błąd', () => {
    const tesla = car({ szerokosc_mm: 1982 });
    const w = sprawdzPrzydzial(LOHR, { R1: tesla }, ctx());
    expect(w.bledy).toEqual([]);
    expect(w.ostrzezenia).toContainEqual({ kod: 'wide_car', params: { nr: tesla.nr, nazwa: 'Testauto', szerokosc_mm: 1982, limit_mm: 1950 } });
  });

  it('szerokość > przejazd przyczepy Kässbohrer (2 000 mm) → błąd', () => {
    expect(naPozycji(KASS, 'A1', car({ szerokosc_mm: 2010 }))).toEqual([
      { kod: 'width_passage', params: expect.objectContaining({ szerokosc_mm: 2010, limit_mm: 2000, pozycja: 'A1' }) },
    ]);
    expect(naPozycji(KASS, 'A1', car({ szerokosc_mm: 1982 }))).toEqual([]);
  });

  it('auto > 4 500 kg → ostrzeżenie VDI 2700', () => {
    const ciezkie = car({ masa_kg: 4600 });
    expect(sprawdzPrzydzial(ROLFO, { T4: ciezkie }, ctx()).ostrzezenia).toContainEqual({
      kod: 'heavy_car',
      params: { nr: ciezkie.nr, nazwa: 'Testauto', masa_kg: 4600, limit_kg: 4500, podstawa: 'VDI 2700 Blatt 8.2' },
    });
  });

  it('auto niejezdne i dane szacunkowe → informacja w ostrzeżeniach', () => {
    const a = car({ niejezdne: true, szacunkowe: true });
    expect(kody(sprawdzPrzydzial(LOHR, { R1: a }, ctx()).ostrzezenia)).toEqual(['non_runner', 'estimated_data']);
  });
});

describe('kolejność rozładunku (LIFO)', () => {
  it('auto z postoju 2 bliżej rampy niż auto z postoju 1 → błąd', () => {
    const p2 = car({ postoj: 2 });
    const p1 = car({ postoj: 1 });
    expect(sprawdzPrzydzial(LOHR, { R3: p2, R5: p1 }, ctx()).bledy).toEqual([
      { kod: 'lifo', params: { nr: p2.nr, nazwa: 'Testauto', postoj: 2, pozycja: 'R3', nr_blokowany: p1.nr, postoj_blokowany: 1, pozycja_blokowana: 'R5' } },
    ]);
  });

  it('postój 1 bliżej rampy, postój 2 głębiej → OK; ten sam postój – dowolnie', () => {
    expect(sprawdzPrzydzial(LOHR, { R3: car({ postoj: 1 }), R5: car({ postoj: 2 }) }, ctx()).bledy).toEqual([]);
    expect(sprawdzPrzydzial(LOHR, { R3: car({ postoj: 2 }), R5: car({ postoj: 2 }) }, ctx()).bledy).toEqual([]);
  });
});
