// Ustawienia firmy (kraj, limit firmowy wysokości) i wybór lawet do zlecenia – zapis w localStorage.
// Funkcje przyjmują obiekt pamięci (localStorage albo atrapa w testach). Wartości domyślne i zakresy tylko z data/*.json.
export const SETTINGS_KEY = 'ladeplan.settings.v1';
export const PLAN_KEY = 'ladeplan.plan.v1';

function czytaj(storage, key) {
  try {
    return JSON.parse(storage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

export function domyslneUstawienia(rules) {
  return { kraj: Object.keys(rules.kraje)[0], limit_firmowy_mm: rules.wspolne.limit_firmowy_mm };
}

export function walidujUstawienia(u, rules, zakresy) {
  const bledy = [];
  if (!rules.kraje[u?.kraj]) bledy.push({ pole: 'kraj', kod: 'country_unknown', params: { kraj: String(u?.kraj ?? '') } });
  const v = u?.limit_firmowy_mm;
  const r = zakresy.przepisy.limit_wysokosci_mm;
  if (typeof v !== 'number' || !Number.isFinite(v)) bledy.push({ pole: 'limit_firmowy_mm', kod: 'not_a_number', params: { value: String(v ?? '') } });
  else if (!Number.isInteger(v)) bledy.push({ pole: 'limit_firmowy_mm', kod: 'not_integer', params: { value: String(v) } });
  else if (v < r.min || v > r.max) bledy.push({ pole: 'limit_firmowy_mm', kod: 'out_of_range', params: { value: v, min: r.min, max: r.max } });
  return { ustawienia: { kraj: u?.kraj, limit_firmowy_mm: v }, bledy };
}

export function wczytajUstawienia(storage, rules, zakresy) {
  const d = domyslneUstawienia(rules);
  const zapis = czytaj(storage, SETTINGS_KEY);
  if (!zapis || typeof zapis !== 'object') return d;
  const u = { ...d, ...zapis };
  return walidujUstawienia(u, rules, zakresy).bledy.length ? d : { kraj: u.kraj, limit_firmowy_mm: u.limit_firmowy_mm };
}

// Rzuca wyjątek, gdy localStorage jest niedostępny – UI pokazuje komunikat.
export function zapiszUstawienia(storage, u) {
  storage.setItem(SETTINGS_KEY, JSON.stringify({ wersja: 1, kraj: u.kraj, limit_firmowy_mm: u.limit_firmowy_mm }));
}

// Wybór lawet: [{ profilId, ilosc }]. Nieznane profile i ilości poza zakresem są pomijane.
export function wczytajWybor(storage, profile, zakresy) {
  const r = zakresy.zlecenie.lawety_sztuk;
  const zapis = czytaj(storage, PLAN_KEY);
  const lista = Array.isArray(zapis?.lawety) ? zapis.lawety : [];
  const ok = lista
    .filter((x) => profile.some((p) => p.id === x?.profilId) && Number.isInteger(x.ilosc) && x.ilosc >= r.min && x.ilosc <= r.max)
    .map(({ profilId, ilosc }) => ({ profilId, ilosc }));
  return ok.length ? ok : [{ profilId: profile[0].id, ilosc: 1 }];
}

export function zapiszWybor(storage, wybor) {
  storage.setItem(PLAN_KEY, JSON.stringify({ wersja: 1, lawety: wybor }));
}

// Wybór → lista profili dla silnika (ten sam profil tyle razy, ile sztuk).
export function rozwinLawety(wybor, profile) {
  return wybor.flatMap(({ profilId, ilosc }) => {
    const p = profile.find((x) => x.id === profilId);
    return p ? Array.from({ length: ilosc }, () => p) : [];
  });
}
