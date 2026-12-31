import { describe, expect, it } from 'vitest';
import { STYLES } from '../tools/bot.ts';
import { aims, tradeCapital } from '../src/sim/data/aims.ts';
import { GOOD_INDEX } from '../src/sim/data/goods.ts';
import { difficultyOf, LEVEL_IDS, RULES } from '../src/sim/data/levels.ts';
import { PORT_INDEX } from '../src/sim/data/ports.ts';
import { repairCost } from '../src/sim/fleet.ts';
import { freeCapital, hasEnd, runDays } from '../src/sim/game.ts';
import { progressOf } from '../src/sim/goals.ts';
import { offerTarget, stockOf, usualMarkup, usualPrice } from '../src/sim/market.ts';
import { deserialize, serialize } from '../src/sim/save.ts';
import type { Difficulty, GameState, Ship } from '../src/sim/types.ts';
import { callFee, dailyCost, toll } from '../src/sim/voyage.ts';
import { base, days, invariants, play, start } from './helpers.ts';

const mine = (g: GameState): Ship => g.ships.find((s) => s.owner === 0)!;

describe('Ziel und Dauer', () => {
  it.each([1955, 1965, 1974, 1995, 2008, 2025])('bieten %i nur Ziele an, die noch offen sind', (startYear) => {
    const free = ([0, 1, 2] as const).map((capital) => ({ g: start({ mode: 'frei', startYear, capital }), cash: freeCapital(startYear, capital) }));
    for (const { g, cash } of [{ g: start({ mode: 'handel', startYear }), cash: tradeCapital(startYear) }, ...free]) {
      const list = aims(startYear, cash).flatMap((x) => x.list);
      expect(list.length).toBeGreaterThan(8);
      expect(new Set(list.map((x) => x.id)).size).toBe(list.length);
      expect(new Set(list.map((x) => x.goal.text)).size).toBe(list.length);
      for (const { goal } of list) expect(progressOf(g, goal), goal.text).toMatchObject({ done: false });
    }
  });

  it('beenden die Partie nach der gewählten Zeit', () => {
    const g = start({ mode: 'frei', years: 1, goals: [{ kind: 'worth', value: 1e12, text: 'Unmöglich' }] });
    days(g, 363);
    expect(g.over).toBe(0);
    days(g, 4);
    expect(g.over).toBe(2);
  });

  it('lassen die Partie ohne Ende weit über 2035 hinaus laufen', () => {
    const g = play({ ...base, seed: 9, mode: 'frei', startYear: 2030, years: 0, home: 'hamburg' }, STYLES.tramp, 2038);
    invariants(g);
    expect(g.over).toBe(0);
    expect(hasEnd(g)).toBe(false);
    expect(deserialize(serialize(g)).endDay).toBe(g.endDay);
  });
});

describe('Freie Spielregeln', () => {
  const rules = (d: Partial<Difficulty>): GameState => start({ level: 'eigen', difficulty: d });

  it('bleiben im spielbaren Bereich', () => {
    const wild = Object.fromEntries(RULES.map((r) => [r.id, 99])) as unknown as Difficulty;
    for (const r of RULES) {
      expect(difficultyOf('eigen', wild)[r.id]).toBe(r.max);
      expect(difficultyOf('eigen', { [r.id]: -5 })[r.id]).toBe(r.min);
      expect(difficultyOf('eigen', { [r.id]: Number.NaN })[r.id]).toBe(1);
      expect(r.min <= 1 && r.max >= 1, r.name).toBe(true);
    }
    expect(difficultyOf('eigen')).toEqual(difficultyOf('normal'));
    for (const id of LEVEL_IDS) expect(Object.keys(difficultyOf(id)).sort()).toEqual(RULES.map((r) => r.id).sort());
  });

  it('wirken auf Preise, Vorrat und Angebote', () => {
    const one = rules({});
    const two = rules({ margin: 2, demand: 2, supply: 2 });
    const [from, to, good] = [PORT_INDEX.santos, PORT_INDEX.hamburg, GOOD_INDEX.kaffee];
    const extra = usualMarkup(one, to, good).extra;
    expect(usualPrice(two, from, good)).toBeCloseTo(usualPrice(one, from, good));
    expect(usualPrice(two, to, good)).toBeCloseTo(usualPrice(one, to, good) + extra);
    expect(usualMarkup(two, to, good).extra).toBeCloseTo(extra * 2);
    expect(usualMarkup(two, to, good).room).toBeCloseTo(usualMarkup(one, to, good).room * 2);
    expect(stockOf(two, from, good) / stockOf(one, from, good)).toBeCloseTo(2, 1);
    expect(offerTarget(two, from, 1955, false)).toBeCloseTo(offerTarget(one, from, 1955, false) * 2);
  });

  it('gelten bei Unterhalt und Gebühren nur für die eigene Reederei', () => {
    const one = rules({});
    const two = rules({ upkeep: 2, fees: 2 });
    const costs = (g: GameState, s: Ship): number[] => [dailyCost(g, s), repairCost(g, s, s.cond + 5), callFee(g, s, PORT_INDEX.london), toll(g, s, 1)];
    costs(two, mine(two)).forEach((c, i) => expect(c).toBeCloseTo(costs(one, mine(one))[i] * 2));
    const rival = (g: GameState): Ship => g.ships.find((s) => s.owner > 0)!;
    expect(rival(one).spec).toEqual(rival(two).spec);
    costs(two, rival(two)).forEach((c, i) => expect(c).toBeCloseTo(costs(one, rival(one))[i]));
  });

  it.each(['min', 'max'] as const)('halten auch am Anschlag (%s) jede Partie heil', (end) => {
    const difficulty = Object.fromEntries(RULES.map((r) => [r.id, r[end]])) as unknown as Difficulty;
    for (const mode of ['handel', 'frei']) invariants(play({ ...base, seed: 6, mode, level: 'eigen', difficulty, startYear: 1990, home: 'hamburg' }, STYLES.haendler, 1992.5));
  });

  it('überstehen das Sichern', () => {
    const g = rules({ margin: 1.35, risk: 0 });
    const back = deserialize(serialize(g));
    expect(back.difficulty).toEqual(g.difficulty);
    expect(back.level).toBe('eigen');
    runDays(back, 20);
    invariants(back);
  });
});
