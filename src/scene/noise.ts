import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, UnsignedByteType } from 'three';

const N = 256;
let made: DataTexture | null = null;

/** Glattes Rauschen, das sich nahtlos kacheln lässt. */
function layer(cells: number, seed: number): (x: number, y: number) => number {
  const grid = new Float32Array(cells * cells);
  let s = seed;
  for (let i = 0; i < grid.length; i++) {
    s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) | 0;
    grid[i] = ((s ^ (s >>> 13)) >>> 0) / 4294967296;
  }
  return (x, y) => {
    const gx = (x / N) * cells;
    const gy = (y / N) * cells;
    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const fx = gx - x0;
    const fy = gy - y0;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const at = (i: number, j: number): number => grid[(((j % cells) + cells) % cells) * cells + (((i % cells) + cells) % cells)];
    return (at(x0, y0) * (1 - u) + at(x0 + 1, y0) * u) * (1 - v) + (at(x0, y0 + 1) * (1 - u) + at(x0 + 1, y0 + 1) * u) * v;
  };
}

/**
 * Eine Rauschkachel für Himmel, Wasser und Rauch. Rot und Grün tragen zwei
 * Wolkenmuster, Blau und Alpha die Neigung kleiner Wellen.
 */
export function noiseTexture(): DataTexture {
  if (made) return made;
  const sum = (seed: number, first: number): Float32Array => {
    const out = new Float32Array(N * N);
    let amp = 0.5;
    let total = 0;
    for (let o = 0, c = first; o < 5 && c <= 128; o++, c *= 2) {
      const f = layer(c, seed + o * 977);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) out[y * N + x] += f(x, y) * amp;
      total += amp;
      amp *= 0.52;
    }
    for (let i = 0; i < out.length; i++) out[i] /= total;
    return out;
  };
  const a = sum(11, 4);
  const b = sum(503, 8);
  const h = sum(91, 10);
  const px = new Uint8Array(N * N * 4);
  const at = (x: number, y: number): number => h[((y + N) % N) * N + ((x + N) % N)];
  const byte = (v: number): number => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      px[i * 4] = byte(a[i]);
      px[i * 4 + 1] = byte(b[i]);
      px[i * 4 + 2] = byte(0.5 + (at(x + 1, y) - at(x - 1, y)) * 5);
      px[i * 4 + 3] = byte(0.5 + (at(x, y + 1) - at(x, y - 1)) * 5);
    }
  }
  const t = new DataTexture(px, N, N, RGBAFormat, UnsignedByteType);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  made = t;
  return t;
}
