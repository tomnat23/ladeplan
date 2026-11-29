// Edytor profilu lawety: podgląd i edycja limitów, zapis w localStorage, przywracanie wartości domyślnych.
// Wszystkie napisy przez i18n (bindText); wartości z danych (kody pozycji, nazwy) mają atrybut data-data.
import { t, bindText } from '../i18n.js';
import { loadData } from '../data-loader.js';
import { getTrailerOverrides, saveTrailerOverride, removeTrailerOverride } from '../store.js';
import { validateTrailerProfile, ZRODLA, REGULY_WYSOKICH, LIMITY_JEDNOSTKI } from '../engine/schema.js';
import { mergeTrailerProfiles, deepEqual, setAt, getAt } from '../engine/trailers.js';

const KOLUMNY_LIMITOW = ['max_dlugosc_mm', 'max_wysokosc_mm', 'max_masa_kg', 'max_suma_wysokosci_pary_mm', 'szerokosc_przejazdu_mm'];

const state = {
  defaults: null, // data/trailers.json
  zakresy: null, // data/validation.json
  wybrany: null, // id profilu
  robocza: null, // edytowana kopia wybranego profilu
  bledy: [],
  komunikat: null, // { key, params, typ: 'ok' | 'error' }
  odrzucone: [],
};

let root;

function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'i18n') bindText(e, v[0], v[1]);
    else if (k === 'data') e.textContent = v, e.setAttribute('data-data', '');
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  children.flat().forEach((c) => c && e.append(c));
  return e;
}

const nazwaProfilu = (p) => (p.nazwa_klucz ? `@${p.nazwa_klucz}` : p.nazwa);

function domyslny(id) {
  return state.defaults.profile.find((p) => p.id === id);
}

function listaProfili() {
  return mergeTrailerProfiles(state.defaults, getTrailerOverrides(), state.zakresy);
}

function wybierz(id) {
  const { profile } = listaProfili();
  const wpis = profile.find((p) => p.profil.id === id) ?? profile[0];
  state.wybrany = wpis.profil.id;
  state.robocza = structuredClone(wpis.profil);
  state.bledy = [];
}

// ---------- pola edycji ----------

function bledyDla(path) {
  return state.bledy.filter((e) => e.path === path || e.path.startsWith(`${path}.`));
}

function poleLiczby(path, etykietaKey) {
  const lim = getAt(state.robocza, path);
  const bledy = bledyDla(path);
  const input = el('input', {
    type: 'number',
    inputmode: 'numeric',
    step: '1',
    class: 'num',
    value: lim?.wartosc ?? '',
    'data-path': `${path}.wartosc`,
    'aria-invalid': bledy.length ? 'true' : null,
    oninput: (ev) => {
      const v = ev.target.value.trim();
      setAt(state.robocza, `${path}.wartosc`, v === '' ? null : Number(v));
    },
  });
  input.setAttribute('aria-label', t(etykietaKey));
  input.dataset.i18nAttr = `aria-label:${etykietaKey}`;
  const select = el(
    'select',
    {
      class: 'src',
      'data-path': `${path}.zrodlo`,
      'data-i18n-attr': 'aria-label:editor.source',
      'aria-label': t('editor.source'),
      onchange: (ev) => setAt(state.robocza, `${path}.zrodlo`, ev.target.value),
    },
    ZRODLA.map((z) => el('option', { value: z, selected: lim?.zrodlo === z, i18n: [`enum.zrodlo.${z}`] })),
  );
  return el(
    'div',
    { class: `limit${bledy.length ? ' has-error' : ''}` },
    input,
    select,
    bledy.map((e) => el('span', { class: 'field-error', i18n: [`error.${e.code}`, e.params] })),
  );
}

// ---------- widok ----------

function naglowek() {
  const { profile } = listaProfili();
  const wpis = profile.find((p) => p.profil.id === state.wybrany);
  const select = el(
    'select',
    {
      id: 'trailer-profile',
      onchange: (ev) => {
        wybierz(ev.target.value);
        state.komunikat = null;
        render();
      },
    },
    profile.map(({ profil, zmieniony }) =>
      el('option', {
        value: profil.id,
        selected: profil.id === state.wybrany,
        i18n: [zmieniony ? 'editor.option_changed' : 'editor.option', { nazwa: nazwaProfilu(profil) }],
      }),
    ),
  );
  const p = state.robocza;
  return el(
    'div',
    { class: 'editor-head' },
    el('label', { for: 'trailer-profile', i18n: ['editor.profile_label'] }),
    el('div', { class: 'profile-select' }, select, wpis?.zmieniony ? el('span', { class: 'badge', i18n: ['editor.changed_badge'] }) : null),
    el(
      'dl',
      { class: 'profile-meta' },
      el('dt', { i18n: ['editor.rodzaj'] }),
      el('dd', { i18n: [`enum.rodzaj.${p.rodzaj_zestawu}`] }),
      el('dt', { i18n: ['editor.pojemnosc'] }),
      el('dd', { i18n: ['editor.pojemnosc_value', { n: p.pojemnosc_aut }] }),
      el('dt', {}, el('label', { for: 'trailer-rule', i18n: ['editor.regula'] })),
      el(
        'dd',
        {},
        el(
          'select',
          { id: 'trailer-rule', 'data-path': 'regula_wysokich', onchange: (ev) => (p.regula_wysokich = ev.target.value) },
          REGULY_WYSOKICH.map((r) => el('option', { value: r, selected: p.regula_wysokich === r, i18n: [`enum.regula.${r}`] })),
        ),
      ),
    ),
  );
}

function sekcjaCiagnika() {
  if (!state.robocza.masa_ciagnika_kg) return null;
  return el(
    'section',
    { class: 'unit' },
    el('h3', { i18n: ['editor.tractor'] }),
    el('div', { class: 'unit-limits' }, el('div', { class: 'unit-limit' }, el('span', { class: 'label', i18n: ['field.masa_ciagnika_kg'] }), poleLiczby('masa_ciagnika_kg', 'field.masa_ciagnika_kg'))),
  );
}

function sekcjaJednostki(j, ji) {
  const base = `jednostki.${ji}`;
  const limity = LIMITY_JEDNOSTKI.map(([key]) =>
    el('div', { class: 'unit-limit' }, el('span', { class: 'label', i18n: [`field.${key}`] }), poleLiczby(`${base}.${key}`, `field.${key}`)),
  );
  const thead = el(
    'tr',
    {},
    ['kod', 'poziom', ...KOLUMNY_LIMITOW, 'para', 'kolejnosc_rozladunku'].map((c) => el('th', { scope: 'col', i18n: [`col.${c}`] })),
  );
  const wiersze = j.pozycje.map((p, pi) => {
    const pb = `${base}.pozycje.${pi}`;
    const komorkaLimitu = (key) => {
      if (key === 'max_suma_wysokosci_pary_mm' && !p.para) return el('td', { class: 'muted', i18n: ['editor.no_pair'] });
      if (key === 'szerokosc_przejazdu_mm' && !p.szerokosc_przejazdu_mm) return el('td', { class: 'muted', i18n: ['editor.inherited'] });
      return el('td', {}, poleLiczby(`${pb}.${key}`, `col.${key}`));
    };
    return el(
      'tr',
      {},
      el('th', { scope: 'row', data: p.kod }),
      el('td', { i18n: [`enum.poziom.${p.poziom}`] }),
      KOLUMNY_LIMITOW.map(komorkaLimitu),
      p.para ? el('td', { data: p.para }) : el('td', { class: 'muted', i18n: ['editor.no_pair'] }),
      el('td', { class: 'num-cell', data: String(p.kolejnosc_rozladunku) }),
    );
  });
  return el(
    'section',
    { class: 'unit' },
    el('h3', { i18n: [`enum.typ.${j.typ}`] }),
    el('h4', { i18n: ['editor.unit_limits'] }),
    el('div', { class: 'unit-limits' }, limity),
    el('h4', { i18n: ['editor.positions'] }),
    el('div', { class: 'table-scroll', tabindex: '0', role: 'region', 'data-i18n-attr': 'aria-label:editor.positions', 'aria-label': t('editor.positions') }, el('table', { class: 'positions' }, el('thead', {}, thead), el('tbody', {}, wiersze))),
  );
}

// Czytelne miejsce błędu: kod pozycji albo jednostka + nazwa pola.
function opisMiejsca(path) {
  const m = path.match(/^jednostki\.(\d+)(?:\.pozycje\.(\d+))?\.?([a-z_]+)?/);
  if (m) {
    const j = state.robocza.jednostki[+m[1]];
    if (m[2] !== undefined) {
      return { miejsce: j.pozycje[+m[2]]?.kod ?? path, pole: m[3] ? `@col.${m[3]}` : '@editor.positions' };
    }
    return { miejsce: `@enum.typ.${j.typ}`, pole: m[3] ? `@field.${m[3]}` : '@editor.unit_limits' };
  }
  const pole = path.split('.')[0];
  return { miejsce: '@editor.profile_label', pole: pole === 'masa_ciagnika_kg' ? '@field.masa_ciagnika_kg' : '@editor.profile_label' };
}

function bledyOgolne() {
  if (!state.bledy.length) return null;
  return el(
    'div',
    { class: 'error-summary', role: 'alert' },
    el('p', { i18n: ['editor.errors_title', { n: state.bledy.length }] }),
    el('ul', {}, state.bledy.map((e) => el('li', { i18n: ['editor.error_line', { ...e.params, ...opisMiejsca(e.path), komunikat: `@error.${e.code}` }] }))),
  );
}

function akcje() {
  return el(
    'div',
    { class: 'editor-actions' },
    el('button', { type: 'button', class: 'primary', id: 'trailer-save', onclick: zapisz, i18n: ['editor.save'] }),
    el('button', { type: 'button', id: 'trailer-reset', onclick: przywroc, i18n: ['editor.reset'] }),
  );
}

function komunikat() {
  const box = el('p', { class: 'status', role: 'status', 'aria-live': 'polite', id: 'trailer-status' });
  if (state.komunikat) {
    bindText(box, state.komunikat.key, state.komunikat.params);
    box.classList.add(state.komunikat.typ);
  }
  return box;
}

function render() {
  if (!root) return;
  const fokus = document.activeElement?.dataset?.path;
  if (!state.defaults) return;
  const czesci = [
    naglowek(),
    state.odrzucone.length ? el('p', { class: 'status error', i18n: ['editor.override_rejected', { n: state.odrzucone.length }] }) : null,
    bledyOgolne(),
    sekcjaCiagnika(),
    state.robocza.jednostki.map((j, ji) => sekcjaJednostki(j, ji)),
    akcje(),
    komunikat(),
  ];
  // replaceChildren nie spłaszcza tablic i zamienia null na tekst – stąd flat + filtr.
  root.replaceChildren(...czesci.flat().filter(Boolean));
  if (fokus) root.querySelector(`[data-path="${fokus}"]`)?.focus();
}

// ---------- akcje ----------

function zapisz() {
  const p = state.robocza;
  state.bledy = validateTrailerProfile(p, state.zakresy);
  if (state.bledy.length) {
    state.komunikat = null;
    render();
    root.querySelector('[aria-invalid="true"]')?.focus();
    return;
  }
  try {
    if (deepEqual(p, domyslny(p.id))) {
      removeTrailerOverride(p.id);
      state.komunikat = { key: 'editor.saved_default', typ: 'ok' };
    } else {
      saveTrailerOverride(structuredClone(p));
      state.komunikat = { key: 'editor.saved', params: { nazwa: nazwaProfilu(p) }, typ: 'ok' };
    }
  } catch {
    state.komunikat = { key: 'editor.storage_error', typ: 'error' };
  }
  render();
}

function przywroc() {
  const def = domyslny(state.wybrany);
  if (!window.confirm(t('editor.reset_confirm', { nazwa: nazwaProfilu(def) }))) return;
  try {
    removeTrailerOverride(def.id);
  } catch {
    state.komunikat = { key: 'editor.storage_error', typ: 'error' };
    render();
    return;
  }
  wybierz(def.id);
  state.komunikat = { key: 'editor.reset_done', params: { nazwa: nazwaProfilu(def) }, typ: 'ok' };
  render();
}

// ---------- start ----------

export async function showTrailerEditor(container) {
  root = container;
  if (!state.defaults) {
    bindText(root, 'editor.loading');
    try {
      [state.defaults, state.zakresy] = await Promise.all([loadData('trailers.json'), loadData('validation.json')]);
    } catch (e) {
      console.error(e);
      bindText(root, 'editor.load_error');
      return;
    }
  }
  // Kontener nie może zostać z kluczem „Wczytywanie…” – inaczej zmiana języka nadpisałaby cały edytor.
  delete root.dataset.i18n;
  delete root.dataset.i18nParams;
  state.odrzucone = listaProfili().odrzucone;
  if (!state.robocza) wybierz(state.defaults.profile[0].id);
  render();
}

// Po zmianie języka teksty z data-i18n przełączają się same; select z opcjami i komunikaty też są związane kluczami.
document.addEventListener('langchange', () => {
  if (root && state.robocza && !root.closest('[hidden]')) render();
});
