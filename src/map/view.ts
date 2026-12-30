import { clamp } from '../sim/util.ts';
import { Y_MAX, Y_MIN } from './geo.ts';

/** Kartenausschnitt: Mitte in Kartenkoordinaten und sichtbare Höhe in Kartengrad. */
export interface View {
  x: number;
  y: number;
  span: number;
}
export interface Insets {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const FOV = 28;
const TAN = Math.tan((FOV * Math.PI) / 360);
const TILT = (43 * Math.PI) / 180;
const DIST = 1 / (2 * TAN);

const smooth = (t: number): number => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};
/** 0 in der Weltansicht, 1 ganz nah. */
export const closeness = (span: number): number => clamp((Math.log(170) - Math.log(span)) / (Math.log(170) - Math.log(9)), 0, 1);
export const tiltOf = (span: number): number => TILT * smooth((Math.log(150) - Math.log(span)) / (Math.log(150) - Math.log(13)));

/**
 * Lochkamera über der Kartenebene. Sie neigt sich nur um die Ost-West-Achse,
 * deshalb lassen sich Bild- und Kartenpunkte in geschlossener Form umrechnen.
 */
export class Lens {
  readonly fov = FOV;
  w = 1;
  h = 1;
  insets: Insets = { left: 0, right: 0, top: 0, bottom: 0 };
  x = 0;
  y = 0;
  span = 60;
  tilt = 0;
  dist = 1;
  private s = 0;
  private c = 1;
  private f = 1;
  cx = 0;
  cy = 0;

  set(v: View): void {
    this.x = v.x;
    this.y = v.y;
    this.span = v.span;
    this.tilt = tiltOf(v.span);
    this.s = Math.sin(this.tilt);
    this.c = Math.cos(this.tilt);
    this.dist = v.span * DIST;
    this.f = this.h * DIST;
    this.cx = this.w / 2 + (this.insets.left - this.insets.right) / 2;
    this.cy = this.h / 2 + (this.insets.top - this.insets.bottom) / 2;
  }
  /** Kartengrad je Bildpunkt in der Bildmitte. */
  get px(): number {
    return this.span / this.h;
  }
  depth(gy: number): number {
    return this.dist + (gy - this.y) * this.s;
  }
  sx(gx: number, gy: number): number {
    return this.cx + (this.f * (gx - this.x)) / this.depth(gy);
  }
  sy(gy: number): number {
    return this.cy - (this.f * (gy - this.y) * this.c) / this.depth(gy);
  }
  /** Maßstab an einer Stelle relativ zur Bildmitte. */
  scale(gy: number): number {
    return this.dist / this.depth(gy);
  }
  gy(sy: number): number {
    const Y = (this.cy - sy) / this.f;
    const n = this.c - Y * this.s;
    return this.y + (Y * this.dist) / Math.max(0.08, n);
  }
  gx(sx: number, gy: number): number {
    return this.x + ((sx - this.cx) / this.f) * this.depth(gy);
  }
  /** Längengrad, der dem gezeigten Ausschnitt am nächsten liegt. */
  near(gx: number): number {
    return gx + Math.round((this.x - gx) / 360) * 360;
  }
}

/** Hält den Ausschnitt auf dem Blatt. */
export function keep(v: View, minSpan: number, maxSpan: number): void {
  v.span = clamp(v.span, minSpan, maxSpan);
  const m = Math.min(v.span * 0.36, (Y_MAX - Y_MIN) / 2);
  v.y = clamp(v.y, Y_MIN + m, Y_MAX - m);
}

/**
 * Flug zwischen zwei Ausschnitten nach van Wijk und Nuij: erst zurück, dann
 * hinüber, dann heran, so dass die Bewegung im Bild gleichmäßig wirkt.
 */
export function flight(a: View, b: View): { length: number; at: (t: number) => View } {
  const rho = 1.25;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d2 = dx * dx + dy * dy;
  const d1 = Math.sqrt(d2);
  if (d1 < 1e-4 * a.span) {
    const S = Math.abs(Math.log(b.span / a.span)) / rho;
    return { length: S, at: (t) => ({ x: a.x + dx * t, y: a.y + dy * t, span: a.span * Math.exp(Math.log(b.span / a.span) * t) }) };
  }
  const r2 = rho * rho;
  const r4 = r2 * r2;
  const b0 = (b.span * b.span - a.span * a.span + r4 * d2) / (2 * a.span * r2 * d1);
  const b1 = (b.span * b.span - a.span * a.span - r4 * d2) / (2 * b.span * r2 * d1);
  const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0);
  const r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1);
  const S = (r1 - r0) / rho;
  return {
    length: S,
    at: (t) => {
      const s = t * S;
      const c0 = Math.cosh(r0);
      const u = (a.span / (r2 * d1)) * (c0 * Math.tanh(rho * s + r0) - Math.sinh(r0));
      return { x: a.x + u * dx, y: a.y + u * dy, span: (a.span * c0) / Math.cosh(rho * s + r0) };
    },
  };
}
