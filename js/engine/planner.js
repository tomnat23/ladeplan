// Heurystyka rozmieszczenia aut na jednej lawecie (E4). Czysta logika, wynik deterministyczny.
// Przeszukiwanie z nawrotami (limit węzłów) + dokładanie aut pojedynczo: auto, które nie wchodzi, trafia na listę.
import { pozycjeProfilu, sprawdzAutoNaPozycji, sprawdzStan, wysokoscAuta } from './checks.js';

const LIMIT_WEZLOW = 20000;
const wartosc = (lim) => (lim && typeof lim === 'object' ? lim.wartosc : lim ?? null);

// Pozycje, na które auto wchodzi samo (bez innych aut): wysokość, długość, wysięg, masa, przejazd.
export function dopuszczalnePozycje(auto, profil, ctx) {
  return pozycjeProfilu(profil)
    .map((x, i) => ({ ...x, i }))
    .filter(({ pozycja, jednostka }) => sprawdzAutoNaPozycji(auto, pozycja, jednostka, ctx).length === 0);
}

// Reguła wysokich aut z profilu: wysokie_na_gore (wysokie na górę, niskie na dół) albo ciezkie_na_dol.
function preferowana(auto, pozycja, profil, ctx) {
  const dol = pozycja.poziom === 'dol';
  if (profil.regula_wysokich === 'ciezkie_na_dol') return auto.masa_kg >= ctx.progCiezkiego ? dol : !dol;
  return wysokoscAuta(auto, ctx) >= ctx.progWysokiego ? !dol : dol;
}

// Auta identyczne dla planu (ta sama geometria, masa i postój) – łamanie symetrii w przeszukiwaniu.
const klucz = (a) => [a.postoj, a.dlugosc_mm, a.szerokosc_mm, a.wysokosc_mm, a.masa_kg, a.box ? 1 : 0].join('|');

// Szuka przydziału wszystkich podanych aut. Zwraca { kodPozycji: auto } albo null.
export function znajdzPrzydzial(profil, auta, ctx, limitWezlow = LIMIT_WEZLOW) {
  const wszystkie = pozycjeProfilu(profil);
  if (auta.length > wszystkie.length) return null;
  const ladownosc = profil.jednostki.reduce((s, j) => s + wartosc(j.ladownosc_kg), 0);
  if (auta.reduce((s, a) => s + a.masa_kg, 0) > ladownosc) return null;

  const dane = auta.map((auto) => {
    const dom = dopuszczalnePozycje(auto, profil, ctx);
    dom.sort((a, b) => {
      const pa = preferowana(auto, a.pozycja, profil, ctx) ? 0 : 1;
      const pb = preferowana(auto, b.pozycja, profil, ctx) ? 0 : 1;
      return pa - pb || a.pozycja.kolejnosc_rozladunku - b.pozycja.kolejnosc_rozladunku;
    });
    return { auto, dom, klucz: klucz(auto) };
  });
  if (dane.some((d) => d.dom.length === 0)) return null;
  // Kolejność przeszukiwania: postoje rosnąco (LIFO), potem auta najbardziej ograniczone, wysokie i ciężkie.
  dane.sort(
    (a, b) =>
      a.auto.postoj - b.auto.postoj ||
      a.dom.length - b.dom.length ||
      wysokoscAuta(b.auto, ctx) - wysokoscAuta(a.auto, ctx) ||
      b.auto.masa_kg - a.auto.masa_kg ||
      (a.klucz < b.klucz ? -1 : a.klucz > b.klucz ? 1 : 0) ||
      a.auto.nr - b.auto.nr,
  );

  const przydzial = {};
  const zajete = new Set();
  const indeks = new Array(dane.length);
  let wezly = 0;

  // Czy auto ma jeszcze wolną pozycję zgodną z kolejnością rozładunku względem aut już ustawionych.
  const lifoOk = (auto, kol) => {
    for (const k of zajete) {
      const inne = przydzial[k];
      const kolInne = wszystkie.find((x) => x.pozycja.kod === k).pozycja.kolejnosc_rozladunku;
      if (inne.postoj < auto.postoj && kolInne > kol) return false;
      if (inne.postoj > auto.postoj && kolInne < kol) return false;
    }
    return true;
  };
  const maMiejsce = (d) => d.dom.some((x) => !zajete.has(x.pozycja.kod) && lifoOk(d.auto, x.pozycja.kolejnosc_rozladunku));

  const krok = (n) => {
    if (n === dane.length) return true;
    if ((wezly += 1) > limitWezlow) return false;
    const d = dane[n];
    const poprzedni = n > 0 && dane[n - 1].klucz === d.klucz ? indeks[n - 1] : -1;
    for (const x of d.dom) {
      const kod = x.pozycja.kod;
      if (zajete.has(kod) || x.i <= poprzedni) continue;
      if (!lifoOk(d.auto, x.pozycja.kolejnosc_rozladunku)) continue;
      przydzial[kod] = d.auto;
      zajete.add(kod);
      indeks[n] = x.i;
      const ok = sprawdzStan(profil, przydzial, ctx).length === 0 && dane.slice(n + 1).every(maMiejsce) && krok(n + 1);
      if (ok) return true;
      delete przydzial[kod];
      zajete.delete(kod);
    }
    return false;
  };
  return krok(0) ? { ...przydzial } : null;
}

// Dokłada auta po kolei; auto, z którym przydział jest niemożliwy, trafia do `niezmieszczone`.
export function rozmiesc(profil, auta, ctx, przydzial = {}) {
  let biezacy = { ...przydzial };
  const niezmieszczone = [];
  for (const auto of auta) {
    const nowy = znajdzPrzydzial(profil, [...Object.values(biezacy), auto], ctx);
    if (nowy) biezacy = nowy;
    else niezmieszczone.push(auto);
  }
  return { przydzial: biezacy, niezmieszczone };
}
