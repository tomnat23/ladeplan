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
export function mergeTrailerProfiles(defaults, overrides, zakresy) {
  const odrzucone = [];
  const profile = defaults.profile.map((def) => {
    const ov = overrides?.[def.id];
    if (!ov) return { profil: def, zmieniony: false };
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
