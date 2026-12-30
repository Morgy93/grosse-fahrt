/** Kleine Helfer ohne Bezug zum Spielstand: Zufall, Stützstellen, Kalender, Geometrie. */

/** Ein Tag hat acht Schritte zu je drei Stunden. */
export const TICKS_PER_DAY = 8;
export const EPOCH_YEAR = 1955;
const EPOCH_MS = Date.UTC(EPOCH_YEAR, 0, 1);
const DAY_MS = 86_400_000;

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Fester Wert oder Stützstellen als flache Liste [Jahr, Wert, Jahr, Wert, …]. */
export type Curve = number | readonly number[];

export function curve(c: Curve, year: number): number {
  if (typeof c === 'number') return c;
  if (year <= c[0]) return c[1];
  for (let i = 2; i < c.length; i += 2) {
    if (year < c[i]) return lerp(c[i - 1], c[i + 1], (year - c[i - 2]) / (c[i] - c[i - 2]));
  }
  return c[c.length - 1];
}

/** Träger des Zufallszustands. Der Spielstand selbst erfüllt diese Schnittstelle. */
export interface RngState {
  rng: number;
}

/** Mulberry32, der Zustand ist eine einzelne Ganzzahl im Spielstand. */
export function rand(s: RngState): number {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const randRange = (s: RngState, lo: number, hi: number): number => lo + (hi - lo) * rand(s);
export const randInt = (s: RngState, lo: number, hi: number): number => lo + Math.floor(rand(s) * (hi - lo + 1));
export const chance = (s: RngState, p: number): boolean => rand(s) < p;
export const pick = <T>(s: RngState, list: readonly T[]): T => list[Math.floor(rand(s) * list.length)];

/** Annähernd normalverteilt mit Mittel 0 und Streuung 1. */
export const gauss = (s: RngState): number => (rand(s) + rand(s) + rand(s) + rand(s) - 2) * 1.732;

export function pickWeighted<T>(s: RngState, list: readonly T[], weight: (item: T) => number): T | undefined {
  let sum = 0;
  for (const it of list) sum += Math.max(0, weight(it));
  if (sum <= 0) return undefined;
  let r = rand(s) * sum;
  for (const it of list) {
    r -= Math.max(0, weight(it));
    if (r <= 0) return it;
  }
  return list[list.length - 1];
}

export interface CalendarDate {
  y: number;
  /** 0 bis 11 */
  m: number;
  d: number;
}

export function dateOf(day: number): CalendarDate {
  const dt = new Date(EPOCH_MS + Math.floor(day) * DAY_MS);
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth(), d: dt.getUTCDate() };
}
export const dayOf = (y: number, m = 0, d = 1): number => Math.round((Date.UTC(y, m, d) - EPOCH_MS) / DAY_MS);

/** Jahr als Kommazahl, zum Beispiel 1967,42. */
export function yearOf(day: number): number {
  const { y } = dateOf(day);
  const a = dayOf(y);
  return y + (day - a) / (dayOf(y + 1) - a);
}

const RAD = Math.PI / 180;

/** Großkreisentfernung in Seemeilen. */
export function seaMiles(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = (lat2 - lat1) * RAD;
  const dLon = (lon2 - lon1) * RAD;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * 3440.065 * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Differenz zweier Längengrade auf dem kürzesten Weg, −180 bis 180. */
export function lonDelta(from: number, to: number): number {
  let d = (to - from) % 360;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}

export const round = (v: number, step = 1): number => Math.round(v / step) * step;

/** Rundet auf „schöne“ Beträge mit zwei bis drei gültigen Stellen. */
export function nice(v: number): number {
  const a = Math.abs(v);
  if (a < 100) return Math.round(v);
  const mag = 10 ** (Math.floor(Math.log10(a)) - 2);
  return Math.round(v / (mag * 5)) * mag * 5;
}
