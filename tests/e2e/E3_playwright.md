# E3 – testy interfejsu: wprowadzanie aut i import (Playwright MCP)

Przygotowanie: serwer bez cache (np. `npx http-server -c-1 -p 8001` albo dowolny serwer z nagłówkiem `Cache-Control: no-store`).
Uwaga: `browser_navigate` na ten sam adres różniący się tylko `#` **nie przeładowuje** strony – do przeładowania użyj `location.reload()` w `browser_evaluate`.

Przed testami: `localStorage.removeItem('ladeplan.order.v1')`, język PL. Adres: `http://localhost:8001/#/zlecenie`.

Regresja: T1–T9 z `E1_playwright.md`, E2-1 i E2-7 z `E2_playwright.md`.

| # | Test | Jak | Kryterium |
|---|---|---|---|
| E3-1 | Import pliku przykładowego | `browser_click` `#import-file-label` → `browser_file_upload` `data/examples/zlecenie_przyklad.xlsx` (oraz osobno `.csv`) | „Wczytano … (wierszy z danymi: 12)”, wiersz nagłówka = 3, mapowanie: Nr zlecenia/Auftrag → pomiń, pozostałe 11 kolumn rozpoznane, Długość [mm] → jednostka mm; dla xlsx automatycznie wybrany arkusz „Zlecenie” (z 2); statusy wierszy 4–15: ok, ostrzezenie, ok, ok, ok, blad, blad, blad, decyzja, ok, ok, ok; podsumowanie „OK: 7 · do sprawdzenia: 1 · do decyzji: 1 · z błędami: 3 · pominięte: 0” |
| E3-1b | Duplikat wymaga decyzji | po E3-1: wiersz 12 | komunikat „Możliwy duplikat wiersza 4 – wybierz: połącz, zostaw albo pomiń.”, 3 przyciski `merge`/`keep`/`skip`, `#import-confirm` **wyłączony** i komunikat „Najpierw zdecyduj o duplikatach (wierszy: 1)…”; „Zostaw” → status ok + „Zostawiono jako osobne auto…”, przycisk aktywny, po zatwierdzeniu 2 × Octavia po 1 szt.; „Połącz” (po ponownym wczytaniu) → wiersz 12 pominięty, wiersz 4 ilość 2 |
| E3-2 | Poprawa błędnych wierszy | `browser_type` `[data-cell="9:postoj"]` = 2 + Tab; `[data-cell="11:wysokosc"]` = 1451 + Tab; `[data-action="merge"]` w wierszu 12 (Połącz); `#import-confirm` | wiersze 9 i 11 → OK, fokus przechodzi do następnej komórki; po zatwierdzeniu „Dodano do zlecenia aut: 12. Wiersze do poprawy: 1.”, w podglądzie zostaje tylko wiersz 10 (błąd); Octavia × 2 na liście |
| E3-3 | Ręczne dodanie z bazy | `browser_type` `#car-search` „tig” (slowly) → Enter → `#order-stop` = 1 + Enter | podpowiedź „Volkswagen Tiguan III” (z plakietką „dane producenta”), „Dodano: Volkswagen Tiguan III × 1.”, lista: postój 1, 4539/1859/1658/1890 |
| E3-4 | Model spoza bazy | `#car-manual` → marka Lada, model Niva Legend, długość „399 cm”, szerokość „1,68”, wysokość „164 cm”, postój 3, ilość 2, bez masy → Dodaj; potem masa „1,3 t” + box → Dodaj | najpierw błąd „Masa: brak wartości.” przy polu, `aria-invalid`, fokus na masie; potem dodane: 3990/1680/2040 (1640 + box 400)/1300, plakietka „dane ręczne” |
| E3-5 | Edycja i trwałość | `location.reload()` → „Edytuj” przy Ladzie → ilość 1 → Zapisz zmiany | lista po przeładowaniu taka sama; formularz wypełniony (model spoza bazy, wymiary, box), po zapisie „Zapisano zmiany.” |
| E3-6 | PL/DE/EN | skrypt B z E2 (bez pętli po profilach) na `#/zlecenie` z otwartym podglądem importu i niepustą listą | 0 niezgodności, 0 tekstów na sztywno w każdym języku (≈ 370 tekstów) |
| E3-7 | Widok mobilny | `browser_resize` 375×667, PL/DE/EN, trasy `#/`, `#/zlecenie`, `#/lawety` | `scrollWidth <= innerWidth`; tabele przewijają się w kontenerze |
| E3-8 | Konsola | `browser_console_messages` level debug, all | 0 błędów, 0 ostrzeżeń |

## Wynik (2026-12-01)
CSV i XLSX: E3-1, E3-1b, E3-2…E3-8 zaliczone (PL/DE/EN: 0 niezgodności, 0 tekstów na sztywno; konsola: 0 błędów, 0 ostrzeżeń). Masa Tiguana III na liście: 1 890 kg.
