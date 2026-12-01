// Ocena wierszy zlecenia: uzupełnienie z bazy, dane ręczne, duplikaty, statusy i komunikaty.
import { describe, it, expect } from 'vitest';
import { readJson } from './helpers.js';
import { makeCtx } from './import-ctx.js';
import { evaluateRow, evaluateRows, mergeDuplicate, summarize, tableToRawRows, MSG_CODES } from '../js/import/order-rows.js';
import { suggestMapping } from '../js/import/headers.js';
import { wysokoscEfektywna, grupujPoPostojach, liczbaAut } from '../js/order.js';

const ctx = makeCtx();
const kody = (ev) => ev.komunikaty.map((m) => m.kod);
const row = (raw, opts) => evaluateRow(raw, opts ?? {}, ctx);

describe('evaluateRow', () => {
  it('model z bazy: wymiary i masa maks. z bazy, ilość domyślnie 1', () => {
    const ev = row({ model: 'VW Golf VIII', postoj: '1' });
    expect(ev.status).toBe('ok');
    expect(ev.pozycja).toMatchObject({
      carId: 'vw-golf-8',
      dlugosc_mm: 4289,
      szerokosc_mm: 1789,
      wysokosc_mm: 1483,
      masa_kg: 1492,
      ilosc: 1,
      postoj: 1,
      zrodlo_danych: 'baza',
      szacunkowe: false,
    });
  });

  it('literówka w modelu → ostrzeżenie z nazwą rozpoznanego auta', () => {
    const ev = row({ marka: 'VW', model: 'Tigaun', postoj: 1 });
    expect(ev.status).toBe('ostrzezenie');
    expect(ev.komunikaty.find((m) => m.kod === 'model_fuzzy').params).toEqual({ wpisano: 'VW Tigaun', rozpoznano: 'Volkswagen Tiguan III' });
  });

  it('brak postoju → błąd (bez zgadywania)', () => {
    const ev = row({ model: 'Kuga' });
    expect(ev.status).toBe('blad');
    expect(kody(ev)).toContain('stop_required');
    expect(ev.pozycja).toBeNull();
  });

  it('model spoza bazy bez wymiarów → błąd; z kompletem wymiarów → dane ręczne', () => {
    expect(kody(row({ model: 'Lada Niva Legend', postoj: 3 }))).toContain('model_unknown');
    const ev = row({ model: 'Lada Niva Legend', postoj: 3, dlugosc: '3,99 m', szerokosc: '1,68', wysokosc: '164 cm', masa: '1,3 t' });
    expect(ev.status).toBe('ok');
    expect(kody(ev)).toContain('manual_data');
    expect(ev.pozycja).toMatchObject({ carId: null, zrodlo_danych: 'reczne', dlugosc_mm: 3990, szerokosc_mm: 1680, wysokosc_mm: 1640, masa_kg: 1300 });
  });

  it('wymiar z pliku wygrywa z bazą; różnica > 3% daje ostrzeżenie', () => {
    const blisko = row({ model: 'Skoda Kodiaq', postoj: 2, wysokosc: '1,67' });
    expect(blisko.status).toBe('ok');
    expect(blisko.pozycja.wysokosc_mm).toBe(1670);
    expect(blisko.pozycja.nadpisane).toEqual(['wysokosc']);
    const daleko = row({ model: 'Skoda Kodiaq', postoj: 2, wysokosc: '1,90' });
    expect(daleko.status).toBe('ostrzezenie');
    expect(daleko.komunikaty.find((m) => m.kod === 'differs_from_db').params).toMatchObject({ plik: 1900, baza: 1663 });
  });

  it('auto z „zweryfikowane: false” dostaje etykietę dane szacunkowe (status nadal OK)', () => {
    const ev = row({ model: 'Ford Kuga', postoj: 2 });
    expect(ev.status).toBe('ok');
    expect(ev.pozycja.szacunkowe).toBe(true);
    expect(kody(ev)).toContain('estimated_data');
  });

  it('brak masy w bazie → błąd, dopóki masa nie zostanie podana', () => {
    expect(kody(row({ model: 'Seat Leon', postoj: 1 }))).toContain('missing_value');
    expect(row({ model: 'Seat Leon', postoj: 1, masa: '1350' }).status).toBe('ok');
  });

  it('box dachowy: +400 mm z rules.json w wysokości efektywnej', () => {
    const ev = row({ model: 'Tesla Model Y', postoj: 3, box: 'x' });
    expect(ev.pozycja.box).toBe(true);
    expect(kody(ev)).toContain('box_added');
    expect(wysokoscEfektywna(ev.pozycja, ctx.rules)).toBe(1624 + 400);
    expect(kody(ev)).toContain('wide_car'); // 1982 mm > 1950 mm
  });

  it('wybór użytkownika nadpisuje rozpoznanie; „reczne” wymaga wymiarów', () => {
    expect(row({ model: 'cokolwiek', postoj: 1 }, { wybor: { carId: 'vw-up' } }).pozycja.carId).toBe('vw-up');
    const reczne = row({ model: 'Golf', postoj: 1 }, { wybor: 'reczne' });
    expect(reczne.status).toBe('blad');
    expect(kody(reczne).filter((k) => k === 'missing_value')).toHaveLength(4);
  });

  it('kilka błędów naraz – każdy z polem, którego dotyczy', () => {
    const ev = row({ model: 'Golf', postoj: 'abc', ilosc: '2,5', wysokosc: '45', relingi: 'może' });
    expect(ev.komunikaty.filter((m) => m.typ === 'blad').map((m) => [m.kod, m.params.pole])).toEqual([
      ['unit_ambiguous', '@field.car.wysokosc'],
      ['not_a_number', '@field.car.postoj'],
      ['not_integer', '@field.car.ilosc'],
      ['flag_invalid', '@field.car.relingi'],
    ]);
  });

  it('każdy zgłaszany kod jest na liście MSG_CODES', () => {
    const evs = [row({}), row({ model: 'x', postoj: 99, masa: 'abc', dlugosc: '5 kg' }), row({ model: 'Golf 7', postoj: 1, wysokosc: '1,47', masa: '0,9' })];
    for (const ev of evs) for (const k of kody(ev)) expect(MSG_CODES).toContain(k);
  });
});

describe('tabela → wiersze, duplikaty, scalanie', () => {
  const tabela = [
    ['Zlecenie testowe'],
    [],
    ['Model', 'Postój', 'Ilość'],
    ['Octavia', 1, 1],
    [null, null, null], // pusty wiersz pomijany
    ['Tiguan', 2, 2],
    ['Octavia', '1', '1'], // duplikat wiersza 4
  ];
  const mapping = suggestMapping(tabela[2], ctx.slowniki);
  const rows = tableToRawRows(tabela, 2, mapping);

  it('numery wierszy odpowiadają arkuszowi, puste wiersze są pomijane', () => {
    expect(rows.map((r) => r.nr)).toEqual([4, 6, 7]);
  });

  it('duplikat czeka na decyzję i NIE trafia do zlecenia domyślnie', () => {
    const ev = evaluateRows(rows, {}, ctx);
    expect(ev[2].status).toBe('decyzja');
    expect(ev[2].duplikat_z).toBe(4);
    expect(ev[2].pozycja).toBeNull();
    expect(ev[2].komunikaty.find((m) => m.kod === 'duplicate_row')).toMatchObject({ typ: 'decyzja', params: { nr: 4 } });
    expect(summarize(ev)).toEqual({ ok: 2, ostrzezenie: 0, blad: 0, decyzja: 1, pominiete: 0, do_dodania: 2 });
  });

  it('„zostaw” – duplikat dodawany jako osobne auto, z informacją', () => {
    const ev = evaluateRows(rows.map((r) => (r.nr === 7 ? { ...r, duplikat_ok: true } : r)), {}, ctx);
    expect(ev[2].status).toBe('ok');
    expect(ev[2].komunikaty.map((m) => m.kod)).toContain('duplicate_kept');
    expect(summarize(ev)).toMatchObject({ decyzja: 0, do_dodania: 3 });
  });

  it('„połącz” – sztuki zsumowane w pierwszym wierszu, duplikat pominięty', () => {
    const ev = evaluateRows(rows, {}, ctx);
    const po = evaluateRows(mergeDuplicate(rows, 7, ev), {}, ctx);
    expect(po[0].pozycja.ilosc).toBe(2);
    expect(po[2].pominiety).toBe(true);
    expect(summarize(po)).toMatchObject({ decyzja: 0, pominiete: 1, do_dodania: 2 });
  });

  it('„pomiń” – duplikat nie trafia do zlecenia, pierwszy wiersz bez zmian', () => {
    const po = evaluateRows(rows.map((r) => (r.nr === 7 ? { ...r, pominiety: true } : r)), {}, ctx);
    expect(po[0].pozycja.ilosc).toBe(1);
    expect(summarize(po)).toMatchObject({ decyzja: 0, pominiete: 1, do_dodania: 2 });
  });

  it('grupowanie po postojach i liczba aut', () => {
    const poz = evaluateRows(rows, {}, ctx).map((r) => r.pozycja).filter(Boolean);
    expect(grupujPoPostojach(poz).map((g) => g.postoj)).toEqual([1, 2]);
    expect(liczbaAut(poz)).toBe(3);
  });
});

describe('słowniki importu (data/import.json)', () => {
  const sl = readJson('data/import.json');
  it('każde pole ma synonimy nagłówków w PL, DE i EN', () => {
    for (const p of sl.pola) expect(sl.naglowki[p]?.length, p).toBeGreaterThanOrEqual(3);
  });
  it('aliasy modeli wskazują istniejące auta', () => {
    const ids = new Set(ctx.cars.map((c) => c.id));
    expect(Object.keys(sl.modele_aliasy).filter((id) => !ids.has(id))).toEqual([]);
  });
  it('słowa tak/nie się nie powtarzają', () => {
    const tak = new Set(sl.flagi_tak);
    expect(sl.flagi_nie.filter((w) => tak.has(w))).toEqual([]);
  });
});

describe('trasa (E5)', () => {
  it('brak trasy → 1', () => {
    expect(row({ model: 'VW Golf VIII', postoj: '1' }).pozycja.trasa).toBe(1);
  });

  it('„2” i „Trasa 3” → liczba', () => {
    expect(row({ model: 'VW Golf VIII', postoj: '1', trasa: '2' }).pozycja.trasa).toBe(2);
    expect(row({ model: 'VW Golf VIII', postoj: '1', trasa: 'Tour 3' }).pozycja.trasa).toBe(3);
  });

  it('błędna i poza zakresem → błąd przy polu trasa', () => {
    const a = row({ model: 'VW Golf VIII', postoj: '1', trasa: 'abc' });
    expect(a.status).toBe('blad');
    expect(a.komunikaty.find((m) => m.kod === 'not_a_number').params.pole).toBe('@field.car.trasa');
    const b = row({ model: 'VW Golf VIII', postoj: '1', trasa: '99' });
    expect(kody(b)).toContain('out_of_range');
  });

  it('ten sam model i postój na różnych trasach to nie duplikat', () => {
    const ev = evaluateRows(
      [
        { nr: 2, raw: { model: 'VW Golf VIII', postoj: '1', trasa: '1' } },
        { nr: 3, raw: { model: 'VW Golf VIII', postoj: '1', trasa: '2' } },
      ],
      {},
      ctx,
    );
    expect(ev.map((r) => r.status)).toEqual(['ok', 'ok']);
  });

  it('nagłówki Trasa / Tour / Route → pole trasa', () => {
    expect(suggestMapping(['Model', 'Postój', 'Trasa'], ctx.slowniki).map((m) => m.pole)).toEqual(['model', 'postoj', 'trasa']);
    expect(suggestMapping(['Modell', 'Entladestelle', 'Tour'], ctx.slowniki).map((m) => m.pole)).toEqual(['model', 'postoj', 'trasa']);
    expect(suggestMapping(['Model', 'Stop', 'Route'], ctx.slowniki).map((m) => m.pole)).toEqual(['model', 'postoj', 'trasa']);
  });
});
