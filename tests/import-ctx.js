// Kontekst importu dla testów: prawdziwe dane z data/ (baza aut, słowniki, zakresy, przepisy).
import { readJson } from './helpers.js';
import { buildIndex } from '../js/import/matcher.js';

export function makeCtx() {
  const cars = readJson('data/cars.json').auta;
  const slowniki = readJson('data/import.json');
  return {
    cars,
    slowniki,
    zakresy: readJson('data/validation.json'),
    rules: readJson('data/rules.json'),
    index: buildIndex(cars, slowniki),
  };
}
