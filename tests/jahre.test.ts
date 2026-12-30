import { describe, it } from 'vitest';
import { STYLES } from '../tools/bot.ts';
import { base, invariants, play } from './helpers.ts';

// Eigene Datei, damit die langen Läufe neben den übrigen Tests laufen.
describe('Zwölf Jahre am Stück', () => {
  it.each(Object.keys(STYLES))('hält alle Regeln über zwölf Jahre ein: %s', (style) => {
    const g = play({ ...base, seed: 21, home: 'luebeck' }, STYLES[style], 1967);
    invariants(g);
  });
});
