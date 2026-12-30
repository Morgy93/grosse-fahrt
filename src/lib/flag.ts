import type { Livery } from '../sim/types.ts';

/**
 * Hausflaggen: Muster und Zeichen als Pfade in einem Feld von 300 × 200.
 * Oberfläche (SVG) und 3D-Modelle (Leinwand) zeichnen aus derselben Quelle.
 */
export interface Shape {
  d: string;
  fill: string;
  /** Verschiebung und Maßstab, für die Zeichen. */
  x?: number;
  y?: number;
  s?: number;
}

export const FLAG_W = 300;
export const FLAG_H = 200;

const n = (v: number): string => String(Math.round(v * 100) / 100);
const poly = (pts: readonly (readonly [number, number])[]): string => `M${pts.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}Z`;
const rect = (x: number, y: number, w: number, h: number): string => `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}Z`;
/** Kreis, mit `hole` in Gegenrichtung als Loch. */
const disc = (cx: number, cy: number, r: number, hole = false): string => `M${n(cx - r)} ${n(cy)}a${n(r)} ${n(r)} 0 1 ${hole ? 0 : 1} ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 ${hole ? 0 : 1} ${n(-2 * r)} 0Z`;
const polar = (a: number, r: number): [number, number] => [Math.sin((a * Math.PI) / 180) * r, -Math.cos((a * Math.PI) / 180) * r];
const burst = (points: number, outer: number, inner: number, turn = 0): string => poly(Array.from({ length: points * 2 }, (_, i) => polar(turn + (i * 180) / points, i % 2 ? inner : outer)));

export interface FlagPattern {
  name: string;
  draw: (a: string, b: string) => Shape[];
  /** Mitte und Größe des Zeichens. */
  at: readonly [number, number, number];
}

export const PATTERNS: readonly FlagPattern[] = [
  { name: 'Einfarbig', draw: (a) => [{ d: rect(0, 0, 300, 200), fill: a }], at: [150, 100, 1.35] },
  { name: 'Drei Bahnen', draw: (a, b) => [{ d: rect(0, 0, 300, 200), fill: a }, { d: rect(0, 50, 300, 100), fill: b }], at: [150, 100, 0.86] },
  { name: 'Kreuz', draw: (a, b) => [{ d: rect(0, 0, 300, 200), fill: a }, { d: rect(84, 0, 52, 200) + rect(0, 74, 300, 52), fill: b }], at: [225, 37, 0.58] },
  { name: 'Schrägkreuz', draw: (a, b) => [{ d: rect(0, 0, 300, 200), fill: a }, { d: poly([[0, 0], [42, 0], [300, 172], [300, 200], [258, 200], [0, 28]]) + poly([[300, 0], [300, 28], [42, 200], [0, 200], [0, 172], [258, 0]]), fill: b }], at: [150, 100, 0.62] },
  { name: 'Schräg geteilt', draw: (a, b) => [{ d: rect(0, 0, 300, 200), fill: a }, { d: poly([[300, 0], [300, 200], [0, 200]]), fill: b }], at: [150, 100, 1.05] },
  { name: 'Raute', draw: (a, b) => [{ d: rect(0, 0, 300, 200), fill: a }, { d: poly([[150, 6], [294, 100], [150, 194], [6, 100]]), fill: b }], at: [150, 100, 0.95] },
  { name: 'Rahmen', draw: (a, b) => [{ d: rect(0, 0, 300, 200), fill: a }, { d: rect(30, 30, 240, 140), fill: b }], at: [150, 100, 1.1] },
  { name: 'Zwei Bahnen', draw: (a, b) => [{ d: rect(0, 0, 300, 100), fill: a }, { d: rect(0, 100, 300, 100), fill: b }], at: [150, 100, 1.2] },
  { name: 'Geviert', draw: (a, b) => [{ d: rect(0, 0, 300, 200), fill: b }, { d: rect(0, 0, 150, 100) + rect(150, 100, 150, 100), fill: a }], at: [150, 100, 1.1] },
  { name: 'Scheibe', draw: (a, b) => [{ d: rect(0, 0, 300, 200), fill: a }, { d: disc(150, 100, 74), fill: b }], at: [150, 100, 1.08] },
  { name: 'Drei Säulen', draw: (a, b) => [{ d: rect(0, 0, 300, 200), fill: a }, { d: rect(82, 0, 136, 200), fill: b }], at: [150, 100, 1.18] },
  { name: 'Keil', draw: (a, b) => [{ d: rect(0, 0, 300, 200), fill: a }, { d: poly([[0, 0], [170, 100], [0, 200]]), fill: b }], at: [56, 100, 0.8] },
];

export interface FlagSymbol {
  name: string;
  d: string;
}

/** Zeichen im Feld von −50 bis 50. */
export const SYMBOLS: readonly FlagSymbol[] = [
  { name: 'Ohne Zeichen', d: '' },
  { name: 'Anker', d: `${disc(0, -37, 11)}${disc(0, -37, 5, true)}${rect(-5, -28, 10, 62)}${rect(-21, -21, 42, 8)}M-42 6L-22 12L-28 17C-24 28 -14 35 0 36C14 35 24 28 28 17L22 12L42 6L42 28L36 23C30 38 16 47 0 49C-16 47 -30 38 -36 23L-42 28Z` },
  { name: 'Stern', d: burst(5, 48, 19) },
  { name: 'Steuerrad', d: `${disc(0, 0, 33)}${disc(0, 0, 23, true)}${disc(0, 0, 10)}${Array.from({ length: 8 }, (_, i) => { const a = i * 45; const p = (r: number, w: number): [number, number] => { const [x, y] = polar(a, r); const [u, v] = polar(a + 90, w); return [x + u, y + v]; }; return poly([p(8, -2.6), p(49, -3.6), p(49, 3.6), p(8, 2.6)]); }).join('')}` },
  { name: 'Möwe', d: 'M-49 -12C-36 -24 -18 -22 -5 -3C-2 -6 3 -7 7 -4C17 -24 33 -31 49 -26C36 -22 24 -9 17 9C12 20 -1 23 -12 18L-21 21L-16 12C-20 4 -28 -9 -49 -12Z' },
  { name: 'Wellen', d: [-26, 0, 26].map((y) => `M-48 ${y + 4}C-40 ${y - 12} -28 ${y - 12} -16 ${y}C-8 ${y + 8} 0 ${y + 8} 8 ${y}C20 ${y - 12} 32 ${y - 12} 48 ${y - 2}L48 ${y + 8}C34 ${y - 2} 24 ${y - 1} 14 ${y + 8}C2 ${y + 19} -12 ${y + 18} -22 ${y + 9}C-32 ${y - 1} -40 ${y + 1} -48 ${y + 14}Z`).join('') },
  { name: 'Ölzweig', d: `M-4 48C-10 20 -4 -10 14 -40L19 -37C3 -8 -2 20 2 48Z${([[-8, 30, -62], [-10, 8, -58], [-4, -13, -48], [3, 28, 62], [3, 6, 66], [10, -14, 74]] as const).map(([x, y, a]) => { const [ux, uy] = polar(a, 30); const [vx, vy] = polar(a + 90, 9); return `M${x} ${y}Q${n(x + ux * 0.5 + vx)} ${n(y + uy * 0.5 + vy)} ${n(x + ux)} ${n(y + uy)}Q${n(x + ux * 0.5 - vx)} ${n(y + uy * 0.5 - vy)} ${x} ${y}Z`; }).join('')}M14 -36Q8 -46 20 -50Q26 -42 14 -36Z` },
  { name: 'Sonne', d: `${disc(0, 0, 21)}${Array.from({ length: 12 }, (_, i) => { const a = i * 30; return poly([polar(a - 7, 26), polar(a, i % 2 ? 41 : 49), polar(a + 7, 26)]); }).join('')}` },
  { name: 'Leuchtturm', d: 'M-12 -26h24v8h-24ZM-10 -29V-37L0 -47L10 -37V-29ZM-13 -14H13L16 6H-16ZM-17 11H17L20 30H-20ZM-26 35H26V46H-26ZM17 -36L47 -46V-32L17 -31ZM-17 -36L-47 -46V-32L-17 -31Z' },
  { name: 'Hering', d: `M-47 -17C-36 -10 -31 -5 -27 0C-14 -19 8 -24 26 -17C38 -12 45 -5 49 1C44 8 36 15 25 19C8 24 -14 19 -27 0C-31 6 -37 12 -47 18C-41 6 -41 -6 -47 -17Z${disc(33, -4, 3.4, true)}` },
  { name: 'Kleeblatt', d: `${disc(0, -22, 19)}${disc(-20, 6, 19)}${disc(20, 6, 19)}M-4 0H4C4 20 8 34 16 47H-1C-5 32 -5 18 -4 0Z` },
  { name: 'Halbmond', d: 'M18 -44A46 46 0 1 0 18 44A36 36 0 1 1 18 -44Z' },
  { name: 'Krone', d: 'M-44 -22L-24 2L0 -36L24 2L44 -22L36 24H-36ZM-36 30H36V41H-36Z' },
  { name: 'Herz', d: 'M0 44C-30 20 -48 2 -44 -18C-40 -38 -14 -42 0 -20C14 -42 40 -38 44 -18C48 2 30 20 0 44Z' },
  { name: 'Windrose', d: `${burst(4, 49, 11)}${poly([polar(45, 30), polar(60, 13), polar(30, 13)])}${poly([polar(135, 30), polar(150, 13), polar(120, 13)])}${poly([polar(225, 30), polar(240, 13), polar(210, 13)])}${poly([polar(315, 30), polar(330, 13), polar(300, 13)])}` },
];

export function flagShapes(l: Pick<Livery, 'pattern' | 'a' | 'b' | 'c' | 'symbol'>): Shape[] {
  const p = PATTERNS[l.pattern] ?? PATTERNS[0];
  const out = p.draw(l.a, l.b);
  const s = SYMBOLS[l.symbol];
  if (s?.d) out.push({ d: s.d, fill: l.c, x: p.at[0], y: p.at[1], s: p.at[2] });
  return out;
}

/** Zeichnet die Flagge auf eine Leinwand, für Texturen. */
export function drawFlag(ctx: CanvasRenderingContext2D, l: Pick<Livery, 'pattern' | 'a' | 'b' | 'c' | 'symbol'>, x: number, y: number, w: number, h: number): void {
  for (const s of flagShapes(l)) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(w / FLAG_W, h / FLAG_H);
    if (s.s) {
      ctx.translate(s.x!, s.y!);
      ctx.scale(s.s, s.s);
    }
    ctx.fillStyle = s.fill;
    ctx.fill(new Path2D(s.d));
    ctx.restore();
  }
}

export const liveryKey = (l: Livery): string => [l.pattern, l.a, l.b, l.c, l.symbol, l.hull].join(',');

/** Vorschläge für den Flaggenkasten, kräftige Farben wie auf Flaggentuch. */
export const FLAG_COLORS = ['#b01116', '#d9481c', '#e8a20c', '#f2d24b', '#1f7a4d', '#0f7f8c', '#1d3f72', '#4a2c6b', '#7a2a16', '#1f2a33', '#8a9499', '#f6f1e4'];
export const HULL_COLORS = ['#1f2a33', '#22303c', '#24506b', '#1d3f72', '#2f5b4a', '#6d2a22', '#8c3a1f', '#7a7466', '#e9e5da'];
