// Układ schematu lawety z boku (E5): kolumny pozycji (góra nad dołem), od przodu (lewa) do tyłu (prawa).
// Czysta geometria w jednostkach viewBox – rysowanie: js/ui/schema-svg.js. Schemat poglądowy, nie w skali.
import { pozycjeProfilu } from '../engine/checks.js';

export const SLOT_W = 128;
export const SLOT_H = 58;
const ODSTEP = 6;
const MARGINES = 6;
const KOLA = 30; // miejsce pod pokładem na koła
const LICZBA_KOLOROW = 8;

export const klasaPostoju = (postoj) => `stop-${((postoj - 1) % LICZBA_KOLOROW + LICZBA_KOLOROW) % LICZBA_KOLOROW + 1}`;

// Kolumny jednej jednostki: pozycja górna/nad kabiną + jej para z dołu; dolna bez pary = osobna kolumna.
function kolumnyJednostki(jednostka) {
  const poz = jednostka.pozycje;
  const kolumny = [];
  const uzyte = new Set();
  for (const p of poz) {
    if (p.poziom === 'dol') continue;
    const para = p.para ? poz.find((x) => x.kod === p.para && x.poziom === 'dol') : null;
    kolumny.push(para ? [p, para] : [p]);
    uzyte.add(p.kod);
    if (para) uzyte.add(para.kod);
  }
  for (const p of poz) if (!uzyte.has(p.kod)) kolumny.push([p]);
  const glebokosc = (k) => Math.max(...k.map((p) => p.kolejnosc_rozladunku));
  return kolumny.sort((a, b) => glebokosc(b) - glebokosc(a));
}

export function ukladSchematu(profil) {
  const kody = new Set(pozycjeProfilu(profil).map(({ pozycja }) => pozycja.kod));
  const jednostki = profil.jednostki.map((j) => {
    const kolumny = kolumnyJednostki(j).map((k) => k.filter((p) => kody.has(p.kod)));
    const sloty = [];
    let kabina = null;
    kolumny.forEach((k, i) => {
      const x = MARGINES + i * (SLOT_W + ODSTEP);
      for (const p of k) {
        const dol = p.poziom === 'dol';
        sloty.push({ kod: p.kod, poziom: p.poziom, kolumna: i, x, y: dol ? MARGINES + SLOT_H + ODSTEP : MARGINES, w: SLOT_W, h: SLOT_H });
      }
      // Kabina pod pozycją nad kabiną (pierwsza kolumna ciężarówki).
      if (i === 0 && k.length === 1 && k[0].poziom === 'nad_kabina') {
        kabina = { x, y: MARGINES + SLOT_H + ODSTEP, w: SLOT_W, h: SLOT_H };
      }
    });
    const szerokosc = MARGINES * 2 + kolumny.length * SLOT_W + (kolumny.length - 1) * ODSTEP;
    const wysokosc = MARGINES * 2 + SLOT_H * 2 + ODSTEP + KOLA;
    return { typ: j.typ, kolumny: kolumny.map((k) => k.map((p) => ({ kod: p.kod, poziom: p.poziom }))), sloty, kabina, szerokosc, wysokosc, poklad_y: MARGINES * 2 + SLOT_H * 2 + ODSTEP };
  });
  return { jednostki };
}
