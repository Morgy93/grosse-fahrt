import { BufferAttribute, BufferGeometry, Color } from 'three';

export type V3 = readonly [number, number, number];
type RGB = readonly [number, number, number];

/** Zeichenebene für alles, was nur leuchtet oder in der Luft hängt: Die Kamera sieht es, das Spiegelbild im Wasser nicht. */
export const DIRECT = 1;

const cache = new Map<string, RGB>();
/** Farbe aus dem Stilheft in den linearen Farbraum der Grafikkarte. */
export function rgb(hex: string): RGB {
  let c = cache.get(hex);
  if (!c) {
    const k = new Color(hex);
    c = [k.r, k.g, k.b];
    cache.set(hex, c);
  }
  return c;
}

/** Mischt zwei Farben, 0 ist die erste. */
export function mix(a: string, b: string, t: number): string {
  const x = new Color(a).lerp(new Color(b), t);
  return `#${x.getHexString()}`;
}

/** Sammelt einfache Körper zu einem einzigen Netz mit Farben je Ecke. */
export class Mesher {
  readonly pos: number[] = [];
  readonly nor: number[] = [];
  readonly col: number[] = [];

  tri(a: V3, b: V3, c: V3, color: string): void {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) return;
    nx /= l;
    ny /= l;
    nz /= l;
    const k = rgb(color);
    for (const p of [a, b, c]) {
      this.pos.push(p[0], p[1], p[2]);
      this.nor.push(nx, ny, nz);
      this.col.push(k[0], k[1], k[2]);
    }
  }
  quad(a: V3, b: V3, c: V3, d: V3, color: string): void {
    this.tri(a, b, c, color);
    this.tri(a, c, d, color);
  }
  /** Ecke mit eigener Richtung für weiche Flächen. */
  private vertex(p: V3, n: V3, k: RGB): void {
    this.pos.push(p[0], p[1], p[2]);
    this.nor.push(n[0], n[1], n[2]);
    this.col.push(k[0], k[1], k[2]);
  }

  /** Quader mit Mittelpunkt der Grundfläche. `turn` dreht um die Hochachse. */
  box(x: number, y: number, z: number, sx: number, sy: number, sz: number, color: string, o: { turn?: number; top?: string; taper?: number; bottom?: boolean; rake?: number } = {}): void {
    const c = Math.cos(o.turn ?? 0);
    const s = Math.sin(o.turn ?? 0);
    const t = o.taper ?? 1;
    const p = (dx: number, dy: number, dz: number, k: number): V3 => {
      const ax = dx * sx * 0.5 * k + (dy ? (o.rake ?? 0) : 0);
      const az = dz * sz * 0.5 * k;
      return [x + ax * c - az * s, y + dy * sy, z + ax * s + az * c];
    };
    const a = p(-1, 0, -1, 1);
    const b = p(1, 0, -1, 1);
    const d = p(1, 0, 1, 1);
    const e = p(-1, 0, 1, 1);
    const A = p(-1, 1, -1, t);
    const B = p(1, 1, -1, t);
    const D = p(1, 1, 1, t);
    const E = p(-1, 1, 1, t);
    this.quad(A, E, D, B, o.top ?? color);
    this.quad(a, A, B, b, color);
    this.quad(b, B, D, d, color);
    this.quad(d, D, E, e, color);
    this.quad(e, E, A, a, color);
    if (o.bottom) this.quad(a, b, d, e, color);
  }

  /** Runder Stab oder Kegel zwischen zwei Punkten. */
  rod(a: V3, b: V3, r0: number, r1: number, seg: number, color: string, caps = false): void {
    const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const l = Math.hypot(...d) || 1;
    const w: V3 = [d[0] / l, d[1] / l, d[2] / l];
    const h: V3 = Math.abs(w[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let u: V3 = [w[1] * h[2] - w[2] * h[1], w[2] * h[0] - w[0] * h[2], w[0] * h[1] - w[1] * h[0]];
    const ul = Math.hypot(...u);
    u = [u[0] / ul, u[1] / ul, u[2] / ul];
    const v: V3 = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]];
    const k = rgb(color);
    const at = (i: number): V3 => {
      const f = (i / seg) * Math.PI * 2;
      const c = Math.cos(f);
      const s = Math.sin(f);
      return [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s];
    };
    const off = (p: V3, n: V3, r: number): V3 => [p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r];
    for (let i = 0; i < seg; i++) {
      const n0 = at(i);
      const n1 = at(i + 1);
      const p0 = off(a, n0, r0);
      const p1 = off(a, n1, r0);
      const q0 = off(b, n0, r1);
      const q1 = off(b, n1, r1);
      this.vertex(p0, n0, k);
      this.vertex(p1, n1, k);
      this.vertex(q1, n1, k);
      this.vertex(p0, n0, k);
      this.vertex(q1, n1, k);
      this.vertex(q0, n0, k);
      if (caps) {
        this.tri(b, q0, q1, color);
        this.tri(a, p1, p0, color);
      }
    }
  }

  /** Kugel oder Kugelhaube oberhalb von `from` (−1 bis 1 der Höhe). */
  ball(x: number, y: number, z: number, r: number, seg: number, color: string, from = -1, squash = 1): void {
    const rows = Math.max(3, Math.round(seg / 2));
    const lo = Math.asin(Math.max(-1, from));
    const k = rgb(color);
    const at = (i: number, j: number): V3 => {
      const a = (i / seg) * Math.PI * 2;
      const b = lo + ((Math.PI / 2 - lo) * j) / rows;
      return [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)];
    };
    const p = (n: V3): V3 => [x + n[0] * r, y + n[1] * r * squash, z + n[2] * r];
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < seg; i++) {
        const a = at(i, j);
        const b = at(i + 1, j);
        const c = at(i + 1, j + 1);
        const d = at(i, j + 1);
        this.vertex(p(a), a, k);
        this.vertex(p(c), c, k);
        this.vertex(p(b), b, k);
        if (j < rows - 1) {
          this.vertex(p(a), a, k);
          this.vertex(p(d), d, k);
          this.vertex(p(c), c, k);
        }
      }
    }
  }

  /** Säule über einem Umriss in der Ebene (x, z), gegen den Uhrzeigersinn von oben. */
  prism(outline: readonly (readonly [number, number])[], y0: number, y1: number, color: string, top = color, o: { rake?: number; shrink?: number; cx?: number; cz?: number } = {}): void {
    const n = outline.length;
    const k = o.shrink ?? 1;
    const cx = o.cx ?? 0;
    const cz = o.cz ?? 0;
    const up = (p: readonly [number, number]): V3 => [cx + (p[0] - cx) * k + (o.rake ?? 0), y1, cz + (p[1] - cz) * k];
    let mx = 0;
    let mz = 0;
    for (const p of outline) {
      const q = up(p);
      mx += q[0] / n;
      mz += q[2] / n;
    }
    for (let i = 0; i < n; i++) {
      const a = outline[i];
      const b = outline[(i + 1) % n];
      this.quad([a[0], y0, a[1]], [b[0], y0, b[1]], up(b), up(a), color);
      this.tri([mx, y1, mz], up(a), up(b), top);
    }
  }

  /**
   * Fläche aus einem Raster von Punkten mit weichen Richtungen. `color`
   * bekommt die Zeile und liefert deren Farbe.
   */
  sheet(rows: readonly (readonly V3[])[], color: (row: number) => string, flip = false): void {
    const R = rows.length;
    const C = rows[0].length;
    const nor: V3[][] = [];
    for (let r = 0; r < R; r++) {
      nor.push([]);
      for (let c = 0; c < C; c++) {
        const a = rows[r][Math.max(0, c - 1)];
        const b = rows[r][Math.min(C - 1, c + 1)];
        const d = rows[Math.max(0, r - 1)][c];
        const e = rows[Math.min(R - 1, r + 1)][c];
        const ux = b[0] - a[0];
        const uy = b[1] - a[1];
        const uz = b[2] - a[2];
        const vx = e[0] - d[0];
        const vy = e[1] - d[1];
        const vz = e[2] - d[2];
        let n: [number, number, number] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
        const l = Math.hypot(...n);
        n = l > 1e-9 ? [n[0] / l, n[1] / l, n[2] / l] : [0, 1, 0];
        nor[r].push(flip ? [-n[0], -n[1], -n[2]] : n);
      }
    }
    for (let r = 0; r + 1 < R; r++) {
      const k = rgb(color(r));
      for (let c = 0; c + 1 < C; c++) {
        const put = (i: number, j: number): void => this.vertex(rows[i][j], nor[i][j], k);
        if (flip) {
          put(r, c); put(r + 1, c + 1); put(r, c + 1);
          put(r, c); put(r + 1, c); put(r + 1, c + 1);
        } else {
          put(r, c); put(r, c + 1); put(r + 1, c + 1);
          put(r, c); put(r + 1, c + 1); put(r + 1, c);
        }
      }
    }
  }

  build(scale = 1): BufferGeometry {
    const g = new BufferGeometry();
    const p = Float32Array.from(this.pos);
    if (scale !== 1) for (let i = 0; i < p.length; i++) p[i] *= scale;
    g.setAttribute('position', new BufferAttribute(p, 3));
    g.setAttribute('normal', new BufferAttribute(Float32Array.from(this.nor), 3));
    g.setAttribute('color', new BufferAttribute(Float32Array.from(this.col), 3));
    g.computeBoundingSphere();
    return g;
  }
}
