// Ekran wyniku (E5): stan planu do ręcznej korekty i ponowne sprawdzenie. Czysta logika (bez DOM).
// Reguły sprawdza silnik (js/engine/*) – ten moduł tylko przestawia auta i zbiera wyniki kontroli.
import { pozycjeProfilu, sprawdzPrzydzial, sprawdzAutoNaPozycji, sprawdzStan, masyLawety, dlugoscZLadunkiem } from '../engine/checks.js';
import { powodyNieprzydzielenia } from '../engine/plan.js';

// Kody komunikatów dodawane przez ekran wyniku (teksty: engine.reason.* / engine.warning.* w lang/*.json).
export const KODY_UI = { reason: ['removed_manually', 'fits_free_position'], warning: ['route_mixed'] };

const poNr = (a, b) => a.auto.nr - b.auto.nr;

export const autaNaLawecie = (l) => Object.values(l.przydzial);

// Wynik silnika + profile w kolejności podanej silnikowi → stan edytowalny.
export function budujStan(wynik, profile) {
  return {
    status_silnika: wynik.status,
    bledy_danych: wynik.bledy ?? [],
    lawety: (wynik.lawety ?? []).map((l) => ({
      nr: l.nr,
      profil: profile[l.nr - 1],
      trasa: l.trasa,
      przydzial: Object.fromEntries(l.przydzial.map((x) => [x.pozycja, x.auto])),
    })),
    nieprzydzielone: (wynik.nieprzydzielone ?? []).map((n) => ({ auto: n.auto, powody: n.powody })).sort(poNr),
    ruchy: 0,
  };
}

const zdjete = (auto) => ({ auto, powody: [{ kod: 'removed_manually', params: { nr: auto.nr, nazwa: auto.nazwa } }] });
const naLiscie = (m) => m && m.lista !== undefined;

// Przeniesienie auta. skad: { laweta, pozycja } | { lista: nrAuta }; dokad: { laweta, pozycja } | { lista: true }.
// Zajęta pozycja docelowa → zamiana (auto z celu wraca na miejsce źródła albo na listę). Zwraca nowy stan.
export function przesun(stan, skad, dokad) {
  if (naLiscie(skad) && naLiscie(dokad)) return stan;
  if (!naLiscie(skad) && !naLiscie(dokad) && skad.laweta === dokad.laweta && skad.pozycja === dokad.pozycja) return stan;

  const lawety = stan.lawety.map((l) => ({ ...l, przydzial: { ...l.przydzial } }));
  const lista = [...stan.nieprzydzielone];
  const L = (nr) => lawety.find((l) => l.nr === nr);

  let auto;
  if (naLiscie(skad)) {
    const i = lista.findIndex((n) => n.auto.nr === skad.lista);
    if (i < 0) return stan;
    auto = lista.splice(i, 1)[0].auto;
  } else {
    auto = L(skad.laweta)?.przydzial[skad.pozycja];
    if (!auto) return stan;
    delete L(skad.laweta).przydzial[skad.pozycja];
  }

  if (naLiscie(dokad)) {
    lista.push(zdjete(auto));
  } else {
    const cel = L(dokad.laweta);
    if (!cel || !pozycjeProfilu(cel.profil).some(({ pozycja }) => pozycja.kod === dokad.pozycja)) return stan;
    const inny = cel.przydzial[dokad.pozycja];
    cel.przydzial[dokad.pozycja] = auto;
    if (inny) {
      if (naLiscie(skad)) lista.push(zdjete(inny));
      else L(skad.laweta).przydzial[skad.pozycja] = inny;
    }
  }
  return { ...stan, lawety, nieprzydzielone: lista.sort(poNr), ruchy: stan.ruchy + 1 };
}

// Trasa lawety: z planu silnika, a dla lawety pustej w planie – trasa pierwszego auta.
export function trasaLawety(l) {
  if (l.trasa !== null && l.trasa !== undefined) return l.trasa;
  const pierwsze = pozycjeProfilu(l.profil).map(({ pozycja }) => l.przydzial[pozycja.kod]).find(Boolean);
  return pierwsze ? pierwsze.trasa : null;
}

export function paskiMasy(jednostki) {
  return jednostki.map(({ typ, masa_kg, ladownosc_kg }) => ({
    typ,
    masa_kg,
    ladownosc_kg,
    proc: Math.round((masa_kg / ladownosc_kg) * 100),
    przekroczona: masa_kg > ladownosc_kg,
  }));
}

// Wolna pozycja, na którą auto wchodzi bez łamania reguł (podpowiedź po ręcznych zmianach).
function wolnaPasujaca(auto, lawety, ctx) {
  for (const l of lawety) {
    for (const { pozycja, jednostka } of pozycjeProfilu(l.profil)) {
      if (l.przydzial[pozycja.kod]) continue;
      if (sprawdzAutoNaPozycji(auto, pozycja, jednostka, ctx).length) continue;
      if (sprawdzStan(l.profil, { ...l.przydzial, [pozycja.kod]: auto }, ctx).length) continue;
      return { laweta: l.nr, pozycja: pozycja.kod };
    }
  }
  return null;
}

function powodyListy(stan, ctx) {
  if (stan.ruchy === 0) return stan.nieprzydzielone; // bez zmian: powody dokładnie jak z silnika
  const uzyte = new Set();
  return stan.nieprzydzielone.map((n) => {
    const { auto } = n;
    const lawety = stan.lawety.filter((l) => {
      const tr = trasaLawety(l);
      return tr === null || tr === auto.trasa;
    });
    const wolna = wolnaPasujaca(auto, lawety, ctx);
    const a = { nr: auto.nr, nazwa: auto.nazwa };
    const pasuje = wolna ? [{ kod: 'fits_free_position', params: { ...a, ...wolna } }] : [];
    if (n.powody[0]?.kod === 'removed_manually') return { auto, powody: [n.powody[0], ...pasuje] };
    if (wolna) return { auto, powody: pasuje };
    return { auto, powody: powodyNieprzydzielenia(auto, lawety, ctx, uzyte) };
  });
}

// Pełna kontrola stanu: błędy i ostrzeżenia każdej lawety, paski masy, auta poza planem, status.
export function przelicz(stan, ctx) {
  const lawety = stan.lawety.map((l) => {
    const { bledy, ostrzezenia } = sprawdzPrzydzial(l.profil, l.przydzial, ctx);
    const trasa = trasaLawety(l);
    const mieszane = autaNaLawecie(l)
      .filter((a) => trasa !== null && a.trasa !== trasa)
      .sort((a, b) => a.nr - b.nr)
      .map((a) => ({ kod: 'route_mixed', params: { nr: a.nr, nazwa: a.nazwa, trasa: a.trasa, trasa_lawety: trasa } }));
    const { jednostki, masa_zestawu_kg } = masyLawety(l.profil, l.przydzial);
    return {
      nr: l.nr,
      trasa,
      bledy,
      ostrzezenia: [...ostrzezenia, ...mieszane],
      paski: paskiMasy(jednostki),
      masa_zestawu_kg,
      dlugosc_z_ladunkiem_mm: dlugoscZLadunkiem(l.profil, l.przydzial, ctx).dlugosc_mm,
      wolne_pozycje: pozycjeProfilu(l.profil).filter(({ pozycja }) => !l.przydzial[pozycja.kod]).map(({ pozycja }) => pozycja.kod),
    };
  });
  const nieprzydzielone = powodyListy(stan, ctx);
  const status = stan.bledy_danych.length
    ? 'blad_danych'
    : nieprzydzielone.length || lawety.some((l) => l.bledy.length)
      ? 'nie_miesci_sie'
      : 'miesci_sie';
  return { status, lawety, nieprzydzielone, ostrzezenia: lawety.flatMap((l) => l.ostrzezenia) };
}

// Komunikaty, które pojawiły się przez ruch (porównanie dwóch wyników przelicz()).
function nowe(przed, po, pole) {
  const klucz = (nr, b) => `${nr}|${b.kod}|${JSON.stringify(b.params)}`;
  const byly = new Set(przed.lawety.flatMap((l) => l[pole].map((b) => klucz(l.nr, b))));
  return po.lawety.flatMap((l) => l[pole].filter((b) => !byly.has(klucz(l.nr, b))));
}
export const noweBledy = (przed, po) => nowe(przed, po, 'bledy');
export const noweOstrzezenia = (przed, po) => nowe(przed, po, 'ostrzezenia');

// Takie same komunikaty różnych aut → jedna linia { kod, params (pierwszego auta), auta: [nr…] }.
// Klucz: kod + parametry bez numeru auta i pozycji (nazwa modelu i wartości muszą się zgadzać).
// Komunikaty bez auta (np. ładowność jednostki) zostają pojedynczo z auta: [].
export function grupujKomunikaty(lista) {
  const grupy = [];
  const wg = new Map();
  for (const k of lista) {
    if (k.params?.nr === undefined) {
      grupy.push({ ...k, auta: [] });
      continue;
    }
    const { nr, pozycja, ...reszta } = k.params;
    const klucz = `${k.kod}|${JSON.stringify(reszta)}`;
    const g = wg.get(klucz);
    if (g) {
      if (!g.auta.includes(nr)) g.auta.push(nr);
    } else {
      const nowa = { ...k, auta: [nr] };
      wg.set(klucz, nowa);
      grupy.push(nowa);
    }
  }
  return grupy;
}
