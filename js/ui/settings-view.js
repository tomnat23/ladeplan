// Ustawienia firmy (#/ustawienia): profil przepisów (kraj) i limit firmowy wysokości – zapis w localStorage.
import { el, setChildren } from './dom.js';
import { getLang } from '../i18n.js';
import { loadResultContext, storage } from './result-context.js';
import { wczytajUstawienia, zapiszUstawienia, walidujUstawienia, SETTINGS_KEY } from '../settings.js';
import { parseLength } from '../import/normalize.js';
import { formatujParametry } from '../engine/format.js';

let root;
let ctx;
let status = null; // { key, typ }
let bledy = [];
let wpisane = null; // { kraj, limit } – tekst wpisany przed błędem

const POLE = '@settings.limit';

function infoPrawne(kraj) {
  const k = ctx.rules.kraje[kraj];
  return el('p', {
    id: 'settings-legal',
    class: 'hint',
    i18n: ['settings.legal_info', { kraj: `@${k.nazwa_klucz}`, ...formatujParametry({ limit_mm: k.limit_prawny_mm }, getLang()), podstawa: k.limit_prawny_podstawa }],
  });
}

function zapisz(f) {
  status = null;
  wpisane = { kraj: f.kraj.value, limit: f.limit.value };
  const r = parseLength(f.limit.value, { range: ctx.zakresy.przepisy.limit_wysokosci_mm, slowniki: ctx.slowniki });
  if (r.error || r.value === null) {
    bledy = [{ key: `import.msg.${r.error ?? 'missing_value'}`, params: { ...(r.params ?? {}), pole: POLE } }];
    return render(true);
  }
  const { bledy: b } = walidujUstawienia({ kraj: f.kraj.value, limit_firmowy_mm: r.value }, ctx.rules, ctx.zakresy);
  if (b.length) {
    bledy = b.map((x) => ({ key: x.pole === 'kraj' ? `engine.error.${x.kod}` : `import.msg.${x.kod}`, params: { ...x.params, pole: POLE } }));
    return render(true);
  }
  try {
    zapiszUstawienia(storage, { kraj: f.kraj.value, limit_firmowy_mm: r.value });
    status = { key: 'settings.saved', typ: 'ok' };
  } catch {
    status = { key: 'pick.save_error', typ: 'error' };
  }
  bledy = [];
  wpisane = null;
  render();
}

function przywroc() {
  try {
    storage.removeItem(SETTINGS_KEY);
    status = { key: 'settings.reset_done', typ: 'ok' };
  } catch {
    status = { key: 'pick.save_error', typ: 'error' };
  }
  bledy = [];
  wpisane = null;
  render();
}

function render(fokusNaBledzie = false) {
  const u = wczytajUstawienia(storage, ctx.rules, ctx.zakresy);
  const kraj = wpisane?.kraj ?? u.kraj;
  const f = {};
  f.kraj = el(
    'select',
    { id: 'settings-country', onchange: () => setChildren(legal, infoPrawne(f.kraj.value)) },
    Object.entries(ctx.rules.kraje).map(([kod, k]) => el('option', { value: kod, selected: kod === kraj, i18n: [k.nazwa_klucz] })),
  );
  f.limit = el('input', {
    id: 'settings-limit',
    type: 'text',
    inputmode: 'decimal',
    autocomplete: 'off',
    value: wpisane?.limit ?? String(u.limit_firmowy_mm),
    'aria-invalid': bledy.length ? 'true' : null,
    'aria-describedby': 'settings-limit-hint settings-limit-err',
  });
  const legal = el('div', {}, infoPrawne(kraj));
  setChildren(
    root,
    el(
      'form',
      { id: 'settings-form-el', novalidate: true, onsubmit: (e) => (e.preventDefault(), zapisz(f)) },
      el('div', { class: 'field' }, el('label', { for: 'settings-country', i18n: ['settings.country'] }), f.kraj),
      legal,
      el(
        'div',
        { class: 'field' },
        el('label', { for: 'settings-limit', i18n: ['settings.limit'] }),
        f.limit,
        el('small', { id: 'settings-limit-hint', class: 'hint', i18n: ['settings.limit_hint'] }),
        el('ul', { id: 'settings-limit-err', class: 'field-errors' }, bledy.map((b) => el('li', { i18n: [b.key, b.params] }))),
      ),
      el(
        'div',
        { class: 'actions' },
        el('button', { type: 'submit', id: 'settings-save', class: 'button', i18n: ['settings.save'] }),
        el('button', { type: 'button', id: 'settings-reset', class: 'button secondary', i18n: ['settings.reset'], onclick: przywroc }),
      ),
      status ? el('p', { id: 'settings-status', class: status.typ === 'ok' ? 'status-ok' : 'status-error', role: 'status', i18n: [status.key] }) : null,
    ),
  );
  if (fokusNaBledzie) f.limit.focus();
}

export async function showSettings(container) {
  ctx = await loadResultContext();
  status = null;
  bledy = [];
  wpisane = null;
  if (root !== container) {
    root = container;
    document.addEventListener('langchange', () => root.isConnected && !root.closest('[hidden]') && render());
  }
  render();
}
