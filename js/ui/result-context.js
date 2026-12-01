// Dane ekranu wyniku i wyboru lawet (wczytywane raz). Profile lawet zawsze z bieżącymi zmianami z edytora.
import { loadData } from '../data-loader.js';
import { getTrailerOverrides } from '../store.js';
import { mergeTrailerProfiles } from '../engine/trailers.js';

let promise;

export function loadResultContext() {
  promise ??= Promise.all([
    loadData('rules.json'),
    loadData('validation.json'),
    loadData('cars.json'),
    loadData('trailers.json'),
    loadData('import.json'),
    loadData('examples/przyklad_tesla_eurolohr.json'),
  ]).then(([rules, zakresy, cars, trailers, slowniki, przyklad]) => ({ rules, zakresy, cars: cars.auta, trailers, slowniki, przyklad }));
  return promise;
}

export function profileLawet(ctx) {
  return mergeTrailerProfiles(ctx.trailers, getTrailerOverrides(), ctx.zakresy).profile.map((x) => x.profil);
}

// Nazwa profilu: klucz i18n (profil ogólny) albo nazwa produktu z danych.
export const nazwaAttrs = (p) => (p.nazwa_klucz ? { i18n: [p.nazwa_klucz] } : { data: p.nazwa });
export const nazwaParam = (p) => (p.nazwa_klucz ? `@${p.nazwa_klucz}` : p.nazwa);

// localStorage albo zastępnik w pamięci (tryb prywatny bez dostępu do pamięci).
const pamiec = new Map();
export const storage = {
  getItem: (k) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return pamiec.get(k) ?? null;
    }
  },
  setItem: (k, v) => localStorage.setItem(k, v),
  removeItem: (k) => localStorage.removeItem(k),
};
