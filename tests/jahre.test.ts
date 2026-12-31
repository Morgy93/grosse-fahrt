import { describe, it } from 'vitest';
import { STYLES } from '../tools/bot.ts';
import { playAll } from '../tools/partien.ts';
import { invariants } from './helpers.ts';

describe('Zwölf Jahre am Stück', () => {
  it.concurrent.each(Object.keys(STYLES))('hält alle Regeln über zwölf Jahre ein: %s', async (style) => {
    const [r] = await playAll([{ style, seed: 21, until: 1967, mode: 'kampagne', home: 'luebeck', level: 'normal' }]);
    invariants(r.g);
  });
});
