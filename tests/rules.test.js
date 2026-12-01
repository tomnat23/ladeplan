import { describe, it, expect } from 'vitest';
import { readJson, fmt } from './helpers.js';
import { validateRules } from '../js/engine/schema.js';

const data = readJson('data/rules.json');
const zakresy = readJson('data/validation.json');

describe('data/rules.json', () => {
  it('przechodzi walidację schematu', () => {
    const errors = validateRules(data, zakresy);
    expect(errors, fmt(errors)).toEqual([]);
  });

  it('ma profile DE, PL, NL, CZ, FR', () => {
    expect(Object.keys(data.kraje).sort()).toEqual(['CZ', 'DE', 'FR', 'NL', 'PL']);
  });

  it('limit prawny wysokości 4,00 m we wszystkich krajach, z podstawą prawną', () => {
    for (const [kod, k] of Object.entries(data.kraje)) {
      expect(k.limit_prawny_mm, kod).toBe(4000);
      expect(k.limit_prawny_podstawa, kod).toBeTruthy();
      expect(k.max_wysokosc_mm, kod).toBeUndefined();
    }
    expect(data.kraje.DE.limit_prawny_podstawa).toBe('§ 32 StVZO');
  });

  it('limit firmowy domyślnie 4 000 mm, bez osobnego marginesu', () => {
    expect(data.wspolne.limit_firmowy_mm).toBe(4000);
    expect(data.wspolne.margines_wysokosci_mm).toBeUndefined();
  });

  it('progi reguły wysokich aut: 1 600 mm i 2 000 kg', () => {
    expect(data.wspolne.prog_wysokiego_auta_mm).toBe(1600);
    expect(data.wspolne.prog_ciezkiego_auta_kg).toBe(2000);
  });

  it('CZ 4,20 m jest wyłączone i niezweryfikowane', () => {
    expect(data.kraje.CZ.wysokosc_alternatywna_mm).toBe(4200);
    expect(data.kraje.CZ.wysokosc_alternatywna_aktywna).toBe(false);
    expect(data.kraje.CZ.wysokosc_alternatywna_zweryfikowana).toBe(false);
  });

  it('długości i DMC zgodne z researchem', () => {
    for (const [kod, k] of Object.entries(data.kraje)) {
      expect(k.max_dlugosc_z_przyczepa_mm, kod).toBe(18750);
      expect(k.max_dlugosc_ciagnik_naczepa_mm, kod).toBe(16500);
      expect(k.max_dmc_zestawu_kg, kod).toBe(40000);
      expect(k.max_dlugosc_z_ladunkiem_mm, kod).toBe(kod === 'FR' ? 20350 : 20750);
    }
  });

  it('wysięgi wg kraju (DE 1,5 m / 3 m do 100 km, PL i NL 2 m, CZ 1,5 m, FR bez granicy z tyłu i 0 z przodu)', () => {
    const { DE, PL, NL, CZ, FR } = data.kraje;
    expect([DE.wysieg_przod_mm, DE.wysieg_tyl_mm, DE.wysieg_tyl_krotka_trasa_mm, DE.krotka_trasa_max_km]).toEqual([500, 1500, 3000, 100]);
    expect([PL.wysieg_przod_mm, PL.wysieg_tyl_mm]).toEqual([500, 2000]);
    expect([NL.wysieg_przod_mm, NL.wysieg_tyl_mm]).toEqual([500, 2000]);
    expect([CZ.wysieg_przod_mm, CZ.wysieg_tyl_mm]).toEqual([500, 1500]);
    expect(FR.wysieg_przod_mm).toBe(0);
    expect(FR.wysieg_tyl_mm).toBeNull();
    expect(FR.uwagi).toMatch(/20,35/);
  });

  it('zasady wspólne: ostrzeżenie szerokości 1 950 mm, masy 4 500 kg', () => {
    expect(data.wspolne.ostrzezenie_szerokosc_mm).toBe(1950);
    expect(data.wspolne.ostrzezenie_masa_auta_kg).toBe(4500);
  });
});
