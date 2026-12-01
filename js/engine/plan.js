// Silnik pojemności (E4): zlecenie + wybrane lawety + profil kraju → plan orientacyjny z powodami.
// Czysta logika (bez DOM). Błędy danych nie przerywają planu – trafiają do `bledy` z kodem i18n engine.error.*.
import { validateTrailerProfile } from './schema.js';
import { kontekstKraju, pozycjeProfilu, sprawdzAutoNaPozycji, sprawdzStan, sprawdzPrzydzial, masyLawety, dlugoscZLadunkiem } from './checks.js';
import { rozmiesc, znajdzPrzydzial } from './planner.js';

export const ETYKIETA = 'plan_orientacyjny';
const DOMYSLNA_TRASA = 1;
const WYMAGANE = [
  ['dlugosc_mm', 'dlugosc'],
  ['szerokosc_mm', 'szerokosc'],
  ['wysokosc_mm', 'wysokosc'],
  ['masa_kg', 'masa'],
];

export const nazwaAuta = (p) => [p?.marka, p?.model, p?.generacja].filter((s) => s !== undefined && s !== null && String(s).trim() !== '').join(' ') || '?';
const dodatnia = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;

// Pozycje zlecenia → pojedyncze auta „Auto 1…N” (ilość rozwinięta). Auta z brakami → błędy danych.
export function rozwinAuta(pozycje) {
  const auta = [];
  const bledy = [];
  let nr = 0;
  for (const [indeks, p] of (pozycje ?? []).entries()) {
    const ilosc = Number.isInteger(p?.ilosc) && p.ilosc > 0 ? p.ilosc : 1;
    for (let k = 0; k < ilosc; k += 1) {
      nr += 1;
      const nazwa = nazwaAuta(p);
      const braki = WYMAGANE.filter(([pole]) => !dodatnia(p?.[pole])).map(([, f]) => f);
      if (!(Number.isInteger(p?.postoj) && p.postoj > 0)) braki.push('postoj');
      if (braki.length) {
        braki.forEach((f) => bledy.push({ kod: 'car_missing_value', params: { nr, nazwa, pole: `@field.car.${f}` } }));
        continue;
      }
      auta.push({
        nr,
        nazwa,
        carId: p.carId ?? null,
        pozycjaZlecenia: indeks,
        postoj: p.postoj,
        trasa: p.trasa ?? DOMYSLNA_TRASA,
        dlugosc_mm: p.dlugosc_mm,
        szerokosc_mm: p.szerokosc_mm,
        wysokosc_mm: p.wysokosc_mm,
        masa_kg: p.masa_kg,
        box: Boolean(p.box),
        relingi: Boolean(p.relingi),
        niejezdne: Boolean(p.niejezdne),
        szacunkowe: Boolean(p.szacunkowe),
      });
    }
  }
  return { auta, bledy };
}

const poPostoju = (a, b) => a.postoj - b.postoj || a.nr - b.nr;

// Wybór aut na lawetę: całe postoje po kolei; postój dzielony tylko, gdy jest większy niż laweta albo lawet brakuje.
function wybierzNaLawete(pozostale, pojemnosc, moznaDzielic) {
  const grupy = [];
  for (const a of [...pozostale].sort(poPostoju)) {
    const g = grupy[grupy.length - 1];
    if (g && g[0].postoj === a.postoj) g.push(a);
    else grupy.push([a]);
  }
  const wybrane = [];
  for (const g of grupy) {
    if (wybrane.length + g.length <= pojemnosc) wybrane.push(...g);
    else {
      if (wybrane.length === 0 || moznaDzielic) wybrane.push(...g.slice(0, pojemnosc - wybrane.length));
      break;
    }
  }
  return wybrane;
}

// Suma przekroczeń powodów (mm/kg) – do wyboru pozycji „najbliższej spełnienia”.
function nadmiar(powody) {
  return powody.reduce((s, { params: p }) => {
    const v = p.wysokosc_mm ?? p.dlugosc_mm ?? p.wysieg_mm ?? p.szerokosc_mm ?? p.masa_kg;
    const l = p.limit_mm ?? p.limit_kg;
    return s + (typeof v === 'number' && typeof l === 'number' ? v - l : 0);
  }, 0);
}

// Dlaczego auto nie weszło: wolna pozycja z najmniejszą liczbą (potem najmniejszym przekroczeniem) naruszonych reguł.
// Każde auto dostaje inną wolną pozycję (`uzyte`), więc powody są konkretne: auto 7 – długość T4, auto 8 – ładowność (R1)…
// Gdy wolnych pozycji jest mniej niż aut, kolejne auta dostają „brak wolnej pozycji”.
export function powodyNieprzydzielenia(auto, lawetyTrasy, ctx, uzyte) {
  const a = { nr: auto.nr, nazwa: auto.nazwa };
  if (lawetyTrasy.length === 0) return [{ kod: 'no_trailer_for_route', params: { ...a, trasa: auto.trasa } }];
  let najlepsze = null;
  for (const l of lawetyTrasy) {
    for (const { pozycja, jednostka } of pozycjeProfilu(l.profil)) {
      const miejsce = `${l.nr}:${pozycja.kod}`;
      if (l.przydzial[pozycja.kod] || uzyte.has(miejsce)) continue;
      const powody = [
        ...sprawdzAutoNaPozycji(auto, pozycja, jednostka, ctx),
        ...sprawdzStan(l.profil, { ...l.przydzial, [pozycja.kod]: auto }, ctx).map((r) => ({ kod: r.kod, params: { ...a, pozycja: pozycja.kod, ...r.params } })),
      ];
      if (powody.length === 0) continue; // pozycja dobra sama w sobie – zablokował limit przeszukiwania
      const ocena = [powody.length, nadmiar(powody)];
      if (!najlepsze || ocena[0] < najlepsze.ocena[0] || (ocena[0] === najlepsze.ocena[0] && ocena[1] < najlepsze.ocena[1])) {
        najlepsze = { ocena, powody, miejsce };
      }
    }
  }
  if (!najlepsze) return [{ kod: 'no_free_position', params: a }];
  uzyte.add(najlepsze.miejsce);
  return najlepsze.powody;
}

function wynikLawety(l, ctx) {
  const pozycje = pozycjeProfilu(l.profil);
  const przydzial = pozycje
    .filter(({ pozycja }) => l.przydzial[pozycja.kod])
    .map(({ pozycja, jednostka }) => ({
      pozycja: pozycja.kod,
      poziom: pozycja.poziom,
      jednostka: jednostka.typ,
      kolejnosc_rozladunku: pozycja.kolejnosc_rozladunku,
      auto: l.przydzial[pozycja.kod],
    }))
    .sort((a, b) => a.kolejnosc_rozladunku - b.kolejnosc_rozladunku);
  const { jednostki, masa_zestawu_kg } = masyLawety(l.profil, l.przydzial);
  const kontrola = sprawdzPrzydzial(l.profil, l.przydzial, ctx);
  return {
    nr: l.nr,
    profilId: l.profil.id,
    nazwa: l.profil.nazwa,
    nazwa_klucz: l.profil.nazwa_klucz ?? null,
    trasa: l.trasa,
    przydzial,
    jednostki,
    masa_zestawu_kg,
    dlugosc_z_ladunkiem_mm: dlugoscZLadunkiem(l.profil, l.przydzial, ctx).dlugosc_mm,
    wolne_pozycje: pozycje.filter(({ pozycja }) => !l.przydzial[pozycja.kod]).map(({ pozycja }) => pozycja.kod),
    ostrzezenia: kontrola.ostrzezenia,
    bledy: kontrola.bledy,
  };
}

const pusty = (bledy) => ({ etykieta: ETYKIETA, status: 'blad_danych', lawety: [], nieprzydzielone: [], ostrzezenia: [], bledy });

// wejscie: { auta: pozycje zlecenia (E3), lawety: [profil, …] (ten sam profil może wystąpić kilka razy),
//            kraj: 'DE' | 'PL' | …, opcje: { limit_firmowy_mm?, krotka_trasa? } }
// dane:    { rules: data/rules.json, zakresy: data/validation.json }
export function planujZaladunek(wejscie, dane) {
  try {
    return planuj(wejscie ?? {}, dane ?? {});
  } catch (e) {
    return pusty([{ kod: 'internal', params: { opis: String(e?.message ?? e) } }]);
  }
}

function planuj({ auta: pozycjeZlecenia, lawety: profile, kraj, opcje }, { rules, zakresy }) {
  const ctx = kontekstKraju(rules, kraj, opcje ?? {});
  if (!ctx) return pusty([{ kod: 'country_unknown', params: { kraj: String(kraj ?? '') } }]);

  const bledy = [];
  const { auta, bledy: bledyAut } = rozwinAuta(pozycjeZlecenia);
  if (!Array.isArray(pozycjeZlecenia) || pozycjeZlecenia.length === 0) bledy.push({ kod: 'no_cars', params: {} });
  if (!Array.isArray(profile) || profile.length === 0) bledy.push({ kod: 'no_trailers', params: {} });
  bledy.push(...bledyAut);

  // Lawety: tylko poprawne profile; od największej pojemności (stabilnie).
  const lawety = [];
  (profile ?? []).forEach((profil, i) => {
    const e = validateTrailerProfile(profil, zakresy);
    if (e.length) bledy.push({ kod: 'trailer_invalid', params: { nr: i + 1, nazwa: profil?.nazwa ?? '?', liczba: e.length } });
    else lawety.push({ nr: i + 1, profil, trasa: null, przydzial: {} });
  });
  const wolne = [...lawety].sort((a, b) => b.profil.pojemnosc_aut - a.profil.pojemnosc_aut || a.nr - b.nr);

  // Trasy: od największej liczby aut; auta z różnych tras nigdy nie jadą jedną lawetą.
  const trasy = [];
  for (const a of auta) {
    let t = trasy.find((x) => x.trasa === a.trasa);
    if (!t) trasy.push((t = { trasa: a.trasa, pozostale: [], lawety: [] }));
    t.pozostale.push(a);
  }
  trasy.sort((a, b) => b.pozostale.length - a.pozostale.length);

  const zaladuj = (t, l, moznaDzielic) => {
    l.trasa = t.trasa;
    t.lawety.push(l);
    const wybrane = wybierzNaLawete(t.pozostale, l.profil.pojemnosc_aut, moznaDzielic);
    const { przydzial, niezmieszczone } = rozmiesc(l.profil, wybrane, ctx);
    l.przydzial = przydzial;
    const zostaja = new Set(wybrane.filter((a) => !niezmieszczone.includes(a)));
    t.pozostale = t.pozostale.filter((a) => !zostaja.has(a)).sort(poPostoju);
  };

  // Faza 1: po jednej lawecie na trasę. Faza 2: kolejne lawety dla tras z autami, które zostały.
  const zapas = wolne.length - trasy.length;
  for (const t of trasy) if (wolne.length) zaladuj(t, wolne.shift(), zapas <= 0);
  for (;;) {
    const t = [...trasy].filter((x) => x.pozostale.length && x.lawety.length).sort((a, b) => b.pozostale.length - a.pozostale.length)[0];
    if (!t || !wolne.length) break;
    zaladuj(t, wolne.shift(), wolne.length === 0);
  }
  // Na koniec: auto, które zostało, próbujemy dołożyć na którąkolwiek lawetę swojej trasy.
  for (const t of trasy) {
    for (const a of [...t.pozostale]) {
      for (const l of t.lawety) {
        const nowy = znajdzPrzydzial(l.profil, [...Object.values(l.przydzial), a], ctx);
        if (nowy) {
          l.przydzial = nowy;
          t.pozostale = t.pozostale.filter((x) => x !== a);
          break;
        }
      }
    }
  }

  const uzyte = new Set();
  const nieprzydzielone = trasy
    .flatMap((t) => [...t.pozostale].sort((a, b) => a.nr - b.nr).map((auto) => ({ auto, powody: powodyNieprzydzielenia(auto, t.lawety, ctx, uzyte) })))
    .sort((a, b) => a.auto.nr - b.auto.nr);
  const wynikiLawet = lawety.map((l) => wynikLawety(l, ctx));
  const status = bledy.length ? 'blad_danych' : nieprzydzielone.length ? 'nie_miesci_sie' : 'miesci_sie';
  return {
    etykieta: ETYKIETA,
    status,
    kraj,
    lawety: wynikiLawet,
    nieprzydzielone,
    ostrzezenia: wynikiLawet.flatMap((l) => l.ostrzezenia),
    bledy,
  };
}
