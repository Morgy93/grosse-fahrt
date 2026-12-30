import { yOf } from './geo.ts';
import { MAP_FONT } from './print.ts';
import type { Insets, Lens } from './view.ts';

const STEPS = [40, 20, 10, 5, 2, 1, 0.5, 0.25];
/** Passende Weite des Gradnetzes: grob, fein und Deckkraft der feinen Linien. */
export function gridFor(px: number): [number, number, number] {
  const want = 170 * px;
  let i = STEPS.findIndex((s) => s <= want);
  if (i < 0) i = STEPS.length - 1;
  const major = STEPS[Math.max(0, i - 1)];
  const minor = STEPS[i];
  const at = minor / px;
  return [major, minor, Math.min(1, Math.max(0, (at - 60) / 90))];
}

const degrees = (v: number, pos: string, neg: string): string => {
  const a = Math.abs(v);
  const d = Math.floor(a + 1e-6);
  const m = Math.round((a - d) * 60);
  return `${d}°${m ? `${String(m).padStart(2, '0')}′` : ''}${a < 1e-6 ? '' : v > 0 ? pos : neg}`;
};

/** Rahmen der Seekarte mit Gradleiste, gezeichnet entlang der Fensterkanten. */
export class Border {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  readonly size = 8;

  constructor(host: HTMLElement) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'kartenrand';
    this.canvas.setAttribute('aria-hidden', 'true');
    host.append(this.canvas);
    this.ctx = this.canvas.getContext('2d')!;
  }

  resize(w: number, h: number, dpr: number): void {
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  draw(lens: Lens, frame: Insets, paper: string, ink: string, grid: [number, number, number]): void {
    const x = this.ctx;
    const { w, h } = lens;
    const S = this.size;
    const L = frame.left;
    const T = frame.top;
    const R = w - frame.right;
    const B = h - frame.bottom;
    x.clearRect(0, 0, w, h);
    x.fillStyle = paper;
    x.fillRect(L, T, R - L, S);
    x.fillRect(L, B - S, R - L, S);
    x.fillRect(L, T, S, B - T);
    x.fillRect(R - S, T, S, B - T);
    x.fillStyle = ink;
    const step = grid[2] > 0.4 ? grid[1] / 2 : grid[1];
    const label = grid[0];
    x.font = `560 11px ${MAP_FONT}`;
    const bars = S - 4;
    // Oben und unten die Länge
    for (const [edge, y] of [[T + S / 2, T + 2], [B - S / 2, B - S + 2]] as const) {
      const g = lens.gy(edge);
      const from = Math.floor(lens.gx(L, g) / step);
      const to = Math.ceil(lens.gx(R, g) / step);
      if (to - from > 400) continue;
      for (let i = from; i < to; i++) {
        const a = Math.max(L + S, lens.sx(i * step, g));
        const b = Math.min(R - S, lens.sx((i + 1) * step, g));
        if (b > a && (((i % 2) + 2) % 2) === 0) x.fillRect(a, y, b - a, bars);
      }
    }
    // Links und rechts die Breite
    const top = lens.gy(T + S);
    const low = lens.gy(B - S);
    const latOf = (g: number): number => (2 * Math.atan(Math.exp((g * Math.PI) / 180)) * 180) / Math.PI - 90;
    const a0 = Math.floor(Math.max(-88, latOf(low)) / step);
    const a1 = Math.ceil(Math.min(88, latOf(top)) / step);
    for (let i = a0; i < a1 && a1 - a0 < 400; i++) {
      const y0 = Math.min(B - S, lens.sy(yOf(Math.max(-89, i * step))));
      const y1 = Math.max(T + S, lens.sy(yOf(Math.min(89, (i + 1) * step))));
      if (y0 <= y1 || (((i % 2) + 2) % 2) !== 0) continue;
      x.fillRect(L + 2, y1, bars, y0 - y1);
      x.fillRect(R - S + 2, y1, bars, y0 - y1);
    }
    x.strokeStyle = ink;
    x.lineWidth = 1;
    for (const k of [1.5, S - 0.5]) x.strokeRect(L + k, T + k, R - L - 2 * k, B - T - 2 * k);
    // Zahlen an den groben Linien
    x.lineWidth = 3;
    x.strokeStyle = paper;
    x.lineJoin = 'round';
    const put = (t: string, px: number, py: number): void => {
      x.strokeText(t, px, py);
      x.fillText(t, px, py);
    };
    x.textAlign = 'left';
    x.textBaseline = 'alphabetic';
    const gt = lens.gy(T + S);
    const gb = lens.gy(B - S);
    for (const [g, y] of [[gt, T + S + 12], [gb, B - S - 4]] as const) {
      for (let i = Math.ceil(lens.gx(L + S, g) / label); i * label < lens.gx(R - S, g); i++) {
        const lon = ((((i * label + 180) % 360) + 360) % 360) - 180;
        const px = lens.sx(i * label, g);
        if (px > R - 60 || px < L + 14) continue;
        put(degrees(lon === -180 ? 180 : lon, 'O', 'W').replace(/^180°.$/, '180°'), px + 4, y);
      }
    }
    for (let i = Math.ceil(Math.max(-80, latOf(low)) / label); i * label < Math.min(84, latOf(top)); i++) {
      const y = lens.sy(yOf(i * label));
      if (y < T + 34 || y > B - 26) continue;
      const t = degrees(i * label, 'N', 'S');
      put(t, L + S + 4, y - 4);
      put(t, R - S - 5 - x.measureText(t).width, y - 4);
    }
  }
}
