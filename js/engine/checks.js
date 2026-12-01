// Reguły twarde silnika pojemności (E4). Czysta logika: bez DOM i bez localStorage.
// Każda reguła zwraca powód { kod, params } – params w mm i kg (formatowanie: js/engine/format.js),
// kod odpowiada kluczowi i18n engine.reason.<kod> / engine.warning.<kod>.
// Wszystkie limity pochodzą z data/rules.json i data/trailers.json.

const wartosc = (lim) => (lim && typeof lim === 'object' ? lim.wartosc : lim ?? null);

// Limity kraju i firmy w jednym obiekcie. Nieznany kraj → null (plan.js zgłasza błąd danych).
export function kontekstKraju(rules, kraj, opcje = {}) {
  const k = rules?.kraje?.[kraj];
  if (!k) return null;
  const w = rules.wspolne;
  const wysiegTyl = opcje.krotka_trasa && Number.isInteger(k.wysieg_tyl_krotka_trasa_mm) ? k.wysieg_tyl_krotka_trasa_mm : k.wysieg_tyl_mm;
  return {
    kraj,
    limitFirmowy: Number.isInteger(opcje.limit_firmowy_mm) ? opcje.limit_firmowy_mm : w.limit_firmowy_mm,
    limitPrawny: k.limit_prawny_mm,
    podstawaPrawna: k.limit_prawny_podstawa,
    wysiegPrzod: k.wysieg_przod_mm,
    wysiegTyl, // null = brak osobnej granicy (obowiązuje tylko długość z ładunkiem)
    dlugoscPojazdu: { z_przyczepa: k.max_dlugosc_z_przyczepa_mm, ciagnik_naczepa: k.max_dlugosc_ciagnik_naczepa_mm },
    dlugoscZLadunkiem: k.max_dlugosc_z_ladunkiem_mm,
    dmc: k.max_dmc_zestawu_kg,
    box: w.dodatek_box_dachowy_mm,
    ostrzezenieSzerokosc: w.ostrzezenie_szerokosc_mm,
    ostrzezenieMasa: w.ostrzezenie_masa_auta_kg,
    ostrzezenieMasaPodstawa: w.ostrzezenie_masa_auta_podstawa,
    progWysokiego: w.prog_wysokiego_auta_mm,
    progCiezkiego: w.prog_ciezkiego_auta_kg,
  };
}

export const wysokoscAuta = (auto, ctx) => auto.wysokosc_mm + (auto.box ? ctx.box : 0);
export const wysokoscCalkowita = (auto, pozycja, ctx) => wartosc(pozycja.wysokosc_pokladu_mm) + wysokoscAuta(auto, ctx);
const autoParams = (auto) => ({ nr: auto.nr, nazwa: auto.nazwa });

// Wysięg auta poza pozycję skrajną (mm, 0 = mieści się w długości pozycji).
const wysieg = (auto, pozycja) => Math.max(0, auto.dlugosc_mm - wartosc(pozycja.max_dlugosc_mm));

// Reguły, które zależą tylko od auta i pozycji (bez innych aut).
export function sprawdzAutoNaPozycji(auto, pozycja, jednostka, ctx) {
  const out = [];
  const a = autoParams(auto);
  const p = pozycja.kod;
  const hAuta = wysokoscAuta(auto, ctx);
  const hCalk = wysokoscCalkowita(auto, pozycja, ctx);
  if (hCalk > ctx.limitFirmowy) out.push({ kod: 'height_total', params: { ...a, wysokosc_mm: hCalk, limit_mm: ctx.limitFirmowy, pozycja: p } });
  const maxH = wartosc(pozycja.max_wysokosc_mm);
  if (hAuta > maxH) out.push({ kod: 'height_position', params: { ...a, wysokosc_mm: hAuta, limit_mm: maxH, pozycja: p } });

  const maxL = wartosc(pozycja.max_dlugosc_mm);
  if (auto.dlugosc_mm > maxL) {
    if (!pozycja.wysieg) {
      out.push({ kod: 'length_position', params: { ...a, dlugosc_mm: auto.dlugosc_mm, limit_mm: maxL, pozycja: p } });
    } else {
      const limit = pozycja.wysieg === 'przod' ? ctx.wysiegPrzod : ctx.wysiegTyl;
      const w = wysieg(auto, pozycja);
      if (limit !== null && limit !== undefined && w > limit) {
        out.push({ kod: pozycja.wysieg === 'przod' ? 'overhang_front' : 'overhang_rear', params: { ...a, wysieg_mm: w, limit_mm: limit, pozycja: p } });
      }
    }
  }

  const maxM = wartosc(pozycja.max_masa_kg);
  if (auto.masa_kg > maxM) out.push({ kod: 'mass_position', params: { ...a, masa_kg: auto.masa_kg, limit_kg: maxM, pozycja: p } });

  const przejazd = wartosc(pozycja.szerokosc_przejazdu_mm) ?? wartosc(jednostka.szerokosc_przejazdu_mm);
  if (przejazd && auto.szerokosc_mm > przejazd) {
    out.push({ kod: 'width_passage', params: { ...a, szerokosc_mm: auto.szerokosc_mm, limit_mm: przejazd, pozycja: p } });
  }
  return out;
}

// Ostrzeżenia dla auta na pozycji (nie blokują planu).
export function ostrzezeniaAuta(auto, pozycja, ctx) {
  const out = [];
  const a = autoParams(auto);
  const hCalk = wysokoscCalkowita(auto, pozycja, ctx);
  if (hCalk > ctx.limitPrawny && hCalk <= ctx.limitFirmowy) {
    out.push({ kod: 'height_legal', params: { ...a, wysokosc_mm: hCalk, limit_mm: ctx.limitPrawny, podstawa: ctx.podstawaPrawna, pozycja: pozycja.kod } });
  }
  if (auto.szerokosc_mm > ctx.ostrzezenieSzerokosc) {
    out.push({ kod: 'wide_car', params: { ...a, szerokosc_mm: auto.szerokosc_mm, limit_mm: ctx.ostrzezenieSzerokosc } });
  }
  if (auto.masa_kg > ctx.ostrzezenieMasa) {
    out.push({ kod: 'heavy_car', params: { ...a, masa_kg: auto.masa_kg, limit_kg: ctx.ostrzezenieMasa, podstawa: ctx.ostrzezenieMasaPodstawa } });
  }
  if (auto.niejezdne) out.push({ kod: 'non_runner', params: a });
  if (auto.szacunkowe) out.push({ kod: 'estimated_data', params: a });
  return out;
}

// Wszystkie pozycje profilu z jednostką, w kolejności z danych.
export function pozycjeProfilu(profil) {
  return profil.jednostki.flatMap((j, ji) => j.pozycje.map((p) => ({ pozycja: p, jednostka: j, ji })));
}

// Masy jednostek i zestawu dla przydziału { kodPozycji: auto }.
export function masyLawety(profil, przydzial) {
  const jednostki = profil.jednostki.map((j) => ({
    typ: j.typ,
    masa_kg: j.pozycje.reduce((s, p) => s + (przydzial[p.kod]?.masa_kg ?? 0), 0),
    ladownosc_kg: wartosc(j.ladownosc_kg),
  }));
  const wlasna = profil.jednostki.reduce((s, j) => s + wartosc(j.masa_wlasna_kg), 0) + (wartosc(profil.masa_ciagnika_kg) ?? 0);
  return { jednostki, masa_zestawu_kg: wlasna + jednostki.reduce((s, j) => s + j.masa_kg, 0) };
}

// Długość zestawu z ładunkiem: maks. długość pojazdu z przepisów + największy wysięg z przodu i z tyłu.
export function dlugoscZLadunkiem(profil, przydzial, ctx) {
  let przod = 0;
  let tyl = 0;
  for (const { pozycja } of pozycjeProfilu(profil)) {
    const auto = przydzial[pozycja.kod];
    if (!auto || !pozycja.wysieg) continue;
    const w = wysieg(auto, pozycja);
    if (pozycja.wysieg === 'przod') przod = Math.max(przod, w);
    else tyl = Math.max(tyl, w);
  }
  return { dlugosc_mm: ctx.dlugoscPojazdu[profil.rodzaj_zestawu] + przod + tyl, wysieg: przod + tyl };
}

// Reguły stanu lawety (zależne od kilku aut naraz).
export function sprawdzStan(profil, przydzial, ctx) {
  const out = [];
  const { jednostki, masa_zestawu_kg } = masyLawety(profil, przydzial);
  for (const j of jednostki) {
    if (j.masa_kg > j.ladownosc_kg) {
      out.push({ kod: 'unit_payload', params: { jednostka: `@engine.unit.${j.typ}`, masa_kg: j.masa_kg, limit_kg: j.ladownosc_kg } });
    }
  }
  if (masa_zestawu_kg > ctx.dmc) out.push({ kod: 'gcw', params: { masa_kg: masa_zestawu_kg, limit_kg: ctx.dmc } });

  const pozycje = pozycjeProfilu(profil);
  for (const { pozycja } of pozycje) {
    if (!pozycja.para || pozycja.poziom === 'dol') continue;
    const gora = przydzial[pozycja.kod];
    const dol = przydzial[pozycja.para];
    if (!gora || !dol) continue;
    const suma = wysokoscAuta(gora, ctx) + wysokoscAuta(dol, ctx);
    const limit = wartosc(pozycja.max_suma_wysokosci_pary_mm);
    if (suma > limit) out.push({ kod: 'pair_height_sum', params: { pozycja: pozycja.kod, para: pozycja.para, wysokosc_mm: suma, limit_mm: limit } });
  }

  const dl = dlugoscZLadunkiem(profil, przydzial, ctx);
  if (dl.wysieg > 0 && dl.dlugosc_mm > ctx.dlugoscZLadunkiem) {
    out.push({ kod: 'length_with_load', params: { dlugosc_mm: dl.dlugosc_mm, limit_mm: ctx.dlugoscZLadunkiem } });
  }

  out.push(...sprawdzLifo(pozycje, przydzial));
  return out;
}

// Auto z późniejszego postoju nie może stać bliżej rampy (mniejsza kolejność rozładunku) niż auto z wcześniejszego.
export function sprawdzLifo(pozycje, przydzial) {
  const zajete = pozycje.filter(({ pozycja }) => przydzial[pozycja.kod]).map(({ pozycja }) => ({ pozycja, auto: przydzial[pozycja.kod] }));
  const out = [];
  for (const x of zajete) {
    for (const y of zajete) {
      if (x.auto.postoj > y.auto.postoj && x.pozycja.kolejnosc_rozladunku < y.pozycja.kolejnosc_rozladunku) {
        out.push({ kod: 'lifo', params: lifoParams(x, y) });
      }
    }
  }
  return out;
}

export const lifoParams = (blokujacy, blokowany) => ({
  ...autoParams(blokujacy.auto),
  postoj: blokujacy.auto.postoj,
  pozycja: blokujacy.pozycja.kod,
  nr_blokowany: blokowany.auto.nr,
  postoj_blokowany: blokowany.auto.postoj,
  pozycja_blokowana: blokowany.pozycja.kod,
});

// Pełna kontrola gotowego przydziału { kodPozycji: auto } – także dla ręcznej korekty (E5).
export function sprawdzPrzydzial(profil, przydzial, ctx) {
  const bledy = [];
  const ostrzezenia = [];
  for (const { pozycja, jednostka } of pozycjeProfilu(profil)) {
    const auto = przydzial[pozycja.kod];
    if (!auto) continue;
    bledy.push(...sprawdzAutoNaPozycji(auto, pozycja, jednostka, ctx));
    ostrzezenia.push(...ostrzezeniaAuta(auto, pozycja, ctx));
  }
  bledy.push(...sprawdzStan(profil, przydzial, ctx));
  return { bledy, ostrzezenia };
}
