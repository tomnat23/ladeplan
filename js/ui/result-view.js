// Ekran wyniku (#/wynik): „Mieści się / Nie mieści się”, auta poza planem z powodami, paski masy,
// schemat każdej lawety i ręczna korekta (przeciągnij albo dotknij auto, potem pozycję) z ponownym sprawdzeniem.
import { el, setChildren } from './dom.js';
import { getLang } from '../i18n.js';
import { loadResultContext, profileLawet, nazwaParam, storage } from './result-context.js';
import { schematLawety } from './schema-svg.js';
import { getPozycje } from '../order.js';
import { wczytajUstawienia, wczytajWybor, rozwinLawety } from '../settings.js';
import { planujZaladunek } from '../engine/plan.js';
import { kontekstKraju } from '../engine/checks.js';
import { formatujParametry, kluczKomunikatu } from '../engine/format.js';
import { budujStan, przesun, przelicz, noweBledy, noweOstrzezenia, grupujKomunikaty, autaNaLawecie } from '../result/model.js';
import { klasaPostoju } from '../result/layout.js';

let root;
let ctx;
let klucz = null; // dane wejściowe ostatniego planu – zmiana = nowy plan
let wej;
let wynik;
let ectx;
let stan;
let historia = [];
let ostatniRuch = null;
let wybrane = null; // 'nr:kod' | 'lista:nr'
let drag = null;
let poDrag = false;

const fmt = (params) => formatujParametry(params, getLang());

// Komunikat silnika: „Auto N (nazwa): ” + treść, oba jako klucze i18n.
function komunikat(k, rodzaj, bezAuta = false) {
  const p = fmt(k.params);
  const zAutem = !bezAuta && rodzaj !== 'error' && k.params?.nr !== undefined;
  return el('li', { class: `msg msg-${rodzaj}`, 'data-kod': k.kod }, zAutem ? el('span', { i18n: ['engine.car', p] }) : null, el('span', { i18n: [kluczKomunikatu(k, rodzaj), p] }));
}

function wczytajWejscie() {
  const profile = profileLawet(ctx);
  const ustawienia = wczytajUstawienia(storage, ctx.rules, ctx.zakresy);
  const wybor = wczytajWybor(storage, profile, ctx.zakresy);
  return { pozycje: getPozycje(), lawety: rozwinLawety(wybor, profile), ustawienia };
}

function planuj() {
  const { pozycje, lawety, ustawienia } = wej;
  const opcje = { limit_firmowy_mm: ustawienia.limit_firmowy_mm };
  wynik = planujZaladunek({ auta: pozycje, lawety, kraj: ustawienia.kraj, opcje }, { rules: ctx.rules, zakresy: ctx.zakresy });
  ectx = kontekstKraju(ctx.rules, ustawienia.kraj, opcje);
  stan = budujStan(wynik, lawety);
  historia = [];
  ostatniRuch = null;
  wybrane = null;
}

// Ostrzeżenia pogrupowane: „6× Tesla Model Y: szerokość …”; pojedyncze jak zwykle „Auto N (nazwa): …”.
function komunikatyGrupami(lista, rodzaj) {
  return grupujKomunikaty(lista).map((g) => {
    if (g.auta.length < 2) return komunikat(g, rodzaj);
    const p = fmt(g.params);
    const auto = znajdzAuto(g.auta[0]);
    return el(
      'li',
      { class: `msg msg-${rodzaj} msg-group`, 'data-kod': g.kod, 'data-auta': g.auta.join(',') },
      el('span', { i18n: ['engine.car_group', { n: g.auta.length, nazwa: auto ? krotkaNazwa(auto) : g.params.nazwa }] }),
      el('span', { i18n: [kluczKomunikatu(g, rodzaj), p] }),
    );
  });
}

function znajdzAuto(nr) {
  for (const l of stan.lawety) for (const a of autaNaLawecie(l)) if (a.nr === nr) return a;
  return stan.nieprzydzielone.find((n) => n.auto.nr === nr)?.auto ?? null;
}

// Krótka nazwa na schemacie: marka + model z pozycji zlecenia.
function krotkaNazwa(auto) {
  const p = wej.pozycje[auto.pozycjaZlecenia];
  return p ? `${p.marka ?? ''} ${p.model ?? ''}`.trim() || auto.nazwa : auto.nazwa;
}

function ruch(skad, dokad) {
  const nowy = przesun(stan, skad, dokad);
  wybrane = null;
  if (nowy === stan) return render();
  const przed = przelicz(stan, ectx);
  const po = przelicz(nowy, ectx);
  historia.push(stan);
  stan = nowy;
  ostatniRuch = { nowe: noweBledy(przed, po), ostrzezenia: noweOstrzezenia(przed, po) };
  render();
}

function cofnij() {
  if (!historia.length) return;
  stan = historia.pop();
  ostatniRuch = null;
  wybrane = null;
  render();
}

const parsuj = (id) => {
  if (id === 'lista') return { lista: true };
  const [a, b] = id.split(':');
  return a === 'lista' ? { lista: Number(b) } : { laweta: Number(a), pozycja: b };
};

// ---------- sekcje ----------

function baner(p) {
  const naLawetach = stan.lawety.reduce((s, l) => s + autaNaLawecie(l).length, 0);
  return el(
    'div',
    { id: 'result-status', class: `result-banner banner-${p.status}`, role: 'status', 'data-status': p.status },
    el('strong', { class: 'banner-title', i18n: [`engine.status.${p.status}`] }),
    el('p', { id: 'result-summary', i18n: ['result.summary', { n: naLawetach, razem: naLawetach + p.nieprzydzielone.length, lawety: stan.lawety.length }] }),
    el('p', { id: 'result-label', class: 'banner-label', i18n: ['engine.label.plan_orientacyjny'] }),
    stan.ruchy ? el('p', { class: 'banner-note', i18n: ['result.manual_note', { n: stan.ruchy }] }) : null,
  );
}

function alertRuchu() {
  if (!ostatniRuch) return null;
  const zle = ostatniRuch.nowe.length > 0;
  const uwagi = ostatniRuch.ostrzezenia;
  const klasa = zle ? 'alert-bad' : uwagi.length ? 'alert-warn' : 'alert-ok';
  return el(
    'div',
    { id: 'move-alert', class: `alert ${klasa}`, role: zle || uwagi.length ? 'alert' : 'status', 'data-ok': String(!zle) },
    el('p', { i18n: [zle ? 'result.move_broken' : uwagi.length ? 'result.move_warning' : 'result.move_ok'] }),
    zle ? el('ul', { class: 'msgs' }, ostatniRuch.nowe.map((k) => komunikat(k, 'reason'))) : null,
    uwagi.length ? el('ul', { class: 'msgs' }, komunikatyGrupami(uwagi, 'warning')) : null,
    el('button', { type: 'button', id: 'move-undo', class: 'button secondary small', i18n: ['result.undo'], onclick: cofnij }),
  );
}

function limitPrawny() {
  if (wej.ustawienia.limit_firmowy_mm <= ectx.limitPrawny) return null;
  return el('p', {
    id: 'legal-above',
    class: 'alert alert-warn',
    i18n: ['result.legal_above', fmt({ limit_firmowy_mm: wej.ustawienia.limit_firmowy_mm, limit_mm: ectx.limitPrawny, podstawa: ectx.podstawaPrawna })],
  });
}

function bledyDanych() {
  if (!wynik.bledy.length) return null;
  return el(
    'div',
    { id: 'data-errors', class: 'alert alert-bad' },
    el('p', { i18n: ['result.data_errors_title'] }),
    el('ul', { class: 'msgs' }, wynik.bledy.map((k) => komunikat(k, 'error'))),
    el('a', { href: '#/zlecenie', class: 'button secondary small', i18n: ['result.go_order'] }),
  );
}

function legenda() {
  const postoje = [...new Set(wej.pozycje.map((p) => p.postoj))].sort((a, b) => a - b);
  return el(
    'p',
    { class: 'legend' },
    el('span', { i18n: ['result.legend'] }),
    postoje.map((n) => el('span', { class: `legend-item ${klasaPostoju(n)}`, i18n: ['result.legend_stop', { n }] })),
  );
}

function listaPozaPlanem(p) {
  const n = p.nieprzydzielone.length;
  return el(
    'section',
    { id: 'unplaced', class: `card unplaced${wybrane ? ' drop-ready' : ''}`, 'data-drop': 'lista', tabindex: wybrane && !wybrane.startsWith('lista') ? '0' : null },
    el('h2', { i18n: ['result.unplaced_title', { n }] }),
    n === 0 ? el('p', { class: 'empty', i18n: ['result.unplaced_none'] }) : null,
    el(
      'ul',
      { class: 'unplaced-list' },
      p.nieprzydzielone.map(({ auto, powody }) => {
        const id = `lista:${auto.nr}`;
        return el(
          'li',
          { class: 'unplaced-car', 'data-auto': String(auto.nr) },
          el(
            'button',
            { type: 'button', class: `car-chip ${klasaPostoju(auto.postoj)}${wybrane === id ? ' selected' : ''}`, 'data-src': id, 'aria-pressed': String(wybrane === id) },
            el('span', { class: 'chip-name', i18n: ['result.car_line', { nr: auto.nr, nazwa: auto.nazwa }] }),
            el('span', { class: 'chip-meta', i18n: ['result.car_meta', { postoj: auto.postoj, trasa: auto.trasa }] }),
          ),
          el('ul', { class: 'msgs' }, powody.map((k) => komunikat(k, 'reason', true))),
        );
      }),
    ),
    el('p', { class: 'hint', i18n: ['result.unplaced_hint'] }),
  );
}

function pasek(x) {
  const szer = Math.min(x.proc, 100);
  return el(
    'div',
    { class: `mass-bar${x.przekroczona ? ' over' : ''}`, 'data-unit': x.typ },
    el(
      'div',
      { class: 'mass-head' },
      el('span', { class: 'mass-label', i18n: [`result.unit.${x.typ}`] }),
      el('span', { class: 'mass-value', i18n: ['result.mass_value', fmt({ masa_kg: x.masa_kg, limit_kg: x.ladownosc_kg })] }),
    ),
    el(
      'div',
      { class: 'bar', role: 'meter', 'aria-valuemin': '0', 'aria-valuemax': String(x.ladownosc_kg), 'aria-valuenow': String(x.masa_kg), 'data-i18n-attr': `aria-label:result.unit.${x.typ}` },
      el('div', { class: 'fill', style: `width:${szer}%` }),
    ),
  );
}

function bledneKody(bledy) {
  const out = new Set();
  for (const b of bledy) for (const k of ['pozycja', 'para', 'pozycja_blokowana']) if (b.params?.[k]) out.add(b.params[k]);
  return out;
}

function sekcjaLawety(l, wl) {
  const profil = l.profil;
  const wysieg = wl.dlugosc_z_ladunkiem_mm > ectx.dlugoscPojazdu[profil.rodzaj_zestawu];
  return el(
    'section',
    { class: `card trailer-result${wl.bledy.length ? ' has-errors' : ''}`, 'data-laweta': String(l.nr) },
    el(
      'h2',
      {},
      el('span', { i18n: ['result.trailer_title', { nr: l.nr, nazwa: nazwaParam(profil) }] }),
      ' ',
      el('span', { class: 'badge badge-route', i18n: wl.trasa === null ? ['result.route_none'] : ['result.route', { trasa: wl.trasa }] }),
    ),
    el('div', { class: 'mass-bars' }, wl.paski.map(pasek)),
    el(
      'p',
      { class: 'hint mass-total' },
      el('span', { i18n: ['result.mass_total', fmt({ masa_kg: wl.masa_zestawu_kg, limit_kg: ectx.dmc })] }),
      wysieg ? ' · ' : null,
      wysieg ? el('span', { i18n: ['result.length_load', fmt({ dlugosc_mm: wl.dlugosc_z_ladunkiem_mm, limit_mm: ectx.dlugoscZLadunkiem })] }) : null,
    ),
    schematLawety(l.nr, profil, l.przydzial, { wybrane, bledne: bledneKody(wl.bledy), krotkaNazwa }),
    wl.bledy.length
      ? el('div', { class: 'trailer-errors' }, el('h3', { i18n: ['result.errors_title'] }), el('ul', { class: 'msgs' }, wl.bledy.map((k) => komunikat(k, 'reason'))))
      : null,
    wl.ostrzezenia.length
      ? el('div', { class: 'trailer-warnings' }, el('h3', { i18n: ['result.warnings_title'] }), el('ul', { class: 'msgs' }, komunikatyGrupami(wl.ostrzezenia, 'warning')))
      : null,
  );
}

function render() {
  if (!root) return;
  if (wej.pozycje.length === 0) {
    return setChildren(
      root,
      el('h1', { id: 'result-title', i18n: ['result.title'] }),
      el('p', { id: 'result-empty', class: 'empty', i18n: ['result.no_order'] }),
      el('a', { href: '#/zlecenie', class: 'button', i18n: ['result.go_order'] }),
    );
  }
  const p = przelicz(stan, ectx);
  const sekcje = stan.lawety.map((l) => sekcjaLawety(l, p.lawety.find((x) => x.nr === l.nr)));
  setChildren(
    root,
    el(
      'div',
      { class: 'result-head' },
      el('h1', { id: 'result-title', i18n: ['result.title'] }),
      el(
        'div',
        { class: 'actions' },
        el('a', { href: '#/zlecenie', class: 'button secondary small', i18n: ['result.back'] }),
        stan.ruchy ? el('button', { type: 'button', id: 'result-replan', class: 'button secondary small', i18n: ['result.recalc'], onclick: () => (planuj(), render()) }) : null,
      ),
    ),
    baner(p),
    alertRuchu(),
    limitPrawny(),
    bledyDanych(),
    wybrane
      ? el(
          'p',
          { id: 'select-info', class: 'alert alert-info', role: 'status' },
          el('span', { i18n: ['result.selected', { nr: wybranyNr() }] }),
          ' ',
          el('button', { type: 'button', class: 'link', id: 'select-cancel', i18n: ['result.cancel_select'], onclick: () => ((wybrane = null), render()) }),
        )
      : null,
    listaPozaPlanem(p),
    el('p', { class: 'hint drag-hint', i18n: ['result.drag_hint'] }),
    legenda(),
    sekcje,
  );
}

function wybranyNr() {
  if (!wybrane) return null;
  const m = parsuj(wybrane);
  if (m.lista !== undefined) return m.lista;
  return stan.lawety.find((l) => l.nr === m.laweta)?.przydzial[m.pozycja]?.nr ?? null;
}

// ---------- korekta: dotknij / kliknij / klawiatura ----------

function aktywuj(target) {
  const src = target.closest('[data-src]');
  const dst = target.closest('[data-drop]');
  if (wybrane) {
    // Inne auto z listy → zmiana wyboru; cel na schemacie albo lista → ruch.
    if (src && src.dataset.src.startsWith('lista:') && wybrane.startsWith('lista:')) {
      wybrane = src.dataset.src === wybrane ? null : src.dataset.src;
      return render();
    }
    if (dst) return ruch(parsuj(wybrane), parsuj(dst.dataset.drop));
    return;
  }
  if (src) {
    wybrane = src.dataset.src;
    render();
    root.querySelector(`[data-src="${wybrane}"]`)?.focus();
  }
}

function onClick(e) {
  if (poDrag) {
    poDrag = false;
    return;
  }
  if (e.target.closest('button:not([data-src]), a')) return;
  if (e.target.closest('[data-src],[data-drop]')) aktywuj(e.target);
}

function onKey(e) {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const t = e.target;
  if (!(t instanceof Element) || !t.matches('[data-src],[data-drop]')) return;
  if (t.tagName === 'BUTTON' && !t.matches('[data-src]')) return;
  e.preventDefault();
  aktywuj(t);
}

// ---------- korekta: przeciąganie myszą / piórem (dotyk: dotknij–dotknij, bez blokowania przewijania) ----------

function celPod(x, y) {
  return document.elementFromPoint(x, y)?.closest('[data-drop]') ?? null;
}

function onPointerDown(e) {
  if (e.pointerType === 'touch' || e.button !== 0) return;
  const src = e.target.closest('[data-src]');
  if (!src || !root.contains(src)) return;
  drag = { src: src.dataset.src, x: e.clientX, y: e.clientY, ruch: false, ghost: null, cel: null };
  e.preventDefault();
}

function onPointerMove(e) {
  if (!drag) return;
  if (!drag.ruch && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
  if (!drag.ruch) {
    drag.ruch = true;
    const zrodlo = root.querySelector(`[data-src="${drag.src}"]`);
    const auto = zrodlo?.dataset.auto ?? drag.src.split(':')[1];
    const klasa = [...(zrodlo?.classList ?? [])].find((c) => c.startsWith('stop-')) ?? '';
    drag.ghost = el('div', { class: `drag-ghost ${klasa}`, 'aria-hidden': 'true', 'data-auto': String(auto) });
    document.body.append(drag.ghost);
    zrodlo?.classList.add('dragging');
  }
  drag.ghost.style.transform = `translate(${e.clientX + 8}px, ${e.clientY + 8}px)`;
  const cel = celPod(e.clientX, e.clientY);
  if (cel !== drag.cel) {
    drag.cel?.classList.remove('drop-over');
    cel?.classList.add('drop-over');
    drag.cel = cel;
  }
}

function onPointerUp(e) {
  if (!drag) return;
  const d = drag;
  drag = null;
  if (!d.ruch) return; // zwykłe kliknięcie – obsłuży onClick
  d.ghost?.remove();
  d.cel?.classList.remove('drop-over');
  poDrag = true;
  setTimeout(() => (poDrag = false), 0);
  const cel = celPod(e.clientX, e.clientY);
  if (cel && root.contains(cel)) ruch(parsuj(d.src), parsuj(cel.dataset.drop));
  else render();
}

export async function showResult(container) {
  ctx = await loadResultContext();
  if (root !== container) {
    root = container;
    root.addEventListener('click', onClick);
    root.addEventListener('keydown', onKey);
    root.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('pointermove', onPointerMove);
    document.addEventListener('pointerup', onPointerUp);
    document.addEventListener('langchange', () => root.isConnected && !root.closest('[hidden]') && wej && render());
  }
  wej = wczytajWejscie();
  const k = JSON.stringify(wej);
  if (k !== klucz) {
    klucz = k;
    planuj();
  }
  render();
}
