// Pomocnik do budowania DOM. Napisy interfejsu tylko przez i18n: { i18n: ['klucz', params] }.
// Wartości z danych (nazwy modeli, treść komórek z pliku) przez { data: 'tekst' } – dostają atrybut data-data.
import { bindText } from '../i18n.js';

export function el(tag, attrs = {}, ...children) {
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

// replaceChildren nie spłaszcza tablic i zamienia null na tekst „null” – ta wersja pomija puste elementy.
export function setChildren(parent, ...children) {
  parent.replaceChildren(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
}
