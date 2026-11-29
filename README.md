# LadePlan

Webowa aplikacja dla dyspozytora: kontrola pojemności lawety (6–12 aut) w 10 sekund przy przyjmowaniu zlecenia. Języki: PL / DE / EN.

Status: **E1 – szkielet + i18n** (v0.1). Specyfikacja i plan etapów: [`docs/0_specyfikacja.md`](docs/0_specyfikacja.md).

## Uruchomienie lokalne
Strona używa modułów ES i `fetch`, więc potrzebuje serwera HTTP (nie działa z `file://`):

```
python -m http.server 8000
```

Następnie otwórz `http://localhost:8000/`.

## Hosting
GitHub Pages z gałęzi `main`, katalog `/`, bez kroku budowania.

Wszystkie dane w repozytorium są fikcyjne.
