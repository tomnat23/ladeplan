# LadePlan

Webowa aplikacja dla dyspozytora: kontrola pojemności lawety (6–12 aut) w 10 sekund przy przyjmowaniu zlecenia. Języki: PL / DE / EN.

Status: **E2 – dane lawet, aut i przepisów + edytor profilu lawety** (v0.2). Specyfikacja i plan etapów: [`docs/0_specyfikacja.md`](docs/0_specyfikacja.md).

## Uruchomienie lokalne
Strona używa modułów ES i `fetch`, więc potrzebuje serwera HTTP (nie działa z `file://`):

```
python -m http.server 8000
```

Następnie otwórz `http://localhost:8000/`. Edytor profili lawet: `http://localhost:8000/#/lawety`.

## Testy
```
npm install
npm test
```
Vitest sprawdza dane (`data/*.json`), walidator i pliki językowe. Scenariusze testów interfejsu (Playwright MCP): `tests/e2e/`.

## Dane
- `data/trailers.json` – 4 profile lawet. Każdy limit ma postać `{ "wartosc": …, "zrodlo": "szacunek" | "z_zaladunkow" | "zmierzone" }`. Wszystkie limity startowe to szacunki – producenci nie publikują geometrii stanowisk.
- `data/rules.json` – przepisy krajowe DE, PL, NL, CZ, FR.
- `data/cars.json` – wymiary i masy aut. Pole `zweryfikowane` mówi, czy wartości sprawdzono w dokumencie producenta.
- `data/validation.json` – realne zakresy wartości do walidacji.

Zmiany limitów wprowadzone w edytorze są zapisywane tylko w przeglądarce (localStorage).

## Źródła danych i licencje
- **Dane producentów** (strony prasowe, karty danych technicznych, cenniki) – adres źródła jest w polu `zrodlo` każdego rekordu.
- **cardata.wiki** – część wymiarów i mas pochodzi z [cardata.wiki](https://cardata.wiki), licencja [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Zmiany: wybrano pola wymiarów i masy, wartości ujednolicono do mm i kg. Rekordy z tego źródła mają w polu `zrodlo` adres cardata.wiki.
- **Nie używamy** danych z ADAC, z Kaggle („Cars Dataset 2026” – dane syntetyczne) ani z repozytorium sebbrim-droid/Car-load-planner (brak licencji).

Wyniki aplikacji to **plan orientacyjny** – ostateczną decyzję podejmuje kierowca. Wszystkie dane klientów w repozytorium i w demo są fikcyjne.

## Hosting
GitHub Pages z gałęzi `main`, katalog `/`, bez kroku budowania.
