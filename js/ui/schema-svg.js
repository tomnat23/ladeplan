// Schemat lawety z boku (SVG): pozycje góra/dół, auta w kolorach postojów, wolne pozycje, kabina i koła.
// Geometria: js/result/layout.js. Sloty są celami upuszczania (data-drop), auta źródłami (data-src).
import { bindText, t } from '../i18n.js';
import { el } from './dom.js';
import { ukladSchematu, klasaPostoju } from '../result/layout.js';

const NS = 'http://www.w3.org/2000/svg';
const MAX_ZNAKOW = 15;

function s(tag, attrs = {}, ...children) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'i18n') bindText(e, v[0], v[1]);
    else if (k === 'data') (e.textContent = v), e.setAttribute('data-data', '');
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  children.flat().forEach((c) => c && e.append(c));
  return e;
}

const skroc = (tekst) => (tekst.length > MAX_ZNAKOW ? `${tekst.slice(0, MAX_ZNAKOW - 1)}…` : tekst);

function slot(nr, sl, auto, opcje) {
  const id = `${nr}:${sl.kod}`;
  const cx = sl.x + sl.w / 2;
  const klasy = ['slot', auto ? 'slot-taken' : 'slot-free', opcje.bledne.has(sl.kod) ? 'slot-error' : null].filter(Boolean).join(' ');
  const g = s('g', { class: klasy, 'data-drop': id, 'data-pozycja': sl.kod });
  g.append(s('rect', { class: 'slot-bg', x: sl.x, y: sl.y, width: sl.w, height: sl.h, rx: 6 }));
  if (!auto) {
    g.setAttribute('tabindex', '0');
    g.append(
      s('text', { class: 'slot-code', x: cx, y: sl.y + 24, 'text-anchor': 'middle', data: sl.kod }),
      s('text', { class: 'slot-free-label', x: cx, y: sl.y + 42, 'text-anchor': 'middle', i18n: ['schema.free'] }),
    );
    return g;
  }
  const nazwa = opcje.krotkaNazwa(auto);
  const wybrane = opcje.wybrane === id;
  g.append(
    s(
      'g',
      {
        class: `car ${klasaPostoju(auto.postoj)}${wybrane ? ' selected' : ''}`,
        'data-src': id,
        'data-auto': String(auto.nr),
        tabindex: '0',
        role: 'button',
        'aria-pressed': String(wybrane),
      },
      s('title', { data: auto.nazwa }),
      s('rect', { class: 'car-body', x: sl.x + 3, y: sl.y + 3, width: sl.w - 6, height: sl.h - 6, rx: 5 }),
      s('text', { class: 'car-name', x: cx, y: sl.y + 22, 'text-anchor': 'middle', data: skroc(nazwa) }),
      s('text', { class: 'car-label', x: sl.x + 9, y: sl.y + 44, i18n: ['schema.car_label', { nr: auto.nr, postoj: auto.postoj }] }),
      s('text', { class: 'car-pos', x: sl.x + sl.w - 9, y: sl.y + 44, 'text-anchor': 'end', data: sl.kod }),
    ),
  );
  return g;
}

function jednostka(nr, u, przydzial, opcje) {
  const svg = s('svg', {
    viewBox: `0 0 ${u.szerokosc} ${u.wysokosc}`,
    role: 'group',
    'data-i18n-attr': 'aria-label:schema.aria',
    'aria-label': t('schema.aria'),
    class: 'schema-svg',
  });
  // Pokład i koła (poglądowo).
  svg.append(s('line', { class: 'deck', x1: 4, y1: u.poklad_y, x2: u.szerokosc - 4, y2: u.poklad_y }));
  const kola = u.kabina ? [u.kabina.x + 30, u.szerokosc - 70, u.szerokosc - 34] : [u.szerokosc - 90, u.szerokosc - 54, 54];
  kola.forEach((x) => svg.append(s('circle', { class: 'wheel', cx: x, cy: u.poklad_y + 13, r: 11 })));
  if (u.kabina) {
    const k = u.kabina;
    svg.append(
      s('path', { class: 'cab', d: `M${k.x + 4} ${k.y + k.h} V${k.y + 18} Q${k.x + 4} ${k.y + 4} ${k.x + 22} ${k.y + 4} H${k.x + k.w - 8} V${k.y + k.h} Z` }),
      s('text', { class: 'cab-label', x: k.x + k.w / 2, y: k.y + k.h / 2 + 6, 'text-anchor': 'middle', i18n: ['schema.cab'] }),
    );
  }
  u.sloty.forEach((sl) => svg.append(slot(nr, sl, przydzial[sl.kod], opcje)));
  return el('figure', { class: `unit-figure unit-${u.typ}`, 'data-unit': u.typ }, el('figcaption', { i18n: [`result.unit.${u.typ}`] }), svg);
}

// opcje: { wybrane: 'nr:kod' | null, bledne: Set kodów pozycji z błędami, krotkaNazwa: (auto) => tekst }
export function schematLawety(nr, profil, przydzial, opcje) {
  const { jednostki } = ukladSchematu(profil);
  return el(
    'div',
    { class: 'schema', 'data-schema': String(nr) },
    jednostki.map((u) => jednostka(nr, u, przydzial, opcje)),
  );
}
