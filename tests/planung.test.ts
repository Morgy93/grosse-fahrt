import { describe, expect, it } from 'vitest';
import { GOODS } from '../src/sim/data/goods.ts';
import { PORTS } from '../src/sim/data/ports.ts';
import { freeSpace, spaceFor, stockOf, tradesNow, yearNow } from '../src/sim/market.ts';
import { buyGoods, buyMax, ownLots, sellGoods, shop } from '../src/sim/trade.ts';
import type { GameState, Ship } from '../src/sim/types.ts';
import { loadOffer, sail } from '../src/sim/voyage.ts';
import { choices, outlets, resolve, suggest, ventures, type Draft } from '../src/ui/plan.ts';
import { days, start } from './helpers.ts';

const mine = (g: GameState): Ship => g.ships.find((s) => s.owner === 0)!;
const order = (ship: Ship, d: Partial<Draft>): Draft => ({ ship: ship.id, picks: [], buy: [], extra: -1, first: -1, speed: 1, ...d });
const trader = (home: string, startYear: number, seed = 5): { g: GameState; ship: Ship } => {
  const g = start({ mode: 'handel', home, startYear, seed });
  return { g, ship: mine(g) };
};
/** Wartet, bis das Schiff im Hafen liegt und wieder Order annimmt. */
function arrive(g: GameState, ship: Ship): number {
  const from = g.t;
  while (g.t < from + 8 * 150 && ship.state !== 'idle') days(g, 1);
  return (g.t - from) / 8;
}

describe('Reise mit eigener Ware', () => {
  it('lädt nie mehr Tonnen, als das Schiff trägt', () => {
    for (const [home, year] of [['hamburg', 1955], ['santos', 1975], ['newyork', 1995], ['sydney', 2015]] as const) {
      const { g, ship } = trader(home, year);
      GOODS.forEach((x, good) => {
        expect(spaceFor(ship.spec, good, 1), x.name).toBeGreaterThanOrEqual(1);
        expect(buyMax(g, ship, good, freeSpace(ship), 1e12), `${x.name} ab ${home} ${year}`).toBeLessThanOrEqual(ship.spec.tdw);
      });
    }
  });

  it('verspricht nicht mehr, als am Ende in der Kasse liegt', () => {
    const cases = ['hamburg', 'santos', 'singapur', 'newyork'].flatMap((home) => [1960, 1998].flatMap((year) => [5, 23].map((seed) => [home, year, seed] as const)));
    let income = 0;
    let expected = 0;
    let took = 0;
    let planned = 0;
    for (const [home, year, seed] of cases) {
      const { g, ship } = trader(home, year, seed);
      const { to, r } = ventures(g, ship, 1)[0];
      for (const x of r.buys) expect(buyGoods(g, ship, x.good, x.tons)).toBe('');
      expect(sail(g, ship, to)).toBe('');
      took += arrive(g, ship);
      planned += r.est!.days;
      expect(ship.port, `${home} ${year}`).toBe(to);
      const cash = g.companies[0].cash;
      for (const l of ownLots(ship)) sellGoods(g, ship, l.good, l.tons);
      income += g.companies[0].cash - cash;
      expected += r.goods.reduce((a, x) => a + x.income, 0);
    }
    expect(income / expected).toBeGreaterThan(0.95);
    expect(income / expected).toBeLessThan(1.1);
    // Laden und Fahrt stecken im Weg, das Löschen beim Verkauf kommt danach.
    expect(took / planned).toBeGreaterThan(0.6);
    expect(took / planned).toBeLessThan(1.15);
  });

  it('kauft nicht mehr, als in Laderaum und Kasse passt', () => {
    const { g, ship } = trader('hamburg', 1995);
    const goods = tradesNow(ship.port, yearNow(g)).filter((t) => t.dir > 0).map((t) => t.good);
    for (const cash of [40_000, 900_000, 5_000_000]) {
      g.companies[0].cash = cash;
      const list = shop(g, ship, goods.map((good) => ({ good, tons: 1e6 })));
      expect(list.length).toBeGreaterThan(0);
      expect(list.reduce((a, x) => a + x.cost, 0)).toBeLessThanOrEqual(cash);
      expect(list.reduce((a, x) => a + spaceFor(ship.spec, x.good, x.tons), 0)).toBeLessThanOrEqual(freeSpace(ship));
      for (const x of list) expect(x.tons).toBeLessThanOrEqual(stockOf(g, ship.port, x.good));
    }
  });

  it('schlägt zu jeder Ware eine Menge vor, die kaum zu verbessern ist', () => {
    let seen = 0;
    for (const home of ['rotterdam', 'santos', 'yokohama', 'neworleans']) {
      const { g, ship } = trader(home, 1975);
      for (const t of tradesNow(ship.port, 1975)) {
        const v = t.dir > 0 ? ventures(g, ship, 1, [t.good])[0] : undefined;
        if (!v || v.r.perDay <= 0) continue;
        seen++;
        for (const f of [0.6, 0.85, 1.15]) {
          const tons = v.buy[0].tons * f;
          if (tons <= buyMax(g, ship, t.good)) expect(resolve(g, ship, order(ship, { buy: [{ good: t.good, tons }], extra: v.to })).perDay, `${GOODS[t.good].id} ab ${home} mal ${f}`).toBeLessThan(v.r.perDay * 1.04 + 20);
        }
      }
    }
    expect(seen).toBeGreaterThan(12);
  });

  it('nimmt Fracht und eigene Ware zusammen mit und teilt den Laderaum', () => {
    const { g, ship } = trader('hamburg', 1995);
    const c = choices(g, ship).find((x) => x.all.some((o) => o.split))!;
    const o = c.all.find((x) => x.split)!;
    const good = tradesNow(ship.port, 1995).find((t) => t.dir > 0 && GOODS[t.good].cls === 'S')!.good;
    const r = resolve(g, ship, order(ship, { picks: [o.id], buy: [{ good, tons: 2000 }], extra: c.to }));
    expect(r.buys[0].tons).toBeGreaterThan(0);
    expect(r.parts[0].tons).toBeGreaterThan(0);
    expect(r.used).toBeLessThanOrEqual(ship.spec.tdw + 1);
    expect(r.stops).toEqual([c.to]);
    // Die Fracht ist in der Reise enthalten, die eigene Ware kommt obendrauf.
    expect(r.profit).toBeCloseTo(r.est!.profit + r.goods.reduce((a, x) => a + (x.to < 0 ? 0 : x.income - x.cost), 0), 3);
    for (const x of r.buys) expect(buyGoods(g, ship, x.good, x.tons)).toBe('');
    for (const p of r.parts) loadOffer(g, ship, p.offer);
    expect(sail(g, ship, c.to)).toBe('');
    expect(freeSpace(ship)).toBeCloseTo(ship.spec.tdw - r.used, -1);
  });

  it('rät zur Weiterfahrt nur, wenn die Ware dort mehr einbringt als hier', () => {
    const { g, ship } = trader('santos', 1998);
    const v = ventures(g, ship, 1)[0];
    for (const x of v.r.buys) buyGoods(g, ship, x.good, x.tons);
    sail(g, ship, v.to);
    arrive(g, ship);
    const cash = g.companies[0].cash;
    const list = outlets(g, ship, 1);
    const cost = ownLots(ship).reduce((a, l) => a + l.cost, 0);
    for (const l of ownLots(ship)) sellGoods(g, ship, l.good, l.tons);
    const here = g.companies[0].cash - cash - cost;
    for (const x of list) expect(x.r.profit, PORTS[x.to].id).toBeGreaterThan(here - 1);
  });
});

describe('Rat des Kapitäns', () => {
  it('liegt nie weit unter dem besten Eintrag der Liste', () => {
    let seen = 0;
    for (const year of [1955, 1975, 1995]) for (let p = 0; p < PORTS.length; p += 3) {
      const { g, ship } = trader(PORTS[p].id, year, p + 1);
      const top = choices(g, ship)[0];
      const hint = suggest(g, ship);
      if (!top || top.est.perDay <= 0 || !hint || hint.at !== ship.port) continue;
      seen++;
      expect(hint.perDay, `${PORTS[p].id} ${year}`).toBeGreaterThanOrEqual(top.est.perDay * 0.7);
      expect(hint.perDay, 'gleicher Betrag wie in der Liste').toBeCloseTo(choices(g, ship).find((x) => x.to === hint.to)!.est.perDay);
      expect(hint.onward).toBe(hint.perDay < top.est.perDay * 0.95);
    }
    expect(seen).toBeGreaterThan(30);
  });
});
