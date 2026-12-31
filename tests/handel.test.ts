import { describe, expect, it } from 'vitest';
import { GOODS } from '../src/sim/data/goods.ts';
import { PORTS } from '../src/sim/data/ports.ts';
import { draftContract } from '../src/sim/contracts.ts';
import { assignCaptain, buyUsed } from '../src/sim/fleet.ts';
import { netWorth } from '../src/sim/finance.ts';
import { buyQuote, expectCost, expectSale, EXPORTERS, IMPORTERS, sellQuote, today, TRADES, tradesNow, usualMarkup, usualPrice, yearNow } from '../src/sim/market.ts';
import { portDistance } from '../src/sim/routes.ts';
import { bestCargo, buyGoods, buyMax, cargoFor, dealFor, dealsFrom } from '../src/sim/trade.ts';
import type { GameState, Ship } from '../src/sim/types.ts';
import { curve } from '../src/sim/util.ts';
import { STYLES } from '../tools/bot.ts';
import { base, days, play, start } from './helpers.ts';

/** Freies Spiel mit einem ordentlichen Frachter und vollem Beutel. */
function trader(startYear = 1965, seed = 5): { g: GameState; ship: Ship } {
  const g = start({ mode: 'frei', startYear, home: 'hamburg', capital: 2, seed });
  g.tutorial = -1;
  const u = [...g.used].filter((x) => x.spec.cls === 'stueckgut').sort((a, b) => b.spec.tdw - a.spec.tdw)[0];
  const ship = buyUsed(g, 0, u) as Ship;
  if (ship.captain < 0) assignCaptain(g, g.captains.filter((c) => c.owner === 0 && c.ship < 0).sort((a, b) => b.zone - a.zone)[0], ship);
  return { g, ship };
}

describe('Preise', () => {
  it('hängen nicht von Zufall und Reihenfolge ab', () => {
    const a = start({ seed: 1, mode: 'frei', startYear: 1972 });
    const b = start({ seed: 99, mode: 'frei', startYear: 1972 });
    const all = PORTS.flatMap((_, p) => TRADES[p].map((t) => [p, t.good] as const));
    const one = all.map(([p, x]) => usualPrice(a, p, x));
    const two = [...all].reverse().map(([p, x]) => usualPrice(b, p, x)).reverse();
    expect(two).toEqual(one);
  });

  it('liegen beim Verbraucher über denen jedes Erzeugers, samt Gebühren', () => {
    for (const year of [1955, 1974, 1995, 2020, 2034]) {
      const g = start({ mode: 'frei', startYear: Math.min(2030, year) });
      GOODS.forEach((gd, good) => {
        const now = yearNow(g);
        const live = (l: (typeof IMPORTERS)[number]): number[] => l.filter((x) => curve(x.weight, now) > 0.02).map((x) => x.port);
        const buy = Math.max(...live(EXPORTERS[good]).map((p) => usualPrice(g, p, good)));
        for (const p of live(IMPORTERS[good])) if (buy > 0) expect(usualPrice(g, p, good) * 0.988, `${gd.id} in ${PORTS[p].id} ${year}`).toBeGreaterThan(buy * 1.012);
      });
    }
  });

  it('steigen mit der Entfernung zu den Erzeugern', () => {
    const g = start({ mode: 'frei', startYear: 1965 });
    const now = yearNow(g);
    let near = 0;
    let far = 0;
    let pairs = 0;
    GOODS.forEach((_, good) => {
      const way = IMPORTERS[good].filter((x) => curve(x.weight, now) > 0.15).map((x) => ({ extra: usualMarkup(g, x.port, good).extra, nm: Math.min(...EXPORTERS[good].filter((e) => curve(e.weight, now) > 0.15).map((e) => portDistance(e.port, x.port, 7))) }));
      for (const a of way) for (const b of way) if (a.nm < 1500 && b.nm > 4000) {
        pairs++;
        near += a.extra;
        far += b.extra;
        expect(b.extra, `${GOODS[good].id} ${Math.round(a.nm)} gegen ${Math.round(b.nm)} sm`).toBeGreaterThan(a.extra * 0.95);
      }
    });
    expect(pairs).toBeGreaterThan(50);
    expect(far / near).toBeGreaterThan(1.4);
  });

  it('laufen über den Jahreswechsel ohne Sprung', () => {
    const g = start({ mode: 'frei', startYear: 1974 });
    days(g, 363);
    const before = TRADES[0].map((t) => usualPrice(g, 0, t.good));
    days(g, 4);
    expect(new Date(Date.UTC(1955, 0, 1) + today(g) * 864e5).getUTCFullYear()).toBe(1975);
    TRADES[0].forEach((t, i) => expect(usualPrice(g, 0, t.good) / before[i], GOODS[t.good].id).toBeCloseTo(1, 1));
  });
});

describe('Handelsplaner', () => {
  it('rechnet mit denselben Kosten und Erlösen wie Kauf und Verkauf', () => {
    // Ab 1996 kennt jeder die Preise von heute, also müssen Plan und Kasse genau übereinstimmen.
    const { g, ship } = trader(1998);
    const c = bestCargo(g, ship)!;
    expect(c.items.length).toBeGreaterThan(0);
    for (const x of c.items) {
      expect(expectCost(g, ship.port, x.good)(x.tons)).toBeCloseTo(buyQuote(g, ship.port, x.good, x.tons), 4);
      expect(expectSale(g, c.to, x.good)(x.tons)).toBeCloseTo(sellQuote(g, c.to, x.good, x.tons), 4);
      const cash = g.companies[0].cash;
      expect(buyGoods(g, ship, x.good, x.tons)).toBe('');
      expect((cash - g.companies[0].cash) / x.cost).toBeCloseTo(1, 2);
    }
  });

  it('findet zu jeder Ware die beste Menge', () => {
    const { g, ship } = trader();
    const deals = dealsFrom(g, ship);
    expect(deals.length).toBeGreaterThan(5);
    for (const d of deals.slice(0, 6)) for (const f of [0.5, 0.8, 1.2]) {
      const max = buyMax(g, ship, d.good);
      if (d.tons * f <= max) expect(dealFor(g, ship, d.good, d.to, max, d.tons * f).perDay).toBeLessThanOrEqual(d.perDay + Math.abs(d.perDay) * 0.01 + 1);
    }
  });

  it('mischt eine Ladung, die in Laderaum und Kasse passt und nicht schlechter ist als eine Ware allein', () => {
    const { g, ship } = trader(1965, 8);
    for (const budget of [20_000, 150_000, 2_000_000]) {
      const to = dealsFrom(g, ship)[0].to;
      const c = cargoFor(g, ship, to, ship.port, budget);
      if (!c) continue;
      expect(c.cost).toBeLessThanOrEqual(budget * 1.001);
      expect(c.items.reduce((a, x) => a + x.tons * GOODS[x.good].stow, 0)).toBeLessThanOrEqual(ship.spec.tdw * 1.001);
    }
    const alone = dealsFrom(g, ship)[0];
    expect(cargoFor(g, ship, alone.to)!.perDay).toBeGreaterThan(alone.perDay * 0.93);
  });

  it('kennt Häfen, in denen noch niemand war, nur nach ihren üblichen Preisen', () => {
    const { g, ship } = trader(1965);
    const far = PORTS.findIndex((p) => p.id === 'yokohama');
    const t = tradesNow(far, 1965).find((x) => x.dir < 0)!;
    expect(expectSale(g, far, t.good)(1)).toBeCloseTo(usualPrice(g, far, t.good) * 0.988, 0);
    expect(ship.port).not.toBe(far);
  });
});

describe('Lieferverträge', () => {
  it('zahlen einen Aufschlag, der sich am Weg misst und nicht am Warenwert', () => {
    const { g } = trader(1968);
    let n = 0;
    for (let i = 0; i < 400 && n < 25; i++) {
      const c = draftContract(g);
      if (!c?.supply) continue;
      n++;
      const { extra } = usualMarkup(g, c.to, c.good);
      const usual = usualPrice(g, c.to, c.good);
      expect(c.rate, GOODS[c.good].id).toBeGreaterThan(usual - extra);
      expect(c.rate, GOODS[c.good].id).toBeLessThan(usual + extra * 1.3);
      expect(c.bonus).toBeLessThan(c.tons * extra * 0.4 + 100);
    }
    expect(n).toBeGreaterThan(8);
  });
});

describe('Eigenhandel gegen Fracht', () => {
  // Zwei gleich geschickte Reedereien, eine davon handelt. Der Handel soll sich lohnen, aber keine Gelddruckmaschine sein.
  const grown = (style: string, year: number, mode: 'kampagne' | 'frei'): number => {
    const w = [3, 21, 40].map((seed) => {
      const o = { ...base, seed, mode, home: mode === 'frei' ? 'hamburg' : 'luebeck', startYear: year } as const;
      const from = netWorth(start(o), 0);
      return netWorth(play(o, STYLES[style], year + 2), 0) / from;
    });
    return w.reduce((a, b) => a + b, 0) / w.length;
  };
  it('hält sich in den ersten zwei Jahren der Kampagne die Waage', () => {
    const plain = grown('geschickt', 1955, 'kampagne');
    const trade = grown('haendler', 1955, 'kampagne');
    expect(trade / plain).toBeGreaterThan(0.7);
    expect(trade / plain).toBeLessThan(2);
  });
  it.each([1965, 1995, 2012])('hält sich im freien Spiel ab %i die Waage', (year) => {
    const plain = grown('geschickt', year, 'frei');
    const trade = grown('haendler', year, 'frei');
    expect(trade).toBeGreaterThan(plain * 0.6);
    expect(trade).toBeLessThan(plain * 1.6 + 0.3);
  });
});
