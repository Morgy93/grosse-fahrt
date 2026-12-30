/**
 * Baut die Kartendaten: vereinfacht die Küsten aus Natural Earth (gemeinfrei),
 * rechnet sie in Mercatorgrade um und packt sie kompakt in src/map/land.bin.
 * Kanäle und Flussmündungen auf den Seewegen landen in src/map/kanaele.json.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { CHAINS, PASSAGES } from '../src/sim/data/lanes.ts';
import { PORTS } from '../src/sim/data/ports.ts';
import { mercator } from '../src/sim/routes.ts';
import { dryParts, landTest, Q } from './land.ts';

type P = [number, number];
const DEG = 180 / Math.PI;
const NORTH = 80.5;
const SOUTH = -61;

const topo = JSON.parse(readFileSync(new URL('../node_modules/world-atlas/land-10m.json', import.meta.url), 'utf8')) as Topology<{ land: GeometryCollection }>;
const land = feature(topo, topo.objects.land);
const polys: P[][][] = [];
for (const f of land.features) {
  if (f.geometry.type === 'Polygon') polys.push(f.geometry.coordinates as P[][]);
  else if (f.geometry.type === 'MultiPolygon') polys.push(...(f.geometry.coordinates as P[][][]));
}

/** Erlaubte Abweichung in Grad: fein, wo früh gespielt wird, gröber in der Ferne. */
function tolerance(lon: number, lat: number): number {
  if (lon > -7 && lon < 31 && lat > 50 && lat < 66) return 0.006;
  if (lon > -13 && lon < 42 && lat > 29 && lat < 72) return 0.01;
  if (lat > 73 || lat < -50) return 0.09;
  let near = 1e9;
  for (const p of PORTS) near = Math.min(near, Math.hypot((((p.lon - lon + 540) % 360) - 180) * Math.cos(lat / DEG), p.lat - lat));
  return near < 5 ? 0.014 : near < 12 ? 0.026 : 0.042;
}
/** Kleinste Insel in Quadratgrad. */
function minArea(lon: number, lat: number): number {
  const t = tolerance(lon, lat);
  return t * t * 7;
}

function area(r: P[]): number {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]);
  return Math.abs(a / 2);
}

const onSeam = (p: P): boolean => Math.abs(p[0]) > 179.995;

/** Inseln auf der Datumsgrenze laufen über 180 Grad hinaus weiter, statt einmal um die Welt zu springen. */
function unwrap(r: P[]): P[] {
  const o: P[] = [r[0]];
  for (let i = 1; i < r.length; i++) {
    const last = o[o.length - 1][0];
    o.push([r[i][0] + Math.round((last - r[i][0]) / 360) * 360, r[i][1]]);
  }
  const [a, b] = minmax(o.map((p) => p[0]));
  const shift = -360 * Math.round((a + b) / 720);
  return o.map(([x, y]) => [x + shift, y]);
}

/** Douglas und Peucker mit ortsabhängiger Toleranz. */
function simplify(r: P[]): P[] {
  const n = r.length - 1;
  const keep = new Uint8Array(n + 1);
  // Ein Ring braucht zwei feste Punkte: den ersten und den am weitesten entfernten.
  let far = 0;
  let best = -1;
  for (let i = 0; i < n; i++) {
    const d = Math.hypot(r[i][0] - r[0][0], r[i][1] - r[0][1]);
    if (d > best) {
      best = d;
      far = i;
    }
    if (onSeam(r[i]) !== onSeam(r[(i + 1) % n])) keep[i] = keep[(i + 1) % n] = 1;
  }
  keep[0] = keep[far] = keep[n] = 1;
  const fixed = [...keep.keys()].filter((i) => keep[i]);
  const stack: [number, number][] = [];
  for (let i = 1; i < fixed.length; i++) stack.push([fixed[i - 1], fixed[i]]);
  while (stack.length) {
    const [a, b] = stack.pop()!;
    if (b - a < 2) continue;
    const [ax, ay] = r[a];
    const kx = Math.cos((ay + r[b][1]) / 2 / DEG);
    const dx = (r[b][0] - ax) * kx;
    const dy = r[b][1] - ay;
    const len = Math.hypot(dx, dy);
    let max = -1;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const px = (r[i][0] - ax) * kx;
      const py = r[i][1] - ay;
      const t = len ? Math.min(1, Math.max(0, (px * dx + py * dy) / (len * len))) : 0;
      const d = Math.hypot(px - t * dx, py - t * dy) / tolerance(r[i][0], r[i][1]);
      if (d > max) {
        max = d;
        at = i;
      }
    }
    if (max > 1) {
      keep[at] = 1;
      stack.push([a, at], [at, b]);
    }
  }
  return r.filter((_, i) => i < n && keep[i]);
}

const out: number[] = [];
const varint = (v: number): void => {
  while (v > 127) {
    out.push((v & 127) | 128);
    v = Math.floor(v / 128);
  }
  out.push(v);
};
const zigzag = (v: number): void => varint(v < 0 ? -2 * v - 1 : 2 * v);

let kept = 0;
let points = 0;
const body: P[][][] = [];
for (const poly of polys) {
  const [lon, lat] = poly[0][0];
  if (poly[0].every((p) => p[1] < SOUTH + 1) || poly[0].every((p) => p[1] > NORTH)) continue;
  if (area(poly[0]) < minArea(lon, lat)) continue;
  const rings = poly
    .filter((r, i) => i === 0 || area(r) > minArea(r[0][0], r[0][1]) * 6)
    .map((r) => simplify(unwrap(r)).map(([x, y]): P => [Math.round(x * Q), Math.round(mercator(Math.min(NORTH, Math.max(SOUTH, y))) * DEG * Q)]))
    .map((r) => r.filter((p, i) => i === 0 || p[0] !== r[i - 1][0] || p[1] !== r[i - 1][1]))
    .filter((r) => r.length > 3);
  if (!rings.length) continue;
  body.push(rings);
  kept++;
}
// Große Landmassen zuerst, dann lässt sich die Karte schon beim Auspacken füllen.
body.sort((a, b) => b[0].length - a[0].length);
varint(body.length);
for (const rings of body) {
  varint(rings.length);
  for (const r of rings) {
    varint(r.length);
    let x = 0;
    let y = 0;
    for (const [px, py] of r) {
      zigzag(px - x);
      zigzag(py - y);
      x = px;
      y = py;
    }
    points += r.length;
  }
}
writeFileSync(new URL('../src/map/land.bin', import.meta.url), Uint8Array.from(out));
console.log(`${kept} Landstücke, ${points} Punkte, ${(out.length / 1024).toFixed(0)} kB`);

// ---------------------------------------------------------------- Kanäle und Flüsse

const onLand = landTest(Uint8Array.from(out));
const done = new Set<string>();
const water: number[][] = [];
for (const chain of [...CHAINS, ...PASSAGES.map((p) => p.chain)]) {
  const ids = chain.split(' ');
  for (let i = 1; i < ids.length; i++) {
    const key = [ids[i - 1], ids[i]].sort().join(' ');
    if (done.has(key)) continue;
    done.add(key);
    for (const { from, to } of dryParts(onLand, ids[i - 1], ids[i])) {
      const [x0, y0, x1, y1] = [from[0], mercator(from[1]) * DEG, to[0], mercator(to[1]) * DEG];
      // Winzige Berührungen mit einer Landspitze sind kein Kanal.
      if (Math.hypot(x1 - x0, y1 - y0) > 0.07) water.push([x0, y0, x1, y1].map((v) => +v.toFixed(3)));
    }
  }
}
writeFileSync(new URL('../src/map/kanaele.json', import.meta.url), JSON.stringify(water));
console.log(`${water.length} Wasserwege über Land`);
const dry = PORTS.filter((p) => onLand(p.lon, p.lat)).length;
console.log(`${dry} von ${PORTS.length} Häfen liegen auf der Karte an Land`);

function minmax(v: number[]): [number, number] {
  let a = Infinity;
  let b = -Infinity;
  for (const x of v) {
    if (x < a) a = x;
    if (x > b) b = x;
  }
  return [a, b];
}
