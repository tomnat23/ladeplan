// Pliki przykładowe data/examples/zlecenie_przyklad.{xlsx,csv}: pełna ścieżka importu i oczekiwane statusy wierszy.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as XLSX from 'xlsx';
import { ROOT, readText } from './helpers.js';
import { makeCtx } from './import-ctx.js';
import { readWorkbook, decodeText, detectDelimiter, parseCsv } from '../js/import/excel.js';
import { findHeaderRow, suggestMapping } from '../js/import/headers.js';
import { tableToRawRows, unitsFromMapping, evaluateRows, summarize } from '../js/import/order-rows.js';

const ctx = makeCtx();

// nr wiersza w arkuszu → [status, carId | null, kod komunikatu, który musi wystąpić]
const OCZEKIWANE = {
  4: ['ok', 'skoda-octavia-iv'],
  5: ['ostrzezenie', 'vw-tiguan-iii', 'model_fuzzy'],
  6: ['ok', 'vw-golf-8'],
  7: ['ok', 'skoda-kodiaq-ii'],
  8: ['ok', 'toyota-rav4-v'],
  9: ['blad', null, 'stop_required'],
  10: ['blad', null, 'model_unknown'],
  11: ['blad', null, 'out_of_range'],
  12: ['decyzja', 'skoda-octavia-iv', 'duplicate_row'], // duplikat: czeka na decyzję
  13: ['ok', 'tesla-model-y-juniper', 'box_added'],
  14: ['ok', 'ford-kuga-iii', 'estimated_data'],
  15: ['ok', 'vw-id4', 'estimated_data'],
};

function importuj(file) {
  const buf = readFileSync(join(ROOT, 'data/examples', file));
  const wb = readWorkbook(new Uint8Array(buf), file, XLSX);
  const rows = wb.sheets[0].rows;
  const headerIdx = findHeaderRow(rows, ctx.slowniki);
  const mapping = suggestMapping(rows[headerIdx], ctx.slowniki);
  const ev = evaluateRows(tableToRawRows(rows, headerIdx, mapping), unitsFromMapping(mapping), ctx);
  return { wb, headerIdx, mapping, ev };
}

describe.each([['zlecenie_przyklad.xlsx'], ['zlecenie_przyklad.csv']])('%s', (file) => {
  const { headerIdx, mapping, ev } = importuj(file);

  it('nagłówek w 3. wierszu (tytuł i pusty wiersz nad tabelą), mapowanie automatyczne', () => {
    expect(headerIdx).toBe(2);
    expect(mapping.map((m) => m.pole)).toEqual([
      null, 'marka', 'model', 'postoj', 'ilosc', 'wysokosc', 'dlugosc', 'masa', 'box', 'relingi', 'niejezdne', 'uwagi',
    ]);
    expect(mapping[6].unit).toBe('mm');
  });

  it('12 aut, 3 postoje', () => {
    expect(ev).toHaveLength(12);
    expect(new Set(ev.filter((r) => r.pozycja).map((r) => r.pozycja.postoj))).toEqual(new Set([1, 2, 3]));
  });

  it.each(Object.entries(OCZEKIWANE))('wiersz %s', (nr, [status, carId, kod]) => {
    const r = ev.find((x) => x.nr === Number(nr));
    expect(r.status, JSON.stringify(r.komunikaty)).toBe(status);
    if (carId) expect(r.car?.id).toBe(carId);
    if (kod) expect(r.komunikaty.map((m) => m.kod)).toContain(kod);
  });

  it('wartości po normalizacji', () => {
    const p = (nr) => ev.find((x) => x.nr === nr).pozycja;
    expect(p(7).wysokosc_mm).toBe(1670);
    expect(p(8).wysokosc_mm).toBe(1690);
    expect(p(6).ilosc).toBe(2);
    expect(p(13)).toMatchObject({ masa_kg: 2100, box: true });
    expect(p(15)).toMatchObject({ dlugosc_mm: 4585, masa_kg: 2149, relingi: true });
    expect(p(14).niejezdne).toBe(false);
  });

  it('podsumowanie: 7 OK, 1 do sprawdzenia, 1 do decyzji, 3 błędy', () => {
    expect(summarize(ev)).toEqual({ ok: 7, ostrzezenie: 1, blad: 3, decyzja: 1, pominiete: 0, do_dodania: 8 });
  });
});

describe('plik przykładowy jest fikcyjny', () => {
  it('brak VIN-ów i numerów rejestracyjnych w danych', () => {
    const { wb } = importuj('zlecenie_przyklad.xlsx');
    const text = wb.sheets.flatMap((s) => s.rows.flat()).filter((c) => c !== null).join(' | ');
    expect(text).not.toMatch(/\b[A-HJ-NPR-Z0-9]{17}\b/); // VIN: 17 znaków bez I, O, Q
    expect(text).not.toMatch(/\b[A-Z]{1,3}[- ][A-Z]{1,2} ?\d{1,4}[EH]?\b/); // tablice DE (np. „BS-AB 123”)
    expect(text).not.toMatch(/\b[A-Z]{2,3} ?[0-9A-Z]{4,5}\b/); // tablice PL (np. „WA 12345”)
    expect(wb.sheets.map((s) => s.name)).toEqual(['Zlecenie', 'Info']);
  });
});

describe('CSV: kodowanie i separator', () => {
  it('windows-1250 jest rozpoznawany, gdy plik nie jest poprawnym UTF-8', () => {
    const buf = readFileSync(join(ROOT, 'data/examples/zlecenie_przyklad.csv'));
    const { text, encoding } = decodeText(new Uint8Array(buf));
    expect(encoding).toBe('windows-1250');
    expect(text).toContain('Höhe');
    expect(text).toContain('Škoda');
  });

  it('UTF-8 z BOM', () => {
    const bytes = new TextEncoder().encode('﻿Model;Postój\nŠkoda Octavia;1\n');
    expect(decodeText(bytes)).toEqual({ text: 'Model;Postój\nŠkoda Octavia;1\n', encoding: 'utf-8' });
  });

  it.each([
    ['Model;Postój;Wysokość\nGolf;1;1,48\n', ';'],
    ['Model,Stop,Height\nGolf,1,1480\n', ','],
    ['Model\tStop\tHeight\nGolf\t1\t1,48\n', '\t'],
  ])('separator %#', (text, d) => expect(detectDelimiter(text)).toBe(d));

  it('cudzysłowy, średnik w polu i puste komórki', () => {
    expect(parseCsv('a;"b;c";"d ""x"""\n;;\n', ';')).toEqual([
      ['a', 'b;c', 'd "x"'],
      [null, null, null],
    ]);
  });

  it('skrypt generatora jest w repozytorium', () => {
    expect(readText('scripts/make-example.mjs')).toContain('zlecenie_przyklad.xlsx');
  });
});
