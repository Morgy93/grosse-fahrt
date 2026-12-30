import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace } from 'three';

/** Alles, was auf dem Kartenblatt gedruckt steht: Ziffern, Meeresnamen, Kompassrosen. */

export const MAP_FONT = '"Sofia Sans Semi Condensed Variable", "Arial Narrow", sans-serif';

function texture(canvas: HTMLCanvasElement): CanvasTexture {
  const t = new CanvasTexture(canvas);
  t.colorSpace = NoColorSpace;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  return t;
}
function sheet(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d')!;
  x.fillStyle = '#000';
  x.fillRect(0, 0, w, h);
  x.fillStyle = '#fff';
  x.strokeStyle = '#fff';
  return [c, x];
}

/** Ziffern 0 bis 9 nebeneinander, für die Tiefenangaben. */
export function digits(): CanvasTexture {
  const [c, x] = sheet(1280, 256);
  x.font = `italic 420 236px ${MAP_FONT}`;
  x.textAlign = 'center';
  x.textBaseline = 'alphabetic';
  for (let i = 0; i < 10; i++) x.fillText(String(i), i * 128 + 62, 210);
  return texture(c);
}

export interface WaterName {
  text: string;
  lon: number;
  lat: number;
  /** Schrifthöhe in Kartengrad. */
  size: number;
  turn?: number;
  gap?: number;
}

export const WATERS: readonly WaterName[] = [
  { text: 'Nordsee', lon: 3.3, lat: 56.2, size: 1.05, gap: 0.36, turn: -4 },
  { text: 'Ostsee', lon: 18.9, lat: 55.95, size: 0.72, gap: 0.3, turn: 28 },
  { text: 'Deutsche Bucht', lon: 7.2, lat: 54.35, size: 0.3, gap: 0.06, turn: -6 },
  { text: 'Skagerrak', lon: 9.2, lat: 58.0, size: 0.46, gap: 0.16, turn: 24 },
  { text: 'Kattegat', lon: 11.55, lat: 56.75, size: 0.26, gap: 0.06, turn: -68 },
  { text: 'Finnischer Meerbusen', lon: 25.2, lat: 59.75, size: 0.32, gap: 0.05, turn: 7 },
  { text: 'Bottnischer Meerbusen', lon: 20.0, lat: 62.4, size: 0.44, gap: 0.1, turn: 68 },
  { text: 'Doggerbank', lon: 2.3, lat: 54.85, size: 0.34, gap: 0.08, turn: 12 },
  { text: 'Der Kanal', lon: -2.3, lat: 49.98, size: 0.5, gap: 0.14, turn: 14 },
  { text: 'Irische See', lon: -5.1, lat: 53.75, size: 0.42, gap: 0.05, turn: -60 },
  { text: 'Golf von Biskaya', lon: -4.9, lat: 45.7, size: 0.95, gap: 0.14, turn: -20 },
  { text: 'Europäisches Nordmeer', lon: -1.5, lat: 67.6, size: 1.35, gap: 0.26, turn: 24 },
  { text: 'Mittelmeer', lon: 18.3, lat: 35.1, size: 1.25, gap: 0.6, turn: -8 },
  { text: 'Adria', lon: 15.6, lat: 43.05, size: 0.5, gap: 0.22, turn: -42 },
  { text: 'Ägäis', lon: 25.1, lat: 38.7, size: 0.5, gap: 0.1, turn: -62 },
  { text: 'Tyrrhenisches Meer', lon: 12.0, lat: 39.9, size: 0.46, gap: 0.08, turn: -30 },
  { text: 'Schwarzes Meer', lon: 34.3, lat: 43.2, size: 0.95, gap: 0.24, turn: -2 },
  { text: 'Nordatlantischer Ozean', lon: -41, lat: 37.5, size: 3.3, gap: 0.42 },
  { text: 'Südatlantischer Ozean', lon: -13.5, lat: -27.5, size: 3.3, gap: 0.4 },
  { text: 'Indischer Ozean', lon: 77, lat: -19.5, size: 3.5, gap: 0.5 },
  { text: 'Stiller Ozean', lon: -147, lat: 9, size: 4.2, gap: 0.75 },
  { text: 'Südlicher Stiller Ozean', lon: -122, lat: -35.5, size: 3.3, gap: 0.4 },
  { text: 'Nordpolarmeer', lon: -3, lat: 77.6, size: 1.7, gap: 0.9 },
  { text: 'Golf von Mexiko', lon: -90.3, lat: 25.2, size: 1.35, gap: 0.24 },
  { text: 'Karibisches Meer', lon: -73.8, lat: 14.9, size: 1.35, gap: 0.24, turn: -2 },
  { text: 'Labradorsee', lon: -52.5, lat: 57.4, size: 1.4, gap: 0.24, turn: -46 },
  { text: 'Hudsonbai', lon: -85, lat: 59.5, size: 1.35, gap: 0.3 },
  { text: 'Golf von Guinea', lon: 2.6, lat: 2.0, size: 1.3, gap: 0.2 },
  { text: 'Rotes Meer', lon: 38.35, lat: 20.4, size: 0.85, gap: 0.22, turn: -60 },
  { text: 'Persischer Golf', lon: 51.5, lat: 26.9, size: 0.6, gap: 0.08, turn: -40 },
  { text: 'Arabisches Meer', lon: 64.2, lat: 14.5, size: 2, gap: 0.36 },
  { text: 'Golf von Bengalen', lon: 88.2, lat: 14.2, size: 1.7, gap: 0.24, turn: 8 },
  { text: 'Südchinesisches Meer', lon: 113.7, lat: 13.2, size: 1.4, gap: 0.22, turn: 52 },
  { text: 'Ostchinesisches Meer', lon: 125.2, lat: 28.6, size: 0.9, gap: 0.12, turn: 48 },
  { text: 'Japanisches Meer', lon: 134.6, lat: 39.9, size: 1.2, gap: 0.16, turn: 40 },
  { text: 'Beringmeer', lon: -177, lat: 58.2, size: 1.6, gap: 0.4 },
  { text: 'Golf von Alaska', lon: -145.5, lat: 56.6, size: 1.3, gap: 0.26, turn: 4 },
  { text: 'Korallenmeer', lon: 154.5, lat: -16.8, size: 1.9, gap: 0.34, turn: -18 },
  { text: 'Tasmansee', lon: 160.8, lat: -38.4, size: 2, gap: 0.36, turn: 10 },
  { text: 'Große Australische Bucht', lon: 130.4, lat: -35.6, size: 1.1, gap: 0.16 },
  { text: 'Barentssee', lon: 39, lat: 73.4, size: 1.35, gap: 0.42 },
  { text: 'Karasee', lon: 73, lat: 74.4, size: 1.0, gap: 0.3, turn: 24 },
  { text: 'Laptewsee', lon: 126, lat: 75.6, size: 1.05, gap: 0.4 },
  { text: 'Kap Hoorn', lon: -67.2, lat: -57.2, size: 1.1, gap: 0.14 },
];

export interface Placed {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  /** Breite geteilt durch Höhe. */
  ratio: number;
}

/** Setzt alle Meeresnamen auf ein gemeinsames Blatt. */
export function waterNames(): { map: CanvasTexture; at: Placed[] } {
  const S = 2048;
  const row = 92;
  const em = 62;
  const [c, x] = sheet(S, S);
  x.font = `italic 420 ${em}px ${MAP_FONT}`;
  x.textBaseline = 'alphabetic';
  const at: Placed[] = [];
  let px = 0;
  let py = 0;
  for (const n of WATERS) {
    const gap = (n.gap ?? 0.1) * em;
    const chars = [...n.text];
    const wide = Math.ceil(chars.reduce((a, ch) => a + x.measureText(ch).width + gap, 0) - gap + 20);
    if (px + wide > S) {
      px = 0;
      py += row;
    }
    let cx = px + 8;
    for (const ch of chars) {
      x.fillText(ch, cx, py + 66);
      cx += x.measureText(ch).width + gap;
    }
    at.push({ u0: px / S, u1: (px + wide) / S, v0: 1 - (py + row) / S, v1: 1 - py / S, ratio: wide / row });
    px += wide + 6;
  }
  return { map: texture(c), at };
}

/** Kompassrosen: Länge, Breite, Halbmesser in Kartengrad. */
export const ROSES: readonly (readonly [number, number, number])[] = [
  [5.2, 57.35, 1.05], [-33, 29.5, 7.5], [-22, -40, 7], [86, -33, 8], [-168, 28, 9], [-104, -16, 7.5], [64.5, 5.5, 4], [-17, 60.5, 3.4], [150, 21, 6], [18.7, 58.3, 0.55],
];

export function compassRose(): CanvasTexture {
  const S = 1024;
  const [c, x] = sheet(S, S);
  x.translate(S / 2, S / 2);
  const R = S * 0.47;
  const ring = (r: number, w: number): void => {
    x.lineWidth = w;
    x.beginPath();
    x.arc(0, 0, r, 0, 7);
    x.stroke();
  };
  ring(R, 3);
  ring(R * 0.93, 1.5);
  ring(R * 0.62, 1.5);
  for (let d = 0; d < 360; d++) {
    x.save();
    x.rotate((d * Math.PI) / 180);
    const long = d % 10 === 0 ? 0.11 : d % 5 === 0 ? 0.075 : 0.045;
    x.fillRect(-0.8, -R, 1.6, R * long);
    if (d % 30 === 0) {
      x.font = `500 30px ${MAP_FONT}`;
      x.textAlign = 'center';
      x.fillText(String(d), 0, -R * 0.8);
    }
    x.restore();
  }
  const spike = (a: number, r: number, w: number): void => {
    x.save();
    x.rotate(a);
    x.lineWidth = 2;
    x.beginPath();
    x.moveTo(0, -r);
    x.lineTo(w, -w);
    x.lineTo(0, 0);
    x.closePath();
    x.fill();
    x.beginPath();
    x.moveTo(0, -r);
    x.lineTo(-w, -w);
    x.lineTo(0, 0);
    x.closePath();
    x.stroke();
    x.restore();
  };
  for (let i = 0; i < 4; i++) spike((i * Math.PI) / 2 + Math.PI / 4, R * 0.42, R * 0.07);
  for (let i = 0; i < 4; i++) spike((i * Math.PI) / 2, R * 0.6, R * 0.085);
  // Lilie im Norden
  x.save();
  x.translate(0, -R * 0.73);
  x.scale(1.15, 1.15);
  x.beginPath();
  x.moveTo(0, -34);
  x.bezierCurveTo(15, -12, 10, 4, 0, 20);
  x.bezierCurveTo(-10, 4, -15, -12, 0, -34);
  x.fill();
  for (const k of [1, -1]) {
    x.beginPath();
    x.moveTo(k * 4, 16);
    x.bezierCurveTo(k * 12, 2, k * 32, -16, k * 30, 6);
    x.bezierCurveTo(k * 29, 14, k * 21, 14, k * 20, 7);
    x.bezierCurveTo(k * 16, 6, k * 12, 12, k * 8, 20);
    x.fill();
  }
  x.fillRect(-13, 20, 26, 5);
  x.restore();
  return texture(c);
}
