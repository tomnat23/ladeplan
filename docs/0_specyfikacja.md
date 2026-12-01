# BOS 2 – LadePlan: specyfikacja i plan budowy

Status: start budowy 29.11.2026 · Budowa w Claude Code (VS Code), tak jak Projekt BOS · Produkt do portfolio i pod sprzedaż.

## 1. Cel produktu
**Pozycjonowanie:** „Kontrola pojemności lawety w 10 sekund przy przyjmowaniu zlecenia”. To nie jest TMS, tylko jego uzupełnienie.

- **Główny użytkownik: dyspozytor.** Odpowiada na pytanie „czy te 9 aut wejdzie na 2 lawety i jak je podzielić na trasy”.
- **Dodatek: kierowca.** Dostaje schemat załadunku i listę załadunku (Ladeliste).
- **Rynek:** małe firmy z 5–50 pojazdami w DE i PL.
- **Języki:** PL / DE / EN.
- **Lawety:** 6–12 aut.
- **Luka rynkowa:** Lohr ILFY obsługuje tylko lawety Lohr, a TMS-y (CargoMind, Planlogi, fireTMS, IMPARGO) nie mają planera rozmieszczenia aut.

## 2. Zakres
**MVP (v1.0):** ręczne wpisywanie aut, import z Excela, 3 profile lawet, silnik sprawdzający, ekran wyniku, schemat SVG i wydruk dla kierowcy w 3 językach.

**Faza 2:** import zleceń z PDF i e-maila, Telegram przez n8n.

**Faza 3:** WhatsApp, który wymaga weryfikacji firmy w Meta i jest płatny za wiadomość.

## 3. Twarde reguły silnika
| Reguła | Wartość domyślna | Gdzie trzymać |
|---|---|---|
| Wysokość całkowita (platforma + auto + box) | planowanie do **limitu firmowego** (`limit_firmowy_mm`, domyślnie 4,00 m, edytowalny, bez dodatkowego marginesu); powyżej **limitu prawnego** (`limit_prawny_mm`: 4,00 m, DE § 32 StVZO bez tolerancji) – ostrzeżenie, nie błąd | rules.json; wysokość platformy: trailers.json → pozycja |
| Długość zestawu z przyczepą | 18,75 m; z ładunkiem 20,75 m | rules.json (profil kraju) |
| Ciągnik z naczepą | 16,50 m | rules.json |
| Wysięg ładunku | DE: 0,5 m z przodu / 1,5 m z tyłu; PL: 0,5 m / 2 m | rules.json (profil kraju) |
| DMC zestawu | 40 t | rules.json |
| Ładowność jednostki | osobno dla ciężarówki i przyczepy | trailers.json |
| Masa na platformę | np. 3,0 t (Rolfo) | trailers.json → pozycja |
| Szerokość przejazdu | ostrzeżenie, gdy auto ma powyżej 1 950 mm bez lusterek | trailers.json |
| Para góra–dół | suma wysokości pary ≤ limit | trailers.json → pozycja |
| Kolejność rozładunku (LIFO) | ostatni postój jedzie najgłębiej | silnik |
| Duże i wysokie auta | **konfigurowalne dla każdego profilu** („wysokie na górę” albo „ciężkie na dół”) | trailers.json |

Silnik zawsze podaje powód, dla którego auto nie weszło. Wynik ma etykietę „plan orientacyjny”, a ostateczną decyzję podejmuje kierowca.

## 4. Dane
- **trailers.json:** 3 profile startowe, każdy z pozycjami i limitami:
  - Lohr Eurolohr 200 (2.53),
  - Rolfo EGO (10–12 aut),
  - Kässbohrer metago pro (ciężarówka z przyczepą).

  Każdy limit ma pole `zrodlo`: `zmierzone`, `z_zaladunkow` albo `szacunek`. Każdy limit jest edytowalny w aplikacji. Producenci nie publikują geometrii stanowisk, dlatego dane trzeba skalibrować na prawdziwych lawetach.
- **cars.json:** na start ok. 50 modeli (top DE i PL, popularne EV, vany), docelowo 150–300. Pola rekordu:
  - marka, model, generacja,
  - długość, szerokość bez lusterek, wysokość,
  - masa min/max, prześwit,
  - flagi: EV, relingi, box dachowy (+0,40 m), auto niejezdne,
  - źródło i data weryfikacji.

  Źródła: dane producentów i cardata.wiki (licencja CC BY 4.0, wymaga przypisania). **Nie kopiujemy** danych z ADAC, z Kaggle (dane syntetyczne) ani z repozytorium sebbrim-droid (brak licencji).
- **rules.json:** profile przepisów krajowych DE, PL, NL, CZ, FR jako konfiguracja, nie w kodzie. Dyrektywa 96/53/WE jest w trakcie rewizji.

## 5. Stack (jak w BOS)
- Statyczna strona HTML/JS (moduły ES) na GitHub Pages, dane w przeglądarce (localStorage).
- Biblioteki: SheetJS (Excel), pdf.js (PDF, faza 2).
- Testy: Vitest dla silnika i danych, Playwright MCP dla interfejsu.
- n8n do importu zleceń i wysyłki na Telegram. **Klucz API do LLM nigdy nie trafia do przeglądarki**, tylko do n8n.
- i18n: pliki `pl.json`, `de.json`, `en.json` i przełącznik języka.

## 6. Etapy budowy
Zasada każdego etapu:
1. tryb planowania,
2. akceptacja planu,
3. budowa,
4. testy na zielono,
5. commit,
6. push i tag.

Commity w formacie conventional commits (`feat:`, `fix:`, `test:`, `docs:`), po jednym dużym commicie na etap i tag `v0.X`.

| Etap | Co powstaje | Testy (kryterium „gotowe”) | Commit / tag |
|---|---|---|---|
| **E0** | Research, specyfikacja, CLAUDE.md | – | gotowe (czat) |
| **E1** | Repo, struktura folderów, CLAUDE.md, strona startowa, przełącznik PL/DE/EN, GitHub Pages | Playwright: strona się ładuje, przełączenie języka zmienia wszystkie teksty, brak błędów w konsoli | `feat: E1 szkielet + i18n` / v0.1 |
| **E2** | trailers.json (3 profile), cars.json (50 modeli), rules.json, edytor profilu lawety | Vitest: walidacja schematów, każdy limit ma `zrodlo`, brak duplikatów modeli | `feat: E2 dane lawet i aut` / v0.2 |
| **E3** | Wpisywanie aut: wyszukiwarka modelu, ręczne wymiary dla nieznanych modeli, import Excel z mapowaniem kolumn, numer postoju | Vitest: ok. 50 przypadków brudnych danych (przecinki, mm/m, puste pola, literówki w modelach); Playwright: import przykładowego pliku | `feat: E3 wprowadzanie aut + Excel` / v0.3 |
| **E4** | Silnik: walidator twardych reguł, heurystyka (trasy → postoje → najbardziej ograniczone auta), podział na N lawet, LIFO, powody odmowy | Vitest: ≥40 scenariuszy, m.in. 10 Tesli Model Y (przeciążenie mimo wolnych miejsc), auto za wysokie, za szerokie, za dużo aut, 2 trasy, auto z boxem dachowym | `feat: E4 silnik pojemności` / v0.4 |
| **E5** | Ekran wyniku: „Mieści się / Nie mieści się” z powodem, paski masy ciężarówki i przyczepy, schemat SVG lawety, ręczna korekta (przeciąganie) z ponownym sprawdzeniem | Playwright: pełny przebieg od wpisania aut do wyniku i schematu; korekta, która łamie regułę, pokazuje ostrzeżenie | `feat: E5 wynik + schemat` / v0.5 |
| **E6** | Lista załadunku dla kierowcy (druk do PDF) w 3 językach, pola klinów i pasów (VDI 2700), historia planów, „Wczytaj przykład” z fikcyjnymi danymi | Playwright: wydruk w PL/DE/EN, historia przetrwa przeładowanie strony | `feat: E6 Ladeliste + historia` / **v1.0 MVP** |
| **E7** | Import PDF: pdf.js → tekst → webhook n8n → LLM → JSON z oceną pewności dla każdego pola → kolejka „do zatwierdzenia” | 10 przykładowych PDF-ów zleceń (fikcyjnych), zgodność pól, VIN walidowany | `feat: E7 import PDF` / v1.1 |
| **E8** | n8n: e-mail (IMAP) i bot Telegram przyjmują zlecenia do tej samej kolejki; wysyłka planu do kierowcy na Telegram | test end-to-end na testowej grupie Telegram | `feat: E8 e-mail + Telegram` / v1.2 |
| **E9** | WhatsApp Cloud API (po weryfikacji Meta) | test na numerze testowym | `feat: E9 WhatsApp` / v1.3 |
| **E10** | Portfolio i sprzedaż: README, wideo demo, post na LinkedIn, wpis na Discord, 3–5 rozmów z dyspozytorami, hipoteza ceny | – | `docs: E10 portfolio` |
| **E11** | PWA, czyli aplikacja instalowana z przeglądarki (manifest, service worker, ikona, praca offline). **Dopiero po zakończeniu projektu i wszystkich testów.** | Playwright i telefon: instalacja na Androidzie i iPhonie, działanie offline | `feat: E11 PWA` / v2.0 |
| **E12** | (opcja, po pierwszych płacących klientach) App Store i Google Play przez Capacitor; wymaga funkcji natywnej, np. skanowania VIN aparatem albo powiadomień. Koszt: Apple 99 USD/rok, Google 25 USD jednorazowo, konto firmowe | testy na urządzeniach, przegląd w sklepach | `feat: E12 aplikacje mobilne` |

**Kolejność ma znaczenie:** najpierw silnik i wynik (E4–E5), bo to jest wartość dla klienta. Import z kanałów (E7–E9) jest najdroższy i najbardziej podatny na błędy, dlatego idzie dopiero po MVP.

## 7. Ryzyka
| Ryzyko | Co robimy |
|---|---|
| Brak oficjalnych wymiarów stanowisk | profile edytowalne, pole `zrodlo`, kalibracja na prawdziwych lawetach (pilotaż) |
| Fałszywe „zmieści się” (szkoda, mandat) | domyślny limit firmowy = limit prawny, ostrzeżenie przy przekroczeniu limitu prawnego, etykieta „plan orientacyjny”, kierowca zatwierdza |
| Błędne wymiary aut (warianty, relingi) | zakresy min/max, nadpisywanie przez firmę |
| Błędy ekstrakcji LLM | człowiek zawsze zatwierdza, ocena pewności dla każdego pola |
| RODO / dane klientów w demo | wyłącznie fikcyjne dane w repozytorium i demo |
| Konkurencja (otwarty planer z zapowiedzią SaaS, Lohr ILFY) | wiele marek lawet, PL/DE/EN, kanały komunikatorów, szybkie wejście |

## 8. Otwarte pytania do pilotażu
- Typy lawet i ich prawdziwe limity w 2–3 firmach (pomiar).
- Jak dzisiaj przychodzą zlecenia (udział PDF / e-mail / komunikatory).
- Ile firma zapłaciłaby miesięcznie (punkt odniesienia: TMS-y kosztują 35–250 €/mies.).
