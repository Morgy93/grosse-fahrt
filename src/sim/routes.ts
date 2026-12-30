import { CHAINS, PASSAGES, WAYPOINTS, type Passage } from './data/lanes.ts';
import { PORT_INDEX, PORTS } from './data/ports.ts';
import { lonDelta, seaMiles } from './util.ts';

export const SUEZ = 1;
export const PANAMA = 2;
export const KIEL = 4;
export const POLAR = 8;
const BIT: Record<Passage, number> = { suez: SUEZ, panama: PANAMA, kiel: KIEL, polar: POLAR };

interface Edge {
  to: number;
  nm: number;
  bit: number;
}

const wayIds = Object.keys(WAYPOINTS);
/** Knoten: erst alle Häfen in der Reihenfolge von PORTS, dann die Wegpunkte. */
export const NODES: { lat: number; lon: number; id: string }[] = [
  ...PORTS.map((p) => ({ lat: p.lat, lon: p.lon, id: p.id })),
  ...wayIds.map((id) => ({ lat: WAYPOINTS[id][0], lon: WAYPOINTS[id][1], id })),
];
const nodeIndex: Record<string, number> = Object.fromEntries(NODES.map((n, i) => [n.id, i]));
export const nodeOf = (id: string): number => nodeIndex[id];

const EDGES: Edge[][] = NODES.map(() => []);

function link(chain: string, bit: number): void {
  const ids = chain.split(' ');
  for (let i = 1; i < ids.length; i++) {
    const a = nodeIndex[ids[i - 1]];
    const b = nodeIndex[ids[i]];
    if (EDGES[a].some((e) => e.to === b)) continue;
    const nm = Math.max(2, seaMiles(NODES[a].lat, NODES[a].lon, NODES[b].lat, NODES[b].lon));
    EDGES[a].push({ to: b, nm, bit });
    EDGES[b].push({ to: a, nm, bit });
  }
}
for (const c of CHAINS) link(c, 0);
for (const p of PASSAGES) link(p.chain, BIT[p.kind]);

const N = NODES.length;
const P = PORTS.length;

/** Kürzeste Wege von einem Knoten. Gesperrte Durchfahrten sind über `mask` ausgeschlossen. */
function dijkstra(src: number, mask: number): { dist: Float64Array; prev: Int32Array } {
  const dist = new Float64Array(N).fill(Infinity);
  const prev = new Int32Array(N).fill(-1);
  const heapN: number[] = [src];
  const heapD: number[] = [0];
  dist[src] = 0;
  const push = (n: number, d: number): void => {
    let i = heapN.length;
    heapN.push(n);
    heapD.push(d);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heapD[p] <= d) break;
      heapN[i] = heapN[p];
      heapD[i] = heapD[p];
      i = p;
    }
    heapN[i] = n;
    heapD[i] = d;
  };
  while (heapN.length) {
    const n = heapN[0];
    const d = heapD[0];
    const ln = heapN.pop()!;
    const ld = heapD.pop()!;
    if (heapN.length) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= heapN.length) break;
        if (c + 1 < heapN.length && heapD[c + 1] < heapD[c]) c++;
        if (heapD[c] >= ld) break;
        heapN[i] = heapN[c];
        heapD[i] = heapD[c];
        i = c;
      }
      heapN[i] = ln;
      heapD[i] = ld;
    }
    if (d > dist[n]) continue;
    for (const e of EDGES[n]) {
      if (e.bit && !(mask & e.bit)) continue;
      const nd = d + e.nm;
      if (nd < dist[e.to]) {
        dist[e.to] = nd;
        prev[e.to] = n;
        push(e.to, nd);
      }
    }
  }
  return { dist, prev };
}

interface Matrix {
  dist: Float32Array;
  via: Uint8Array;
}
const matrices = new Map<number, Matrix>();

function matrix(mask: number): Matrix {
  const hit = matrices.get(mask);
  if (hit) return hit;
  const dist = new Float32Array(P * P);
  const via = new Uint8Array(P * P);
  for (let a = 0; a < P; a++) {
    const r = dijkstra(a, mask);
    for (let b = 0; b < P; b++) {
      dist[a * P + b] = r.dist[b];
      let bits = 0;
      for (let n = b; r.prev[n] >= 0; n = r.prev[n]) bits |= EDGES[n].find((e) => e.to === r.prev[n])!.bit;
      via[a * P + b] = bits;
    }
  }
  const m = { dist, via };
  matrices.set(mask, m);
  return m;
}

/** Entfernung zweier Häfen in Seemeilen. */
export const portDistance = (a: number, b: number, mask: number): number => matrix(mask).dist[a * P + b];
/** Benutzte Durchfahrten zwischen zwei Häfen als Bitmaske. */
export const portVia = (a: number, b: number, mask: number): number => matrix(mask).via[a * P + b];

const routeCache = new Map<string, number[]>();

/** Knotenfolge zwischen zwei Knoten, Start und Ziel eingeschlossen. */
export function routeNodes(from: number, to: number, mask: number): number[] {
  const key = `${from}>${to}>${mask}`;
  let r = routeCache.get(key);
  if (!r) {
    const { prev } = dijkstra(from, mask);
    r = [to];
    for (let n = to; prev[n] >= 0; n = prev[n]) r.push(prev[n]);
    r.reverse();
    if (routeCache.size > 4000) routeCache.clear();
    routeCache.set(key, r);
  }
  return r;
}

export interface Track {
  /** Länge und Breite im Wechsel, Längengrade fortlaufend ohne Sprung. */
  pts: Float64Array;
  /** Zurückgelegte Seemeilen je Punkt. */
  cum: Float64Array;
  /** Seemeilen am jeweiligen Knoten der Knotenfolge. */
  at: number[];
  total: number;
}

const trackCache = new Map<string, Track>();
const RAD = Math.PI / 180;

/** Verlauf einer Knotenfolge mit Großkreisbögen auf langen Strecken. */
export function track(nodes: readonly number[]): Track {
  const key = nodes.join(',');
  const hit = trackCache.get(key);
  if (hit) return hit;
  const pts: number[] = [];
  const cum: number[] = [];
  const at: number[] = [0];
  let total = 0;
  let lon = NODES[nodes[0]].lon;
  pts.push(lon, NODES[nodes[0]].lat);
  cum.push(0);
  for (let i = 1; i < nodes.length; i++) {
    const a = NODES[nodes[i - 1]];
    const b = NODES[nodes[i]];
    const nm = Math.max(2, seaMiles(a.lat, a.lon, b.lat, b.lon));
    const steps = Math.max(1, Math.ceil(nm / 120));
    const A = [Math.cos(a.lat * RAD) * Math.cos(a.lon * RAD), Math.cos(a.lat * RAD) * Math.sin(a.lon * RAD), Math.sin(a.lat * RAD)];
    const B = [Math.cos(b.lat * RAD) * Math.cos(b.lon * RAD), Math.cos(b.lat * RAD) * Math.sin(b.lon * RAD), Math.sin(b.lat * RAD)];
    const w = Math.acos(Math.min(1, Math.max(-1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2])));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const k1 = w < 1e-6 ? 1 - t : Math.sin((1 - t) * w) / Math.sin(w);
      const k2 = w < 1e-6 ? t : Math.sin(t * w) / Math.sin(w);
      const x = A[0] * k1 + B[0] * k2;
      const y = A[1] * k1 + B[1] * k2;
      const z = A[2] * k1 + B[2] * k2;
      const la = s === steps ? b.lat : Math.atan2(z, Math.hypot(x, y)) / RAD;
      const lo = s === steps ? b.lon : Math.atan2(y, x) / RAD;
      lon += lonDelta(lon, lo);
      pts.push(lon, la);
      cum.push(total + nm * t);
    }
    total += nm;
    at.push(total);
  }
  const out: Track = { pts: Float64Array.from(pts), cum: Float64Array.from(cum), at, total };
  if (trackCache.size > 3000) trackCache.clear();
  trackCache.set(key, out);
  return out;
}

export interface Position {
  lon: number;
  lat: number;
  /** Kurs in Grad, 0 ist Nord, im Uhrzeigersinn, gemessen in der Karte. */
  course: number;
}

/** Ort und Kurs nach `nm` Seemeilen auf einer Strecke. */
export function positionAt(tr: Track, nm: number, out: Position = { lon: 0, lat: 0, course: 0 }): Position {
  const c = tr.cum;
  let lo = 0;
  let hi = c.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (c[m] <= nm) lo = m;
    else hi = m;
  }
  const span = c[hi] - c[lo] || 1;
  const f = Math.min(1, Math.max(0, (nm - c[lo]) / span));
  const x0 = tr.pts[lo * 2];
  const y0 = tr.pts[lo * 2 + 1];
  const x1 = tr.pts[hi * 2];
  const y1 = tr.pts[hi * 2 + 1];
  out.lon = x0 + (x1 - x0) * f;
  out.lat = y0 + (y1 - y0) * f;
  const dy = mercator(y1) - mercator(y0);
  out.course = (Math.atan2((x1 - x0) * RAD, dy) / RAD + 360) % 360;
  return out;
}

/** Hochwert der Mercatorprojektion im Bogenmaß. */
export const mercator = (lat: number): number => Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2));
export const unmercator = (y: number): number => (2 * Math.atan(Math.exp(y)) - Math.PI / 2) / RAD;

/** Richtung aus einem Hafen auf See, als Einheitsvektor in der Karte. Dort liegen die Schiffe am Kai. */
export function seaward(port: number): [number, number] {
  let x = 0;
  let y = 0;
  for (const e of EDGES[port]) {
    const dx = lonDelta(NODES[port].lon, NODES[e.to].lon) * RAD;
    const dy = mercator(NODES[e.to].lat) - mercator(NODES[port].lat);
    const l = Math.hypot(dx, dy) || 1;
    x += dx / l;
    y += dy / l;
  }
  const l = Math.hypot(x, y);
  return l > 0.05 ? [x / l, y / l] : [0, -1];
}

export const portNode = (id: string): number => PORT_INDEX[id];
export const PORT_COUNT = P;
