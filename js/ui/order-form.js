// Formularz zlecenia: wyszukiwarka modelu z podpowiedziami, model spoza bazy, postój, ilość, flagi.
// Wartości parsuje ten sam kod co import (js/import/order-rows.js), więc „1,47 m” i „147 cm” działają tak samo.
import { el, setChildren } from './dom.js';
import { bindText } from '../i18n.js';
import { searchCars } from '../import/matcher.js';
import { evaluateRow, WYMIARY, FLAGI } from '../import/order-rows.js';
import { dodajPozycje, zmienPozycje } from '../order.js';
import { loadOrderContext, msgItem, carName } from './order-context.js';

const state = { ctx: null, car: null, manual: false, sugestie: [], aktywna: -1, edycja: null, bledy: [] };
let root;
let f = {}; // pola formularza

function input(id, pole, attrs = {}) {
  return el('input', { id, type: 'text', autocomplete: 'off', 'data-pole': pole, ...attrs });
}

function field(id, labelKey, control, hintKey) {
  return el(
    'div',
    { class: 'field', 'data-field': id },
    el('label', { for: id, i18n: [labelKey] }),
    control,
    hintKey && el('small', { class: 'hint', i18n: [hintKey] }),
    el('ul', { class: 'field-errors', id: `${id}-err` }),
  );
}

function build() {
  f.search = input('car-search', 'search', {
    role: 'combobox',
    'aria-autocomplete': 'list',
    'aria-expanded': 'false',
    'aria-controls': 'car-suggestions',
    'data-i18n-attr': 'placeholder:order.search_placeholder',
    oninput: onSearch,
    onkeydown: onSearchKey,
    onblur: () => setTimeout(closeSuggestions, 150),
  });
  f.list = el('ul', { id: 'car-suggestions', role: 'listbox', class: 'suggestions', hidden: true });
  f.selected = el('div', { id: 'car-selected', class: 'car-selected', 'aria-live': 'polite' });
  f.manual = el('input', { id: 'car-manual', type: 'checkbox', onchange: () => setManual(f.manual.checked) });
  f.marka = input('car-marka', 'marka');
  f.model = input('car-model', 'model');
  f.manualBox = el(
    'div',
    { class: 'manual-fields', hidden: true },
    field('car-marka', 'field.car.marka', f.marka),
    field('car-model', 'field.car.model', f.model),
  );
  f.dims = {};
  const dimFields = WYMIARY.map(([pole]) => {
    f.dims[pole] = input(`car-${pole}`, pole, { inputmode: 'decimal' });
    return field(`car-${pole}`, `field.car.${pole}`, f.dims[pole], pole === 'masa' ? 'order.hint_mass' : 'order.hint_length');
  });
  f.postoj = input('order-stop', 'postoj', { inputmode: 'numeric' });
  f.trasa = input('order-route', 'trasa', { inputmode: 'numeric', value: '1' });
  f.ilosc = input('order-qty', 'ilosc', { inputmode: 'numeric', value: '1' });
  f.flags = {};
  const flagFields = FLAGI.map((fl) => {
    f.flags[fl] = el('input', { id: `order-${fl}`, type: 'checkbox', 'data-pole': fl });
    return el('label', { class: 'check', for: `order-${fl}` }, f.flags[fl], el('span', { i18n: [`order.flag_${fl}`] }));
  });
  f.summary = el('div', { id: 'order-form-errors', class: 'error-summary', role: 'alert', hidden: true });
  f.submit = el('button', { id: 'order-add', type: 'submit', class: 'button', i18n: ['order.add'] });
  f.cancel = el('button', { id: 'order-cancel', type: 'button', class: 'button secondary', hidden: true, i18n: ['order.cancel_edit'], onclick: reset });
  f.done = el('p', { id: 'order-form-status', class: 'status-ok', role: 'status' });

  const form = el(
    'form',
    { id: 'order-form-el', novalidate: true, onsubmit: onSubmit },
    el('h2', { i18n: ['order.form_title'] }),
    el(
      'div',
      { class: 'field search-field', 'data-field': 'car-search' },
      el('label', { for: 'car-search', i18n: ['order.search_label'] }),
      el('div', { class: 'combo' }, f.search, f.list),
      el('ul', { class: 'field-errors', id: 'car-search-err' }),
    ),
    f.selected,
    el('label', { class: 'check', for: 'car-manual' }, f.manual, el('span', { i18n: ['order.manual'] })),
    f.manualBox,
    el('p', { class: 'hint dims-note', id: 'dims-note', i18n: ['order.dims_note_db'] }),
    el('div', { class: 'dims-grid' }, dimFields),
    el(
      'div',
      { class: 'dims-grid' },
      field('order-stop', 'field.car.postoj', f.postoj),
      field('order-route', 'field.car.trasa', f.trasa, 'order.hint_route'),
      field('order-qty', 'field.car.ilosc', f.ilosc),
    ),
    el('fieldset', { class: 'flags' }, el('legend', { i18n: ['order.flags'] }), flagFields),
    f.summary,
    el('div', { class: 'actions' }, f.submit, f.cancel),
    f.done,
  );
  root.replaceChildren(form);
}

// ---------- wyszukiwarka ----------

function onSearch() {
  state.car = null;
  renderSelected();
  const q = f.search.value;
  state.sugestie = q.trim() ? searchCars(q, state.ctx.index, 8) : [];
  state.aktywna = state.sugestie.length ? 0 : -1;
  renderSuggestions();
}

function renderSuggestions() {
  const open = state.sugestie.length > 0 || f.search.value.trim() !== '';
  f.list.replaceChildren(
    ...state.sugestie.map((car, i) =>
      el(
        'li',
        {
          id: `car-opt-${i}`,
          role: 'option',
          'aria-selected': String(i === state.aktywna),
          class: i === state.aktywna ? 'active' : null,
          'data-car': car.id,
          onmousedown: (e) => (e.preventDefault(), pick(car)),
        },
        el('span', { data: carName(car) }),
        car.zweryfikowane ? null : el('span', { class: 'badge badge-estimate', i18n: ['order.badge_estimated'] }),
      ),
    ),
  );
  if (state.sugestie.length === 0 && open) {
    f.list.append(el('li', { class: 'no-results', role: 'presentation', i18n: ['order.no_results'] }));
  }
  f.list.hidden = !open;
  f.search.setAttribute('aria-expanded', String(open));
  if (state.aktywna >= 0) f.search.setAttribute('aria-activedescendant', `car-opt-${state.aktywna}`);
  else f.search.removeAttribute('aria-activedescendant');
}

function closeSuggestions() {
  f.list.hidden = true;
  f.search.setAttribute('aria-expanded', 'false');
  f.search.removeAttribute('aria-activedescendant');
}

function onSearchKey(e) {
  if (f.list.hidden || state.sugestie.length === 0) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const n = state.sugestie.length;
    state.aktywna = (state.aktywna + (e.key === 'ArrowDown' ? 1 : n - 1)) % n;
    renderSuggestions();
  } else if (e.key === 'Enter') {
    e.preventDefault();
    pick(state.sugestie[state.aktywna]);
  } else if (e.key === 'Escape') {
    closeSuggestions();
  }
}

function pick(car) {
  state.car = car;
  f.search.value = carName(car);
  closeSuggestions();
  if (state.manual) setManual(false);
  renderSelected();
  f.postoj.focus();
}

function renderSelected() {
  const car = state.car;
  WYMIARY.forEach(([pole, , dbKey]) => {
    const v = car?.[dbKey];
    if (car && Number.isFinite(v)) f.dims[pole].setAttribute('placeholder', String(v));
    else f.dims[pole].removeAttribute('placeholder');
  });
  if (!car) return f.selected.replaceChildren();
  setChildren(f.selected, 
    el('strong', { data: carName(car) }),
    ' ',
    car.zweryfikowane
      ? el('span', { class: 'badge badge-verified', i18n: ['order.badge_verified'] })
      : el('span', { class: 'badge badge-estimate', i18n: ['order.badge_estimated'] }),
    el('div', {
      class: 'car-dims',
      i18n: [
        'order.car_dims',
        {
          dl: car.dlugosc_mm,
          sz: car.szerokosc_mm,
          wys: car.wysokosc_mm,
          masa: car.masa_max_kg ?? '–',
        },
      ],
    }),
    car.masa_max_kg === null ? el('div', { class: 'hint', i18n: ['order.mass_missing'] }) : null,
  );
}

function setManual(on) {
  state.manual = on;
  f.manual.checked = on;
  f.manualBox.hidden = !on;
  bindText(document.getElementById('dims-note'), on ? 'order.dims_note_manual' : 'order.dims_note_db');
  if (on) {
    state.car = null;
    renderSelected();
    if (!f.model.value && f.search.value) f.model.value = f.search.value;
  }
}

// ---------- zapis ----------

function rawFromForm() {
  const raw = {
    marka: state.manual ? f.marka.value : '',
    model: state.manual ? f.model.value : f.search.value,
    postoj: f.postoj.value,
    trasa: f.trasa.value,
    ilosc: f.ilosc.value,
  };
  WYMIARY.forEach(([pole]) => (raw[pole] = f.dims[pole].value));
  FLAGI.forEach((fl) => (raw[fl] = f.flags[fl].checked));
  return raw;
}

const POLE_ID = {
  model: 'car-search',
  marka: 'car-marka',
  postoj: 'order-stop',
  trasa: 'order-route',
  ilosc: 'order-qty',
  dlugosc: 'car-dlugosc',
  szerokosc: 'car-szerokosc',
  wysokosc: 'car-wysokosc',
  masa: 'car-masa',
};

function fieldIdFor(m) {
  const pole = typeof m.params.pole === 'string' ? m.params.pole.replace('@field.car.', '') : null;
  if (pole === 'model' && state.manual) return 'car-model';
  if (pole) return POLE_ID[pole] ?? null;
  if (['model_unknown', 'model_ambiguous', 'model_fuzzy', 'select_model'].includes(m.kod)) return 'car-search';
  return null;
}

function showErrors(msgs) {
  root.querySelectorAll('.field-errors').forEach((u) => u.replaceChildren());
  root.querySelectorAll('[aria-invalid]').forEach((i) => i.removeAttribute('aria-invalid'));
  const bledy = msgs.filter((m) => m.typ === 'blad');
  f.summary.hidden = bledy.length === 0;
  if (bledy.length === 0) return f.summary.replaceChildren();
  f.summary.replaceChildren(el('p', { i18n: ['order.errors_title', { n: bledy.length }] }), el('ul', {}, bledy.map(msgItem)));
  let first = null;
  for (const m of bledy) {
    const id = fieldIdFor(m);
    if (!id) continue;
    document.getElementById(`${id}-err`)?.append(msgItem(m));
    const inp = document.getElementById(id);
    inp?.setAttribute('aria-invalid', 'true');
    first ??= inp;
  }
  first?.focus();
}

function onSubmit(e) {
  e.preventDefault();
  clearStatus();
  const raw = rawFromForm();
  let wybor;
  if (state.manual) wybor = 'reczne';
  else if (state.car) wybor = { carId: state.car.id };
  const ev = evaluateRow(raw, { wybor }, state.ctx);
  const msgs = [...ev.komunikaty];
  // W formularzu model z bazy trzeba wybrać z listy (albo zaznaczyć „model spoza bazy”) – bez zgadywania.
  if (!wybor && ev.match?.pewnosc !== 'dokladne' && !msgs.some((m) => m.typ === 'blad' && m.kod.startsWith('model_'))) {
    msgs.push({ typ: 'blad', kod: 'select_model', params: {} });
  }
  if (msgs.some((m) => m.typ === 'blad')) return showErrors(msgs);
  showErrors([]);
  if (state.edycja) {
    zmienPozycje(state.edycja, ev.pozycja);
    reset();
    bindText(f.done, 'order.saved');
  } else {
    dodajPozycje([ev.pozycja]);
    const name = ev.car ? carName(ev.car) : `${ev.pozycja.marka} ${ev.pozycja.model}`.trim();
    resetFields();
    bindText(f.done, 'order.added', { nazwa: name, n: ev.pozycja.ilosc });
    f.search.focus();
  }
}

function resetFields() {
  state.car = null;
  setManual(false);
  [f.search, f.marka, f.model, f.postoj, ...Object.values(f.dims)].forEach((i) => (i.value = ''));
  f.ilosc.value = '1';
  f.trasa.value = '1';
  Object.values(f.flags).forEach((c) => (c.checked = false));
  renderSelected();
  showErrors([]);
}

function reset() {
  state.edycja = null;
  resetFields();
  bindText(f.submit, 'order.add');
  f.cancel.hidden = true;
  clearStatus();
}

function clearStatus() {
  f.done.textContent = '';
  delete f.done.dataset.i18n;
  delete f.done.dataset.i18nParams;
}

// Edycja pozycji z listy zlecenia.
export function editPozycja(poz) {
  resetFields();
  state.edycja = poz.id;
  const car = poz.carId ? state.ctx.cars.find((c) => c.id === poz.carId) : null;
  if (car) {
    pick(car);
    (poz.nadpisane ?? []).forEach((pole) => {
      const key = WYMIARY.find(([p]) => p === pole)[1];
      f.dims[pole].value = String(poz[key]);
    });
  } else {
    setManual(true);
    f.marka.value = poz.marka ?? '';
    f.model.value = poz.model ?? '';
    WYMIARY.forEach(([pole, key]) => (f.dims[pole].value = poz[key] ?? ''));
  }
  f.postoj.value = String(poz.postoj);
  f.ilosc.value = String(poz.ilosc);
  f.trasa.value = String(poz.trasa ?? 1);
  FLAGI.forEach((fl) => (f.flags[fl].checked = Boolean(poz[fl])));
  bindText(f.submit, 'order.save_changes');
  f.cancel.hidden = false;
  clearStatus();
  root.scrollIntoView({ behavior: 'smooth', block: 'start' });
  f.search.focus();
}

export async function showOrderForm(container) {
  if (root === container) return;
  root = container;
  state.ctx = await loadOrderContext();
  build();
}

