# E5 – testy interfejsu: wynik, schemat, korekta, ustawienia (Playwright MCP)

Przygotowanie: serwer bez cache, np. `npx http-server -c-1 -p 8001`. Do przeładowania użyj `location.reload()` w `browser_evaluate` (zmiana samego `#` nie przeładowuje strony).

Przed testami: `localStorage.removeItem` dla `ladeplan.order.v1`, `ladeplan.plan.v1`, `ladeplan.settings.v1`, `ladeplan.trailers.v1`; język PL. Adres: `http://localhost:8001/#/zlecenie`.

Regresja: E1 (strona się ładuje, przełącznik języka), E3-3 (dodanie auta z bazy – w E5-1), E3-7 (widok mobilny – w E5-7).

| # | Test | Jak | Kryterium |
|---|---|---|---|
| E5-1 | Pełny przebieg zlecenie → wynik → schemat | formularz: `#car-search` „golf” + Enter, postój 1, trasa 1, ilość 3 → Dodaj; „octavia”, postój 2, trasa 1, ilość 2; „tiguan”, postój 1, trasa 2, ilość 2; `#pick-qty-0` = 2 (2 × Eurolohr) → `#check-capacity` | `#/wynik`, baner „Mieści się”, „Na lawetach: 7 z 7 aut · lawet: 2”; laweta 1 = trasa 1 (Golfy na R4–R6 postój 1, Octavie na T2/T3 postój 2 – głębiej, LIFO), laweta 2 = trasa 2 (2 × Tiguan); paski ciężarówka/przyczepa, wolne pozycje z przerywaną ramką i napisem „wolne”, kolory wg postoju |
| E5-2 | „Wczytaj przykład” | `#load-example` (+ potwierdzenie, gdy zlecenie niepuste) | `#/wynik`, „Nie mieści się”, 6 aut na schemacie (T2, T3, R3–R6), 4 wolne pozycje (T1, T4, R1, R2), lista „Nie weszły (4)”: auto 7 – długość 4,80 m > 4,60 m (T4), auta 8 i 9 – ładowność przyczepy 10 540 kg > 9 400 kg, auto 10 – wysokość 4,02 m > 4,00 m i masa 2 108 kg > 2 000 kg (T1); etykieta „Plan orientacyjny – decyzję podejmuje kierowca.” |
| E5-3 | Korekta przeciąganiem | `browser_drag` `[data-src="lista:7"]` → `[data-drop="1:T4"]`; `#move-undo`; `[data-src="1:T2"]` → `[data-drop="1:R3"]`; w E5-1: `[data-src="1:T2"]` → `[data-drop="1:R6"]`; `[data-src="2:R3"]` → `[data-drop="1:T4"]` | 1) czerwony komunikat „Ta zmiana łamie regułę:” + „długość 4,80 m > maks. 4,60 m na pozycji T4”, pozycja T4 z czerwoną ramką, „Zmiany ręczne: 1”; „Cofnij” przywraca; 2) zamiana w obrębie postoju → „Zmiana zgodna z regułami.”; 3) auto z postoju 2 przed autami z postoju 1 → 3 powody „kolejność rozładunku…”, status „Nie mieści się”; 4) auto trasy 2 na lawecie trasy 1 → żółty komunikat „trasa 2 na lawecie trasy 1” |
| E5-4 | Korekta dotknięciem (375×667) | `browser_click` `[data-src="lista:8"]` → `browser_click` `[data-drop="1:R1"]`; klawiatura: Enter na `[data-src="1:T2"]`, Enter na `[data-drop="1:R2"]` | po wyborze: „Wybrano auto 8 – dotknij pozycję docelową…”, `aria-pressed=true`; po ruchu: ładowność przyczepy 10 540 kg > 9 400 kg, pasek przyczepy czerwony; klawiatura przenosi auto tak samo |
| E5-5 | Ustawienia firmy | `#/ustawienia`: limit „5,2 m” → Zapisz; „4,10 m” → Zapisz; przeładowanie; przykład; auto 7 → T1; potem „Przywróć domyślne” | błąd „…wartość 5200 poza realnym zakresem 3500–4500”, `aria-invalid`, fokus w polu; zapis `{"kraj":"DE","limit_firmowy_mm":4100}`, po przeładowaniu 4100; w wyniku baner „Limit firmowy 4,10 m jest powyżej limitu prawnego 4,00 m (§ 32 StVZO)…”, przy aucie na T1: „4,02 m – powyżej limitu prawnego 4,00 m (§ 32 StVZO)”; po przywróceniu 4000 i brak wpisu w localStorage |
| E5-6 | PL/DE/EN | skrypt B z E2 (bez pętli po profilach) na `#/wynik` (po korekcie), `#/ustawienia`, `#/zlecenie` | 0 niezgodności, 0 brakujących kluczy, 0 tekstów na sztywno; liczby wg języka (DE: „10.540 kg / 9.400 kg”); korekta zachowana po zmianie języka |
| E5-7 | Widok telefonu | `browser_resize` 375×667, PL/DE/EN × `#/`, `#/zlecenie`, `#/wynik`, `#/lawety`, `#/ustawienia`; zrzut ekranu wyniku | `scrollWidth <= innerWidth` wszędzie; ciężarówka i przyczepa jedna pod drugą, nazwa modelu, numer auta i postój czytelne; paski masy widoczne |
| E5-8 | Konsola | `browser_console_messages` level debug, all | 0 błędów, 0 ostrzeżeń |

## Wynik (2026-12-01)
E5-1 … E5-8 zaliczone. PL/DE/EN: `#/wynik` 78, `#/ustawienia` 25, `#/zlecenie` 68 tekstów – 0 niezgodności, 0 tekstów na sztywno. Telefon 375×667: brak poziomego przewijania na 5 ekranach × 3 języki. Konsola: 0 błędów, 0 ostrzeżeń.

Poprawka (fix): takie same ostrzeżenia grupowane – przykład: jedna linia „6× Tesla Model Y: szerokość 1,98 m bez lusterek > 1,95 m – sprawdź przejazd” (PL/DE/EN), 0 tekstów na sztywno, konsola czysta.
