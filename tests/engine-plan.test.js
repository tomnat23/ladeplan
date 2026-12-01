// Heurystyka przydziału i wynik planu (E4): podział na lawety i trasy, LIFO, reguła wysokich, błędy danych.
import { describe, it, expect } from 'vitest';
import { readJson } from './helpers.js';
import { planujZaladunek } from '../js/engine/plan.js';
import { kontekstKraju, sprawdzPrzydzial } from '../js/engine/checks.js';

const rules = readJson('data/rules.json');
const zakresy = readJson('data/validation.json');
const cars = Object.fromEntries(readJson('data/cars.json').auta.map((c) => [c.id, c]));
const P = Object.fromEntries(readJson('data/trailers.json').profile.map((p) => [p.id, p]));
const LOHR = P['lohr-eurolohr-200'];
const ROLFO = P['rolfo-ego-539'];
const KASS = P['kassbohrer-metago-pro'];
const dane = { rules, zakresy };

// Pozycja zlecenia w kształcie z E3 (js/import/order-rows.js).
const z = (id, over = {}) => {
  const c = cars[id];
  return {
    carId: id,
    marka: c.marka,
    model: c.model,
    generacja: c.generacja,
    dlugosc_mm: c.dlugosc_mm,
    szerokosc_mm: c.szerokosc_mm,
    wysokosc_mm: c.wysokosc_mm,
    masa_kg: c.masa_max_kg,
    postoj: 1,
    ilosc: 1,
    box: false,
    relingi: false,
    niejezdne: false,
    szacunkowe: !c.zweryfikowane,
    ...over,
  };
};
const reczne = (over) => ({ carId: null, marka: 'Test', model: 'Auto', generacja: '', dlugosc_mm: 4500, szerokosc_mm: 1800, wysokosc_mm: 1500, masa_kg: 1500, postoj: 1, ilosc: 1, box: false, ...over });
const plan = (auta, lawety, kraj = 'DE', opcje = {}) => planujZaladunek({ auta, lawety, kraj, opcje }, dane);
const przydzielone = (wynik) => wynik.lawety.flatMap((l) => l.przydzial.map((x) => x.auto));
const nrNaLawecie = (l) => l.przydzial.map((x) => x.auto.nr).sort((a, b) => a - b);
const jakoMapa = (l) => Object.fromEntries(l.przydzial.map((x) => [x.pozycja, x.auto]));

describe('praktyka dyspozytora: 10 × Tesla Model Y na Eurolohr 200 → wchodzi 6', () => {
  const w = plan([z('tesla-model-y-juniper', { ilosc: 10 })], [LOHR]);
  const nazwa = 'Tesla Model Y Juniper (lifting 2025)';

  it('wchodzi 6, 4 nie wchodzą, mimo 4 wolnych pozycji', () => {
    expect(w.status).toBe('nie_miesci_sie');
    expect(przydzielone(w).map((a) => a.nr).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(w.lawety[0].wolne_pozycje).toEqual(['T1', 'T4', 'R1', 'R2']);
  });

  it('każde auto, które nie weszło, ma własny, konkretny powód (inna wolna pozycja)', () => {
    expect(w.nieprzydzielone.map((n) => [n.auto.nr, n.powody])).toEqual([
      [7, [{ kod: 'length_position', params: { nr: 7, nazwa, dlugosc_mm: 4796, limit_mm: 4600, pozycja: 'T4' } }]],
      [8, [{ kod: 'unit_payload', params: { nr: 8, nazwa, jednostka: '@engine.unit.przyczepa', masa_kg: 10540, limit_kg: 9400, pozycja: 'R1' } }]],
      [9, [{ kod: 'unit_payload', params: { nr: 9, nazwa, jednostka: '@engine.unit.przyczepa', masa_kg: 10540, limit_kg: 9400, pozycja: 'R2' } }]],
      [
        10,
        [
          { kod: 'height_total', params: { nr: 10, nazwa, wysokosc_mm: 4024, limit_mm: 4000, pozycja: 'T1' } },
          { kod: 'mass_position', params: { nr: 10, nazwa, masa_kg: 2108, limit_kg: 2000, pozycja: 'T1' } },
        ],
      ],
    ]);
  });

  it('przydział nie łamie żadnej reguły, etykieta „plan orientacyjny”', () => {
    expect(sprawdzPrzydzial(LOHR, jakoMapa(w.lawety[0]), kontekstKraju(rules, 'DE')).bledy).toEqual([]);
    expect(w.etykieta).toBe('plan_orientacyjny');
  });
});

describe('praktyka dyspozytora: 9 × Škoda Octavia IV na Eurolohr 200 → wchodzi 8', () => {
  const w = plan([z('skoda-octavia-iv', { ilosc: 9 })], [LOHR]);

  it('wchodzi 8, 1 nie wchodzi', () => {
    expect(w.status).toBe('nie_miesci_sie');
    expect(przydzielone(w).map((a) => a.nr).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(w.nieprzydzielone.map((n) => n.auto.nr)).toEqual([9]);
  });

  it('konkretny powód: długość 4,71 m > 4,60 m na pozycji T4 (limit z załadunków)', () => {
    expect(w.nieprzydzielone[0].powody).toEqual([
      { kod: 'length_position', params: { nr: 9, nazwa: 'Škoda Octavia IV (NX)', dlugosc_mm: 4709, limit_mm: 4600, pozycja: 'T4' } },
    ]);
  });

  it('przydział nie łamie żadnej reguły', () => {
    expect(sprawdzPrzydzial(LOHR, jakoMapa(w.lawety[0]), kontekstKraju(rules, 'DE')).bledy).toEqual([]);
  });
});

describe('wysokość i box dachowy', () => {
  it('Tiguan z boxem: na Kässbohrerze tylko dolna pozycja przyczepy (A3/A4)', () => {
    const w = plan([z('vw-tiguan-iii', { box: true })], [KASS]);
    expect(w.status).toBe('miesci_sie');
    expect(['A3', 'A4']).toContain(w.lawety[0].przydzial[0].pozycja);
  });

  it('Tiguan z boxem na Eurolohr → nie mieści się, powód: wysokość 4,11 m > 4,00 m', () => {
    const w = plan([z('vw-tiguan-iii', { box: true })], [LOHR]);
    expect(w.status).toBe('nie_miesci_sie');
    expect(w.nieprzydzielone[0].powody[0]).toMatchObject({ kod: 'height_total', params: { nr: 1, wysokosc_mm: 4108, limit_mm: 4000 } });
  });

  it('limit firmowy 4 080 mm: auto do 4,06 m mieści się z ostrzeżeniem, 4,09 m nie', () => {
    const ok = plan([reczne({ wysokosc_mm: 2010 })], [LOHR], 'DE', { limit_firmowy_mm: 4080 });
    expect(ok.status).toBe('miesci_sie');
    expect(ok.ostrzezenia).toContainEqual(expect.objectContaining({ kod: 'height_legal', params: expect.objectContaining({ wysokosc_mm: 4060, limit_mm: 4000 }) }));
    const za = plan([reczne({ wysokosc_mm: 2040 })], [LOHR], 'DE', { limit_firmowy_mm: 4080 });
    expect(za.status).toBe('nie_miesci_sie');
    expect(za.nieprzydzielone[0].powody[0]).toMatchObject({ kod: 'height_total', params: { wysokosc_mm: 4090, limit_mm: 4080 } });
  });

  it('bez ustawienia firmy (4 000 mm) to samo auto 4,06 m nie mieści się', () => {
    expect(plan([reczne({ wysokosc_mm: 2010 })], [LOHR]).status).toBe('nie_miesci_sie');
  });
});

describe('ostrzeżenia w wyniku', () => {
  it('auto za szerokie (Tesla 1 982 mm) → mieści się z ostrzeżeniem', () => {
    const w = plan([z('tesla-model-y-juniper')], [LOHR]);
    expect(w.status).toBe('miesci_sie');
    expect(w.ostrzezenia.map((o) => o.kod)).toContain('wide_car');
    expect(w.lawety[0].ostrzezenia.map((o) => o.kod)).toContain('wide_car');
  });
});

describe('liczba aut i pozycji', () => {
  it('10 aut na 10 pozycji → mieści się, brak wolnych pozycji', () => {
    const w = plan([z('vw-golf-8', { ilosc: 10 })], [LOHR]);
    expect(w.status).toBe('miesci_sie');
    expect(w.lawety[0].wolne_pozycje).toEqual([]);
    expect(w.nieprzydzielone).toEqual([]);
  });

  it('więcej aut niż pozycji → lista aut, które nie weszły (powód: brak wolnej pozycji)', () => {
    const w = plan([z('vw-golf-8', { ilosc: 12 })], [LOHR]);
    expect(w.status).toBe('nie_miesci_sie');
    expect(przydzielone(w)).toHaveLength(10);
    expect(w.nieprzydzielone.map((n) => n.auto.nr)).toEqual([11, 12]);
    expect(w.nieprzydzielone[0].powody).toEqual([{ kod: 'no_free_position', params: { nr: 11, nazwa: 'Volkswagen Golf 8 (lifting 2024)' } }]);
  });

  it('ilość 3 → Auto 1–3, następna pozycja zlecenia numerowana dalej', () => {
    const w = plan([z('vw-golf-8', { ilosc: 3 }), z('skoda-fabia-iv')], [LOHR]);
    expect(przydzielone(w).map((a) => [a.nr, a.nazwa]).sort((a, b) => a[0] - b[0])).toEqual([
      [1, 'Volkswagen Golf 8 (lifting 2024)'],
      [2, 'Volkswagen Golf 8 (lifting 2024)'],
      [3, 'Volkswagen Golf 8 (lifting 2024)'],
      [4, 'Škoda Fabia IV'],
    ]);
  });
});

describe('podział na lawety i trasy', () => {
  it('9 aut, 2 lawety, 2 trasy → każda trasa na osobnej lawecie, wszystko się mieści', () => {
    const auta = [
      z('vw-golf-8', { trasa: 'A', postoj: 1, ilosc: 3 }),
      z('skoda-octavia-iv', { trasa: 'A', postoj: 2, ilosc: 2 }),
      z('toyota-corolla-e21', { trasa: 'B', postoj: 3, ilosc: 2 }),
      z('renault-clio-vi', { trasa: 'B', postoj: 4, ilosc: 2 }),
    ];
    const w = plan(auta, [LOHR, KASS]);
    expect(w.status).toBe('miesci_sie');
    expect(w.lawety).toHaveLength(2);
    const trasy = w.lawety.map((l) => [l.trasa, nrNaLawecie(l)]);
    expect(trasy).toContainEqual(['A', [1, 2, 3, 4, 5]]);
    expect(trasy).toContainEqual(['B', [6, 7, 8, 9]]);
    for (const l of w.lawety) expect(new Set(l.przydzial.map((x) => x.auto.trasa)).size).toBe(1);
  });

  it('postój nie jest dzielony między lawety bez potrzeby', () => {
    const auta = [z('vw-golf-8', { postoj: 1, ilosc: 4 }), z('vw-polo-vi', { postoj: 2, ilosc: 4 }), z('skoda-fabia-iv', { postoj: 3, ilosc: 4 })];
    const w = plan(auta, [LOHR, KASS]);
    expect(w.status).toBe('miesci_sie');
    for (const postoj of [1, 2, 3]) {
      const lawetyPostoju = w.lawety.filter((l) => l.przydzial.some((x) => x.auto.postoj === postoj));
      expect(lawetyPostoju, `postój ${postoj}`).toHaveLength(1);
    }
  });

  it('postój większy niż laweta jest dzielony', () => {
    const w = plan([z('vw-up', { ilosc: 12 })], [KASS, KASS]);
    expect(w.status).toBe('miesci_sie');
    expect(w.lawety.map((l) => l.przydzial.length).sort()).toEqual([3, 9]);
  });

  it('więcej tras niż lawet → trasa bez lawety na liście z powodem', () => {
    const w = plan([z('vw-golf-8', { trasa: 'A', ilosc: 3 }), z('vw-polo-vi', { trasa: 'B', ilosc: 2 })], [LOHR]);
    expect(w.status).toBe('nie_miesci_sie');
    expect(w.lawety[0].trasa).toBe('A');
    expect(w.nieprzydzielone.map((n) => n.powody[0])).toEqual([
      { kod: 'no_trailer_for_route', params: { nr: 4, nazwa: 'Volkswagen Polo VI', trasa: 'B' } },
      { kod: 'no_trailer_for_route', params: { nr: 5, nazwa: 'Volkswagen Polo VI', trasa: 'B' } },
    ]);
  });

  it('auta, które nie weszły na pierwszą lawetę z powodu masy, jadą drugą lawetą tej samej trasy', () => {
    const w = plan([z('tesla-model-y-juniper', { ilosc: 10 })], [LOHR, LOHR]);
    expect(w.status).toBe('miesci_sie');
    expect(przydzielone(w)).toHaveLength(10);
  });
});

describe('kolejność rozładunku (LIFO)', () => {
  const auta = [
    z('vw-golf-8', { postoj: 1, ilosc: 3 }),
    z('skoda-fabia-iv', { postoj: 2, ilosc: 3 }), // postoje 1–2 stoją na przyczepie: suma mas musi zmieścić się w 9 400 kg
    z('toyota-corolla-e21', { postoj: 3, ilosc: 3 }),
  ];

  it.each([[LOHR], [ROLFO], [KASS]])('%s: auto z postoju 1 nie blokuje auta z postoju 2 (ostatni postój najgłębiej)', (profil) => {
    const w = plan(auta, [profil]);
    expect(w.status).toBe('miesci_sie');
    const l = w.lawety[0];
    for (const a of l.przydzial) {
      for (const b of l.przydzial) {
        if (a.auto.postoj < b.auto.postoj) expect(a.kolejnosc_rozladunku).toBeLessThan(b.kolejnosc_rozladunku);
      }
    }
    expect(sprawdzPrzydzial(profil, jakoMapa(l), kontekstKraju(rules, 'DE')).bledy).toEqual([]);
  });

  it('postój podany w odwrotnej kolejności w zleceniu → ten sam porządek na lawecie', () => {
    const w = plan([...auta].reverse(), [LOHR]);
    const l = w.lawety[0];
    const kol = (postoj) => l.przydzial.filter((x) => x.auto.postoj === postoj).map((x) => x.kolejnosc_rozladunku);
    expect(Math.max(...kol(1))).toBeLessThan(Math.min(...kol(2)));
    expect(Math.max(...kol(2))).toBeLessThan(Math.min(...kol(3)));
  });
});

describe('reguła wysokich aut wg profilu', () => {
  const poziom = (w) => w.lawety[0].przydzial[0].poziom;

  it('Eurolohr (wysokie_na_gore): wysokie auto na górę, niskie na dół', () => {
    expect(poziom(plan([z('skoda-enyaq-i')], [LOHR]))).toBe('gora');
    expect(poziom(plan([z('vw-golf-8')], [LOHR]))).toBe('dol');
  });

  it('Rolfo (ciezkie_na_dol): ciężkie auto na dół, lekkie na górę', () => {
    expect(poziom(plan([z('skoda-enyaq-i')], [ROLFO]))).toBe('dol');
    expect(poziom(plan([z('vw-golf-8')], [ROLFO]))).not.toBe('dol');
  });
});

describe('błędy danych: czytelny komunikat zamiast wyjątku', () => {
  it('0 aut', () => {
    const w = plan([], [LOHR]);
    expect(w).toMatchObject({ status: 'blad_danych', etykieta: 'plan_orientacyjny', bledy: [{ kod: 'no_cars', params: {} }] });
  });

  it('0 lawet', () => {
    const w = plan([z('vw-golf-8')], []);
    expect(w.status).toBe('blad_danych');
    expect(w.bledy.map((b) => b.kod)).toEqual(['no_trailers']);
    expect(w.nieprzydzielone).toHaveLength(1);
  });

  it('pusty profil lawety → błąd z nazwą, pozostałe lawety planowane', () => {
    const w = plan([z('vw-golf-8')], [{}, LOHR]);
    expect(w.bledy).toEqual([{ kod: 'trailer_invalid', params: { nr: 1, nazwa: '?', liczba: expect.any(Number) } }]);
    expect(przydzielone(w)).toHaveLength(1);
    expect(w.status).toBe('blad_danych');
  });

  it('auto bez masy → błąd z numerem auta i polem; reszta zlecenia planowana', () => {
    const w = plan([reczne({ masa_kg: null }), z('vw-golf-8')], [LOHR]);
    expect(w.bledy).toEqual([{ kod: 'car_missing_value', params: { nr: 1, nazwa: 'Test Auto', pole: '@field.car.masa' } }]);
    expect(przydzielone(w).map((a) => a.nr)).toEqual([2]);
  });

  it('nieznany profil kraju', () => {
    const w = plan([z('vw-golf-8')], [LOHR], 'XX');
    expect(w.status).toBe('blad_danych');
    expect(w.bledy).toEqual([{ kod: 'country_unknown', params: { kraj: 'XX' } }]);
  });

  it('brak danych wejściowych w ogóle → nie rzuca wyjątku', () => {
    expect(() => planujZaladunek(undefined, dane)).not.toThrow();
    expect(planujZaladunek(undefined, dane).etykieta).toBe('plan_orientacyjny');
  });
});

describe('stabilność', () => {
  const mix = [
    z('vw-golf-8', { postoj: 1, ilosc: 2 }),
    z('tesla-model-y-juniper', { postoj: 1 }),
    z('skoda-kodiaq-ii', { postoj: 2, ilosc: 2 }),
    z('bmw-ix-i20', { postoj: 2 }),
    z('vw-up', { postoj: 3, ilosc: 3 }),
    z('toyota-rav4-v', { postoj: 3, ilosc: 2 }),
    z('vw-tiguan-iii', { postoj: 4, box: true }),
  ];

  it('wynik jest deterministyczny', () => {
    expect(plan(mix, [ROLFO])).toEqual(plan(mix, [ROLFO]));
  });

  it('12 aut na Rolfo w mniej niż 1 s, przydział zgodny z regułami', () => {
    const t0 = performance.now();
    const w = plan(mix, [ROLFO]);
    expect(performance.now() - t0).toBeLessThan(1000);
    expect(przydzielone(w).length + w.nieprzydzielone.length).toBe(12);
    expect(sprawdzPrzydzial(ROLFO, jakoMapa(w.lawety[0]), kontekstKraju(rules, 'DE')).bledy).toEqual([]);
  });
});
