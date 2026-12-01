// Profile lawet: łączenie danych domyślnych (data/trailers.json) ze zmianami użytkownika. Czysta logika.
import { validateTrailerProfile } from './schema.js';

export function deepEqual(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => deepEqual(a[k], b[k]));
}

// Zwraca listę profili: zmieniony (i poprawny) profil zastępuje domyślny.
// Zmiany niezgodne ze schematem (np. po aktualizacji danych) są pomijane i zgłaszane w `odrzucone`.
// Pola pozycji dodane w E4. Zmiany zapisane wcześniej ich nie mają – bierzemy je z profilu domyślnego (po kodzie pozycji).
const POLA_POZYCJI_E4 = ['wysokosc_pokladu_mm', 'wysieg'];

export function uzupelnijNowePola(ov, def) {
  const domyslne = new Map(def.jednostki.flatMap((j) => j.pozycje.map((p) => [p.kod, p])));
  const kopia = structuredClone(ov);
  for (const j of kopia.jednostki ?? []) {
    for (const p of j.pozycje ?? []) {
      const d = domyslne.get(p?.kod);
      if (!d) continue;
      for (const pole of POLA_POZYCJI_E4) {
        if (p[pole] === undefined && d[pole] !== undefined) p[pole] = structuredClone(d[pole]);
      }
    }
  }
  return kopia;
}

export function mergeTrailerProfiles(defaults, overrides, zakresy) {
  const odrzucone = [];
  const profile = defaults.profile.map((def) => {
    const zapisany = overrides?.[def.id];
    if (!zapisany) return { profil: def, zmieniony: false };
    const ov = uzupelnijNowePola(zapisany, def);
    const errors = validateTrailerProfile(ov, zakresy);
    if (errors.length || ov.id !== def.id) {
      odrzucone.push(def.id);
      return { profil: def, zmieniony: false };
    }
    return { profil: ov, zmieniony: !deepEqual(ov, def) };
  });
  return { profile, odrzucone };
}

// Odczyt i zapis wartości po ścieżce względnej, np. 'jednostki.1.pozycje.0.max_masa_kg.wartosc'.
export function getAt(obj, path) {
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

export function setAt(obj, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  const target = keys.reduce((o, k) => o[k], obj);
  target[last] = value;
}
