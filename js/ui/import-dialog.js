// Import zlecenia z Excela/CSV: 1) plik i arkusz, 2) mapowanie kolumn, 3) podgląd z poprawą błędnych wierszy.
import { el, setChildren } from './dom.js';
import { readWorkbook, isCsvName } from '../import/excel.js';
import { findHeaderRow, suggestMapping } from '../import/headers.js';
import { tableToRawRows, unitsFromMapping, evaluateRows, mergeDuplicate, summarize, carLabel } from '../import/order-rows.js';
import { cleanText } from '../import/normalize.js';
import { dodajPozycje } from '../order.js';
import { loadOrderContext, msgItem } from './order-context.js';

const JEDNOSTKI = { dlugosc: ['mm', 'cm', 'm'], szerokosc: ['mm', 'cm', 'm'], wysokosc: ['mm', 'cm', 'm'], masa: ['kg', 't'] };
const POLA_PODGLADU = ['postoj', 'trasa', 'ilosc', 'dlugosc', 'szerokosc', 'wysokosc', 'masa', 'relingi', 'box', 'niejezdne'];
const MAX_NAGLOWEK = 15;

let root;
let ctx;
let XLSX = null;
const state = {
  plik: null, // nazwa pliku
  sheets: null,
  sheetIdx: 0,
  headerIdx: 0,
  mapping: [],
  rows: [], // [{ nr, raw, wybor?, pominiety?, duplikat_ok? }]
  evaluated: [],
  tylkoBledy: false,
  komunikat: null, // { key, params, typ }
};

const rowsOfSheet = () => state.sheets?.[state.sheetIdx]?.rows ?? [];
const units = () => unitsFromMapping(state.mapping);

function reevaluate() {
  state.evaluated = evaluateRows(state.rows, units(), ctx);
}

function rebuildRows() {
  state.rows = tableToRawRows(rowsOfSheet(), state.headerIdx, state.mapping);
  reevaluate();
}

function applyHeader(idx) {
  state.headerIdx = idx;
  state.mapping = suggestMapping(rowsOfSheet()[idx] ?? [], ctx.slowniki);
  rebuildRows();
}

function reset(komunikat = null) {
  Object.assign(state, { plik: null, sheets: null, sheetIdx: 0, headerIdx: 0, mapping: [], rows: [], evaluated: [], tylkoBledy: false, komunikat });
  render();
}

// ---------- krok 1: plik ----------

async function onFile(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    if (!isCsvName(file.name) && !XLSX) XLSX = await import('../vendor/xlsx.mjs');
    const wb = readWorkbook(await file.arrayBuffer(), file.name, XLSX);
    const sheetIdx = Math.max(0, wb.sheets.findIndex((s) => s.rows.some((r) => r.some((c) => cleanText(c) !== ''))));
    Object.assign(state, { plik: file.name, sheets: wb.sheets, sheetIdx, komunikat: null });
    applyHeader(findHeaderRow(rowsOfSheet(), ctx.slowniki, MAX_NAGLOWEK));
    if (state.rows.length === 0) state.komunikat = { key: 'import.no_rows', typ: 'error' };
  } catch (err) {
    console.warn(err);
    Object.assign(state, { plik: null, sheets: null, komunikat: { key: 'import.read_error', params: { plik: file.name }, typ: 'error' } });
  }
  render();
}

function stepFile() {
  return el(
    'div',
    { class: 'import-step' },
    el('h3', { class: 'step-label', i18n: ['import.step_file'] }),
    el(
      'div',
      { class: 'file-picker' },
      el('input', {
        id: 'import-file',
        type: 'file',
        accept: '.xlsx,.xls,.csv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv',
        onchange: onFile,
      }),
      el('label', { for: 'import-file', id: 'import-file-label', class: 'button secondary', i18n: ['import.choose_file'] }),
      state.plik ? null : el('span', { class: 'hint', i18n: ['import.no_file'] }),
    ),
    el('small', { class: 'hint', i18n: ['import.file_hint'] }),
    state.plik ? el('p', { class: 'file-name', i18n: ['import.file_loaded', { plik: state.plik, n: state.rows.length }] }) : null,
  );
}

// ---------- krok 2: mapowanie ----------

function stepMapping() {
  const rows = rowsOfSheet();
  const header = rows[state.headerIdx] ?? [];
  const width = Math.max(header.length, ...rows.slice(state.headerIdx + 1, state.headerIdx + 4).map((r) => r.length), 0);
  const samples = (col) =>
    rows
      .slice(state.headerIdx + 1)
      .map((r) => cleanText(r?.[col]))
      .filter(Boolean)
      .slice(0, 3)
      .join(' · ');
  const sheetSelect =
    state.sheets.length > 1
      ? el(
          'div',
          { class: 'field' },
          el('label', { for: 'import-sheet', i18n: ['import.sheet'] }),
          el(
            'select',
            {
              id: 'import-sheet',
              onchange: (e) => {
                state.sheetIdx = Number(e.target.value);
                applyHeader(findHeaderRow(rowsOfSheet(), ctx.slowniki, MAX_NAGLOWEK));
                render();
              },
            },
            state.sheets.map((s, i) => el('option', { value: String(i), selected: i === state.sheetIdx, data: s.name })),
          ),
        )
      : null;
  const headerSelect = el(
    'div',
    { class: 'field' },
    el('label', { for: 'import-header-row', i18n: ['import.header_row'] }),
    el(
      'select',
      {
        id: 'import-header-row',
        onchange: (e) => {
          applyHeader(Number(e.target.value));
          render();
        },
      },
      rows.slice(0, MAX_NAGLOWEK).map((_, i) => el('option', { value: String(i), selected: i === state.headerIdx, i18n: ['import.row_n', { n: i + 1 }] })),
    ),
  );
  const mapRows = Array.from({ length: width }, (_, col) => {
    const m = state.mapping[col] ?? { pole: null, unit: null };
    const poleSelect = el(
      'select',
      {
        id: `map-pole-${col}`,
        'data-col': String(col),
        onchange: (e) => {
          state.mapping[col] = { pole: e.target.value || null, unit: null };
          // To samo pole w innej kolumnie → tamta kolumna jest pomijana.
          state.mapping.forEach((x, i) => {
            if (i !== col && x.pole && x.pole === state.mapping[col].pole) x.pole = null;
          });
          rebuildRows();
          render();
        },
      },
      el('option', { value: '', selected: !m.pole, i18n: ['import.skip_column'] }),
      ctx.slowniki.pola.map((p) => el('option', { value: p, selected: m.pole === p, i18n: [`field.car.${p}`] })),
    );
    const unitSelect = JEDNOSTKI[m.pole]
      ? el(
          'select',
          {
            id: `map-unit-${col}`,
            'data-i18n-attr': 'aria-label:import.unit',
            onchange: (e) => {
              state.mapping[col].unit = e.target.value || null;
              reevaluate();
              render();
            },
          },
          el('option', { value: '', selected: !m.unit, i18n: ['import.unit_auto'] }),
          JEDNOSTKI[m.pole].map((u) => el('option', { value: u, selected: m.unit === u, i18n: [`unit.${u}`] })),
        )
      : null;
    return el(
      'tr',
      { 'data-col': String(col) },
      el('th', { scope: 'row', data: cleanText(header[col]) || '–' }),
      el('td', { class: 'samples', data: samples(col) }),
      el('td', {}, el('label', { class: 'sr-only', for: `map-pole-${col}`, i18n: ['import.field_for', { kolumna: col + 1 }] }), poleSelect),
      el('td', {}, unitSelect),
    );
  });
  return el(
    'div',
    { class: 'import-step' },
    el('h3', { i18n: ['import.step_mapping'] }),
    el('div', { class: 'inline-fields' }, sheetSelect, headerSelect),
    el(
      'div',
      { class: 'table-scroll' },
      el(
        'table',
        { class: 'mapping-table' },
        el(
          'thead',
          {},
          el('tr', {}, ['column', 'samples', 'field', 'unit'].map((k) => el('th', { scope: 'col', i18n: [`import.col.${k}`] }))),
        ),
        el('tbody', {}, mapRows),
      ),
    ),
  );
}

// ---------- krok 3: podgląd ----------

let focusCell = null;

function scheduleRender() {
  setTimeout(() => {
    focusCell = document.activeElement?.dataset?.cell ?? null;
    render();
    if (focusCell) root.querySelector(`[data-cell="${CSS.escape(focusCell)}"]`)?.focus();
  }, 0);
}

function updateRow(nr, patch) {
  state.rows = state.rows.map((r) => (r.nr === nr ? { ...r, ...patch } : r));
  reevaluate();
}

function cellInput(row, pole) {
  return el('input', {
    type: 'text',
    class: 'cell',
    'data-cell': `${row.nr}:${pole}`,
    'data-i18n-attr': `aria-label:field.car.${pole}`,
    value: row.raw[pole] === null || row.raw[pole] === undefined ? '' : String(row.raw[pole]),
    'aria-invalid': row.komunikaty.some((m) => m.typ === 'blad' && m.params.pole === `@field.car.${pole}`) ? 'true' : null,
    onchange: (e) => {
      updateRow(row.nr, { raw: { ...row.raw, [pole]: e.target.value } });
      scheduleRender();
    },
  });
}

function modelCell(row) {
  const opcje = [];
  const seen = new Set();
  const addCar = (car) => {
    if (!car || seen.has(car.id)) return;
    seen.add(car.id);
    opcje.push(el('option', { value: car.id, selected: row.wybor?.carId === car.id, data: carLabel(car) }));
  };
  if (row.car) addCar(row.car);
  (row.match?.alternatywy ?? []).forEach(addCar);
  const auto = row.wybor === undefined;
  const select = el(
    'select',
    {
      class: 'model-choice',
      'data-cell': `${row.nr}:wybor`,
      'data-i18n-attr': 'aria-label:import.model_choice',
      onchange: (e) => {
        const v = e.target.value;
        updateRow(row.nr, { wybor: v === '' ? undefined : v === 'reczne' ? 'reczne' : { carId: v } });
        scheduleRender();
      },
    },
    el('option', {
      value: '',
      selected: auto,
      i18n: row.match?.car && auto ? ['import.model_auto_found', { nazwa: carLabel(row.match.car) }] : ['import.model_auto'],
    }),
    opcje,
    el('option', { value: 'reczne', selected: row.wybor === 'reczne', i18n: ['import.model_manual'] }),
  );
  const mapped = new Set(state.mapping.map((m) => m.pole));
  return el('td', { class: 'model-cell' }, mapped.has('marka') ? cellInput(row, 'marka') : null, cellInput(row, 'model'), select);
}

function rowActions(row) {
  const btns = [];
  const skip = el('button', {
    type: 'button',
    class: 'link',
    'data-action': row.pominiety ? 'restore' : 'skip',
    i18n: [row.pominiety ? 'import.restore' : 'import.skip_row'],
    onclick: () => (updateRow(row.nr, { pominiety: !row.pominiety }), render()),
  });
  if (row.status === 'decyzja' && !row.pominiety) {
    // Duplikat: trzy równorzędne decyzje, żadna nie jest domyślna.
    btns.push(
      el('button', {
        type: 'button',
        class: 'button secondary small',
        'data-action': 'merge',
        i18n: ['import.merge'],
        onclick: () => {
          state.rows = mergeDuplicate(state.rows, row.nr, state.evaluated);
          reevaluate();
          render();
        },
      }),
      el('button', {
        type: 'button',
        class: 'button secondary small',
        'data-action': 'keep',
        i18n: ['import.keep'],
        onclick: () => (updateRow(row.nr, { duplikat_ok: true }), render()),
      }),
      el('button', {
        type: 'button',
        class: 'button secondary small',
        'data-action': 'skip',
        i18n: ['import.skip_row'],
        onclick: () => (updateRow(row.nr, { pominiety: true }), render()),
      }),
    );
  } else {
    btns.push(skip);
  }
  return el('td', { class: 'row-actions' }, btns);
}

function previewRows() {
  const out = [];
  for (const row of state.evaluated) {
    if (state.tylkoBledy && (row.status === 'ok' || row.pominiety)) continue;
    const status = row.pominiety ? 'pominiety' : row.status;
    out.push(
      el(
        'tr',
        { class: `row-${status}`, 'data-nr': String(row.nr), 'data-status': status },
        el('td', {}, el('span', { class: `row-status row-status-${status}`, i18n: [`import.status.${status}`] })),
        el('td', { class: 'num', data: String(row.nr) }),
        modelCell(row),
        POLA_PODGLADU.map((p) => el('td', {}, cellInput(row, p))),
        rowActions(row),
      ),
    );
    const msgs = row.pominiety ? [] : row.komunikaty;
    if (msgs.length) {
      out.push(
        el(
          'tr',
          { class: `msg-row row-${status}`, 'data-msg-for': String(row.nr) },
          el('td', { colspan: String(POLA_PODGLADU.length + 4) }, el('ul', { class: 'msgs' }, msgs.map(msgItem))),
        ),
      );
    }
  }
  return out;
}

function confirmImport() {
  if (summarize(state.evaluated).decyzja > 0) return;
  const ok = state.evaluated.filter((r) => !r.pominiety && r.pozycja);
  if (ok.length === 0) return;
  dodajPozycje(ok.map((r) => r.pozycja));
  const nrs = new Set(ok.map((r) => r.nr));
  const n = ok.reduce((s, r) => s + r.pozycja.ilosc, 0);
  state.rows = state.rows.filter((r) => !nrs.has(r.nr) && !r.pominiety);
  if (state.rows.length === 0) return reset({ key: 'import.done', params: { n }, typ: 'ok' });
  reevaluate();
  state.komunikat = { key: 'import.done_partial', params: { n, reszta: state.rows.length }, typ: 'ok' };
  render();
}

function stepPreview() {
  const s = summarize(state.evaluated);
  return el(
    'div',
    { class: 'import-step' },
    el('h3', { i18n: ['import.step_preview'] }),
    el('p', { id: 'import-summary', class: 'summary', i18n: ['import.summary', s] }),
    el(
      'label',
      { class: 'check', for: 'import-only-errors' },
      el('input', {
        id: 'import-only-errors',
        type: 'checkbox',
        checked: state.tylkoBledy,
        onchange: (e) => {
          state.tylkoBledy = e.target.checked;
          render();
        },
      }),
      el('span', { i18n: ['import.only_errors'] }),
    ),
    el(
      'div',
      { class: 'table-scroll' },
      el(
        'table',
        { class: 'preview-table' },
        el(
          'thead',
          {},
          el(
            'tr',
            {},
            el('th', { scope: 'col', i18n: ['import.col.status'] }),
            el('th', { scope: 'col', i18n: ['import.col.row'] }),
            el('th', { scope: 'col', i18n: ['field.car.model'] }),
            POLA_PODGLADU.map((p) => el('th', { scope: 'col', i18n: [`field.car.${p}`] })),
            el('th', { scope: 'col', i18n: ['import.col.actions'] }),
          ),
        ),
        el('tbody', {}, previewRows()),
      ),
    ),
    s.decyzja > 0 ? el('p', { id: 'import-decisions', class: 'status-error', role: 'status', i18n: ['import.decisions_pending', { n: s.decyzja }] }) : null,
    el(
      'div',
      { class: 'actions' },
      el('button', {
        id: 'import-confirm',
        type: 'button',
        class: 'button',
        disabled: s.do_dodania === 0 || s.decyzja > 0,
        i18n: ['import.confirm', { n: s.do_dodania }],
        onclick: confirmImport,
      }),
      el('button', { id: 'import-cancel', type: 'button', class: 'button secondary', i18n: ['import.cancel'], onclick: () => reset() }),
    ),
  );
}

function render() {
  const k = state.komunikat;
  root.classList.toggle('card-wide', Boolean(state.sheets));
  setChildren(root, 
    el('h2', { i18n: ['import.title'] }),
    el('p', { class: 'intro', i18n: ['import.intro'] }),
    k ? el('p', { id: 'import-message', class: k.typ === 'error' ? 'status-error' : 'status-ok', role: 'status', i18n: [k.key, k.params] }) : null,
    stepFile(),
    state.sheets ? stepMapping() : null,
    state.sheets && state.rows.length ? stepPreview() : null,
  );
}

export async function showImport(container) {
  if (root === container) return;
  root = container;
  ctx = await loadOrderContext();
  render();
}
