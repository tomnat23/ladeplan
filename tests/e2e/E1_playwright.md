# E1 – testy interfejsu (Playwright MCP)

Przygotowanie: `python -m http.server 8000` w katalogu głównym repo, następnie testy na `http://localhost:8000/`.

| # | Test | Jak | Kryterium |
|---|---|---|---|
| T1 | Strona się ładuje | `browser_navigate` + `browser_network_requests` (static: true) | HTTP 200/304 dla html, css, js, lang; tytuł ustawiony |
| T2 | Brak błędów w konsoli | `browser_console_messages` (level: debug, all: true) po całym przebiegu | 0 errors, 0 warnings |
| T3 | Spójność kluczy | skrypt A | identyczne klucze w pl/de/en, brak pustych, brak brakujących i nieużywanych |
| T4 | Przełączenie zmienia wszystkie teksty | skrypt A (PL→DE→EN→PL) | `mismatches` i `unchangedVsPrev` puste |
| T5 | Brak tekstów na sztywno | skrypt A | `hardcodedTexts` puste |
| T6 | `<html lang>` i `aria-pressed` | skrypt A | zgodne z wybranym językiem |
| T7 | Zapamiętanie języka | `browser_click` `[data-lang="de"]` → `browser_navigate` ponownie → skrypt B | `htmlLang` = `de`, `stored` = `de` |
| T8 | Widok mobilny | `browser_resize` 375×667 → skrypt C → `browser_click` `[data-lang="en"]` | `noHScroll` i `switchInView` = true |
| T9 | Ścieżki pod Pages | Grep `(href|src)="/|fetch\(['"\`]/|url\(/` w `*.{html,js,css}` | brak trafień |

## Skrypt A (T3–T6) – `browser_evaluate`
```js
async () => {
  const langs = ['pl','de','en'];
  const dicts = {};
  for (const l of langs) dicts[l] = await (await fetch(`./lang/${l}.json`)).json();
  const res = {};
  const keySets = langs.map(l => Object.keys(dicts[l]).sort().join('|'));
  const empty = langs.flatMap(l => Object.entries(dicts[l]).filter(([k,v]) => typeof v !== 'string' || !v.trim()).map(([k]) => `${l}:${k}`));
  res.T3 = { sameKeys: keySets.every(s => s === keySets[0]), keyCount: Object.keys(dicts.pl).length, empty };
  const usedKeys = new Set();
  document.querySelectorAll('[data-i18n]').forEach(e => usedKeys.add(e.dataset.i18n));
  document.querySelectorAll('[data-i18n-attr]').forEach(e => e.dataset.i18nAttr.split(';').forEach(p => usedKeys.add(p.split(':')[1].trim())));
  res.T3.missingInDict = [...usedKeys].filter(k => !(k in dicts.pl));
  res.T3.unusedInDict = Object.keys(dicts.pl).filter(k => !usedKeys.has(k));
  // Teksty celowo identyczne we wszystkich językach (nazwa produktu, endonimy i kody języków)
  const sameOk = new Set(['app.name','nav.code_pl','nav.code_de','nav.code_en','nav.lang_pl','nav.lang_de','nav.lang_en']);
  const wait = () => new Promise(r => setTimeout(r, 150));
  const snapshot = () => {
    const out = {};
    document.querySelectorAll('[data-i18n]').forEach((e,i) => out[`t${i}:${e.dataset.i18n}`] = e.textContent);
    document.querySelectorAll('[data-i18n-attr]').forEach((e,i) => e.dataset.i18nAttr.split(';').forEach(p => { const [a,k] = p.split(':').map(s=>s.trim()); out[`a${i}.${a}:${k}`] = e.getAttribute(a); }));
    out['doc.title:app.title'] = document.title;
    return out;
  };
  res.T4 = []; res.T6 = [];
  let prev = null;
  for (const l of ['pl','de','en','pl']) {
    document.querySelector(`[data-lang="${l}"]`).click();
    await wait();
    const snap = snapshot();
    const mismatches = Object.entries(snap).filter(([id,v]) => v !== dicts[l][id.split(':')[1]]).map(([id]) => id);
    const unchanged = prev ? Object.entries(snap).filter(([id,v]) => prev[id] === v && !sameOk.has(id.split(':')[1])).map(([id]) => id) : [];
    res.T4.push({ lang: l, checked: Object.keys(snap).length, mismatches, unchangedVsPrev: unchanged });
    const pressed = [...document.querySelectorAll('[data-lang]')].filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.dataset.lang);
    res.T6.push({ lang: l, htmlLang: document.documentElement.lang, pressed });
    prev = snap;
  }
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const orphans = [];
  while (walker.nextNode()) { const n = walker.currentNode; if (n.textContent.trim() && !n.parentElement.closest('[data-i18n]')) orphans.push(n.textContent.trim()); }
  res.T5 = { hardcodedTexts: orphans };
  return res;
}
```
Uwaga: test T4 zakłada, że strona nie startuje po polsku (np. przeglądarka testowa z `navigator.language` = `de`). Jeśli startuje po polsku, najpierw kliknij EN.

## Skrypt B (T7)
```js
() => ({ htmlLang: document.documentElement.lang, stored: localStorage.getItem('ladeplan.lang'), h1: document.querySelector('h1').textContent, title: document.title })
```

## Skrypt C (T8)
```js
() => { const r = document.querySelector('.lang-switch').getBoundingClientRect(); return { noHScroll: document.documentElement.scrollWidth <= document.documentElement.clientWidth, switchInView: r.left >= 0 && r.right <= innerWidth && r.height > 0 }; }
```

## Wynik v0.1 (29.11.2026)
T1–T9 zaliczone: 21 kluczy, 25 tekstów/atrybutów sprawdzonych w każdym języku, 0 błędów i 0 ostrzeżeń w konsoli, wszystkie żądania 200/304.
