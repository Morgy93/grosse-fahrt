import earcut from 'earcut';
import { EUROPE, SHELVES, WORLD, yOf, type Field, type Frame, type LandLevel, type LandReply, type LandRequest } from './geo.ts';

type Ring = Float64Array;

function unpack(d: Uint8Array): Ring[][] {
  let p = 0;
  const varint = (): number => {
    let v = 0;
    let m = 1;
    for (;;) {
      const b = d[p++];
      v += (b & 127) * m;
      if (b < 128) return v;
      m *= 128;
    }
  };
  const zigzag = (): number => {
    const v = varint();
    return v % 2 ? -(v + 1) / 2 : v / 2;
  };
  const out: Ring[][] = [];
  for (let n = varint(); n > 0; n--) {
    const rings: Ring[] = [];
    for (let r = varint(); r > 0; r--) {
      const c = varint();
      const ring = new Float64Array(c * 2);
      let x = 0;
      let y = 0;
      for (let i = 0; i < c; i++) {
        x += zigzag();
        y += zigzag();
        ring[i * 2] = x / 4000;
        ring[i * 2 + 1] = y / 4000;
      }
      rings.push(ring);
    }
    out.push(rings);
  }
  return out;
}

const area = (r: Ring): number => {
  let a = 0;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += (r[j] - r[i]) * (r[j + 1] + r[i + 1]);
  return Math.abs(a / 2);
};

/** Gröbere Fassung für die Weltansicht. */
function coarsen(polys: Ring[][], tol: number): Ring[][] {
  const out: Ring[][] = [];
  for (const rings of polys) {
    if (area(rings[0]) < tol * tol * 9) continue;
    const next = rings.filter((r, i) => i === 0 || area(r) > tol * tol * 30).map((r) => thin(r, tol));
    if (next[0].length >= 8) out.push(next.filter((r) => r.length >= 8));
  }
  return out;
}

function thin(r: Ring, tol: number): Ring {
  const n = r.length / 2;
  const keep = new Uint8Array(n + 1);
  let far = 0;
  let best = -1;
  for (let i = 0; i < n; i++) {
    const d = (r[i * 2] - r[0]) ** 2 + (r[i * 2 + 1] - r[1]) ** 2;
    if (d > best) {
      best = d;
      far = i;
    }
    const a = Math.abs(r[i * 2]) > 179.99;
    const b = Math.abs(r[((i + 1) % n) * 2]) > 179.99;
    if (a !== b) keep[i] = keep[(i + 1) % n] = 1;
  }
  keep[0] = keep[far] = keep[n] = 1;
  const X = (i: number): number => r[(i % n) * 2];
  const Y = (i: number): number => r[(i % n) * 2 + 1];
  const stack: number[] = [];
  let last = 0;
  for (let i = 1; i <= n; i++) {
    if (!keep[i]) continue;
    stack.push(last, i);
    last = i;
  }
  while (stack.length) {
    const b = stack.pop()!;
    const a = stack.pop()!;
    if (b - a < 2) continue;
    const dx = X(b) - X(a);
    const dy = Y(b) - Y(a);
    const len2 = dx * dx + dy * dy;
    let max = tol * tol;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const px = X(i) - X(a);
      const py = Y(i) - Y(a);
      const t = len2 ? Math.min(1, Math.max(0, (px * dx + py * dy) / len2)) : 0;
      const d = (px - t * dx) ** 2 + (py - t * dy) ** 2;
      if (d > max) {
        max = d;
        at = i;
      }
    }
    if (at >= 0) {
      keep[at] = 1;
      stack.push(a, at, at, b);
    }
  }
  const o: number[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) o.push(r[i * 2], r[i * 2 + 1]);
  return Float64Array.from(o);
}

function level(polys: Ring[][]): LandLevel {
  let verts = 0;
  let segs = 0;
  for (const rings of polys) for (const r of rings) {
    verts += r.length / 2;
    segs += r.length / 2;
  }
  const pos = new Float32Array(verts * 2);
  const coast = new Float32Array(segs * 4);
  const idx: number[] = [];
  let v = 0;
  let c = 0;
  for (const rings of polys) {
    const start = v;
    const flat: number[] = [];
    const holes: number[] = [];
    for (const [k, r] of rings.entries()) {
      if (k) holes.push(flat.length / 2);
      const n = r.length / 2;
      for (let i = 0; i < n; i++) {
        const j = ((i + 1) % n) * 2;
        flat.push(r[i * 2], r[i * 2 + 1]);
        pos[v * 2] = r[i * 2];
        pos[v * 2 + 1] = r[i * 2 + 1];
        v++;
        // Der Schnitt an der Datumsgrenze ist keine Küste.
        if (Math.abs(r[i * 2]) > 179.99 && Math.abs(r[j]) > 179.99) continue;
        coast.set([r[i * 2], r[i * 2 + 1], r[j], r[j + 1]], c);
        c += 4;
      }
    }
    for (const t of earcut(flat, holes)) idx.push(start + t);
  }
  return { pos, idx: Uint32Array.from(idx), coast: coast.slice(0, c) };
}

// ---------------------------------------------------------------- Abstandsfeld

const INF = 1e20;

/** Exakte euklidische Abstandstransformation nach Felzenszwalb, zeilen- und spaltenweise. */
function distance(grid: Float32Array, w: number, h: number): void {
  const n = Math.max(w, h);
  const f = new Float64Array(n);
  const z = new Float64Array(n + 1);
  const v = new Int32Array(n);
  const pass = (offset: number, stride: number, len: number): void => {
    for (let q = 0; q < len; q++) f[q] = grid[offset + q * stride];
    let k = 0;
    v[0] = 0;
    z[0] = -INF;
    z[1] = INF;
    for (let q = 1; q < len; q++) {
      let s = 0;
      for (;;) {
        const r = v[k];
        s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2;
        if (s > z[k] || k === 0) break;
        k--;
      }
      if (s <= z[k]) s = z[k];
      else k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < len; q++) {
      while (z[k + 1] < q) k++;
      const r = v[k];
      grid[offset + q * stride] = f[r] + (q - r) * (q - r);
    }
  };
  for (let x = 0; x < w; x++) pass(x, w, h);
  for (let y = 0; y < h; y++) pass(y * w, 1, w);
}

const f32 = new Float32Array(1);
const u32 = new Uint32Array(f32.buffer);
/** Kommazahl mit halber Genauigkeit für die Grafikkarte. */
function half(x: number): number {
  f32[0] = x;
  const b = u32[0];
  const s = (b >>> 16) & 0x8000;
  const e = ((b >>> 23) & 0xff) - 112;
  if (e <= 0) return s;
  if (e >= 31) return s | 0x7bff;
  return s | (e << 10) | ((b >>> 13) & 0x3ff);
}

/** Vorzeichenbehafteter Abstand zur Küste in Kartengrad: über See positiv, an Land negativ. */
function shore(polys: Ring[][], crop: Frame, width: number): Field {
  // Die Weltkarte läuft ringsum weiter. Ein Rand verhindert eine Naht an der Datumsgrenze.
  const pad = crop.w >= 360 ? width >> 5 : 0;
  const s = width / crop.w;
  const h = Math.round((width * crop.h) / crop.w);
  const w = width + 2 * pad;
  const fr: Frame = { x: crop.x - pad / s, y: crop.y, w: crop.w + (2 * pad) / s, h: crop.h };
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#fff';
  for (const shift of fr.w >= 360 ? [0, -360, 360] : [0]) {
    ctx.beginPath();
    for (const rings of polys) for (const r of rings) {
      ctx.moveTo((r[0] + shift - fr.x) * s, h - (r[1] - fr.y) * s);
      for (let i = 2; i < r.length; i += 2) ctx.lineTo((r[i] + shift - fr.x) * s, h - (r[i + 1] - fr.y) * s);
      ctx.closePath();
    }
    ctx.fill('evenodd');
  }
  const px = ctx.getImageData(0, 0, w, h).data;
  const n = w * h;
  const outer = new Float32Array(n);
  const inner = new Float32Array(n);
  for (let y = 0; y < h; y++) {
    // Bildzeilen laufen nach unten, Texturzeilen nach oben.
    const row = (h - 1 - y) * w;
    for (let x = 0; x < w; x++) {
      const a = px[(y * w + x) * 4 + 3] / 255;
      const i = row + x;
      if (a >= 1) {
        outer[i] = 0;
        inner[i] = INF;
      } else if (a <= 0) {
        outer[i] = INF;
        inner[i] = 0;
      } else {
        const d = 0.5 - a;
        outer[i] = d > 0 ? d * d : 0;
        inner[i] = d < 0 ? d * d : 0;
      }
    }
  }
  distance(outer, w, h);
  distance(inner, w, h);
  const data = new Uint16Array(width * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * w + x + pad;
      data[y * width + x] = half((Math.sqrt(outer[i]) - Math.sqrt(inner[i])) / s);
    }
  }
  return { data, w: width, h };
}

function shelves(): Field {
  const w = 720;
  const h = Math.round((w * WORLD.h) / WORLD.w);
  const v = new Float32Array(w * h);
  for (const [lon, lat, rx, ry, turn, k] of SHELVES) {
    const cy = yOf(lat);
    const a = (turn * Math.PI) / 180;
    const c = Math.cos(a);
    const sn = Math.sin(a);
    // Halbachsen sind in Breitengraden gemeint und werden mit der Karte größer.
    const grow = 1 / Math.cos((lat * Math.PI) / 180);
    const ax = rx;
    const ay = ry * grow;
    const reach = Math.max(ax, ay) * 1.7;
    for (let yy = Math.max(0, Math.floor(((cy - reach - WORLD.y) / WORLD.h) * h)); yy < Math.min(h, ((cy + reach - WORLD.y) / WORLD.h) * h); yy++) {
      for (let xx = Math.floor(((lon - reach - WORLD.x) / WORLD.w) * w); xx < ((lon + reach - WORLD.x) / WORLD.w) * w; xx++) {
        const dx = ((xx + 0.5) / w) * WORLD.w + WORLD.x - lon;
        const dy = ((yy + 0.5) / h) * WORLD.h + WORLD.y - cy;
        const u = (dx * c + dy * sn) / ax;
        const t = (-dx * sn + dy * c) / ay;
        const d = Math.sqrt(u * u + t * t);
        const f = d < 0.55 ? 1 : d > 1.5 ? 0 : 1 - (d - 0.55) / 0.95;
        const at = yy * w + ((xx + w) % w);
        v[at] = Math.max(v[at], f * f * (3 - 2 * f) * k);
      }
    }
  }
  const data = new Uint16Array(w * h);
  for (let i = 0; i < v.length; i++) data[i] = half(v[i]);
  return { data, w, h };
}

async function work({ url, size }: LandRequest): Promise<void> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Karte nicht geladen, Antwort ${res.status}`);
  const polys = unpack(new Uint8Array(await res.arrayBuffer()));
  const fine = level(polys);
  const coarse = level(coarsen(polys, 0.13));
  const reply: LandReply = { fine, coarse, world: shore(polys, WORLD, size), europe: shore(polys, EUROPE, size >> 1), shelf: shelves() };
  self.postMessage(reply, { transfer: [fine.pos.buffer, fine.idx.buffer, fine.coast.buffer, coarse.pos.buffer, coarse.idx.buffer, coarse.coast.buffer, reply.world.data.buffer, reply.europe.data.buffer, reply.shelf.data.buffer] });
}

self.onmessage = (e: MessageEvent<LandRequest>): void => void work(e.data).catch((x: unknown) => self.postMessage(String(x)));
