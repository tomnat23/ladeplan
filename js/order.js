// Zlecenie: lista aut do przewiezienia, zapis w localStorage. Funkcje pomocnicze są czyste (testowane w Vitest).
const ORDER_KEY = 'ladeplan.order.v1';

// Wysokość z boxem dachowym (dodatek z data/rules.json). Silnik (E4) liczy na tej wartości.
export function wysokoscEfektywna(poz, rules) {
  return poz.wysokosc_mm + (poz.box ? rules.wspolne.dodatek_box_dachowy_mm : 0);
}

export function liczbaAut(pozycje) {
  return pozycje.reduce((s, p) => s + (p.ilosc ?? 1), 0);
}

// Grupy po numerze postoju (rosnąco).
export function grupujPoPostojach(pozycje) {
  const map = new Map();
  for (const p of pozycje) {
    if (!map.has(p.postoj)) map.set(p.postoj, []);
    map.get(p.postoj).push(p);
  }
  return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([postoj, lista]) => ({ postoj, lista }));
}

let seq = 0;
export const noweId = () => `poz-${Date.now().toString(36)}-${(seq++).toString(36)}`;

function read() {
  try {
    const data = JSON.parse(localStorage.getItem(ORDER_KEY) ?? 'null');
    return data && Array.isArray(data.pozycje) ? data : { wersja: 1, pozycje: [] };
  } catch {
    return { wersja: 1, pozycje: [] };
  }
}

function write(data) {
  localStorage.setItem(ORDER_KEY, JSON.stringify(data));
  document.dispatchEvent(new CustomEvent('orderchange'));
}

export function getPozycje() {
  return read().pozycje;
}

export function dodajPozycje(lista) {
  const data = read();
  data.pozycje.push(...lista.map((p) => ({ ...p, id: p.id ?? noweId() })));
  write(data);
}

export function zmienPozycje(id, poz) {
  const data = read();
  data.pozycje = data.pozycje.map((p) => (p.id === id ? { ...poz, id } : p));
  write(data);
}

export function usunPozycje(id) {
  const data = read();
  data.pozycje = data.pozycje.filter((p) => p.id !== id);
  write(data);
}

// Zastępuje całe zlecenie (np. „Wczytaj przykład”) – jedno zdarzenie orderchange.
export function zastapZlecenie(lista) {
  write({ wersja: 1, pozycje: lista.map((p) => ({ ...p, id: p.id ?? noweId() })) });
}

export function wyczyscZlecenie() {
  write({ wersja: 1, pozycje: [] });
}
