import { mercator, unmercator } from '../sim/routes.ts';

/**
 * Kartenkoordinaten: x ist der Längengrad, y der Hochwert der
 * Mercatorprojektion in Grad. Winkel bleiben damit erhalten.
 */
const DEG = 180 / Math.PI;
export const yOf = (lat: number): number => mercator(lat) * DEG;
export const latOf = (y: number): number => unmercator(y / DEG);

/** Blattgrenzen der Weltkarte. */
export const Y_MIN = yOf(-59);
export const Y_MAX = yOf(79.3);

export interface Frame {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** Ausschnitte, für die Küstenabstände berechnet werden. Der zweite liegt fein über Nordeuropa. */
export const WORLD: Frame = { x: -180, y: Y_MIN - 2, w: 360, h: Y_MAX - Y_MIN + 4 };
export const EUROPE: Frame = { x: -12, y: yOf(35), w: 44, h: yOf(66.5) - yOf(35) };

export interface LandLevel {
  pos: Float32Array;
  idx: Uint32Array;
  /** Küstenabschnitte als x0, y0, x1, y1. */
  coast: Float32Array;
}
export interface Field {
  data: Uint16Array;
  w: number;
  h: number;
}
export interface LandReply {
  fine: LandLevel;
  coarse: LandLevel;
  world: Field;
  europe: Field;
  shelf: Field;
}
export interface LandRequest {
  url: string;
  /** Breite der Weltkarte im Abstandsraster. */
  size: number;
}

/**
 * Flachmeere als Ellipsen: Länge, Breite, Halbachsen in Grad, Drehung, Stärke.
 * Nur grob, aber genug, damit Nord- und Ostsee flach und der Atlantik tief wirkt.
 */
export const SHELVES: readonly (readonly [number, number, number, number, number, number])[] = [
  [4, 55.3, 5.5, 5, 0, 1], [1.5, 58.5, 4, 3, 0, 0.8], [19, 57.5, 4.5, 5, -20, 1], [22, 62, 4, 4.5, 0, 0.95], [-2.5, 50, 5, 1.6, 15, 1], [-6, 52, 3.5, 3, 0, 0.9], [-9, 50.5, 3.5, 3.5, 0, 0.7],
  [14, 44, 2.2, 1, -40, 0.9], [37, 46.2, 3, 1.2, 20, 1], [31, 45.5, 2.5, 1.5, 0, 0.8], [51.5, 27, 4.5, 2, -35, 1], [12, 34.3, 2.6, 1.6, 0, 0.7],
  [-51, 46, 4.5, 4, 0, 0.8], [-62, 44, 5, 2, 20, 0.7], [-88, 60, 7, 5, 0, 0.8], [-91, 29.2, 6, 1.3, 0, 0.9], [-82.7, 27.5, 1.6, 3, 0, 0.8], [-78, 23.5, 3, 2.5, 0, 0.8], [-89, 21.8, 3, 1.2, 0, 0.8],
  [-63, -47, 5, 9, -10, 0.9], [-49, -29, 2, 5, -30, 0.5], [-48, 2.5, 4, 3, 40, 0.7],
  [106, 3, 7, 6, 30, 1], [101, 10, 2.5, 3.5, 0, 1], [112, -5, 6, 2, 0, 0.9], [122, 36, 4, 5, 0, 1], [123, 30, 3, 4, 0, 0.8], [120, 24, 2, 3, 35, 0.8], [108, 20, 2.5, 2, 0, 0.8],
  [134, -10.5, 9, 3, 0, 0.95], [140, -14.5, 3, 3.5, 0, 1], [119, -18.5, 4, 2.5, 30, 0.6], [147, -39.8, 3.5, 1.3, 0, 0.8], [91, 21.3, 3.5, 1.2, 0, 0.9], [71, 20.5, 2.5, 3, 0, 0.7],
  [45, 72, 14, 4, 0, 0.7], [75, 74, 14, 4, 0, 0.9], [130, 74, 22, 4, 0, 1], [165, 71.5, 16, 3.5, 0, 1], [-168, 63, 7, 6, 0, 0.9], [150, 55, 8, 3, 0, 0.5], [22, -35.5, 3.5, 1.4, 0, 0.6], [18, 73, 8, 3, 0, 0.45],
];
