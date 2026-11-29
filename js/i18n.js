// i18n – przełącznik języka. Wszystkie teksty interfejsu pochodzą z plików lang/*.json.
// Ścieżki względne, żeby strona działała w podkatalogu GitHub Pages (/ladeplan/).

export const SUPPORTED_LANGS = ['pl', 'de', 'en'];
export const DEFAULT_LANG = 'pl';
const STORAGE_KEY = 'ladeplan.lang';

const cache = new Map();
let currentLang = DEFAULT_LANG;
let dict = {};

async function loadDict(lang) {
  if (cache.has(lang)) return cache.get(lang);
  const url = new URL(`../lang/${lang}.json`, import.meta.url);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`i18n: nie udało się wczytać ${url} (${res.status})`);
  const data = await res.json();
  cache.set(lang, data);
  return data;
}

function readStoredLang() {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function storeLang(lang) {
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // localStorage niedostępny (np. tryb prywatny) – język działa tylko w tej sesji.
  }
}

export function detectLang() {
  const stored = readStoredLang();
  if (SUPPORTED_LANGS.includes(stored)) return stored;
  const browser = (navigator.language || '').slice(0, 2).toLowerCase();
  if (SUPPORTED_LANGS.includes(browser)) return browser;
  return DEFAULT_LANG;
}

// t('klucz', { nazwa: 'X', pole: '@col.max_masa_kg' }) – parametr zaczynający się od '@' jest kluczem
// i zostaje przetłumaczony, dzięki czemu złożone komunikaty też zmieniają język.
export function t(key, params) {
  if (!Object.prototype.hasOwnProperty.call(dict, key)) {
    console.warn(`i18n: brak klucza "${key}" w lang/${currentLang}.json`);
    return key;
  }
  const text = dict[key];
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (m, name) => {
    if (!(name in params)) return m;
    const v = params[name];
    // Zagnieżdżony klucz dostaje te same parametry (np. komunikat błędu z {value}, {min}, {max}).
    return typeof v === 'string' && v.startsWith('@') ? t(v.slice(1), params) : String(v);
  });
}

// Ustawia na elemencie klucz (i parametry) – tekst przetłumaczy się też po zmianie języka.
export function bindText(el, key, params) {
  el.dataset.i18n = key;
  if (params) el.dataset.i18nParams = JSON.stringify(params);
  else delete el.dataset.i18nParams;
  el.textContent = t(key, params);
  return el;
}

export function getLang() {
  return currentLang;
}

export function applyTranslations(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => {
    const params = el.dataset.i18nParams ? JSON.parse(el.dataset.i18nParams) : undefined;
    el.textContent = t(el.dataset.i18n, params);
  });
  // data-i18n-attr="aria-label:klucz;title:inny.klucz"
  root.querySelectorAll('[data-i18n-attr]').forEach((el) => {
    el.dataset.i18nAttr.split(';').forEach((pair) => {
      const [attr, key] = pair.split(':').map((s) => s.trim());
      if (attr && key) el.setAttribute(attr, t(key));
    });
  });
}

function updateSwitcher() {
  document.querySelectorAll('[data-lang]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.lang === currentLang));
  });
}

export async function setLang(lang) {
  if (!SUPPORTED_LANGS.includes(lang)) lang = DEFAULT_LANG;
  dict = await loadDict(lang);
  currentLang = lang;
  document.documentElement.lang = lang;
  applyTranslations();
  updateSwitcher();
  storeLang(lang);
  document.dispatchEvent(new CustomEvent('langchange', { detail: { lang } }));
}

export function initLangSwitcher() {
  document.querySelectorAll('[data-lang]').forEach((btn) => {
    btn.addEventListener('click', () => setLang(btn.dataset.lang));
  });
}
