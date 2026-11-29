import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

export const readText = (rel) => readFileSync(join(ROOT, rel), 'utf8');
export const readJson = (rel) => JSON.parse(readText(rel));

export function listFiles(relDir, ext) {
  const out = [];
  const walk = (abs, rel) => {
    for (const name of readdirSync(abs)) {
      const a = join(abs, name);
      const r = `${rel}/${name}`;
      if (statSync(a).isDirectory()) walk(a, r);
      else if (name.endsWith(ext)) out.push(r);
    }
  };
  walk(join(ROOT, relDir), relDir);
  return out;
}

// Czytelny komunikat w razie błędów walidatora.
export const fmt = (errors) => errors.map((e) => `${e.path}: ${e.code} ${JSON.stringify(e.params)}`).join('\n');
