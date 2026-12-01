// Generuje fikcyjne pliki zlecenia do testów importu (bez VIN i numerów rejestracyjnych):
//   data/examples/zlecenie_przyklad.xlsx – nagłówki PL, tytuł nad tabelą, arkusz „Info”
//   data/examples/zlecenie_przyklad.csv  – nagłówki DE, separator „;”, kodowanie windows-1250
// Uruchomienie: node scripts/make-example.mjs
import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'data', 'examples');

// Wiersze danych (arkusz: wiersze 4–15). Celowe błędy opisane w komentarzach – test: tests/import-example.test.js
// [nr, marka, model, postój, ilość, wysokość, długość mm, masa, box, relingi, niejezdne, uwagi]
const DANE = [
  ['ZL-TEST-001', 'Škoda', 'Octavia', 1, 1, null, null, null, null, null, null, null], //            4: OK
  ['ZL-TEST-002', 'VW', 'Tigaun', 1, 1, null, null, null, null, null, null, null], //                5: literówka → Tiguan (ostrzeżenie)
  ['ZL-TEST-003', 'VW', 'Golf VIII', 1, 2, null, null, null, null, null, null, 'odbiór po 14:00'], // 6: cyfry rzymskie → Golf 8
  ['ZL-TEST-004', 'Skoda', 'Kodiaq', 2, 1, '1,67', null, null, null, null, null, null], //            7: metry z przecinkiem
  ['ZL-TEST-005', 'Toyota', 'RAV4', 2, 1, '169 cm', null, null, null, null, null, null], //          8: centymetry
  ['ZL-TEST-006', 'Hyundai', 'Tucson', null, 1, null, null, null, null, null, null, null], //        9: brak postoju (błąd)
  ['ZL-TEST-007', 'Lada', 'Niva Legend', 3, 1, null, null, null, null, null, null, null], //         10: model spoza bazy bez wymiarów (błąd)
  ['ZL-TEST-008', 'Renault', 'Clio', 3, 1, 14510, null, null, null, null, null, null], //            11: wysokość 10× za duża (błąd)
  ['ZL-TEST-009', 'Škoda', 'Octavia', 1, 1, null, null, null, null, null, null, null], //            12: duplikat wiersza 4 (ostrzeżenie)
  ['ZL-TEST-010', 'Tesla', 'Model Y', 3, 1, null, null, '2,1 t', 'x', null, null, null], //          13: masa w tonach, box dachowy
  ['ZL-TEST-011', 'Ford', 'Kuga', 2, 1, null, null, null, null, null, 'nie', null], //               14: dane szacunkowe
  ['ZL-TEST-012', 'Volkswagen', 'ID.4', 3, 1, null, '4 585', '2.149 kg', null, 'tak', null, null], // 15: spacja tysięcy, kropka tysięcy
];

const NAGLOWKI_PL = ['Nr zlecenia', 'Marka', 'Model', 'Postój', 'Ilość', 'Wysokość', 'Długość [mm]', 'Masa', 'Box dachowy', 'Relingi', 'Niejezdne', 'Uwagi'];
const NAGLOWKI_DE = ['Auftrag', 'Hersteller', 'Modell', 'Entladestelle', 'Anzahl', 'Höhe', 'Länge (mm)', 'Gewicht', 'Dachbox', 'Dachreling', 'Nicht fahrbereit', 'Bemerkung'];
const DE_FLAGI = { tak: 'ja', nie: 'nein' };
const DE_UWAGI = { 'odbiór po 14:00': 'Abholung ab 14:00' };

export const TABELA_PL = [['Zlecenie testowe – dane fikcyjne'], [], NAGLOWKI_PL, ...DANE];
export const TABELA_DE = [
  ['Testauftrag – fiktive Daten'],
  [],
  NAGLOWKI_DE,
  ...DANE.map((r) => r.map((c) => DE_FLAGI[c] ?? DE_UWAGI[c] ?? c)),
];

// windows-1250 dla znaków spoza ASCII użytych w pliku (Excel PL/DE na Windows zapisuje CSV w tym kodowaniu).
const CP1250 = { Š: 0x8a, š: 0x9a, ä: 0xe4, ö: 0xf6, ü: 0xfc, Ä: 0xc4, Ö: 0xd6, Ü: 0xdc, ß: 0xdf, ó: 0xf3, ł: 0xb3, ś: 0x9c, ą: 0xb9, ę: 0xea, ć: 0xe6, ń: 0xf1, ż: 0xbf, ź: 0x9f, '–': 0x96 };
function encode1250(text) {
  return Uint8Array.from([...text].map((ch) => {
    const code = ch.charCodeAt(0);
    if (code < 0x80) return code;
    if (!(ch in CP1250)) throw new Error(`brak znaku „${ch}” w tabeli windows-1250`);
    return CP1250[ch];
  }));
}

function toCsv(rows) {
  const cell = (v) => {
    if (v === null || v === undefined) return '';
    const s = String(v);
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(cell).join(';')).join('\r\n') + '\r\n';
}

async function main() {
  writeFileSync(join(OUT, 'zlecenie_przyklad.csv'), encode1250(toCsv(TABELA_DE)));
  console.log('zapisano data/examples/zlecenie_przyklad.csv');

  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(TABELA_PL);
  ws['!cols'] = NAGLOWKI_PL.map((h) => ({ wch: Math.max(10, h.length + 2) }));
  XLSX.utils.book_append_sheet(wb, ws, 'Zlecenie');
  const info = XLSX.utils.aoa_to_sheet([
    ['Plik przykładowy LadePlan. Wszystkie dane są fikcyjne – bez numerów VIN i numerów rejestracyjnych.'],
    ['Celowe błędy do testu importu: literówka w modelu, brak postoju, model spoza bazy, wysokość 10× za duża, duplikat.'],
  ]);
  XLSX.utils.book_append_sheet(wb, info, 'Info');
  // Stała data w metadanych, żeby plik nie zmieniał się przy każdym generowaniu.
  wb.Props = { Title: 'LadePlan – zlecenie przykładowe', CreatedDate: new Date('2026-12-01T00:00:00Z') };
  // Wersja ESM SheetJS nie ma dostępu do fs – plik budujemy w pamięci i zapisujemy sami.
  writeFileSync(join(OUT, 'zlecenie_przyklad.xlsx'), XLSX.write(wb, { type: 'buffer', bookType: 'xlsx', compression: true }));
  console.log('zapisano data/examples/zlecenie_przyklad.xlsx');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  });
}
