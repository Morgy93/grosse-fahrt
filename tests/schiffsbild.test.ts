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

/** Wie weit die Bordwand an dieser Stelle nach außen reicht, von der Seite gesehen. */
function wall(p: ArrayLike<number>, near: readonly number[], x: number, y: number): number {
  let best = 0;
  for (const i of near) {
    const det = (p[i + 4] - p[i + 7]) * (p[i] - p[i + 6]) + (p[i + 6] - p[i + 3]) * (p[i + 1] - p[i + 7]);
    if (Math.abs(det) < 1e-9) continue;
    const u = ((p[i + 4] - p[i + 7]) * (x - p[i + 6]) + (p[i + 6] - p[i + 3]) * (y - p[i + 7])) / det;
    const v = ((p[i + 7] - p[i + 1]) * (x - p[i + 6]) + (p[i] - p[i + 6]) * (y - p[i + 7])) / det;
    if (u >= -1e-4 && v >= -1e-4 && u + v <= 1.0001) best = Math.max(best, u * p[i + 2] + v * p[i + 5] + (1 - u - v) * p[i + 8]);
  }
  return best;
}

/** Alle Dreiecke der Steuerbordseite, die zwischen diesen Stellen liegen. */
function between(p: ArrayLike<number>, from: readonly number[] | null, x0: number, x1: number): number[] {
  const out: number[] = [];
  const n = from ? from.length : p.length / 9;
  for (let j = 0; j < n; j++) {
    const i = from ? from[j] : j * 9;
    if (Math.max(p[i], p[i + 3], p[i + 6]) > x0 && Math.min(p[i], p[i + 3], p[i + 6]) < x1 && p[i + 2] + p[i + 5] + p[i + 8] > 0) out.push(i);
  }
  return out;
}

/** Der Name reicht vom Bug nach achtern, auch der längste nimmt höchstens ein Fünftel des Schiffes ein. */
function bow(look: ShipLook) {
  const m = buildShip(look, 2);
  const p = m.geometry.getAttribute('position').array;
  m.geometry.dispose();
  const [x0, x1] = [m.name.x - m.length * 0.2, m.name.x];
  return { p, x0, x1, near: between(p, null, x0, x1), ...m.name };
}

describe('Schiffsbild', () => {
  it('stellt am Bug nichts über die Bordkante hinaus', () => {
    const wrong = LOOKS.flatMap(([name, look]) => {
      const { p, x0, x1, near, line } = bow(look);
      // Von der Schrift aufwärts lädt der Rumpf stetig aus, auf 5 cm Höhe höchstens um 7 cm. Am Ansatz der Back gibt es
      // eine Stufe von gut 10 cm, die niemand sieht. Was mit einem größeren Sprung weiter außen steht, hängt in der Luft.
      for (let x = x0; x < x1; x += 1) {
        const here = between(p, near, x - 0.01, x + 0.01);
        let wide = wall(p, here, x, line(x));
        for (let y = 0.05; y < 7; y += 0.05) {
          const z = wall(p, here, x, line(x) + y);
          if (z - wide > 0.25) return [`${name}: ${(z - wide).toFixed(2)} m Überstand, ${(x1 - x).toFixed(0)} m hinter dem Bugende des Namens`];
          wide = Math.max(wide, z);
        }
      }
      return [];
    });
    expect(wrong).toEqual([]);
  });

  it('lässt am Namen nichts aus der Bordwand ragen', () => {
    const wrong = LOOKS.flatMap(([name, look]) => {
      const { p, x0, x1, near, h, line } = bow(look);
      // Eine glatte Wand läuft zum Bug hin stetig zusammen. Wo etwas herausragt oder sie aufhört, springt sie.
      const step = 0.1;
      for (const at of [-h / 2, 0, h / 2]) {
        const z = Array.from({ length: Math.floor((x1 - x0) / step) }, (_, i) => wall(p, near, x0 + i * step, line(x0 + i * step) + at));
        for (let i = 1; i + 1 < z.length; i++) if (Math.abs(z[i - 1] - 2 * z[i] + z[i + 1]) > 0.06) return [`${name}: Sprung von ${z[i].toFixed(2)} auf ${z[i + 1].toFixed(2)} m, ${(x1 - x0 - i * step).toFixed(1)} m hinter dem Bugende des Namens`];
      }
      return [];
    });
    expect(wrong).toEqual([]);
  });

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
