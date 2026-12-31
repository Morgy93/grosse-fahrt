import type { BufferGeometry } from 'three';
import { beamOf, draftOf, lengthOf, SHIP_CLASS, type ShipSpec } from '../sim/data/ships.ts';
import { clamp, curve, lerp } from '../sim/util.ts';
import { Mesher, mix, type V3 } from './mesh.ts';

/**
 * Baut aus den Daten eines Schiffes sein Modell. x zeigt zum Bug, y nach oben,
 * z nach Steuerbord, die Wasserlinie liegt bei y = 0, alles in Metern.
 */
export interface ShipLook {
  spec: ShipSpec;
  /** Baujahr. */
  built: number;
  /** Farben von Schornstein und Rumpf. */
  a: string;
  b: string;
  c: string;
  hull: string;
  /** Füllstand von 0 bis 1, sichtbar an Decksladung und Tiefgang. */
  load: number;
  /** Zufallszahl für Kleinigkeiten wie Containerfarben. */
  seed: number;
  /** Nur über Wasser, für die Miniaturen auf der Karte. */
  cut?: boolean;
}

export interface ShipModel {
  geometry: BufferGeometry;
  length: number;
  beam: number;
  draft: number;
  /** Freibord bis zum Hauptdeck. */
  side: number;
  /** Höchster Punkt. */
  top: number;
  /** Mündung des Schornsteins. */
  smoke: V3;
  /** Flächen für die Schornsteinmarke: Mitte und halbe Breite, je Seite gespiegelt. */
  mark: { x: number; y: number; z: number; r: number };
  /** Spitze des Mastes mit der Hausflagge und Heck mit der Nationalflagge. */
  flag: V3;
  ensign: V3;
  /** Platz des zweiten Topplichts, meist am vordersten Mast. */
  fore: V3;
  /** Schriftzug am Bug: vorderes Ende, Schrifthöhe und die Höhe seiner Mittellinie. Sie folgt dem Schwung des Decks. */
  name: { x: number; h: number; line: (x: number) => number };
  /** Anfang jedes Bullauges in der Liste der Ecken, je zwei Dreiecke. */
  panes: number[];
  rotors: V3[];
  triangles: number;
}

const RED = '#8a3027';
const WHITE = '#eceadf';
const GLASS = '#2a3a44';
const DARK = '#23282b';
const STEEL = '#8b9396';
const BUFF = '#c9a968';
const DECK = { rot: '#7c4a3d', gruen: '#5d7466', grau: '#7a8285', holz: '#a58a62' };
const BOXES = ['#8c2f27', '#a8492b', '#2f5d7c', '#3b7258', '#c6c0b1', '#6f2c3f', '#c78f2c', '#5b6770', '#1f4e79', '#b9bfc0'];

function rng(seed: number): () => number {
  let s = seed | 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Umriss eines Deckshauses: hinten eckig, vorn mit `round` Meter Rundung. */
function plan(x0: number, x1: number, w: number, round: number, seg: number): [number, number][] {
  const r = Math.min(round, w / 2, x1 - x0);
  const o: [number, number][] = [[x0, w / 2]];
  if (r < 0.2) o.push([x1, w / 2], [x1, -w / 2]);
  else {
    for (let i = 0; i <= seg; i++) {
      const a = (Math.PI / 2) * (1 - i / seg);
      o.push([x1 - r + r * Math.cos(a), w / 2 - r + r * Math.sin(a)]);
    }
    for (let i = 0; i <= seg; i++) {
      const a = -(Math.PI / 2) * (i / seg);
      o.push([x1 - r + r * Math.cos(a), -w / 2 + r + r * Math.sin(a)]);
    }
  }
  o.push([x0, -w / 2]);
  return o;
}

export function buildShip(look: ShipLook, detail: 0 | 1 | 2): ShipModel {
  const { spec } = look;
  const cls = spec.cls;
  const year = look.built;
  const m = new Mesher();
  const L = lengthOf(spec);
  const B = beamOf(spec);
  const T = draftOf(spec.tdw);
  const rand = rng(look.seed);
  const modern = clamp((year - 1962) / 26, 0, 1);
  const fast = clamp((spec.speed - 12) / 12, 0, 1);
  const box = cls === 'container';
  const has = (e: string): boolean => (spec.extras as readonly string[]).includes(e);

  // ------------------------------------------------ Rumpf
  const F = cls === 'auto' ? T * 0.55 + 3 : cls === 'gas' ? T * 0.72 + 3 : box ? T * 0.55 + 2 : cls === 'tanker' ? T * 0.36 + 1.1 : T * 0.42 + 1.2;
  const wall = cls === 'auto' ? B * 0.72 : 0;
  const full = cls === 'tanker' || cls === 'massengut' ? 1 : cls === 'kuemo' ? 0.62 : cls === 'gas' ? 0.55 : 0.18;
  const ebW = lerp(0.36, 0.14, full) + fast * 0.06;
  const ebD = lerp(0.2, 0.1, full);
  const rake = lerp(L * 0.045, L * 0.03, full) + fast * L * 0.02;
  const sheerBow = lerp(0.62, 0.05, modern) * F * (full > 0.8 ? 0.4 : 1);
  const sheerAft = lerp(0.24, 0, modern) * F * (full > 0.8 ? 0.3 : 1);
  const transom = lerp(0.3, cls === 'auto' || box ? 0.86 : 0.7, modern);
  const deckAt = (u: number): number => F + sheerBow * Math.max(0, (u - 0.45) / 0.55) ** 2.2 + sheerAft * Math.max(0, (0.35 - u) / 0.35) ** 2;
  const xAt = (u: number, k: number): number => lerp(-L / 2 + (k < 0 ? L * 0.035 * -k : 0), L / 2 - rake * (k >= 0 ? (1 - k) ** 1.35 : 1 + 0.25 * -k), u);
  /** Halbe Breite, k läuft vom Kiel (−1) über die Wasserlinie (0) zum Deck (1). */
  const half = (u: number, k: number): number => {
    const up = clamp(k, 0, 1);
    const eb = lerp(ebW, ebD, up ** 1.6);
    const s = clamp((1 - u) / eb, 0, 1);
    const bow = 1 - (1 - s) ** lerp(1.75, 2.7, Math.max(full, up * 0.55));
    const es = k >= 0 ? lerp(0.24, 0.1, up) : lerp(0.24, 0.4, -k);
    const t = clamp(u / es, 0, 1);
    const wide = k >= 0 ? lerp(transom * 0.45, transom, up ** 0.6) : lerp(transom * 0.45, 0.02, clamp(-k * 1.6, 0, 1));
    const aft = wide + (1 - wide) * (1 - (1 - t) ** 2.1);
    const d = clamp(-k, 0, 1);
    const n = lerp(2.2, 9, Math.min(s, t));
    const bilge = (1 - d ** n) ** (1 / n);
    return (B / 2) * Math.min(bow, 1) * aft * bilge;
  };
  const cols = detail === 0 ? 15 : detail === 1 ? 26 : 44;
  const us = Array.from({ length: cols }, (_, i) => {
    const t = i / (cols - 1);
    // An Bug und Heck liegen die Spanten dichter.
    return 0.5 - 0.5 * Math.cos(Math.PI * t) * lerp(1, 0.72, Math.sin(Math.PI * t));
  });
  const cut = look.cut || detail === 0;
  const levels = detail === 0 ? [0, 0.12, 0.55, 1] : cut ? [0, 0.1, 0.13, 0.45, 0.75, 1] : [-1, -0.97, -0.9, -0.7, -0.4, 0, 0.1, 0.13, 0.45, 0.75, 1];
  const yOf = (u: number, k: number): number => (k < 0 ? k * T : k * deckAt(u));
  const hullTop = cls === 'kuehl' ? WHITE : look.hull;
  const tint = (row: number): string => {
    const k = levels[row];
    if (k < 0.1) return RED;
    if (detail && k < 0.13) return WHITE;
    return hullTop;
  };
  for (const side of [1, -1] as const) {
    const rows = levels.map((k) => us.map((u): V3 => [xAt(u, k), yOf(u, k), side * half(u, k)]));
    m.sheet(rows, tint, side < 0);
    // Heckspiegel
    for (let r = 0; r + 1 < levels.length; r++) {
      const [a, b] = [rows[r][0], rows[r + 1][0]];
      if (side > 0) m.quad([a[0], a[1], 0], a, b, [b[0], b[1], 0], tint(r));
      else m.quad([a[0], a[1], 0], [b[0], b[1], 0], b, a, tint(r));
    }
  }
  const deckTone = cls === 'tanker' || cls === 'gas' ? mix(DECK.rot, '#7f3b30', 0.4) : cls === 'kuehl' ? DECK.holz : modern > 0.5 ? DECK.gruen : cls === 'massengut' ? DECK.rot : DECK.holz;
  const inset = 0.985;
  for (let i = 0; i + 1 < us.length; i++) {
    const [u0, u1] = [us[i], us[i + 1]];
    const y0 = deckAt(u0) - 0.05;
    const y1 = deckAt(u1) - 0.05;
    m.quad([xAt(u0, 1), y0, -half(u0, 1) * inset], [xAt(u0, 1), y0, half(u0, 1) * inset], [xAt(u1, 1), y1, half(u1, 1) * inset], [xAt(u1, 1), y1, -half(u1, 1) * inset], deckTone);
  }
  /** Aufgesetztes Stück Bordwand mit eigenem Deck, etwa Back und Poop. */
  const raise = (u0: number, u1: number, h: number, color: string, top: string, open = 0): void => {
    const list = [u0, ...us.filter((u) => u > u0 + 0.004 && u < u1 - 0.004), u1];
    for (const side of [1, -1] as const) {
      const low = list.map((u): V3 => [xAt(u, 1), deckAt(u) - 0.02, side * half(u, 1)]);
      const high = list.map((u): V3 => [xAt(u, 1) + (u > 0.9 ? h * 0.22 * ((u - 0.9) / 0.1) : 0), deckAt(u) + h, side * (half(u, 1) + (u > 0.8 ? 0.012 * B * ((u - 0.8) / 0.2) : 0))]);
      m.sheet([low, high], () => color, side > 0);
      m.sheet([low, high], () => color, side < 0);
    }
    const y = (u: number): number => deckAt(u) + h - open;
    if (h - open > 0.3) {
      for (let i = 0; i + 1 < list.length; i++) {
        const [a, b] = [list[i], list[i + 1]];
        m.quad([xAt(a, 1), y(a), -half(a, 1)], [xAt(a, 1), y(a), half(a, 1)], [xAt(b, 1), y(b), half(b, 1)], [xAt(b, 1), y(b), -half(b, 1)], top);
      }
      for (const u of [u0, u1]) {
        const w = half(u, 1);
        const x = xAt(u, 1);
        if (u > 0.98 || w < 0.2) continue;
        m.quad([x, deckAt(u), w], [x, deckAt(u), -w], [x, y(u), -w], [x, y(u), w], color);
        m.quad([x, deckAt(u), -w], [x, deckAt(u), w], [x, y(u), w], [x, y(u), -w], color);
      }
    }
  };
  if (!cut) {
    // Ruder und Schraube, nur unter Wasser zu sehen
    m.box(-L / 2 + L * 0.018, -T * 0.94, 0, L * 0.022, T * 0.86, B * 0.02, RED);
    const px = -L / 2 + L * 0.048;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      const r = T * 0.33;
      const c: V3 = [px, -T * 0.6, 0];
      const p1: V3 = [px + r * 0.12, c[1] + Math.cos(a - 0.36) * r, Math.sin(a - 0.36) * r];
      const p2: V3 = [px - r * 0.12, c[1] + Math.cos(a + 0.36) * r, Math.sin(a + 0.36) * r];
      m.tri(c, p1, p2, BUFF);
      m.tri(c, p2, p1, BUFF);
    }
    if (has('wulst')) {
      const bx = xAt(1, -0.5);
      const r = T * 0.24;
      for (let i = 0; i < 8; i++) for (let j = 0; j < 12; j++) {
        const f = (a: number, b: number): V3 => {
          const t = (a / 8) * (Math.PI / 2);
          const w = (b / 12) * Math.PI * 2;
          return [bx - r + Math.sin(t) * r * 2.6, -T * 0.62 + Math.cos(t) * Math.sin(w) * r, Math.cos(t) * Math.cos(w) * r * 0.8];
        };
        m.quad(f(i, j), f(i, j + 1), f(i + 1, j + 1), f(i + 1, j), RED);
      }
    }
  }
  if (has('eis') && detail) {
    // Verstärkter Gürtel an der Wasserlinie
    for (const side of [1, -1] as const) {
      const list = us.filter((u) => u > 0.55);
      m.sheet([list.map((u): V3 => [xAt(u, 0.14) + 0.05, yOf(u, 0.14), side * (half(u, 0.14) + 0.12)]), list.map((u): V3 => [xAt(u, 0.24) + 0.05, yOf(u, 0.24), side * (half(u, 0.24) + 0.12)])], () => STEEL, side < 0);
    }
  }

  // ------------------------------------------------ Bauteile
  const H = 2.7;
  let topY = F;
  const out = { smoke: [0, 0, 0] as V3, mark: { x: 0, y: 0, z: 0, r: 0 }, flag: [0, 0, 0] as V3, fore: [0, 0, 0] as V3 };
  const see = (y: number): void => {
    if (y > topY) topY = y;
  };
  const wood = year < 1968 ? '#e9dfc6' : WHITE;
  const seg = detail === 0 ? 2 : 5;

  const panes: number[] = [];
  const windows = (x0: number, x1: number, w: number, y: number, front: boolean, round: number): void => {
    if (!detail) return;
    const step = detail === 2 ? 2.4 : 3.6;
    const sx = year < 1970 ? 0.42 : 0.7;
    const sy = year < 1970 ? 0.42 : 0.62;
    const n = Math.floor((x1 - round - x0 - 1) / step);
    for (let i = 0; i < n; i++) {
      const x = x0 + 1.2 + i * step;
      for (const s of [1, -1]) {
        const z = s * (w / 2 + 0.03);
        const a: V3 = [x, y + 1.15, z];
        const b: V3 = [x + sx, y + 1.15, z];
        const c: V3 = [x + sx, y + 1.15 + sy, z];
        const d: V3 = [x, y + 1.15 + sy, z];
        panes.push(m.pos.length);
        if (s > 0) m.quad(a, b, c, d, GLASS);
        else m.quad(b, a, d, c, GLASS);
      }
    }
    if (!front) return;
    const k = Math.floor((w - 2 * round) / step);
    for (let i = 0; i < k; i++) {
      const z = -((k - 1) * step) / 2 + i * step;
      panes.push(m.pos.length);
      m.quad([x1 + 0.03, y + 1.15, z + sx / 2], [x1 + 0.03, y + 1.15, z - sx / 2], [x1 + 0.03, y + 1.15 + sy, z - sx / 2], [x1 + 0.03, y + 1.15 + sy, z + sx / 2], GLASS);
    }
  };

  /** Deckshaus aus mehreren Stockwerken mit Brücke obenauf. Liefert die Höhe des Peildecks. */
  const house = (x0: number, x1: number, w: number, y0: number, decks: number, o: { bridge?: boolean; round?: number; step?: number; aft?: number } = {}): number => {
    let y = y0;
    let a = x0;
    let b = x1;
    let ww = w;
    const round = o.round ?? (year < 1968 ? Math.min(3.2, w * 0.28) : 0);
    for (let i = 0; i < decks; i++) {
      m.prism(plan(a, b, ww, round, seg), y, y + H, wood, i === decks - 1 ? DECK.grau : mix(wood, '#9a9484', 0.35));
      windows(a, b, ww, y, true, round);
      if (detail === 2) {
        // Reling
        for (const s of [1, -1]) m.box((a + b) / 2, y + H + 0.95, s * (ww / 2 - 0.08), b - a - round * 2, 0.07, 0.07, WHITE);
      }
      y += H;
      a += o.aft ?? (year < 1968 ? 1.1 : 0.15);
      b -= o.step ?? (year < 1968 ? 0.9 : 0.12);
      ww -= year < 1968 ? 0.7 : 0.2;
    }
    if (o.bridge !== false) {
      const len = Math.max(3.2, Math.min(6.5, (b - a) * 0.6));
      const wing = Math.min(B * (box || modern > 0.7 ? 1 : 0.96), Math.max(ww + 2.4, B * 0.9));
      m.box(b - len / 2 - 0.4, y, 0, len * 0.72, 0.25, wing, wood);
      for (const s of [1, -1]) {
        m.box(b - len / 2 - 0.4, y + 0.25, s * (wing / 2 - 0.1), len * 0.72, 1.05, 0.14, wood);
        m.box(b - 0.4 - (len * 0.28) / 2, y + 0.25, s * (ww / 2 + (wing - ww) / 4), 0.14, 1.05, (wing - ww) / 2, wood);
      }
      m.prism(plan(b - len, b, ww * 0.94, round * 0.8, seg), y, y + H, wood, DECK.grau);
      m.prism(plan(b - len * 0.86, b + 0.07, ww * 0.94 + 0.14, round * 0.8, seg), y + 1.12, y + 2.05, GLASS, GLASS);
      y += H;
      see(y);
      // Antennenmast
      const mx = b - len * 0.62;
      const mh = clamp(L * 0.055, 3.4, 13);
      m.rod([mx, y, 0], [mx, y + mh, 0], 0.18 + L * 0.0008, 0.09, detail ? 6 : 3, wood);
      m.box(mx, y + mh * 0.62, 0, 0.2, 0.18, mh * 0.55, wood);
      if (year > 1950) m.box(mx + 0.5, y + mh * 0.72, 0, 0.35, 0.22, clamp(mh * 0.42, 1.4, 4), STEEL);
      if (has('bruecke')) {
        m.ball(mx - 1.6, y + 1.5, ww * 0.2, 1, detail ? 10 : 6, WHITE);
        m.box(mx + 0.5, y + mh * 0.9, 0, 0.35, 0.2, clamp(mh * 0.34, 1.2, 3), STEEL);
      }
      see(y + mh);
      out.flag = [mx, y + mh, 0];
    }
    return y;
  };

  const funnel = (x: number, y: number, h: number, len: number, wid: number, z = 0): void => {
    const lean = year < 1972 ? -h * 0.16 : 0;
    const n = detail === 0 ? 8 : 16;
    const ring = (t: number, k = 1): [number, number][] => Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      // Moderne Schornsteine sind eckiger als die Dampferschlote.
      const p = year > 1975 ? 0.45 : 0.9;
      const c = Math.cos(a);
      const s = Math.sin(a);
      return [x + lean * t + Math.sign(c) * Math.abs(c) ** p * (len / 2) * k, z + Math.sign(s) * Math.abs(s) ** p * (wid / 2) * k];
    });
    const bands: [number, number, string][] = [[0, 0.34, look.a], [0.34, 0.72, look.b], [0.72, 0.86, look.a], [0.86, 1, DARK]];
    for (const [t0, t1, color] of bands) {
      const lo = ring(t0, 1 - t0 * 0.08);
      const hi = ring(t1, 1 - t1 * 0.08);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        m.quad([lo[j][0], y + h * t0, lo[j][1]], [lo[i][0], y + h * t0, lo[i][1]], [hi[i][0], y + h * t1, hi[i][1]], [hi[j][0], y + h * t1, hi[j][1]], color);
      }
    }
    const cap = ring(1, 0.92);
    for (let i = 0; i < n; i++) m.tri([x + lean, y + h - 0.1, z], [cap[(i + 1) % n][0], y + h, cap[(i + 1) % n][1]], [cap[i][0], y + h, cap[i][1]], '#111315');
    if (detail) for (const k of [-0.22, 0.12]) m.rod([x + lean + len * k, y + h - 0.2, z], [x + lean + len * k - 0.3, y + h + h * 0.14, z], wid * 0.09, wid * 0.08, 8, DARK);
    see(y + h);
    out.smoke = [x + lean, y + h, z];
    out.mark = { x: x + lean * 0.53, y: y + h * 0.53, z: Math.abs(z) + (wid / 2) * 0.97, r: Math.min(h * 0.17, len * 0.3) };
  };

  const hatch = (x0: number, x1: number, w: number, y: number, color: string, h = 1.1): void => {
    m.box((x0 + x1) / 2, y, 0, x1 - x0, h, w, STEEL, { top: color });
    if (detail) {
      const n = Math.max(2, Math.round((x1 - x0) / 3.2));
      for (let i = 1; i < n; i++) m.box(lerp(x0, x1, i / n), y + h, 0, 0.16, 0.14, w, mix(color, DARK, 0.35));
    }
  };
  const mast = (x: number, y: number, h: number, boom: number, both: boolean, tone = BUFF): void => {
    const s = detail ? 7 : 4;
    const r = 0.22 + h * 0.012;
    const portal = h > 9 && B > 13;
    // Das vordere Topplicht hängt tiefer als das achtere über der Brücke, daran erkennt man nachts, wohin ein Schiff fährt.
    // Bei Portalmasten sitzt es am Quersteg zwischen den Pfosten, sonst vorn am Mast.
    if (x > out.fore[0]) out.fore = [x + (portal ? 0 : 0.5), Math.min(y + h * (portal ? 0.9 : 1), out.flag[1] - 4), 0];
    if (portal) {
      // Portalmast mit Quersteg
      const z = B * 0.16;
      for (const k of [1, -1]) m.rod([x, y, k * z], [x, y + h, k * z * 0.9], r, r * 0.7, s, tone);
      m.box(x, y + h * 0.86, 0, 0.7, 0.5, z * 1.9, tone);
    } else m.rod([x, y, 0], [x, y + h, 0], r, r * 0.6, s, tone);
    for (const dir of both ? [1, -1] : [1]) for (const k of [1, -1]) {
      const z = portal ? B * 0.16 : 0.8;
      m.rod([x + dir * 0.5, y + 1.4, k * z], [x + dir * boom, y + 1.4 + boom * 0.42, k * z * 0.65], r * 0.5, r * 0.35, detail ? 5 : 3, tone);
      if (detail) m.rod([x, y + h * 0.95, k * z * 0.9], [x + dir * boom, y + 1.4 + boom * 0.42, k * z * 0.65], 0.045, 0.045, 3, DARK);
    }
    see(y + h);
  };
  const crane = (x: number, y: number, h: number, jib: number, turn: number, z = 0): void => {
    const tone = mix(BUFF, WHITE, 0.35);
    m.rod([x, y, z], [x, y + h, z], B * 0.045 + 0.35, B * 0.04 + 0.3, detail ? 10 : 6, tone);
    m.box(x, y + h, z, 3 + B * 0.04, 3.2, 2.6 + B * 0.03, tone, { turn });
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const tip: V3 = [x + c * jib, y + h + 1.6 + jib * 0.12, z + s * jib];
    for (const k of [0.8, -0.8]) m.rod([x - s * k, y + h + 0.8, z + c * k], [tip[0] - s * k * 0.4, tip[1], tip[2] + c * k * 0.4], 0.34, 0.24, detail ? 5 : 3, tone);
    if (detail) m.rod([x, y + h + 4.6, z], tip, 0.06, 0.06, 3, DARK);
    see(y + h + 4);
  };
  const boats = (x: number, y: number, w: number): void => {
    if (!detail) return;
    for (const s of [1, -1]) {
      m.ball(x, y + 0.9, s * (w / 2 + 0.7), 1.05, 8, year < 1986 ? WHITE : '#d2571f', -1, 0.62);
      m.ball(x + 1.6, y + 0.9, s * (w / 2 + 0.7), 1.05, 8, year < 1986 ? WHITE : '#d2571f', -1, 0.62);
    }
  };

  const X = (u: number): number => xAt(u, 1);
  const back = clamp(T * 0.24, 1.5, 3.4);
  /** Einfacher Mast auf der Back. */
  const post = (u: number, h: number, r: number, tone: string): void => {
    out.fore = [X(u), deckAt(u) + back + h, 0];
    m.rod([X(u), deckAt(u) + back, 0], out.fore, r, r / 2, 6, tone);
  };
  const jackstaff = (h = 3): void => {
    if (detail) m.rod([X(0.985), deckAt(0.985) + h, 0], [X(0.985), deckAt(0.985) + h + L * 0.028 + 2, 0], 0.09, 0.05, 4, WHITE);
  };

  // ------------------------------------------------ Schiffstypen
  if (cls === 'kuemo') {
    raise(0.9, 1, back, hullTop, deckTone, 0.7);
    raise(0, 0.23, 1.6, hullTop, deckTone, 0.5);
    const y = deckAt(0.1) + 1.1;
    const w = B * 0.72;
    const top = house(X(0.045), X(0.2), w, y, L > 70 ? 2 : 1, { round: year < 1970 ? 1.4 : 0 });
    funnel(X(0.075), y + H * (L > 70 ? 2 : 1), Math.max(2.6, top - y - H * 0.3), 2.6 + L * 0.012, 1.9 + L * 0.008);
    boats(X(0.08), y + H, w);
    const cut = L > 62 ? [[0.25, 0.54], [0.58, 0.87]] : [[0.26, 0.86]];
    for (const [a, b] of cut) hatch(X(a), X(b), B * 0.62, F - 0.05, year < 1972 ? '#8f8a72' : '#58756a', 1.2);
    if (has('kraene')) for (const u of [0.42, 0.72]) crane(X(u), F, 5.5, L * 0.18, u < 0.5 ? 0.1 : Math.PI - 0.1, -B * 0.4);
    else if (year < 1978) {
      mast(X(0.885), deckAt(0.885) + 0.2, L * 0.15 + 2, -L * 0.22, false);
      if (cut.length > 1) mast(X(0.56), F, L * 0.16 + 2, L * 0.17, true);
      else mast(X(0.245), F + 0.4, L * 0.16 + 1.5, L * 0.22, false);
    } else post(0.93, 5, 0.19, WHITE);
  } else if (cls === 'stueckgut') {
    raise(0.89, 1, back, hullTop, deckTone, 0.8);
    const aft = year > 1964;
    const yd = F - 0.05;
    const w = B * 0.86;
    if (!aft) {
      raise(0, 0.14, back, hullTop, deckTone, 0.6);
      const y0 = F;
      const top = house(X(0.42), X(0.575), w, y0, clamp(Math.round(L / 48), 2, 3), { round: 3 });
      funnel(X(0.45), top - H * 1.1, 5.2 + L * 0.016, 4 + L * 0.013, 3.2 + L * 0.008);
      boats(X(0.44), y0 + H * 2, w * 0.9);
      house(X(0.05), X(0.11), B * 0.4, deckAt(0.08) + back - 0.6, 1, { bridge: false });
    } else {
      raise(0, 0.17, back * 0.8, hullTop, deckTone, 0.6);
      const top = house(X(0.17), X(0.285), w, F, clamp(Math.round(L / 36), 3, 5), { round: year < 1972 ? 2 : 0 });
      funnel(X(0.195), top - H * 1.4, 6 + L * 0.015, 5 + L * 0.014, 3.6 + L * 0.008);
      boats(X(0.19), F + H * 2, w * 0.95);
    }
    const bays: [number, number][] = aft ? [[0.04, 0.155], [0.31, 0.44], [0.47, 0.6], [0.63, 0.75], [0.78, 0.875]] : [[0.155, 0.265], [0.295, 0.405], [0.6, 0.7], [0.73, 0.82], [0.845, 0.885]];
    for (const [a, b] of bays) hatch(X(a), X(b), B * 0.44, deckAt((a + b) / 2) - 0.05 + (aft && a < 0.1 ? back * 0.4 : 0), year < 1970 ? '#8f8a72' : '#58756a');
    const cranes = has('kraene') || year > 1974;
    const spots = aft ? [0.455, 0.615, 0.765] : [0.28, 0.715];
    for (const [i, u] of spots.entries()) {
      if (cranes) crane(X(u), yd, 8 + L * 0.03, L * 0.125, i % 2 ? Math.PI - 0.06 : 0.06, 0);
      else mast(X(u), yd, 11 + L * 0.05, L * 0.105, true);
    }
    if (!cranes) mast(X(0.833), deckAt(0.833), 9 + L * 0.045, -L * 0.09, false);
    else post(0.92, 9, 0.3, BUFF);
  } else if (cls === 'kuehl') {
    raise(0.84, 1, back, WHITE, deckTone, 0.7);
    raise(0, 0.12, back * 0.8, WHITE, deckTone, 0.6);
    const w = B * 0.88;
    const top = house(X(0.26), X(0.42), w, F, 4, { round: year < 1975 ? 4 : 0.6 });
    funnel(X(0.3), top - H * 1.3, 6.5 + L * 0.018, 6 + L * 0.02, 3.4 + L * 0.008);
    boats(X(0.29), F + H * 2, w * 0.95);
    for (const [a, b] of [[0.13, 0.235], [0.45, 0.56], [0.6, 0.7], [0.74, 0.82]]) hatch(X(a), X(b), B * 0.4, deckAt((a + b) / 2) - 0.05, '#b9b5a4');
    for (const u of [0.248, 0.58, 0.72]) {
      if (has('kraene') || year > 1980) crane(X(u), F, 7 + L * 0.02, L * 0.1, u > 0.65 ? Math.PI - 0.06 : 0.06);
      else mast(X(u), F, 10 + L * 0.04, L * 0.1, true, WHITE);
    }
  } else if (cls === 'massengut') {
    raise(0.93, 1, back, hullTop, deckTone, 0.8);
    const w = B * 0.78;
    const decks = clamp(Math.round(3 + spec.tdw / 45_000), 3, 6);
    const len = clamp(L * 0.075, 9, 17);
    const x1 = X(0.055) + len + 5;
    const top = house(x1 - len, x1, w, F, decks);
    funnel(X(0.05), F + H, top - F - H * 1.2, 6 + B * 0.09, 4 + B * 0.06);
    boats(x1 - len * 0.7, F + H * 2, w);
    const n = clamp(Math.round((L * 0.78) / 25), 4, 9);
    const u0 = (x1 + 4 + L / 2) / L;
    const cranes = has('kraene');
    for (let i = 0; i < n; i++) {
      const a = lerp(u0, 0.915, i / n);
      const b = lerp(u0, 0.915, (i + 0.72) / n);
      hatch(X(a), X(b), B * 0.52, F - 0.05, year > 1980 ? '#6d3a31' : '#66726b', 1.5);
      if (cranes && i % 2 === 1) crane(X(lerp(u0, 0.915, (i - 0.14) / n)), F, 9 + B * 0.1, L * 0.11, (i >> 1) % 2 ? Math.PI : 0);
    }
    post(0.955, 7, 0.32, BUFF);
  } else if (cls === 'tanker') {
    raise(0.93, 1, back, hullTop, deckTone, 0.7);
    raise(0, 0.2, back * (year < 1967 ? 1 : 0.6), hullTop, deckTone, 0.6);
    const yd = F + back * (year < 1967 ? 0.75 : 0.35);
    const w = B * 0.76;
    if (year < 1967) {
      // Brücke mittschiffs, Maschine achtern, dazwischen der Laufsteg
      const a = house(X(0.05), X(0.19), w * 0.95, yd, 2, { bridge: false });
      funnel(X(0.1), a - 0.3, 7 + L * 0.016, 5 + L * 0.014, 3.8 + L * 0.008);
      boats(X(0.08), a - H, w * 0.9);
      house(X(0.5), X(0.57), w * 0.9, F + 2.4, 2);
      m.box((X(0.2) + X(0.93)) / 2, F + 2.3, B * 0.05, X(0.93) - X(0.2), 0.25, 1.4, STEEL);
      if (detail) for (let x = X(0.21); x < X(0.92); x += 9) m.rod([x, F, B * 0.05], [x, F + 2.3, B * 0.05], 0.12, 0.12, 4, STEEL);
      out.smoke = [out.smoke[0], out.smoke[1], 0];
    } else {
      const len = clamp(L * 0.07, 10, 18);
      const top = house(X(0.09), X(0.09) + len, w, yd, clamp(Math.round(4 + spec.tdw / 90_000), 4, 7));
      funnel(X(0.055), yd, top - yd - H * 0.8, 6 + B * 0.08, 4.4 + B * 0.06);
      boats(X(0.1), yd + H * 2, w);
    }
    // Rohrleitungen und Ladegeschirr mittschiffs
    const p0 = year < 1967 ? 0.21 : 0.19;
    for (const z of detail ? [-1.5, -0.5, 0.5, 1.5] : [0]) m.rod([X(p0), F + 0.9, z * 1.3 + B * 0.16], [X(0.9), F + 0.9, z * 1.3 + B * 0.16], detail ? 0.32 : 0.9, detail ? 0.32 : 0.9, detail ? 6 : 4, '#a3a89f');
    const mid = year < 1967 ? 0.42 : 0.53;
    for (const k of [-1, 0, 1]) m.rod([X(mid) + k * 2.2, F + 1.4, -B * 0.42], [X(mid) + k * 2.2, F + 1.4, B * 0.42], 0.42, 0.42, detail ? 7 : 4, '#a3a89f');
    for (const s of [1, -1]) {
      m.rod([X(mid + 0.02), F, s * B * 0.22], [X(mid + 0.02), F + 9 + B * 0.1, s * B * 0.22], 0.5, 0.36, detail ? 7 : 4, BUFF);
      m.rod([X(mid + 0.02), F + 3, s * B * 0.22], [X(mid + 0.02) + 10 + B * 0.12, F + 6, s * B * 0.22], 0.28, 0.2, 4, BUFF);
    }
    see(F + 9 + B * 0.1);
    post(0.955, 8, 0.32, BUFF);
  } else if (box) {
    raise(0.915, 1, back, hullTop, deckTone, 0.8);
    const twin = spec.tdw > 110_000 && year > 2007;
    const tiers = clamp(Math.round(curve([4000, 2, 14_000, 3, 45_000, 5, 90_000, 7, 160_000, 8, 280_000, 10], spec.tdw)), 2, 10);
    const decks = Math.max(3, Math.ceil((tiers * 2.6 + 3.4) / H));
    const len = clamp(L * 0.045, 8, 15);
    const at = twin ? 0.66 : year < 1974 && spec.tdw < 26_000 ? 0.12 : 0.21;
    const top = house(X(at), X(at) + len, B * (twin ? 0.94 : 0.9), F, decks, { round: 0 });
    let engine = X(at) - 3 - B * 0.05;
    if (twin) {
      engine = X(0.24);
      m.box(engine + 3, F, 0, 12, tiers * 2.6 * 0.8, B * 0.5, wood);
    }
    funnel(engine, F, twin ? tiers * 2.6 + 7 : Math.max(8, top - F - H), 6 + B * 0.07, 4 + B * 0.09);
    boats(X(at) + len * 0.3, F + H * 2, B * 0.9);
    const across = Math.max(4, Math.floor((B - 1.2) / 2.5));
    const bay = 13.4;
    // Die Kisten stehen Wand an Wand, denn schmale Fugen flimmern aus der Ferne. Damit gleichfarbige Nachbarn nicht zu
    // einem Block verschmelzen, gibt es jede Farbe in drei Helligkeiten.
    const color = (): string => mix(rand() < 0.3 ? look.a : BOXES[Math.floor(rand() * BOXES.length)], DARK, Math.floor(rand() * 3) * 0.11);
    const stack = (x: number, u: number): void => {
      // Bug und Heck laufen spitz zu, und das Deck steigt an. Es zählt also die engere und die höhere Kante der Bucht.
      const ends = [u - bay / 2 / L, u + bay / 2 / L];
      const w = Math.min(across, ...ends.map((e) => Math.floor((half(e, 1) * 2 - 1.2) / 2.5)));
      if (w < 3) return;
      const foot = Math.min(...ends.map(deckAt)) - 0.05;
      const cy = Math.max(...ends.map(deckAt)) + 1.6;
      m.box(x, foot, 0, bay - 1.1, cy - 0.15 - foot, w * 2.5, STEEL, { top: '#4c5355' });
      const lim = clamp(u > 0.8 ? tiers * (1 - (u - 0.8) * 2.4) : tiers, 1, tiers);
      if (detail === 0) {
        const parts = Math.min(5, Math.ceil(w / 3));
        for (let i = 0; i < parts; i++) {
          const h = Math.round(lim * look.load * lerp(0.75, 1.05, rand()));
          if (h < 1) continue;
          const zw = (w * 2.5) / parts;
          m.box(x, cy, -w * 1.25 + zw * (i + 0.5), bay - 1.2, Math.min(h, lim) * 2.6, zw * 0.97, color(), { top: color() });
        }
        return;
      }
      for (let i = 0; i < w; i++) {
        const h = Math.min(Math.round(lim), Math.round(lim * look.load * lerp(0.8, 1.08, rand())));
        for (let t = 0; t < h; t++) {
          // Im Inneren des Stapels sieht niemand die Farben.
          if (t < h - 1 && i > 0 && i < w - 1 && detail < 2) continue;
          m.box(x, cy + t * 2.6, -w * 1.25 + 2.5 * (i + 0.5), 12.2, 2.6, 2.5, color());
        }
      }
      see(cy + lim * 2.6);
    };
    // Die vorderste Bucht endet vor der Back.
    for (let x = X(0.912) - bay / 2; x > X(0.02) + bay / 2; x -= bay + 0.5) {
      const u = (x + L / 2) / L;
      const inHouse = x - bay / 2 < X(at) + len + 1 && x + bay / 2 > Math.min(engine - 5, X(at) - 1);
      const inStack = twin && Math.abs(x - engine - 2) < bay / 2 + 8;
      if ((twin ? x - bay / 2 < X(at) + len + 1 && x + bay / 2 > X(at) - 1 : inHouse) || inStack) continue;
      stack(x, u);
    }
    if (has('kraene')) for (const u of [0.45, 0.72]) crane(X(u), F, tiers * 2.6 + 6, L * 0.12, 0.05, -B * 0.42);
    post(0.95, 8, 0.32, WHITE);
  } else if (cls === 'auto') {
    // Der Kasten ist das halbe Schiff
    const list = us.filter((u) => u >= 0);
    const paint = hullTop;
    const w = (u: number): number => Math.min(half(u, 1), B / 2);
    const low = (u: number): number => deckAt(u) - 0.02;
    const nose = 0.965;
    const pts = list.filter((u) => u <= nose);
    for (const s of [1, -1] as const) {
      const rows = [0, 0.5, 0.52, 0.9, 1].map((k) => pts.map((u): V3 => [X(u) - (u > 0.9 ? k * (u - 0.9) * L * 0.16 : 0), low(u) + wall * k, s * (w(u) * (1 - (u > 0.86 ? k * 0.05 : 0)))]));
      m.sheet(rows, (r) => (r === 1 ? look.a : r < 1 ? paint : WHITE), s < 0);
      const [lo, hi] = [rows[0][0], rows[4][0]];
      if (s > 0) m.quad([lo[0], lo[1], 0], lo, hi, [hi[0], hi[1], 0], WHITE);
      else m.quad([lo[0], lo[1], 0], [hi[0], hi[1], 0], hi, lo, WHITE);
      const e = pts.length - 1;
      const [fl, fh] = [rows[0][e], rows[4][e]];
      if (s > 0) m.quad([fl[0], fl[1], 0], [fh[0], fh[1], 0], fh, fl, WHITE);
      else m.quad([fl[0], fl[1], 0], fl, fh, [fh[0], fh[1], 0], WHITE);
    }
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, b] = [pts[i], pts[i + 1]];
      const xa = X(a) - (a > 0.9 ? (a - 0.9) * L * 0.16 : 0);
      const xb = X(b) - (b > 0.9 ? (b - 0.9) * L * 0.16 : 0);
      m.quad([xa, low(a) + wall, -w(a)], [xa, low(a) + wall, w(a)], [xb, low(b) + wall, w(b)], [xb, low(b) + wall, -w(b)], DECK.gruen);
    }
    raise(0.93, 1, 1.6, hullTop, deckTone, 1.4);
    const yt = F + wall;
    house(X(0.8), X(0.9), B * 0.8, yt, 1, { round: 0 });
    funnel(X(0.13), yt, 6 + B * 0.12, 5 + B * 0.08, 3.6 + B * 0.07, B * 0.22);
    for (let u = 0.2; u < 0.78; u += 0.07) for (const s of [1, -1]) m.box(X(u), yt, s * B * 0.33, 2.2, 1.6, 2.2, STEEL);
    // Die Brücke steht vorn, also gehört das zweite Topplicht nach achtern und höher.
    out.fore = [X(0.17), out.flag[1] + 1, 0];
    m.rod([X(0.17), yt, 0], out.fore, 0.42, 0.18, 6, WHITE);
    // Heckrampe
    m.box(-L / 2 - 0.3, F * 0.7, B * 0.2, 0.7, wall * 0.62, B * 0.3, STEEL);
  } else {
    // Gastanker: erst Kugeln, später der glatte Rücken der Membrantanks
    raise(0.93, 1, back, hullTop, deckTone, 0.8);
    const w = B * 0.82;
    const len = clamp(L * 0.065, 11, 18);
    const moss = year < 1996;
    const n = spec.tdw > 50_000 ? 5 : 4;
    const x0 = X(0.17) + 4;
    const pitch = (X(0.93) - x0) / n;
    const r = Math.min(B * 0.43, pitch * 0.47);
    const top = house(X(0.17) - len, X(0.17), w, F, Math.ceil((moss ? r * 1.25 + 5 : 11) / H) + 1, { round: 0 });
    funnel(X(0.055), F, top - F - H, 6 + B * 0.08, 4.4 + B * 0.07);
    boats(X(0.17) - len * 0.6, F + H * 2, w);
    if (moss) {
      for (let i = 0; i < n; i++) {
        const x = x0 + pitch * (i + 0.5);
        m.rod([x, F - 0.5, 0], [x, F + r * 0.34, 0], r * 1.03, r * 1.03, detail ? 28 : 12, STEEL);
        m.ball(x, F + r * 0.3, 0, r, detail ? 28 : 12, year < 1982 ? '#dcd6c4' : '#c2642c', -0.05);
      }
      m.box((x0 + X(0.93)) / 2, F + r * 1.32, 0, X(0.93) - x0 - r, 0.35, 2, STEEL);
      see(F + r * 1.4);
    } else {
      const h = 7 + B * 0.06;
      m.prism(plan(x0, X(0.925), B * 0.84, B * 0.12, 3), F - 0.05, F + h * 0.55, hullTop, deckTone);
      m.prism(plan(x0, X(0.915), B * 0.62, B * 0.1, 3), F + h * 0.55, F + h, hullTop, deckTone);
      for (const z of [-1, 1]) m.rod([x0, F + h + 0.8, z * 2], [X(0.9), F + h + 0.8, z * 2], 0.5, 0.5, detail ? 7 : 4, '#b7bbb4');
      for (let i = 0; i < 4; i++) m.rod([lerp(x0, X(0.9), (i + 0.6) / 4), F + h, B * 0.1], [lerp(x0, X(0.9), (i + 0.6) / 4), F + h + 9, B * 0.1], 0.4, 0.3, 6, STEEL);
      see(F + h + 9);
    }
  }
  if (!out.fore[1]) post(0.955, 4 + L * 0.025, 0.3, WHITE);
  jackstaff(back);

  const rotors: V3[] = [];
  if (has('segel')) {
    const n = clamp(Math.round(L / 75), 1, 4);
    const y = cls === 'auto' ? F + wall : F;
    for (let i = 0; i < n; i++) rotors.push([X(lerp(cls === 'auto' ? 0.25 : 0.36, cls === 'auto' ? 0.68 : 0.88, n > 1 ? i / (n - 1) : 0.6)), y, (cls === 'auto' ? 0 : B * 0.4) * (i % 2 ? 1 : -1)]);
    const h = 13 + L * 0.055;
    const r = 1.4 + L * 0.0055;
    for (const [x, yy, z] of rotors) {
      m.rod([x, yy, z], [x, yy + 1.6, z], r * 1.15, r * 1.05, 12, STEEL);
      if (!detail) {
        m.rod([x, yy + 1.6, z], [x, yy + 1.6 + h, z], r, r, 8, WHITE);
        m.rod([x, yy + 1.6 + h, z], [x, yy + 2 + h, z], r * 1.4, r * 1.4, 8, WHITE, true);
      }
      see(yy + h + 2);
    }
  }
  const nu = 0.93;
  // Auf langen Schiffen ist die Schrift größer, damit man sie in der Szene noch lesen kann.
  const letter = Math.min(Math.max(F * 0.24, L * 0.0103, 0.8), F * 0.5);
  const under = Math.max(deckAt(nu) * 0.2, letter * 0.7);
  return {
    geometry: m.build(), length: L, beam: B, draft: T, side: F, top: topY, smoke: out.smoke, mark: out.mark, flag: out.flag, fore: out.fore,
    ensign: [-L / 2 + 0.4, deckAt(0) + back * 0.6, 0],
    name: { x: xAt(nu, 0.8), h: letter, line: (x) => deckAt(x / L + 0.5) - under },
    rotors, panes, triangles: m.pos.length / 9,
  };
}

/** Schlüssel für gleiche Modelle, damit jedes nur einmal gebaut wird. */
export const lookKey = (l: ShipLook): string => [l.spec.cls, l.spec.tdw, l.spec.engine, l.spec.extras.join('+'), Math.round(l.built), l.a, l.b, l.hull, Math.round(l.load * 4), l.seed % 7, l.cut ? 1 : 0].join('|');

export const classTone = (cls: ShipSpec['cls']): string => (SHIP_CLASS[cls].holds.includes('T') ? '#7f3b30' : '#5d7466');
