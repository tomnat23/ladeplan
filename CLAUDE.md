# CLAUDE.md – BOS 2 / LadePlan

## Czym jest projekt
LadePlan to webowa aplikacja dla dyspozytora firmy transportowej przewożącej auta osobowe na lawetach (6–12 aut). Główna funkcja to szybkie sprawdzenie, czy podane auta zmieszczą się na wybrane lawety, i podział aut na lawety i trasy. Dodatkowo powstaje schemat załadunku i lista załadunku (Ladeliste) dla kierowcy. Języki: PL, DE, EN. To produkt do portfolio i pod sprzedaż dla małych firm (5–50 pojazdów).

Pełna specyfikacja: `docs/0_specyfikacja.md`. Czytaj ją przed każdym etapem.

## Stack
- Statyczna strona: HTML + CSS + JavaScript (moduły ES), bez frameworka i bez kroku budowania. Hosting na GitHub Pages.
- Dane w przeglądarce: localStorage, a pliki JSON w `data/`.
- Excel: SheetJS. PDF (od etapu E7): pdf.js.
- Testy: Vitest (silnik, dane, parsery) w `tests/`, Playwright MCP do testów interfejsu.
- Integracje (od etapu E7): n8n przez webhook. Klucze API nigdy nie trafiają do kodu przeglądarki ani do repozytorium.

## Struktura
```
index.html
css/
js/
  i18n.js        – przełącznik języka, teksty tylko z plików lang/
  engine/        – walidator reguł + heurystyka przydziału (czysta logika, bez DOM)
  ui/            – ekrany, schemat SVG
  import/        – Excel, później PDF
lang/  pl.json de.json en.json
data/  trailers.json cars.json rules.json examples/
tests/
docs/
```

## Zasady pracy
1. **Etapami.** Pracuj tylko nad bieżącym etapem z tabeli w specyfikacji. Najpierw tryb planowania, potem czekaj na moją akceptację.
2. **Testy przed commitem.** Etap jest gotowy dopiero wtedy, gdy wszystkie testy przechodzą. Pokaż mi wynik testów.
3. **Commity:** conventional commits (`feat:`, `fix:`, `test:`, `docs:`), na koniec etapu tag `v0.X`. Bez pusha, dopóki nie potwierdzę.
4. **Żadnych tekstów na sztywno w HTML/JS.** Każdy napis interfejsu musi mieć klucz w `pl.json`, `de.json` i `en.json`.
5. **Reguły i limity tylko w `data/*.json`, nigdy w kodzie.** Każdy limit lawety ma pole `zrodlo`: `zmierzone`, `z_zaladunkow` albo `szacunek`.
6. **Silnik zawsze podaje powód odrzucenia** (np. „Auto 4: wysokość 4,03 m > 4,00 m”), a każdy wynik ma etykietę „plan orientacyjny”.
7. **Twarde limity:** wysokość całkowita do limitu firmowego `limit_firmowy_mm` (domyślnie 4 000 mm, edytowalny, bez dodatkowego marginesu); powyżej limitu prawnego `limit_prawny_mm` (DE 4,00 m, § 32 StVZO) wynik dostaje ostrzeżenie, nie błąd. Dalej: masa jednostki, masa na platformę, suma wysokości pary góra–dół, długość i wysięg według profilu kraju. Szerokość auta powyżej 1 950 mm bez lusterek daje ostrzeżenie.
8. **Tylko fikcyjne dane** w repozytorium i w przykładach: bez prawdziwych klientów, numerów rejestracyjnych i VIN-ów.
9. **Dane aut** pochodzą wyłącznie od producentów lub z cardata.wiki (licencja CC BY 4.0, z przypisaniem). Nie kopiuj danych z ADAC, Kaggle ani cudzych repozytoriów.
10. **Zgłaszanie błędów:** gdy coś nie działa, opisz przyczynę i proponowaną poprawkę, zanim zmienisz kod.
11. **Odpowiadaj mi po polsku.**
12. Używaj skilli Superpowers: test-driven-development przy silniku i parserach
(najpierw test, potem kod), systematic-debugging przy każdym błędzie,
verification-before-completion przed każdym commitem.
