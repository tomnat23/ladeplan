# E2 – testy interfejsu: edytor profilu lawety (Playwright MCP)

Przygotowanie: serwer bez cache (moduły ES muszą być świeże – `python -m http.server` pozwala przeglądarce trzymać stare moduły w pamięci podręcznej):

```
node -e "…"   # dowolny serwer z nagłówkiem Cache-Control: no-store, np. npx http-server -c-1 -p 8001
```

Przed testami: `localStorage.removeItem('ladeplan.trailers.v1')`. Adres: `http://localhost:8001/#/lawety`.

Regresja E1: T1–T9 z `tests/e2e/E1_playwright.md` (strona startowa `#/`).

| # | Test | Jak | Kryterium |
|---|---|---|---|
| E2-1 | Każdy profil się wyświetla | skrypt A | 4 profile: sekcje jednostek 2/2/2/2 (ciągnik + naczepa: ciągnik + naczepa), pozycje 10/12/9/8, brak pustych pól, brak luźnego tekstu |
| E2-2 | Zapis i trwałość | `browser_select_option` `#trailer-profile` = `rolfo-ego-539` → `browser_type` `[data-path="jednostki.1.pozycje.0.max_masa_kg.wartosc"]` = 2800 → `browser_select_option` `[data-path="jednostki.1.pozycje.0.max_masa_kg.zrodlo"]` = `zmierzone` → `browser_click` `#trailer-save` → przeładowanie → ponowny wybór Rolfo | komunikat „Zapisano…”, plakietka „zmieniony”, opcja z dopiskiem „(zmieniony)”, po przeładowaniu 2800 / zmierzone |
| E2-3 | Błędna wartość | R2 max masa = -500 (i/lub puste pole ładowności) → Zapisz | podsumowanie błędów z podstawionymi wartościami („Wartość -500 poza zakresem 1000–3500”), błąd przy polu, `aria-invalid`, fokus na pierwszym błędnym polu, localStorage bez zmian |
| E2-4 | Przywróć domyślne | `browser_click` `#trailer-reset` → `browser_handle_dialog` accept | komunikat „Przywrócono…”, wszystkie pola = `data/trailers.json`, brak plakietki, brak wpisu w localStorage |
| E2-5 | Zmiana języka na edytorze | skrypt B | dla 4 profili × PL/DE/EN: 0 niezgodności z plikami językowymi (z parametrami), 0 tekstów na sztywno, edytor nie jest czyszczony przy zmianie języka |
| E2-6 | Widok mobilny | `browser_resize` 375×667, PL/DE/EN, trasy `#/` i `#/lawety` | brak poziomego przewijania strony; tabela pozycji przewija się wewnątrz kontenera |
| E2-7 | Konsola | `browser_console_messages` level debug | 0 błędów, 0 ostrzeżeń |

## Skrypt A (E2-1)
```js
async () => {
  await new Promise(r => setTimeout(r, 500));
  const ed = document.getElementById('trailer-editor'); const res = {};
  for (const id of ['lohr-eurolohr-200','rolfo-ego-539','kassbohrer-metago-pro','ciagnik-naczepa-ogolny']) {
    const s = document.getElementById('trailer-profile'); s.value = id; s.dispatchEvent(new Event('change'));
    await new Promise(r => setTimeout(r, 50));
    res[id] = { units: ed.querySelectorAll('section.unit').length, rows: ed.querySelectorAll('table.positions tbody tr').length,
      emptyInputs: [...ed.querySelectorAll('input.num')].filter(i => i.value === '').length,
      strayText: [...ed.childNodes].filter(n => n.nodeType === 3).length };
  }
  return res;
}
```

## Skrypt B (E2-5)
```js
async () => {
  const dicts = {};
  for (const l of ['pl','de','en']) dicts[l] = await (await fetch(`./lang/${l}.json`)).json();
  const tr = (d, key, params) => { const s = d[key]; if (s === undefined) return `MISSING:${key}`; if (!params) return s;
    return s.replace(/\{(\w+)\}/g, (m, n) => { if (!(n in params)) return m; const v = params[n];
      return typeof v === 'string' && v.startsWith('@') ? tr(d, v.slice(1), params) : String(v); }); };
  const wait = (ms = 150) => new Promise(r => setTimeout(r, ms));
  const ed = document.getElementById('trailer-editor');
  let wiped = 0; const mo = new MutationObserver(() => { if (!ed.querySelector('section.unit')) wiped++; });
  mo.observe(ed, { childList: true });
  const out = [];
  for (const prof of ['lohr-eurolohr-200','rolfo-ego-539','kassbohrer-metago-pro','ciagnik-naczepa-ogolny']) {
    const s = document.getElementById('trailer-profile'); s.value = prof; s.dispatchEvent(new Event('change')); await wait();
    for (const l of ['de','en','pl']) {
      document.querySelector(`[data-lang="${l}"]`).click(); await wait();
      let n = 0, mism = 0;
      document.querySelectorAll('[data-i18n]').forEach(e => { n++;
        if (e.textContent !== tr(dicts[l], e.dataset.i18n, e.dataset.i18nParams ? JSON.parse(e.dataset.i18nParams) : undefined)) mism++; });
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let orphans = 0;
      while (w.nextNode()) { const t = w.currentNode;
        if (t.textContent.trim() && !t.parentElement.closest('[data-i18n],[data-data],[hidden]')) orphans++; }
      out.push(`${prof}/${l}: ${n} tekstów, niezgodne ${mism}, na sztywno ${orphans}`);
    }
  }
  mo.disconnect();
  return { out, editorWipedDuringSwitch: wiped };
}
```
Elementy z atrybutem `data-data` to wartości z danych (kody pozycji, kolejność), nie napisy interfejsu.
