// Wczytywanie plików z data/ (ścieżki względne – działa też pod /ladeplan/ na GitHub Pages).
const cache = new Map();

export async function loadData(name) {
  if (cache.has(name)) return structuredClone(cache.get(name));
  const url = new URL(`../data/${name}`, import.meta.url);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`data: nie udało się wczytać ${url} (${res.status})`);
  const json = await res.json();
  cache.set(name, json);
  return structuredClone(json);
}
