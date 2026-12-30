import { describe, expect, it } from 'vitest';
import { STYLES } from '../tools/bot.ts';
import { SCENARIOS } from '../src/sim/data/scenarios.ts';
import { base, days, invariants, play, start } from './helpers.ts';

describe('Freies Spiel und Szenarien', () => {
  it.each([1962, 1978, 1994, 2012, 2028])('läuft im freien Spiel ab %i', (startYear) => {
    const o = { ...base, seed: 4, mode: 'frei', startYear, capital: 1, home: 'hamburg' } as const;
    invariants(play(o, STYLES.geschickt, startYear + 4));
    // Mit viel Kredit geht es in Flauten auch mal schief. Mit Augenmaß übersteht man überall die ersten Jahre.
    const g = play(o, STYLES.tramp, startYear + 4);
    invariants(g);
    expect(g.over).not.toBe(2);
  });

  it.each(SCENARIOS.map((s) => s.id))('startet das Szenario %s mit Schiffen, die fahren können', (mode) => {
    const g = start({ mode });
    invariants(g);
    expect(g.goals.length).toBeGreaterThan(0);
    for (const s of g.ships.filter((x) => x.owner === 0)) expect(s.captain, s.name).toBeGreaterThanOrEqual(0);
    days(g, 40);
    invariants(g);
  });
});
