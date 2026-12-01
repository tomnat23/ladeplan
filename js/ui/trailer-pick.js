// Karta „Lawety do zlecenia”: profil + liczba sztuk, „Sprawdź pojemność” i „Wczytaj przykład”.
import { el, setChildren } from './dom.js';
import { t, getLang } from '../i18n.js';
import { loadResultContext, profileLawet, nazwaAttrs, storage } from './result-context.js';
import { wczytajWybor, zapiszWybor, wczytajUstawienia } from '../settings.js';
import { getPozycje, zastapZlecenie } from '../order.js';
import { pozycjeZPrzykladu } from '../result/example.js';
import { formatujParametry } from '../engine/format.js';

let root;
let ctx;
let komunikat = null; // klucz i18n komunikatu pod przyciskami

function zapisz(wybor) {
  try {
    zapiszWybor(storage, wybor);
    komunikat = null;
  } catch {
    komunikat = 'pick.save_error';
  }
  render();
}

function wierszWyboru(w, i, wybor, profile) {
  const r = ctx.zakresy.zlecenie.lawety_sztuk;
  const zmien = (zmiana) => zapisz(wybor.map((x, j) => (j === i ? { ...x, ...zmiana } : x)));
  const ilosci = [];
  for (let n = r.min; n <= r.max; n += 1) ilosci.push(n);
  return el(
    'div',
    { class: 'pick-row', 'data-pick': String(i) },
    el(
      'div',
      { class: 'field' },
      el('label', { for: `pick-profile-${i}`, i18n: ['pick.profile'] }),
      el(
        'select',
        { id: `pick-profile-${i}`, onchange: (e) => zmien({ profilId: e.target.value }) },
        profile.map((p) => el('option', { value: p.id, selected: p.id === w.profilId, ...nazwaAttrs(p) })),
      ),
    ),
    el(
      'div',
      { class: 'field field-qty' },
      el('label', { for: `pick-qty-${i}`, i18n: ['pick.qty'] }),
      el(
        'select',
        { id: `pick-qty-${i}`, onchange: (e) => zmien({ ilosc: Number(e.target.value) }) },
        ilosci.map((n) => el('option', { value: String(n), selected: n === w.ilosc, data: String(n) })),
      ),
    ),
    wybor.length > 1
      ? el('button', { type: 'button', class: 'link danger', 'data-action': 'pick-remove', i18n: ['pick.remove'], onclick: () => zapisz(wybor.filter((_, j) => j !== i)) })
      : null,
  );
}

function wczytajPrzyklad() {
  if (getPozycje().length && !confirm(t('pick.example_confirm'))) return;
  try {
    zastapZlecenie(pozycjeZPrzykladu(ctx.przyklad, ctx.cars));
    zapiszWybor(storage, ctx.przyklad.lawety);
  } catch {
    komunikat = 'pick.save_error';
    return render();
  }
  location.hash = '#/wynik';
}

function sprawdz() {
  if (getPozycje().length === 0) {
    komunikat = 'pick.empty_order';
    return render();
  }
  location.hash = '#/wynik';
}

function render() {
  const profile = profileLawet(ctx);
  const wybor = wczytajWybor(storage, profile, ctx.zakresy);
  const u = wczytajUstawienia(storage, ctx.rules, ctx.zakresy);
  const n = wybor.reduce((s, w) => s + w.ilosc, 0);
  const miejsca = wybor.reduce((s, w) => s + profile.find((p) => p.id === w.profilId).pojemnosc_aut * w.ilosc, 0);
  const wolny = profile.find((p) => !wybor.some((w) => w.profilId === p.id));
  const limit = formatujParametry({ limit_mm: u.limit_firmowy_mm }, getLang()).limit_mm;
  setChildren(
    root,
    el('h2', { i18n: ['pick.title'] }),
    el('p', { class: 'hint', i18n: ['pick.intro'] }),
    wybor.map((w, i) => wierszWyboru(w, i, wybor, profile)),
    wolny ? el('button', { type: 'button', id: 'pick-add', class: 'link', i18n: ['pick.add'], onclick: () => zapisz([...wybor, { profilId: wolny.id, ilosc: 1 }]) }) : null,
    el('p', { id: 'pick-total', class: 'total', i18n: ['pick.total', { n, miejsca }] }),
    el(
      'p',
      { class: 'hint' },
      el('span', { id: 'pick-settings', i18n: ['pick.settings_summary', { kraj: `@${ctx.rules.kraje[u.kraj].nazwa_klucz}`, limit_mm: limit }] }),
      ' ',
      el('a', { href: '#/ustawienia', i18n: ['pick.settings_link'] }),
    ),
    el(
      'div',
      { class: 'actions' },
      el('button', { type: 'button', id: 'check-capacity', class: 'button', i18n: ['pick.check'], onclick: sprawdz }),
      el('button', { type: 'button', id: 'load-example', class: 'button secondary', i18n: ['pick.example'], onclick: wczytajPrzyklad }),
    ),
    komunikat ? el('p', { id: 'pick-msg', class: 'status-error', role: 'alert', i18n: [komunikat] }) : null,
  );
}

export async function showTrailerPick(container) {
  ctx = await loadResultContext();
  komunikat = null;
  if (root !== container) {
    root = container;
    document.addEventListener('langchange', () => root.isConnected && render());
    document.addEventListener('orderchange', () => {
      if (komunikat === 'pick.empty_order') komunikat = null;
      render();
    });
  }
  render();
}
