// Dane potrzebne do wprowadzania aut (baza aut, słowniki importu, zakresy, przepisy) – wczytywane raz.
import { loadData } from '../data-loader.js';
import { buildIndex } from '../import/matcher.js';
import { el } from './dom.js';

let promise;

export function loadOrderContext() {
  promise ??= Promise.all([
    loadData('cars.json'),
    loadData('import.json'),
    loadData('validation.json'),
    loadData('rules.json'),
  ]).then(([cars, slowniki, zakresy, rules]) => ({
    cars: cars.auta,
    slowniki,
    zakresy,
    rules,
    index: buildIndex(cars.auta, slowniki),
  }));
  return promise;
}

// Komunikat oceny wiersza (błąd / ostrzeżenie / informacja), tekst z lang/*.json.
export function msgItem(m) {
  return el('li', { class: `msg msg-${m.typ}`, 'data-kod': m.kod, i18n: [`import.msg.${m.kod}`, m.params] });
}

export function carName(car) {
  return `${car.marka} ${car.model} ${car.generacja}`.trim();
}

// Plakietka jakości danych auta.
export function dataBadge(poz) {
  if (poz.zrodlo_danych === 'reczne') return el('span', { class: 'badge badge-manual', i18n: ['order.badge_manual'] });
  if (poz.szacunkowe) return el('span', { class: 'badge badge-estimate', i18n: ['order.badge_estimated'] });
  return null;
}
