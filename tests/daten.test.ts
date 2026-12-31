import { describe, expect, it } from 'vitest';
import { GOOD_INDEX, GOODS } from '../src/sim/data/goods.ts';
import { HISTORY } from '../src/sim/data/history.ts';
import { PORT_INDEX, PORTS } from '../src/sim/data/ports.ts';
import { SCENARIOS } from '../src/sim/data/scenarios.ts';
import { ENGINE, SHIP_CLASS } from '../src/sim/data/ships.ts';
import { EVENTS } from '../src/sim/events.ts';
import { CHAPTERS, FEATURES, MILESTONES } from '../src/sim/goals.ts';
import { TRADES, tradesNow } from '../src/sim/market.ts';
import { KIEL, PANAMA, POLAR, PORT_COUNT, portDistance, routeNodes, SUEZ, track } from '../src/sim/routes.ts';
import { seaMiles } from '../src/sim/util.ts';

const unique = (list: readonly string[]): string[] => list.filter((x, i) => list.indexOf(x) !== i);

describe('Stammdaten', () => {
  it('hat eindeutige Kennungen', () => {
    for (const [what, list] of Object.entries({ PORTS, GOODS, EVENTS, HISTORY, SCENARIOS, FEATURES, MILESTONES })) {
      expect(unique(list.map((x: { id: string }) => x.id)), what).toEqual([]);
    }
  });

  it('führt 72 Häfen in drei Fahrtgebieten', () => {
    expect(PORTS.length).toBe(72);
    expect(PORTS.filter((p) => p.zone === 1).length).toBe(16);
    expect(PORTS.filter((p) => p.zone === 2).length).toBe(16);
  });

  it('nennt in jedem Hafen jede Ware nur einmal', () => {
    TRADES.forEach((t, i) => expect(unique(t.map((x) => GOODS[x.good].id)), PORTS[i].id).toEqual([]));
  });

  it('kennt für jede Ware Verkäufer und Käufer', () => {
    for (let year = 1955; year <= 2036; year += 3) {
      const now = PORTS.map((_, p) => tradesNow(p, year));
      for (const [i, good] of GOODS.entries()) {
        const has = (dir: number): boolean => now.some((t) => t.some((x) => x.good === i && x.dir === dir));
        expect(has(1), `${good.id} ${year}`).toBe(has(-1));
      }
    }
  });

  it('handelt 1955 mit 31 und 1995 mit 32 Waren', () => {
    const traded = (year: number): number => new Set(PORTS.flatMap((_, p) => tradesNow(p, year).map((t) => t.good))).size;
    expect(traded(1955)).toBe(31);
    expect(traded(1995)).toBe(32);
  });

  it('verweist in Szenarien nur auf vorhandene Häfen und Klassen', () => {
    for (const s of SCENARIOS) {
      expect(PORT_INDEX[s.home as keyof typeof PORT_INDEX], s.id).toBeDefined();
      for (const x of s.ships) {
        expect(PORT_INDEX[x.at as keyof typeof PORT_INDEX], `${s.id} ${x.name}`).toBeDefined();
        expect(SHIP_CLASS[x.cls], `${s.id} ${x.name}`).toBeDefined();
        expect(ENGINE[x.engine], `${s.id} ${x.name}`).toBeDefined();
      }
    }
  });

  it('hat für jedes Kapitel Aufgaben', () => {
    CHAPTERS.forEach((c, i) => expect(MILESTONES.filter((m) => m.chapter === i).length, c.name).toBeGreaterThanOrEqual(3));
  });

  it('greift in der Zeitgeschichte nur auf vorhandene Waren zu', () => {
    for (const h of HISTORY) for (const [kind, key] of h.fx ?? []) if (kind === 'price') expect(GOOD_INDEX[key as keyof typeof GOOD_INDEX], `${h.id} ${key}`).toBeDefined();
  });
});

describe('Seewege', () => {
  const all = SUEZ | PANAMA | KIEL;
  it('verbindet jeden Hafen mit jedem, auch bei gesperrten Kanälen', () => {
    for (const mask of [0, KIEL, all, all | POLAR]) {
      for (let a = 0; a < PORT_COUNT; a++) for (let b = a + 1; b < PORT_COUNT; b++) expect(Number.isFinite(portDistance(a, b, mask)), `${PORTS[a].id} ${PORTS[b].id} ${mask}`).toBe(true);
    }
  });
  it('ist nie kürzer als die Luftlinie und in beide Richtungen gleich lang', () => {
    for (let a = 0; a < PORT_COUNT; a++) {
      for (let b = a + 1; b < PORT_COUNT; b++) {
        const d = portDistance(a, b, all);
        expect(d).toBeGreaterThanOrEqual(seaMiles(PORTS[a].lat, PORTS[a].lon, PORTS[b].lat, PORTS[b].lon) * 0.995);
        expect(d).toBeCloseTo(portDistance(b, a, all), 3);
      }
    }
  });
  it('trifft bekannte Entfernungen auf wenige Prozent', () => {
    const real: [string, string, number][] = [['rotterdam', 'newyork', 3350], ['rotterdam', 'singapur', 8300], ['hamburg', 'santos', 5600], ['emden', 'goeteborg', 400], ['newyork', 'losangeles', 4950]];
    for (const [a, b, nm] of real) expect(Math.abs(portDistance(PORT_INDEX[a as keyof typeof PORT_INDEX], PORT_INDEX[b as keyof typeof PORT_INDEX], all) / nm - 1), `${a} ${b}`).toBeLessThan(0.09);
  });
  it('liefert zur Entfernung die passende Strecke', () => {
    for (const [a, b] of [[0, 40], [5, 60], [12, 33]]) {
      const t = track(routeNodes(a, b, all));
      expect(t.total).toBeCloseTo(portDistance(a, b, all), 0);
    }
  });
});
