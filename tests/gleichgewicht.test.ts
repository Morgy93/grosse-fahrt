import { describe, expect, it } from 'vitest';
import { reachable } from '../src/sim/ai.ts';
import { PORTS } from '../src/sim/data/ports.ts';
import { basePrice, SHIP_CLASS, type ShipClassId } from '../src/sim/data/ships.ts';
import { netWorth } from '../src/sim/finance.ts';
import { assignCaptain, makeCaptain, makeShip } from '../src/sim/fleet.ts';
import { bestCargo } from '../src/sim/trade.ts';
import { curve } from '../src/sim/util.ts';
import { STYLES } from '../tools/bot.ts';
import { base, play, start } from './helpers.ts';

// Handel und Fracht sollen sich die Waage halten. In der ersten veröffentlichten Fassung warf der Handel das
// Sechsfache ab, und kein Test hat es gemerkt, weil keiner der Testspieler gehandelt hat.

describe('Handel gegen Fracht', () => {
  // Zwei gleich geschickte Reedereien, eine davon handelt.
  const grown = (style: string, year: number, mode: 'kampagne' | 'frei'): number => {
    const w = [3, 21, 39, 57, 75].map((seed) => {
      const o = { ...base, seed, mode, home: mode === 'frei' ? 'hamburg' : 'luebeck', startYear: year } as const;
      const from = netWorth(start(o), 0);
      return netWorth(play(o, STYLES[style], year + 2), 0) / from;
    });
    return w.reduce((a, b) => a + b, 0) / w.length;
  };
  it.concurrent.each([[1955, 'kampagne'], [1965, 'frei'], [1995, 'frei'], [2012, 'frei']] as const)('wächst ab %i im Modus %s ähnlich schnell', (year, mode) => {
    const plain = grown('geschickt', year, mode);
    const trade = grown('haendler', year, mode);
    // Der feste Zuschlag fängt schlechte Jahre auf, in denen beide kaum etwas verdienen.
    expect(trade).toBeGreaterThan(plain * 0.5 - 0.1);
    expect(trade).toBeLessThan(plain * 1.8 + 0.3);
  });
});

describe('Ertrag einer Handelsreise', () => {
  // Dasselbe ohne Glück und Pech: Was wirft ein Schiff im Jahr ab, gemessen an seinem Neupreis?
  const yearly = (year: number, cls: ShipClassId, tdw: number, zone: 1 | 2 | 3): number => {
    const g = start({ mode: 'frei', startYear: year, home: 'hamburg', capital: 2 });
    const c = makeCaptain(g, zone);
    c.owner = 0;
    g.captains.push(c);
    const ship = makeShip(g, 0, 'Probe', { cls, tdw, speed: curve(SHIP_CLASS[cls].speed[1], year), engine: 'diesel', extras: [], quality: 1 }, year - 4, 90, 0, 1e6);
    assignCaptain(g, c, ship);
    const price = basePrice(ship.spec, year);
    const ok = reachable(g, ship);
    const per = PORTS.map((_, p) => p).filter((p) => ok[p] && p % (zone === 3 ? 3 : 1) === 0).map((p) => ((bestCargo(g, { ...ship, port: p }, p, ok, price)?.perDay ?? 0) * 365) / price);
    return per.sort((a, b) => a - b)[per.length >> 1];
  };
  it.each([
    [1956, 'kuemo', 800, 1, 1.4],
    [1965, 'stueckgut', 8000, 3, 0.8],
    [1980, 'massengut', 30000, 3, 0.6],
    [1995, 'stueckgut', 14000, 3, 0.9],
    [1995, 'massengut', 50000, 3, 0.6],
    [2015, 'container', 40000, 3, 1.2],
  ] as const)('ist %i mit einem Schiff der Klasse %s über %i t anständig, aber nicht märchenhaft', (year, cls, tdw, zone, top) => {
    const y = yearly(year, cls, tdw, zone);
    expect(y).toBeGreaterThan(0.08);
    expect(y).toBeLessThan(top);
  });
});
