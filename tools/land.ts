/** Sagt, wo auf der Spielkarte Land ist. Grundlage sind genau die Küsten, die im Spiel zu sehen sind. */
import { mercator, nodeOf, track } from '../src/sim/routes.ts';
import { seaMiles } from '../src/sim/util.ts';

/** Schritte je Grad in src/map/land.bin. */
export const Q = 4000;
/** Höhe eines Streifens, nach dem die Küstenlinien vorsortiert sind. */
const ROW = Q / 4;
const DEG = 180 / Math.PI;

export type OnLand = (lon: number, lat: number) => boolean;

/** Packt src/map/land.bin aus und prüft einzelne Orte. */
export function landTest(data: Uint8Array): OnLand {
  let p = 0;
  const varint = (): number => {
    let v = 0;
    for (let m = 1; ; m *= 128) {
      const b = data[p++];
      v += (b & 127) * m;
      if (b < 128) return v;
    }
  };
  const zigzag = (): number => {
    const v = varint();
    return v % 2 ? -(v + 1) / 2 : v / 2;
  };
  /** Kanten als x0, y0, x1, y1 hintereinander, je Landstück und Streifen. */
  const lands: { x0: number; x1: number; rows: Map<number, number[]> }[] = [];
  for (let n = varint(); n > 0; n--) {
    const land = { x0: Infinity, x1: -Infinity, rows: new Map<number, number[]>() };
    for (let r = varint(); r > 0; r--) {
      const ring = new Int32Array(varint() * 2);
      for (let i = 0, x = 0, y = 0; i < ring.length; i += 2) {
        ring[i] = x += zigzag();
        ring[i + 1] = y += zigzag();
        land.x0 = Math.min(land.x0, x);
        land.x1 = Math.max(land.x1, x);
      }
      for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
        const [ax, ay, bx, by] = [ring[j], ring[j + 1], ring[i], ring[i + 1]];
        for (let row = Math.floor(Math.min(ay, by) / ROW); row <= Math.floor(Math.max(ay, by) / ROW); row++) {
          const list = land.rows.get(row);
          if (list) list.push(ax, ay, bx, by);
          else land.rows.set(row, [ax, ay, bx, by]);
        }
      }
    }
    lands.push(land);
  }
  const hit = (x: number, y: number): boolean => {
    const row = Math.floor(y / ROW);
    for (const l of lands) {
      if (x < l.x0 || x > l.x1) continue;
      const e = l.rows.get(row);
      if (!e) continue;
      let inside = false;
      for (let i = 0; i < e.length; i += 4) if (e[i + 1] > y !== e[i + 3] > y && x < ((e[i + 2] - e[i]) * (y - e[i + 1])) / (e[i + 3] - e[i + 1]) + e[i]) inside = !inside;
      if (inside) return true;
    }
    return false;
  };
  // Landmassen an der Datumsgrenze reichen über 180 Grad hinaus.
  return (lon, lat) => {
    const y = mercator(lat) * DEG * Q;
    return [lon - 360, lon, lon + 360].some((x) => x > -200 && x < 200 && hit(x * Q, y));
  };
}

export interface Dry {
  /** Länge und Breite, wo das Land beginnt und endet. */
  from: [lon: number, lat: number];
  to: [lon: number, lat: number];
  nm: number;
}

/** Landstücke auf der Strecke zwischen zwei Punkten, gemessen an der Linie, auf der die Schiffe fahren. */
export function dryParts(onLand: OnLand, a: string, b: string): Dry[] {
  const { pts, total } = track([nodeOf(a), nodeOf(b)]);
  const out: Dry[] = [];
  let open: Dry | null = null;
  const legs = pts.length / 2 - 1;
  const steps = Math.max(4, Math.ceil(total / legs / 0.5));
  for (let l = 0; l < legs; l++) {
    const [x0, y0, x1, y1] = pts.subarray(l * 2, l * 2 + 4);
    for (let s = l ? 1 : 0; s <= steps; s++) {
      const here: [number, number] = [x0 + ((x1 - x0) * s) / steps, y0 + ((y1 - y0) * s) / steps];
      if (!onLand(...here)) open = null;
      else if (open) {
        open.to = here;
        open.nm = seaMiles(open.from[1], open.from[0], here[1], here[0]);
      } else out.push((open = { from: here, to: here, nm: 0 }));
    }
  }
  return out;
}
