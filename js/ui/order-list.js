// Lista aut zlecenia pogrupowana po postojach rozładunku.
import { el, setChildren } from './dom.js';
import { t } from '../i18n.js';
import { getPozycje, usunPozycje, wyczyscZlecenie, grupujPoPostojach, liczbaAut, wysokoscEfektywna } from '../order.js';
import { loadOrderContext, dataBadge } from './order-context.js';
import { editPozycja } from './order-form.js';
import { FLAGI } from '../import/order-rows.js';

let root;
let ctx;

const KOLUMNY = ['model', 'trasa', 'dlugosc', 'szerokosc', 'wysokosc_ef', 'masa', 'ilosc', 'flagi', 'akcje'];

function row(p) {
  const hEf = wysokoscEfektywna(p, ctx.rules);
  const flagi = FLAGI.filter((fl) => p[fl]).map((fl) => el('span', { class: 'badge badge-flag', i18n: [`order.flag_short_${fl}`] }));
  const szeroka = p.szerokosc_mm > ctx.rules.wspolne.ostrzezenie_szerokosc_mm;
  return el(
    'tr',
    { 'data-poz': p.id },
    el('td', {}, el('span', { data: `${p.marka} ${p.model} ${p.generacja ?? ''}`.trim() }), ' ', dataBadge(p)),
    el('td', { class: 'num', data: String(p.trasa ?? 1) }),
    el('td', { class: 'num', data: String(p.dlugosc_mm) }),
    el(
      'td',
      { class: szeroka ? 'num warn' : 'num' },
      el('span', { data: String(p.szerokosc_mm) }),
      szeroka ? el('span', { class: 'badge badge-warn', i18n: ['order.wide_short'] }) : null,
    ),
    el(
      'td',
      { class: 'num' },
      el('span', { data: String(hEf) }),
      p.box ? el('small', { class: 'hint', i18n: ['order.height_with_box', { h: p.wysokosc_mm, mm: ctx.rules.wspolne.dodatek_box_dachowy_mm }] }) : null,
    ),
    el('td', { class: 'num', data: String(p.masa_kg) }),
    el('td', { class: 'num', data: String(p.ilosc) }),
    el('td', {}, flagi),
    el(
      'td',
      { class: 'row-actions' },
      el('button', { type: 'button', class: 'link', 'data-action': 'edit', i18n: ['order.edit'], onclick: () => editPozycja(p) }),
      el('button', {
        type: 'button',
        class: 'link danger',
        'data-action': 'remove',
        i18n: ['order.remove'],
        onclick: () => usunPozycje(p.id),
      }),
    ),
  );
}

function render() {
  const pozycje = getPozycje();
  if (pozycje.length === 0) {
    root.replaceChildren(el('h2', { i18n: ['order.list_title'] }), el('p', { class: 'empty', i18n: ['order.list_empty'] }));
    return;
  }
  const grupy = grupujPoPostojach(pozycje);
  setChildren(root, 
    el('h2', { i18n: ['order.list_title'] }),
    el('p', { id: 'order-total', class: 'total', i18n: ['order.total', { n: liczbaAut(pozycje), postoje: grupy.length }] }),
    ...grupy.map((g) =>
      el(
        'section',
        { class: 'stop-group', 'data-postoj': String(g.postoj) },
        el('h3', { i18n: ['order.stop_n', { n: g.postoj, auta: liczbaAut(g.lista) }] }),
        el(
          'div',
          { class: 'table-scroll' },
          el(
            'table',
            { class: 'order-table' },
            el('thead', {}, el('tr', {}, KOLUMNY.map((k) => el('th', { scope: 'col', i18n: [`order.col.${k}`] })))),
            el('tbody', {}, g.lista.map(row)),
          ),
        ),
      ),
    ),
    el(
      'div',
      { class: 'actions' },
      el('button', {
        id: 'order-clear',
        type: 'button',
        class: 'button secondary',
        i18n: ['order.clear'],
        onclick: () => {
          if (confirm(t('order.clear_confirm'))) wyczyscZlecenie();
        },
      }),
    ),
  );
}

export async function showOrderList(container) {
  if (root === container) return render();
  root = container;
  ctx = await loadOrderContext();
  document.addEventListener('orderchange', render);
  render();
}
