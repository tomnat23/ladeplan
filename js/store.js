// Pamięć przeglądarki (localStorage) dla zmian użytkownika.
// Profile lawet: pełna kopia zmienionego profilu, klucz = id profilu.
const TRAILERS_KEY = 'ladeplan.trailers.v1';

function read() {
  try {
    const raw = localStorage.getItem(TRAILERS_KEY);
    const data = raw ? JSON.parse(raw) : null;
    return data && typeof data === 'object' && data.profile ? data : { wersja: 1, profile: {} };
  } catch {
    return { wersja: 1, profile: {} };
  }
}

function write(data) {
  localStorage.setItem(TRAILERS_KEY, JSON.stringify(data));
}

export function getTrailerOverrides() {
  return read().profile;
}

// Rzuca wyjątek, gdy localStorage jest niedostępny lub pełny – UI pokazuje wtedy komunikat.
export function saveTrailerOverride(profile) {
  const data = read();
  data.profile[profile.id] = profile;
  write(data);
}

export function removeTrailerOverride(id) {
  const data = read();
  delete data.profile[id];
  write(data);
}
