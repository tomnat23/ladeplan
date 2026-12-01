// Układ schematu lawety z boku (E5): kolumny góra/dół, kolejność od przodu do tyłu, sloty bez nakładania.
import { describe, it, expect } from 'vitest';
import { readJson } from './helpers.js';
import { ukladSchematu, klasaPostoju } from '../js/result/layout.js';

const profile = readJson('data/trailers.json').profile;
const P = Object.fromEntries(profile.map((p) => [p.id, p]));

const kolumny = (u) => u.kolumny.map((k) => k.map((s) => s.kod));

describe('ukladSchematu', () => {
  it('Eurolohr 200: ciężarówka T1 | T2/T3 | T4, przyczepa R1/R4 | R2/R5 | R3/R6 (przód → tył)', () => {
    const [c, p] = ukladSchematu(P['lohr-eurolohr-200']).jednostki;
    expect(c.typ).toBe('ciezarowka');
    expect(kolumny(c)).toEqual([['T1'], ['T2', 'T3'], ['T4']]);
    expect(c.kabina).not.toBeNull();
    expect(p.typ).toBe('przyczepa');
    expect(kolumny(p)).toEqual([['R1', 'R4'], ['R2', 'R5'], ['R3', 'R6']]);
    expect(p.kabina).toBeNull();
  });

  it('pozycja górna nad dolną: ten sam x, mniejszy y', () => {
    const [, p] = ukladSchematu(P['lohr-eurolohr-200']).jednostki;
    const s = Object.fromEntries(p.sloty.map((x) => [x.kod, x]));
    expect(s.R1.x).toBe(s.R4.x);
    expect(s.R1.y).toBeLessThan(s.R4.y);
    expect(s.R1.x).toBeLessThan(s.R2.x);
  });

  it.each(profile.map((p) => [p.id, p]))('%s: slot dla każdej pozycji, w obrębie viewBox, bez nakładania', (id, profil) => {
    for (const [ji, u] of ukladSchematu(profil).jednostki.entries()) {
      expect(u.sloty.map((s) => s.kod).sort()).toEqual(profil.jednostki[ji].pozycje.map((p) => p.kod).sort());
      for (const s of u.sloty) {
        expect(s.x).toBeGreaterThanOrEqual(0);
        expect(s.y).toBeGreaterThanOrEqual(0);
        expect(s.x + s.w).toBeLessThanOrEqual(u.szerokosc);
        expect(s.y + s.h).toBeLessThanOrEqual(u.wysokosc);
      }
      for (const a of u.sloty) {
        for (const b of u.sloty) {
          if (a === b) continue;
          const nakladaja = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
          expect(nakladaja, `${a.kod}/${b.kod}`).toBe(false);
        }
      }
    }
  });
});

describe('klasaPostoju', () => {
  it('kolory postojów 1–8, potem od początku', () => {
    expect(klasaPostoju(1)).toBe('stop-1');
    expect(klasaPostoju(8)).toBe('stop-8');
    expect(klasaPostoju(9)).toBe('stop-1');
  });
});
