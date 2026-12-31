import { describe, expect, it } from 'vitest';
import { GOODS } from '../src/sim/data/goods.ts';
import { PORTS } from '../src/sim/data/ports.ts';
import { SHIP_CLASS } from '../src/sim/data/ships.ts';
import { tradesNow, yearNow } from '../src/sim/market.ts';
import { haefen, schiffe, waren } from '../src/ui/verzeichnis.ts';
import { start } from './helpers.ts';

describe('Warenverzeichnis', () => {
  it.each([1955, 1975, 1995, 2028])('nennt %i jeden Handel genau einmal, nach Waren wie nach Häfen', (startYear) => {
    const g = start({ mode: 'handel', startYear });
    const all = PORTS.flatMap((_, p) => tradesNow(p, yearNow(g)).map((t) => `${p} ${t.good} ${t.dir > 0 ? 'ab' : 'an'}`)).sort();
    expect(waren(g).flatMap((x) => [...x.from.map((p) => `${p.port} ${x.good} ab`), ...x.to.map((p) => `${p.port} ${x.good} an`)]).sort()).toEqual(all);
    expect(haefen(g).flatMap((p) => [...p.sells.map((x) => `${p.port} ${x.good} ab`), ...p.seeks.map((x) => `${p.port} ${x.good} an`)]).sort()).toEqual(all);
    // Was gehandelt wird, hat einen Verkäufer, einen Käufer und ein Schiff, in das es passt.
    for (const x of waren(g)) {
      expect(x.from.length, x.name).toBeGreaterThan(0);
      expect(x.to.length, x.name).toBeGreaterThan(0);
      expect(x.ships.length, x.name).toBeGreaterThan(0);
    }
  });

  it('zeigt mit einem Schiff nur, was hineinpasst', () => {
    const g = start({ mode: 'handel', startYear: 1995 });
    const tank = waren(g, 'tanker').map((x) => GOODS[x.good].cls);
    expect(new Set(tank)).toEqual(new Set(['T']));
    expect(haefen(g, 'gas').some((p) => p.sells.some((x) => GOODS[x.good].id === 'gas'))).toBe(true);
    const box = schiffe(g).find((x) => x.cls === SHIP_CLASS.container)!;
    expect(box.goods.map((x) => GOODS[x.good].id)).toContain('maschinen');
    expect(box.goods.map((x) => GOODS[x.good].id)).not.toContain('fleisch');
    expect(box.extra.map((x) => GOODS[x.good].id)).toContain('fleisch');
  });
});
