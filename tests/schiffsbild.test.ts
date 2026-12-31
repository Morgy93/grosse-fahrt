import { describe, expect, it } from 'vitest';
import { buildShip, type ShipLook } from '../src/scene/ship.ts';
import { Light, lightOf } from '../src/scene/sky.ts';
import { SHIP_CLASSES, type ShipSpec } from '../src/sim/data/ships.ts';
import { curve } from '../src/sim/util.ts';

/** Jeder Schiffstyp in allen Jahrzehnten, klein, mittel und groß, mit und ohne Kräne. */
const LOOKS: [string, ShipLook][] = SHIP_CLASSES.flatMap((c) => [1938, 1956, 1966, 1976, 1986, 1998, 2012, 2030].filter((y) => y >= c.from).flatMap((built) => {
  const [lo, hi] = [curve(c.min, built), curve(c.max, built)];
  return [lo, (lo + hi) / 2, hi].flatMap((tdw) => ([[], ['kraene']] as ShipSpec['extras'][]).map((extras): [string, ShipLook] => [
    `${c.id} ${built}, ${Math.round(tdw)} t${extras.length ? ' mit Kränen' : ''}`,
    { spec: { cls: c.id, tdw, speed: 14, engine: 'diesel', extras, quality: 1 }, built, a: '#c8102e', b: '#f4ecdc', c: '#1c2a33', hull: '#26323a', load: 0.8, seed: 3 },
  ]));
}));

describe('Schiffsbild', () => {
  it('hängt das achtere Topplicht höher als das vordere, beide mittschiffs', () => {
    const wrong = LOOKS.flatMap(([name, look]) => {
      const m = buildShip(look, 0);
      const [aft, ahead] = m.flag[0] < m.fore[0] ? [m.flag, m.fore] : [m.fore, m.flag];
      const ok = ahead[1] > m.side && aft[1] > ahead[1] && aft[0] < ahead[0] - m.length * 0.15 && m.flag[2] === 0 && m.fore[2] === 0;
      m.geometry.dispose();
      return ok ? [] : [`${name}: achtern ${aft.map((x) => x.toFixed(1))}, vorn ${ahead.map((x) => x.toFixed(1))}`];
    });
    expect(LOOKS.length).toBeGreaterThan(200);
    expect(wrong).toEqual([]);
  });
});

describe('Tageslicht', () => {
  it('springt an keiner Stelle des Tages', () => {
    const [a, b] = [new Light(), new Light()];
    // In so feinen Schritten ändert sich alles Fließende kaum, nur ein Sprung bleibt so groß, wie er ist.
    const step = 0.001;
    // Was gerichtet leuchtet, zählt mit seiner Stärke: Erst im Dunkeln darf es die Seite wechseln.
    const parts = (l: Light): number[] => [...l.sun.toArray().map((x) => x * l.power), l.power, l.path * l.power, l.night, Math.abs(l.face), ...l.zenith.toArray(), ...l.horizon.toArray()];
    let worst: [number, number] = [0, 0];
    for (let h = 0; h < 24; h += step) {
      const [x, y] = [a, b].map((l, i) => parts(lightOf({ hour: (h + i * step) % 24, cloud: 0.3, wind: 0.2, rain: 0 }, 5.25, -1, l)));
      const jump = Math.max(...x.map((v, i) => Math.abs(v - y[i])));
      if (jump > worst[1]) worst = [h, jump];
    }
    expect(worst[1], `bei ${worst[0].toFixed(2)} Uhr`).toBeLessThan(0.03);
  });
});
