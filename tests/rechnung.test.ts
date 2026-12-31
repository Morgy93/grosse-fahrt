import { describe, expect, it } from 'vitest';
import { STYLES } from '../tools/bot.ts';
import { bestPlan, reachable } from '../src/sim/ai.ts';
import { PORT_INDEX, PORTS } from '../src/sim/data/ports.ts';
import { netWorth } from '../src/sim/finance.ts';
import { hasEnd, tradeShip } from '../src/sim/game.ts';
import { FEATURES } from '../src/sim/goals.ts';
import { yearNow } from '../src/sim/market.ts';
import { bestCargo, buyGoods, sellGoods } from '../src/sim/trade.ts';
import type { GameState, Ship } from '../src/sim/types.ts';
import { captainOf } from '../src/sim/voyage.ts';
import { base, days, invariants, play, start } from './helpers.ts';

const mine = (g: GameState): Ship => g.ships.find((s) => s.owner === 0)!;

describe('Auf eigene Rechnung', () => {
  it('beginnt 1995 mit fünf Millionen und einem großen Frachter im Heimathafen', () => {
    const g = start({ mode: 'handel', home: 'rotterdam', years: 0 });
    const ship = mine(g);
    invariants(g);
    expect(Math.floor(yearNow(g))).toBe(1995);
    expect(g.companies[0]).toMatchObject({ cash: 5_000_000, loan: 0, home: PORT_INDEX.rotterdam });
    expect(ship.port).toBe(PORT_INDEX.rotterdam);
    expect(ship.spec.tdw).toBeGreaterThanOrEqual(12_000);
    expect(captainOf(g, ship)?.zone).toBe(3);
    expect(g.unlocked).toHaveLength(FEATURES.length);
    expect(hasEnd(g)).toBe(false);
    expect([g.tutorial, g.lesson]).toEqual([-1, 0]);
  });

  it('feiert nicht, was der Start schon mitbringt', () => {
    const g = start({ mode: 'handel' });
    const from = { ...g.milestones };
    expect(Object.keys(from)).toEqual(expect.arrayContaining(['mittlere', 'grosse', 'million']));
    days(g, 3);
    expect(Object.keys(g.milestones)).toHaveLength(Object.keys(from).length);
    expect(g.companies[0].rep).toBeCloseTo(45, 0);
    expect(start().milestones).toEqual({});
  });

  it.each([1955, 1975, 1995, 2025])('kommt %i aus jedem Heimathafen heraus und findet fast überall lohnende Ware', (year) => {
    const g = start({ mode: 'handel', startYear: year });
    let good = 0;
    PORTS.forEach((p, i) => {
      const ship = { ...mine(g), spec: tradeShip(year, i).spec, port: i };
      expect(reachable(g, ship).filter(Boolean).length, p.name).toBeGreaterThan(55);
      if ((bestCargo(g, ship, i)?.perDay ?? 0) > 0) good++;
      else expect(bestPlan(g, ship), p.name).not.toBeNull();
    });
    expect(good).toBeGreaterThan(60);
  });

  it('zählt verkaufte Ware und gewinnt, sobald das Ziel erreicht ist', () => {
    const g = start({ mode: 'handel', years: 5, goals: [{ kind: 'sold', value: 100_000, text: 'Umsatz' }] });
    const ship = mine(g);
    const c = bestCargo(g, ship)!;
    expect(buyGoods(g, ship, c.items[0].good, c.items[0].tons)).toBe('');
    expect(g.totals.sold).toBe(0);
    ship.port = c.to;
    const cash = g.companies[0].cash;
    expect(sellGoods(g, ship, c.items[0].good, c.items[0].tons).error).toBe('');
    expect(g.totals.sold).toBeCloseTo(g.companies[0].cash - cash);
    expect(g.totals.sold).toBeGreaterThan(100_000);
    days(g, 32);
    expect(g.over).toBe(1);
  });

  // Wer nur handelt, soll davon leben und wachsen können, aber nicht nach einem Jahr ausgesorgt haben.
  it.each([1965, 1995, 2010])('ernährt ab %i jemanden, der nur mit eigener Ware fährt', (startYear) => {
    const grown = [5, 23, 41].map((seed) => {
      const o = { ...base, seed, mode: 'handel', startYear, home: 'hamburg' };
      return netWorth(play(o, STYLES.kraemer, startYear + 2), 0) / netWorth(start(o), 0);
    });
    const mean = grown.reduce((a, b) => a + b, 0) / grown.length;
    expect(mean).toBeGreaterThan(0.75);
    expect(mean).toBeLessThan(4);
  });
});
