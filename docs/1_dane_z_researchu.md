# Dane z researchu do etapu E2 (stan: 29.11.2026)

Wszystkie limity miejsc na lawetach poniżej to **szacunki**: producenci nie publikują geometrii stanowisk. W danych oznaczamy je `"zrodlo": "szacunek"`. Po pomiarze na prawdziwej lawecie zmieniamy na `zmierzone`.

## 1. Model danych profilu lawety
- Profil zestawu ma pola `id`, `nazwa`, `producent`, `konfiguracja`, `jednostki[]` oraz `regula_wysokich`, która przyjmuje wartość `"wysokie_na_gore"` albo `"ciezkie_na_dol"`.
- Jednostka ma typ (`ciezarowka`, `przyczepa` albo `naczepa`) oraz pola `ladownosc_kg`, `masa_wlasna_kg`, `dlugosc_mm`, `szerokosc_przejazdu_mm` i `pozycje[]`.
- Każda pozycja ma pola:
  - `kod` (np. T1, T2, R1),
  - `poziom` (`nad_kabina`, `gora` albo `dol`),
  - `max_dlugosc_mm`, `max_wysokosc_mm`, `max_masa_kg`,
  - `para` (kod pozycji nad lub pod nią),
  - `max_suma_wysokosci_pary_mm`,
  - `kolejnosc_rozladunku` (1 = najbliżej rampy),
  - `zrodlo`.

## 2. Profile startowe (4)
| Profil | Konfiguracja | Pojemność | Dane, które mamy |
|---|---|---|---|
| Lohr Eurolohr 200 (2.53) | krótki ciągnik ze zdejmowaną zabudową + przyczepa 2-osiowa do 12 m | 9–10 aut | ładowność: ciężarówka ok. 6 900 kg, przyczepa ok. 9 800 kg (łącznie ok. 16,7 t); przyczepa ma DMC 19 000 kg i masę własną ok. 9 300–9 600 kg. Limity pozycji: szacunek |
| Rolfo EGO 539 | 3-osiowa ciężarówka + przyczepa | 11 dużych / 12 małych aut | **3 000 kg na platformę**; zabudowa 3,7 t, przyczepa 10,8 t; zestaw 18,75 m (ciężarówka 6,2 m, przyczepa 12,5 m) |
| Kässbohrer metago pro | ciężarówka z zabudową + przyczepa 2-osiowa | ok. 8–10 aut | ciężarówka: wysokość wjazdu 2 050 mm (M1) / 1 900 mm (M4, M5), przejazd 2 405 mm (góra) i 2 325 mm (dół), zabudowa 4 450–5 350 kg. Przyczepa: wjazd 2 240 mm, **przejazd między kołami 2 000 mm**, masa własna 6 850–7 750 kg, długość 10 300 mm |
| Ciągnik + naczepa (ogólny, np. Rolfo Formula / FVG TA-36) | Sattelzug 16,50 m | ok. 6–8 aut | naczepa ma ok. 10,8 t masy własnej; ciągnik nie wiezie aut |

**Reguła wysokich aut:** w Eurolohr wysokie auta idą na górę, bo górne pozycje ogranicza tylko linia 4,00 m. Dlatego ustawiamy ją dla każdego profilu osobno, a nie na sztywno w kodzie.

## 3. Przepisy (rules.json, profile krajowe)
| Parametr | DE | PL | NL | CZ | FR |
|---|---|---|---|---|---|
| Wysokość całkowita | 4,00 m | 4,00 m | 4,00 m | 4,00 m (4,20 m niezweryfikowane, domyślnie wyłączone) | 4,00 m |
| Długość zestawu z przyczepą | 18,75 m | 18,75 m | 18,75 m | 18,75 m | 18,75 m |
| Długość ciągnika z naczepą | 16,50 m | 16,50 m | 16,50 m | 16,50 m | 16,50 m |
| Długość z ładunkiem | 20,75 m | 20,75 m | 20,75 m | 20,75 m | 20,35 m |
| Wysięg z przodu | 0,5 m | 0,5 m | 0,5 m | 0,5 m | 0 |
| Wysięg z tyłu | 1,5 m (3 m na trasach ≤100 km) | 2,0 m | 2,0 m | 1,5 m | dozwolony |
| DMC zestawu | 40 t | 40 t | 40 t | 40 t | 40 t |

Zasady wspólne dla wszystkich krajów:
- ~~margines bezpieczeństwa wysokości: 50 mm~~ – zastąpiony w E4 (decyzja 2026-12-01): planowanie do limitu firmowego (domyślnie 4,00 m), powyżej limitu prawnego ostrzeżenie,
- ostrzeżenie, gdy auto ma powyżej 1 950 mm szerokości bez lusterek,
- ostrzeżenie dla aut powyżej 4 500 kg (VDI 2700 Blatt 8.2).

## 4. Baza aut: od czego zacząć (ok. 50 modeli)
- **Top DE 2025 (KBA):** Golf, T-Roc, Tiguan, Corsa, BMW X1, Octavia, Passat, Leon, BMW 5er, Audi A6, VW ID.7.
- **Top PL 2025 (Samar):** Corolla, Octavia, C-HR, Sportage, Yaris Cross, Tucson, Yaris, T-Roc, RAV4, MG HS, Duster, Superb, Kamiq, Fabia, Kodiaq.
- **Pozostałe:**
  - EV: Tesla Model Y, ID.3, ID.4, Skoda Enyaq, BMW iX, Mercedes EQS SUV,
  - vany: VW Caddy, VW Transporter, Ford Transit Custom, Mercedes Sprinter,
  - małe auta: Fiat 500, VW up!/Polo.

**Zweryfikowane wartości:**
| Model | Dł. | Szer. bez lusterek | Wys. | Masa |
|---|---|---|---|---|
| VW Tiguan III | 4 539 | 1 859 | 1 658 | 1 598–1 890 |
| Tesla Model Y LR RWD (Juniper) | 4 790 | 1 982 | 1 624 | 1 976 |
| Tesla Model Y Premium AWD | 4 790 | 1 982 | 1 624 | 2 067–2 072 |
| Tesla Model Y Performance | 4 796 | 1 982 | 1 611 | 2 108 |

Pozostałe modele bierzemy z danych technicznych producentów albo z cardata.wiki (licencja CC BY 4.0, z przypisaniem w README). Każdy rekord ma pola `zrodlo` i `zweryfikowane` (`true`/`false`).

**Nie kopiujemy** danych z: ADAC, Kaggle „Cars Dataset 2026” (dane syntetyczne), repozytorium sebbrim-droid/Car-load-planner (brak licencji).

Pola rekordu auta:
- `id`, `marka`, `model`, `generacja`, `lata`, `nadwozie`,
- `dlugosc_mm`, `szerokosc_mm` (bez lusterek), `szerokosc_lusterka_mm`, `wysokosc_mm`,
- `masa_min_kg`, `masa_max_kg`, `rozstaw_osi_mm`, `przeswit_mm`,
- `ev` (true/false), `zrodlo`, `zweryfikowane`, `data_weryfikacji`.

## 5. Przypadek testowy, który musi wyjść w E4
10 sztuk Tesli Model Y po ok. 2 000 kg to ok. 20 t, a ładowność zestawu Eurolohr 200 wynosi ok. 16,7 t. Wynik: **nie mieści się z powodu masy**, mimo że wolne miejsca są.
