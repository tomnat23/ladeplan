// Ekran wyniku (E5): stan edytowalny planu, ręczna korekta i ponowne sprawdzenie (silnik bez zmian).
import { describe, it, expect } from 'vitest';
import { readJson } from './helpers.js';
import { planujZaladunek } from '../js/engine/plan.js';
import { kontekstKraju } from '../js/engine/checks.js';
import { budujStan, przesun, przelicz, noweBledy, noweOstrzezenia, grupujKomunikaty, paskiMasy, autaNaLawecie, KODY_UI } from '../js/result/model.js';
import { KODY_POWODOW, KODY_OSTRZEZEN, STATUSY } from '../js/engine/format.js';

const rules = readJson('data/rules.json');
const zakresy = readJson('data/validation.json');
const cars = Object.fromEntries(readJson('data/cars.json').auta.map((c) => [c.id, c]));
const P = Object.fromEntries(readJson('data/trailers.json').profile.map((p) => [p.id, p]));
const LOHR = P['lohr-eurolohr-200'];
const ctx = kontekstKraju(rules, 'DE');

const z = (id, over = {}) => {
  const c = cars[id];
  return {
    carId: id, marka: c.marka, model: c.model, generacja: c.generacja,
    dlugosc_mm: c.dlugosc_mm, szerokosc_mm: c.szerokosc_mm, wysokosc_mm: c.wysokosc_mm, masa_kg: c.masa_max_kg,
    postoj: 1, ilosc: 1, box: false, relingi: false, niejezdne: false, szacunkowe: !c.zweryfikowane, ...over,
  };
};
const start = (auta, lawety) => {
  const wynik = planujZaladunek({ auta, lawety, kraj: 'DE' }, { rules, zakresy });
  return { wynik, stan: budujStan(wynik, lawety) };
};
const kodyBledow = (p) => p.lawety.flatMap((l) => l.bledy.map((b) => b.kod));

describe('budujStan + przelicz – 10 × Tesla Model Y na Eurolohr 200', () => {
  const { wynik, stan } = start([z('tesla-model-y-juniper', { ilosc: 10 })], [LOHR]);
  const p = przelicz(stan, ctx);

  it('bez zmian: wynik taki sam jak z silnika (6 wchodzi, 4 nie, te same powody)', () => {
    expect(p.status).toBe('nie_miesci_sie');
    expect(autaNaLawecie(stan.lawety[0]).map((a) => a.nr).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(p.nieprzydzielone.map((n) => [n.auto.nr, n.powody])).toEqual(wynik.nieprzydzielone.map((n) => [n.auto.nr, n.powody]));
    expect(p.lawety[0].bledy).toEqual([]);
    expect(p.lawety[0].wolne_pozycje).toEqual(['T1', 'T4', 'R1', 'R2']);
  });

  it('paski masy: ciężarówka i przyczepa osobno, bez przekroczenia', () => {
    const paski = p.lawety[0].paski;
    expect(paski.map((x) => x.typ)).toEqual(['ciezarowka', 'przyczepa']);
    expect(paski.every((x) => !x.przekroczona)).toBe(true);
    expect(paski.reduce((s, x) => s + x.masa_kg, 0)).toBe(6 * 2108);
  });

  it('auto z listy na wolną T4 → ostrzeżenie z powodem (długość), status nadal „nie mieści się”', () => {
    const po = przesun(stan, { lista: 7 }, { laweta: 1, pozycja: 'T4' });
    const pp = przelicz(po, ctx);
    expect(pp.status).toBe('nie_miesci_sie');
    const nowe = noweBledy(p, pp);
    expect(nowe.map((b) => b.kod)).toEqual(['length_position']);
    expect(nowe[0].params).toMatchObject({ nr: 7, pozycja: 'T4', limit_mm: 4600 });
    expect(pp.nieprzydzielone.map((n) => n.auto.nr)).toEqual([8, 9, 10]);
    expect(stan.lawety[0].przydzial.T4).toBeUndefined(); // stan wejściowy bez zmian
  });

  it('auto z listy na R1 → przekroczona ładowność przyczepy, czerwony pasek', () => {
    const pp = przelicz(przesun(stan, { lista: 8 }, { laweta: 1, pozycja: 'R1' }), ctx);
    expect(kodyBledow(pp)).toContain('unit_payload');
    const przyczepa = pp.lawety[0].paski.find((x) => x.typ === 'przyczepa');
    expect(przyczepa).toMatchObject({ masa_kg: 10540, ladownosc_kg: 9400, przekroczona: true });
    expect(przyczepa.proc).toBe(112);
  });

  it('auto z lawety na listę → wolna pozycja, auto na liście z powodem „zdjęte ręcznie”', () => {
    const kod = Object.keys(stan.lawety[0].przydzial)[0];
    const nr = stan.lawety[0].przydzial[kod].nr;
    const pp = przelicz(przesun(stan, { laweta: 1, pozycja: kod }, { lista: true }), ctx);
    expect(pp.lawety[0].wolne_pozycje).toContain(kod);
    const n = pp.nieprzydzielone.find((x) => x.auto.nr === nr);
    expect(n.powody[0].kod).toBe('removed_manually');
  });
});

describe('przesun', () => {
  const { stan } = start([z('vw-golf-8', { postoj: 1 }), z('vw-golf-8', { postoj: 2 })], [LOHR]);
  const zajete = Object.keys(stan.lawety[0].przydzial);

  it('na zajętą pozycję → zamiana aut', () => {
    const [a, b] = zajete;
    const po = przesun(stan, { laweta: 1, pozycja: a }, { laweta: 1, pozycja: b });
    expect(po.lawety[0].przydzial[a]).toBe(stan.lawety[0].przydzial[b]);
    expect(po.lawety[0].przydzial[b]).toBe(stan.lawety[0].przydzial[a]);
  });

  it('zamiana aut z różnych postojów łamie kolejność rozładunku (LIFO) → nowy błąd z powodem', () => {
    const [a, b] = zajete;
    const przed = przelicz(stan, ctx);
    expect(przed.status).toBe('miesci_sie');
    const po = przelicz(przesun(stan, { laweta: 1, pozycja: a }, { laweta: 1, pozycja: b }), ctx);
    expect(po.status).toBe('nie_miesci_sie');
    expect(noweBledy(przed, po).map((x) => x.kod)).toContain('lifo');
  });

  it('ta sama pozycja → ten sam stan', () => {
    expect(przesun(stan, { laweta: 1, pozycja: zajete[0] }, { laweta: 1, pozycja: zajete[0] })).toBe(stan);
  });

  it('auto z listy na zajętą pozycję → auto z pozycji trafia na listę', () => {
    const { stan: s } = start([z('tesla-model-y-juniper', { ilosc: 7 })], [LOHR]);
    const kod = Object.keys(s.lawety[0].przydzial)[0];
    const zdjety = s.lawety[0].przydzial[kod].nr;
    const nrListy = s.nieprzydzielone[0].auto.nr;
    const po = przesun(s, { lista: nrListy }, { laweta: 1, pozycja: kod });
    expect(po.lawety[0].przydzial[kod].nr).toBe(nrListy);
    expect(po.nieprzydzielone.map((n) => n.auto.nr)).toEqual([zdjety]);
  });
});

describe('trasy', () => {
  it('auto innej trasy na lawecie → ostrzeżenie route_mixed', () => {
    const { stan } = start([z('vw-golf-8', { trasa: 1 }), z('vw-golf-8', { trasa: 2 })], [LOHR, LOHR]);
    const l2 = stan.lawety.find((l) => autaNaLawecie(l).some((a) => a.trasa === 2));
    const l1 = stan.lawety.find((l) => l !== l2);
    const wolna = ['T4', 'R1', 'R2', 'R3', 'R4'].find((k) => !l1.przydzial[k]);
    const auto2 = Object.entries(l2.przydzial)[0];
    const przed = przelicz(stan, ctx);
    const pp = przelicz(przesun(stan, { laweta: l2.nr, pozycja: auto2[0] }, { laweta: l1.nr, pozycja: wolna }), ctx);
    expect(noweBledy(przed, pp)).toEqual([]);
    expect(noweOstrzezenia(przed, pp).map((o) => o.kod)).toContain('route_mixed');
    const w = pp.lawety.find((l) => l.nr === l1.nr).ostrzezenia.find((o) => o.kod === 'route_mixed');
    expect(w.params).toMatchObject({ nr: auto2[1].nr, trasa: 2, trasa_lawety: 1 });
  });
});

describe('paskiMasy', () => {
  it('procent zaokrąglony, przekroczenie tylko powyżej ładowności', () => {
    expect(paskiMasy([{ typ: 'ciezarowka', masa_kg: 6324, ladownosc_kg: 6900 }])).toEqual([
      { typ: 'ciezarowka', masa_kg: 6324, ladownosc_kg: 6900, proc: 92, przekroczona: false },
    ]);
    expect(paskiMasy([{ typ: 'przyczepa', masa_kg: 6900, ladownosc_kg: 6900 }])[0].przekroczona).toBe(false);
    expect(paskiMasy([{ typ: 'przyczepa', masa_kg: 6901, ladownosc_kg: 6900 }])[0].przekroczona).toBe(true);
  });
});

describe('teksty ekranu wyniku', () => {
  const keys = ['pl', 'de', 'en'].map((l) => new Set(Object.keys(readJson(`lang/${l}.json`))));
  it('kody UI, powody, ostrzeżenia, statusy, jednostki i etykieta mają tłumaczenia PL/DE/EN', () => {
    const need = [
      ...KODY_UI.reason.map((k) => `engine.reason.${k}`),
      ...KODY_UI.warning.map((k) => `engine.warning.${k}`),
      ...KODY_POWODOW.map((k) => `engine.reason.${k}`),
      ...KODY_OSTRZEZEN.map((k) => `engine.warning.${k}`),
      ...STATUSY.map((s) => `engine.status.${s}`),
      ...['ciezarowka', 'przyczepa', 'naczepa'].map((u) => `result.unit.${u}`),
      'engine.label.plan_orientacyjny',
    ];
    for (const k of keys) expect(need.filter((x) => !k.has(x))).toEqual([]);
  });

  it('etykieta: „plan orientacyjny – decyzję podejmuje kierowca”', () => {
    expect(readJson('lang/pl.json')['engine.label.plan_orientacyjny']).toBe('Plan orientacyjny – decyzję podejmuje kierowca.');
  });
});

describe('grupujKomunikaty', () => {
  const w = (nr, nazwa = 'Tesla Model Y', extra = {}) => ({ kod: 'wide_car', params: { nr, nazwa, szerokosc_mm: 1982, limit_mm: 1950, ...extra } });

  it('takie same ostrzeżenia różnych aut → jedna linia z liczbą aut', () => {
    const g = grupujKomunikaty([w(1), w(2), w(3)]);
    expect(g).toEqual([{ kod: 'wide_car', params: { nr: 1, nazwa: 'Tesla Model Y', szerokosc_mm: 1982, limit_mm: 1950 }, auta: [1, 2, 3] }]);
  });

  it('pozycja nie rozbija grupy; inny model, inna wartość albo inny kod – osobne linie, kolejność pierwszego wystąpienia', () => {
    const g = grupujKomunikaty([
      w(1, 'Tesla Model Y', { pozycja: 'T2' }),
      { kod: 'heavy_car', params: { nr: 1, nazwa: 'Tesla Model Y', masa_kg: 4600, limit_kg: 4500 } },
      w(2, 'Tesla Model Y', { pozycja: 'R3' }),
      w(3, 'Kia EV9'),
      w(4, 'Tesla Model Y', { szerokosc_mm: 1999 }),
    ]);
    expect(g.map((x) => [x.kod, x.params.nazwa, x.auta])).toEqual([
      ['wide_car', 'Tesla Model Y', [1, 2]],
      ['heavy_car', 'Tesla Model Y', [1]],
      ['wide_car', 'Kia EV9', [3]],
      ['wide_car', 'Tesla Model Y', [4]],
    ]);
  });

  it('komunikaty bez auta (np. ładowność) zostają pojedynczo', () => {
    const k = { kod: 'unit_payload', params: { jednostka: '@engine.unit.przyczepa', masa_kg: 10540, limit_kg: 9400 } };
    expect(grupujKomunikaty([k, k])).toEqual([{ ...k, auta: [] }, { ...k, auta: [] }]);
  });

  it('przykład Tesli: 6 ostrzeżeń o szerokości → 1 grupa z 6 autami', () => {
    const { stan } = start([z('tesla-model-y-juniper', { ilosc: 10 })], [LOHR]);
    const g = grupujKomunikaty(przelicz(stan, ctx).lawety[0].ostrzezenia);
    expect(g).toHaveLength(1);
    expect(g[0].auta).toEqual([1, 2, 3, 4, 5, 6]);
  });
});
