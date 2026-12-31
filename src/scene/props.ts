import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial, PlaneGeometry, Points, ShaderMaterial, SRGBColorSpace, type Vector3 } from 'three';
import { drawFlag, SYMBOLS } from '../lib/flag.ts';
import type { Livery } from '../sim/types.ts';
import { DIRECT, Mesher, type V3 } from './mesh.ts';
import { noiseTexture } from './noise.ts';

export function rng(seed: number): () => number {
  let s = seed | 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTexture(w: number, h: number, paint: (c: CanvasRenderingContext2D) => void): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d')!);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// ---------------------------------------------------------------- Flaggen

/** Wehendes Tuch, am linken Rand festgemacht. */
export class Cloth {
  readonly mesh: Mesh<PlaneGeometry, MeshLambertMaterial>;
  private readonly w: number;
  private readonly h: number;

  constructor(w: number, h: number, paint: (c: CanvasRenderingContext2D) => void) {
    this.w = w;
    this.h = h;
    this.mesh = new Mesh(new PlaneGeometry(w, h, 14, 5), new MeshLambertMaterial({ map: canvasTexture(300, 200, paint), side: DoubleSide }));
    this.mesh.castShadow = true;
  }
  static house(l: Livery, w: number): Cloth {
    return new Cloth(w, w / 1.5, (c) => drawFlag(c, l, 0, 0, 300, 200));
  }
  static ensign(w: number): Cloth {
    return new Cloth(w, w / 1.6, (c) => ['#1a1a1a', '#c8102e', '#f2b705'].forEach((f, i) => {
      c.fillStyle = f;
      c.fillRect(0, (i * 200) / 3, 300, 68);
    }));
  }
  tick(t: number, wind: number): void {
    const p = this.mesh.geometry.getAttribute('position') as BufferAttribute;
    const power = 0.35 + wind * 0.65;
    for (let i = 0; i < p.count; i++) {
      const u = (i % 15) / 14;
      const v = Math.floor(i / 15) / 5;
      const k = u ** 0.8;
      const f = u * (7 + wind * 3) - t * (5 + wind * 6) + v * 0.9;
      // Bei wenig Wind hängt das Tuch, bei viel steht es.
      const droop = (1 - power) * k * k * this.w * 0.75;
      p.setXYZ(i, u * this.w * (0.94 - (1 - power) * 0.32), -v * this.h - droop + Math.sin(f * 0.7) * k * this.h * 0.05, Math.sin(f) * k * this.w * 0.075);
    }
    p.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.map?.dispose();
    this.mesh.material.dispose();
  }
}

/** Schild mit Text oder Zeichen, das flach auf einer Fläche liegt. */
export function plate(w: number, h: number, px: number, paint: (c: CanvasRenderingContext2D, w: number, h: number) => void): Mesh<PlaneGeometry, MeshLambertMaterial> {
  const H = Math.round((px * h) / w);
  const m = new Mesh(new PlaneGeometry(w, h), new MeshLambertMaterial({ map: canvasTexture(px, H, (c) => paint(c, px, H)), transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  return m;
}
/**
 * Legt ein Schild auf die Bordwand: jeder Punkt wandert quer zum Schiff bis auf
 * die Haut des Rumpfes. `skin` sind die Ecken des Modells in Metern, `line` ist
 * die Höhe der Mittellinie.
 */
export function wrap(m: Mesh<PlaneGeometry, MeshLambertMaterial>, skin: ArrayLike<number>, x: number, line: (x: number) => number, w: number, h: number, side: 1 | -1, k: number): boolean {
  const NX = 16;
  const NY = 4;
  const [ya, yb] = [line(x - w / 2), line(x + w / 2)];
  const near: number[] = [];
  for (let i = 0; i < skin.length; i += 9) {
    let [x0, x1, y0, y1, z] = [Infinity, -Infinity, Infinity, -Infinity, 0];
    for (let j = 0; j < 9; j += 3) {
      x0 = Math.min(x0, skin[i + j]);
      x1 = Math.max(x1, skin[i + j]);
      y0 = Math.min(y0, skin[i + j + 1]);
      y1 = Math.max(y1, skin[i + j + 1]);
      z += skin[i + j + 2] * side;
    }
    if (z > 0 && x1 > x - w / 2 && x0 < x + w / 2 && y1 > Math.min(ya, yb) - h / 2 && y0 < Math.max(ya, yb) + h / 2) near.push(i);
  }
  const depth = (px: number, py: number): number => {
    let best = -1;
    for (const i of near) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = [skin[i], skin[i + 1], skin[i + 2], skin[i + 3], skin[i + 4], skin[i + 5], skin[i + 6], skin[i + 7], skin[i + 8]];
      const det = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      if (Math.abs(det) < 1e-9) continue;
      const u = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / det;
      const v = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / det;
      if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
      best = Math.max(best, (u * az + v * bz + (1 - u - v) * cz) * side);
    }
    return best;
  };
  const g = new PlaneGeometry(w * k, h * k, NX, NY);
  const p = g.getAttribute('position') as BufferAttribute;
  // An Kanten im Rumpf gilt der äußere Punkt der Umgebung, sonst taucht Schrift unter.
  const outer = (px: number, py: number): number => {
    let best = -1;
    for (const dx of [-0.5, 0, 0.5]) for (const dy of [-0.5, 0, 0.5]) best = Math.max(best, depth(px + (dx * w) / NX, py + (dy * h) / NY));
    return best;
  };
  let last = 0;
  for (let i = 0; i < p.count; i++) {
    // Auf der Backbordseite läuft die Schrift andersherum.
    const px = x + (p.getX(i) / k) * side;
    const py = line(px) + p.getY(i) / k;
    const z = outer(px, py);
    if (z >= 0) last = z;
    else if (!last) return false;
    p.setXYZ(i, px * k, py * k, (last * k + 0.04) * side);
  }
  g.computeVertexNormals();
  m.geometry.dispose();
  m.geometry = g;
  return true;
}
export function symbolPlate(l: Livery, size: number): Mesh<PlaneGeometry, MeshLambertMaterial> | null {
  const d = SYMBOLS[l.symbol]?.d;
  if (!d) return null;
  return plate(size, size, 128, (c, w) => {
    c.translate(w / 2, w / 2);
    c.scale(w / 108, w / 108);
    c.fillStyle = l.c;
    c.fill(new Path2D(d));
  });
}

// ---------------------------------------------------------------- Teilchen

/** Rauch, Dampf und Gischt: weiche Tupfer, die aufsteigen, treiben und vergehen. */
export class Puffs {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  private readonly n: number;
  private readonly pos: Float32Array;
  private readonly look: Float32Array;
  private readonly vel: Float32Array;
  private readonly age: Float32Array;
  private readonly life: Float32Array;
  private readonly size: Float32Array;
  private next = 0;
  /** Fall nach unten und Abbremsen, für Gischt. */
  gravity = 0;
  drag = 0.5;

  constructor(n: number, color: string, soft = 1) {
    this.n = n;
    this.pos = new Float32Array(n * 3);
    this.look = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.age = new Float32Array(n).fill(1);
    this.life = new Float32Array(n).fill(1);
    this.size = new Float32Array(n * 2);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(this.pos, 3));
    g.setAttribute('look', new BufferAttribute(this.look, 3));
    const mat = new ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uNoise: { value: noiseTexture() }, uColor: { value: new Color(color) }, uLight: { value: new Color('#fff') }, uScale: { value: 400 }, uSoft: { value: soft } },
      vertexShader: /* glsl */ `
        attribute vec3 look;
        uniform float uScale;
        varying vec2 vLook;
        void main() {
          vLook = look.yz;
          vec4 p = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = min(look.x * uScale / max(-p.z, 0.1), 900.0);
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uNoise;
        uniform vec3 uColor;
        uniform vec3 uLight;
        uniform float uSoft;
        varying vec2 vLook;
        void main() {
          vec2 p = gl_PointCoord - 0.5;
          float r = length(p) * 2.0;
          float n = texture2D(uNoise, gl_PointCoord * 0.32 + vLook.y).r;
          float a = smoothstep(1.0, 1.0 - uSoft * 0.95, r + (n - 0.5) * 0.75) * vLook.x;
          if (a < 0.004) discard;
          gl_FragColor = vec4(uColor * uLight * (0.82 + n * 0.36 - p.y * 0.25), a);
          #include <colorspace_fragment>
        }`,
    });
    this.points = new Points(g, mat);
    this.points.frustumCulled = false;
  }
  add(p: V3, v: V3, life: number, from: number, to: number): void {
    const i = this.next;
    this.next = (this.next + 1) % this.n;
    this.pos.set(p, i * 3);
    this.vel.set(v, i * 3);
    this.age[i] = 0;
    this.life[i] = life;
    this.size[i * 2] = from;
    this.size[i * 2 + 1] = to;
    this.look[i * 3 + 2] = Math.random();
  }
  /** `alpha` ist die größte Dichte, `wind` treibt alles in Richtung x und z. */
  tick(dt: number, alpha: number, wind: V3): void {
    for (let i = 0; i < this.n; i++) {
      const o = i * 3;
      if (this.age[i] >= 1) {
        this.look[o + 1] = 0;
        continue;
      }
      this.age[i] += dt / this.life[i];
      const a = Math.min(1, this.age[i]);
      const pull = 1 - Math.exp(-this.drag * dt);
      for (let k = 0; k < 3; k++) this.vel[o + k] += (wind[k] - this.vel[o + k]) * pull;
      this.vel[o + 1] -= this.gravity * dt;
      for (let k = 0; k < 3; k++) this.pos[o + k] += this.vel[o + k] * dt;
      this.look[o] = this.size[i * 2] + (this.size[i * 2 + 1] - this.size[i * 2]) * Math.sqrt(a);
      this.look[o + 1] = alpha * Math.min(1, a * 9) * (1 - a) ** 1.5;
    }
    this.points.geometry.getAttribute('position').needsUpdate = true;
    this.points.geometry.getAttribute('look').needsUpdate = true;
  }
  dispose(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}

// ---------------------------------------------------------------- Möwen

export class Gulls {
  readonly mesh: Mesh<BufferGeometry, MeshLambertMaterial>;
  private readonly birds: { r: number; y: number; a: number; w: number; p: number; dx: number; dz: number; s: number }[] = [];
  private readonly buf: Float32Array;

  constructor(n: number, seed = 5) {
    const rand = rng(seed);
    for (let i = 0; i < n; i++) this.birds.push({ r: 15 + rand() * 26, y: 13 + rand() * 13, a: rand() * 7, w: (0.16 + rand() * 0.14) * (rand() < 0.3 ? -1 : 1), p: rand() * 7, dx: (rand() - 0.6) * 34, dz: (rand() - 0.5) * 22, s: 0.75 + rand() * 0.4 });
    this.buf = new Float32Array(n * 6 * 3 * 3);
    const col = new Float32Array(this.buf.length);
    const c = new Color('#f7f5ee');
    const tip = new Color('#4b555b');
    for (let i = 0; i < n; i++) {
      for (let v = 0; v < 18; v++) (v >= 6 && (v % 6 === 2 || v % 6 === 4 || v % 6 === 5) ? tip : c).toArray(col, (i * 18 + v) * 3);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(this.buf, 3));
    g.setAttribute('color', new BufferAttribute(col, 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(this.buf.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    this.mesh = new Mesh(g, new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }));
    this.mesh.frustumCulled = false;
  }
  tick(t: number, wind: number): void {
    let o = 0;
    for (const b of this.birds) {
      const a = b.a + t * b.w;
      const x = Math.cos(a) * b.r + b.dx;
      const z = Math.sin(a) * b.r * 0.7 + b.dz;
      const y = b.y + Math.sin(t * 0.6 + b.p) * 1.8;
      const h = a + (b.w > 0 ? Math.PI / 2 : -Math.PI / 2);
      const [c, s] = [Math.cos(h), Math.sin(h)];
      // Mal schlagen sie, mal segeln sie.
      const glide = Math.sin(t * 0.35 + b.p * 3) > -0.1 - wind;
      const flap = glide ? 0.22 + Math.sin(t * 1.3 + b.p) * 0.06 : Math.sin(t * 9 + b.p) * 0.55;
      const put = (f: number, side: number, up: number): void => {
        const [fx, sx, uy] = [f * b.s, side * b.s, up * b.s];
        this.buf[o++] = x + c * fx - s * sx;
        this.buf[o++] = y + uy;
        this.buf[o++] = z + s * fx + c * sx;
      };
      put(0.62, 0, 0); put(-0.55, 0.11, 0.02); put(-0.55, -0.11, 0.02);
      put(0.3, 0, 0.1); put(-0.55, 0.11, 0.02); put(-0.55, -0.11, 0.02);
      for (const k of [1, -1]) {
        const y1 = flap * 0.62;
        const y2 = flap * 0.75 - 0.08;
        put(0.26, 0, 0.05); put(-0.16, 0, 0.05); put(0.2, k * 0.68, y1);
        put(-0.16, 0, 0.05); put(-0.12, k * 0.68, y1); put(-0.05, k * 1.45, y2);
      }
    }
    this.mesh.geometry.getAttribute('position').needsUpdate = true;
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

// ---------------------------------------------------------------- Küste

/** Haus mit Satteldach, der First läuft in Richtung `turn`. */
function house(m: Mesher, lamps: V3[], x: number, y: number, z: number, w: number, d: number, h: number, wall: string, roof: string, turn: number): void {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  const p = (dx: number, dy: number, dz: number): V3 => [x + dx * c - dz * s, y + dy, z + dx * s + dz * c];
  const r = h + d * 0.55;
  const o = 0.35;
  m.quad(p(-w / 2, 0, d / 2), p(w / 2, 0, d / 2), p(w / 2, h, d / 2), p(-w / 2, h, d / 2), wall);
  m.quad(p(w / 2, 0, -d / 2), p(-w / 2, 0, -d / 2), p(-w / 2, h, -d / 2), p(w / 2, h, -d / 2), wall);
  for (const k of [1, -1]) {
    const e = (k * w) / 2;
    const a = p(e, 0, k * d * -0.5);
    const b = p(e, 0, k * d * 0.5);
    // Giebelseiten
    m.quad(b, a, p(e, h, k * d * -0.5), p(e, h, k * d * 0.5), wall);
    m.tri(p(e, h, k * d * 0.5), p(e, h, k * d * -0.5), p(e, r, 0), wall);
  }
  m.quad(p(-w / 2 - o, h - 0.2, d / 2 + o), p(w / 2 + o, h - 0.2, d / 2 + o), p(w / 2 + o, r + 0.1, 0), p(-w / 2 - o, r + 0.1, 0), roof);
  m.quad(p(w / 2 + o, h - 0.2, -d / 2 - o), p(-w / 2 - o, h - 0.2, -d / 2 - o), p(-w / 2 - o, r + 0.1, 0), p(w / 2 + o, r + 0.1, 0), roof);
  m.box(x + c * w * 0.2, y + h + d * 0.3, z + s * w * 0.2, 0.7, d * 0.4, 0.7, '#7a3b2c');
  for (const f of [-0.24, 0.24]) {
    const y1 = h + d * 0.1;
    const z1 = d * 0.36;
    const q = (dx: number, dy: number, dz: number): V3 => p(w * f + dx, y1 + dy, dz);
    m.quad(q(-0.8, 0, z1), q(0.8, 0, z1), q(0.8, 1.3, z1), q(-0.8, 1.3, z1), wall);
    m.quad(q(-1, 1.25, z1 + 0.2), q(1, 1.25, z1 + 0.2), q(1, 1.6, 0), q(-1, 1.6, 0), roof);
    m.quad(q(0.8, 0, z1), q(0.8, 0, 0), q(0.8, 1.4, 0), q(0.8, 1.3, z1), wall);
    m.quad(q(-0.8, 0, 0), q(-0.8, 0, z1), q(-0.8, 1.3, z1), q(-0.8, 1.4, 0), wall);
    lamps.push(q(0, 0.68, z1 + 0.06));
  }
}

export interface Coast {
  group: Group;
  /** Leuchtfeuer, das sich im Wasser spiegelt. Ort innerhalb der Gruppe. */
  beacon?: { at: Vector3; color: Color; power: number };
  tick(t: number, night: number): void;
  dispose(): void;
}

/** Deich, Dorf und Leuchtturm. Die Seeseite zeigt nach +z. */
export function makeCoast(): Coast {
  const m = new Mesher();
  const rand = rng(77);
  const GRASS = '#7f9a58';
  const lamps: V3[] = [];
  // Deich als langes Band mit leichter Biegung
  const rows: V3[][] = [];
  const profile: [number, number][] = [[26, -1.5], [20, 0.4], [13, 1.4], [4, 6.4], [0, 6.8], [-4, 6.4], [-14, 1.6], [-70, 1.4]];
  for (const [z, y] of profile) {
    const row: V3[] = [];
    for (let i = 0; i <= 44; i++) {
      const x = -420 + (i / 44) * 840;
      const end = Math.max(0, Math.abs(x) - 330) / 90;
      row.push([x, y - end * 9, z - Math.abs(x) ** 1.6 / 260 + Math.sin(x * 0.021) * 6]);
    }
    rows.push(row);
  }
  const strips = ['#c9b98d', '#c2b389', GRASS, '#88a35f', '#88a35f', GRASS, '#8b9f62'];
  m.sheet(rows, (r) => strips[r] ?? GRASS, true);
  const ground = (x: number): number => Math.sin(x * 0.021) * 6 - Math.abs(x) ** 1.6 / 260;
  // Dorf hinter dem Deich, nur Dächer und Giebel schauen herüber
  const walls = ['#a8543c', '#b56a4a', '#efe9da', '#93452f', '#d9cba9'];
  const roofs = ['#5a3a32', '#46525a', '#7d3f2e', '#4c4644'];
  for (let i = 0; i < 17; i++) {
    const x = -150 + i * 15 + (rand() - 0.5) * 7;
    house(m, lamps, x, 1.5, ground(x) - 25 - rand() * 18, 8 + rand() * 5, 6 + rand() * 1.5, 4.6 + rand() * 1.8, walls[Math.floor(rand() * walls.length)], roofs[Math.floor(rand() * roofs.length)], (rand() - 0.5) * 0.7);
  }
  // Kirche
  const kx = -62;
  const kz = ground(kx) - 36;
  house(m, lamps, kx, 1.5, kz, 19, 9.5, 9, '#a5573f', '#46525a', 0.1);
  m.box(kx - 12.5, 1.5, kz, 6.4, 20, 6.4, '#a5573f');
  m.box(kx - 12.5, 21.5, kz, 7, 15, 7, '#4d7a6c', { taper: 0.03 });
  // Mühle
  const mx = 74;
  const mz = ground(mx) - 28;
  m.rod([mx, 1.5, mz], [mx, 15, mz], 4.6, 2.9, 8, '#6d5a48');
  m.ball(mx, 15, mz, 3, 8, '#3f4a50', 0);
  for (let k = 0; k < 4; k++) {
    const a = 0.5 + (k * Math.PI) / 2;
    m.rod([mx, 16, mz + 3.2], [mx + Math.cos(a) * 9.5, 16 + Math.sin(a) * 9.5, mz + 3.4], 0.34, 0.22, 4, '#efe9da');
    m.quad([mx + Math.cos(a) * 2 - Math.sin(a) * 0.2, 16 + Math.sin(a) * 2 + Math.cos(a) * 0.2, mz + 3.4], [mx + Math.cos(a) * 9.3 - Math.sin(a) * 0.2, 16 + Math.sin(a) * 9.3 + Math.cos(a) * 0.2, mz + 3.4], [mx + Math.cos(a) * 9.3 - Math.sin(a) * 1.9, 16 + Math.sin(a) * 9.3 + Math.cos(a) * 1.9, mz + 3.4], [mx + Math.cos(a) * 2 - Math.sin(a) * 1.9, 16 + Math.sin(a) * 2 + Math.cos(a) * 1.9, mz + 3.4], '#e4dcc6');
  }
  // Büsche und Pappeln
  for (let i = 0; i < 46; i++) {
    const x = -300 + rand() * 600;
    const h = 3 + rand() * 7;
    m.ball(x, 1.4, ground(x) - 30 - rand() * 30, h * 0.42, 7, ['#5c7a49', '#6b8650', '#4d6b45'][i % 3], -0.2, 2.1);
  }
  // Mole mit Leuchtturm
  const lx = 24;
  const lz = 58;
  for (let i = 0; i < 9; i++) m.box(lx - 2 + (rand() - 0.5) * 2, -1.5, 14 + i * 5.4, 9.5 + rand() * 2, 3.6 + rand() * 0.5, 6.4, '#8d8a80', { turn: (rand() - 0.5) * 0.2, top: '#a19d91' });
  m.rod([lx, -1.5, lz], [lx, 3.2, lz], 10, 7.6, 14, '#87847a', true);
  m.rod([lx, 3.1, lz], [lx, 4.4, lz], 5.4, 5.4, 16, '#d9d4c6', true);
  const bands = 7;
  for (let i = 0; i < bands; i++) {
    const r = (k: number): number => 3.5 - k * 1.45;
    m.rod([lx, 4.4 + i * 3.4, lz], [lx, 4.4 + (i + 1) * 3.4, lz], r(i / bands), r((i + 1) / bands), 18, i % 2 ? '#f1ece0' : '#b5352b');
  }
  const top = 4.4 + bands * 3.4;
  m.rod([lx, top, lz], [lx, top + 0.5, lz], 3.1, 3.1, 18, '#2f383d', true);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    m.rod([lx + Math.cos(a) * 2.9, top + 0.5, lz + Math.sin(a) * 2.9], [lx + Math.cos(a) * 2.9, top + 1.6, lz + Math.sin(a) * 2.9], 0.07, 0.07, 3, '#2f383d');
  }
  m.rod([lx, top + 1.55, lz], [lx, top + 1.68, lz], 2.98, 2.98, 18, '#2f383d');
  m.rod([lx, top + 0.5, lz], [lx, top + 3.2, lz], 1.55, 1.55, 12, '#dfe9e6');
  m.ball(lx, top + 3.2, lz, 1.9, 12, '#b5352b', 0, 0.9);
  m.rod([lx, top + 4.7, lz], [lx, top + 6.2, lz], 0.1, 0.04, 4, '#2f383d');
  lamps.push([lx - 0.4, 12, lz + 3.05], [lx + 0.6, 19, lz + 2.6]);

  const group = new Group();
  const body = new Mesh(m.build(), new MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }));
  group.add(body);

  // Fenster, die abends angehen
  const w = new Mesher();
  lamps.forEach(([x, y, z], i) => {
    if (i % 5 !== 3) w.quad([x - 0.42, y - 0.42, z], [x + 0.42, y - 0.42, z], [x + 0.42, y + 0.42, z], [x - 0.42, y + 0.42, z], '#ffd98a');
  });
  const glass = new Mesh(w.build(), new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0 }));
  group.add(glass);

  // Leuchtfeuer: zwei Lichtkegel, die umlaufen. Sein Licht auf dem Wasser rechnet das Wasser selbst.
  const shine = { transparent: true, blending: AdditiveBlending, depthWrite: false };
  const cone = new BufferGeometry();
  const cp: number[] = [];
  const cu: number[] = [];
  const reach = 190;
  const parts = 14;
  for (const k of [1, -1]) {
    // Ein senkrechter Fächer. Wie er zum Rand und nach außen hin ausläuft, rechnet der Grafikchip.
    for (let j = 0; j < parts; j++) {
      const [u, v] = [(j / parts) ** 1.6, ((j + 1) / parts) ** 1.6];
      for (const [t, e] of [[u, -1], [v, -1], [v, 1], [u, -1], [v, 1], [u, 1]]) {
        cp.push(k * reach * t, e * (1.4 + t * 13), 0);
        cu.push(t, e);
      }
    }
  }
  cone.setAttribute('position', new BufferAttribute(new Float32Array(cp), 3));
  cone.setAttribute('uv', new BufferAttribute(new Float32Array(cu), 2));
  const beam = new Mesh(cone, new ShaderMaterial({ ...shine, side: DoubleSide, uniforms: { uPower: { value: 0 } }, vertexShader: 'varying vec2 vP; void main(){ vP = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 vP; uniform float uPower; void main(){ float a = (exp(-vP.y * vP.y * 5.0) - 0.0067) * pow(1.0 - vP.x, 2.4); gl_FragColor = vec4(vec3(1.0, 0.92, 0.7) * a * uPower, 1.0); }' }));
  beam.position.set(lx, top + 1.9, lz);
  group.add(beam);
  const lamp = new Mesh(new PlaneGeometry(7, 7), new ShaderMaterial({ ...shine, uniforms: { uPower: { value: 0 } }, vertexShader: 'varying vec2 vP; void main(){ vP = uv - 0.5; vec4 p = modelViewMatrix * vec4(0.0,0.0,0.0,1.0); p.xy += position.xy; gl_Position = projectionMatrix * p; }', fragmentShader: 'varying vec2 vP; uniform float uPower; void main(){ float r = length(vP) * 2.0; gl_FragColor = vec4(vec3(1.0,0.9,0.66) * uPower * pow(max(1.0 - r, 0.0), 2.4), 1.0); }' }));
  lamp.position.copy(beam.position);
  group.add(lamp);
  beam.layers.set(DIRECT);
  lamp.layers.set(DIRECT);

  const beacon = { at: beam.position, color: new Color('#ffe6a8'), power: 0 };
  return {
    group,
    beacon,
    tick(t, night) {
      const turn = t * 0.55;
      beam.rotation.y = turn;
      beam.material.uniforms.uPower.value = 0.46 * Math.max(0, night - 0.12);
      // Zeigt der Kegel zur Kamera, blitzt es.
      lamp.material.uniforms.uPower.value = beacon.power = (0.25 + 1.7 * Math.abs(Math.sin(turn)) ** 26) * (0.15 + night);
      glass.material.opacity = Math.min(1, night * 1.4);
    },
    dispose() {
      for (const x of [body, glass, beam, lamp]) {
        x.geometry.dispose();
        x.material.dispose();
      }
    },
  };
}

// ---------------------------------------------------------------- Werft

/** Neigung der Helling und ihre Höhe unter der Schiffsmitte. */
export const SLIP = { tilt: 0.0567, base: 1.2 };

/** Helling mit Kränen, Halle und Publikum. Das Wasser beginnt bei x = −36. */
export function makeYard(beam: number, tall: number): Coast {
  const m = new Mesher();
  const rand = rng(31);
  const gap = beam / 2 + 3.6;
  const Q = 3.4;
  const ramp = (x: number): number => SLIP.base + x * Math.tan(SLIP.tilt);
  // Kaje links und rechts, dazwischen die schiefe Ebene
  for (const s of [1, -1]) {
    const z0 = s * gap;
    const z1 = s * (gap + 420);
    m.box(82, -9, (z0 + z1) / 2, 236, 9 + Q, 420, '#a7a296', { top: '#b3ad9f' });
    m.box(-35, Q, (z0 + z1) / 2, 1.6, 0.5, 420, '#7c776b');
    m.box(4, Q, s * (gap + 0.5), 78, 0.4, 0.9, '#7c776b');
    for (let i = 0; i < 9; i++) m.box(-36.6, -4, s * (gap + 5 + i * 13), 1.1, 6.6, 1.5, '#2e3336');
    for (let i = 0; i < 5; i++) {
      m.rod([-33, Q, s * (gap + 9 + i * 16)], [-33, Q + 1.3, s * (gap + 9 + i * 16)], 0.45, 0.38, 8, '#2e3336');
      m.rod([-33, Q + 1.3, s * (gap + 9 + i * 16)], [-33, Q + 1.6, s * (gap + 9 + i * 16)], 0.62, 0.62, 8, '#2e3336', true);
    }
  }
  m.quad([-170, ramp(-170), -gap], [-170, ramp(-170), gap], [39, ramp(39), gap], [39, ramp(39), -gap], '#8a8375');
  m.box(119, -9, 0, 160, 9 + Q, gap * 2 + 0.2, '#a7a296', { top: '#b3ad9f' });
  for (const z of [-1, 1]) {
    const w = beam * 0.2 * z;
    m.quad([-168, ramp(-168) + 0.3, w - 0.7], [-168, ramp(-168) + 0.3, w + 0.7], [37, ramp(37) + 0.3, w + 0.7], [37, ramp(37) + 0.3, w - 0.7], '#5a4636');
    // Stützen, an denen das Schiff eben noch lehnte
    for (let i = 0; i < 11; i++) {
      const x = -27 + i * 5.2;
      m.rod([x, ramp(x), z * (beam / 2 + 2.6)], [x, ramp(x) + 3.6, z * (beam / 2 + 0.5)], 0.2, 0.17, 5, '#8a6a48');
    }
  }
  // Hammerkopfkräne auf der Landseite
  const crane = (x: number, z: number, h: number, turn: number, c: string): void => {
    for (const [dx, dz] of [[-3, -3], [3, -3], [3, 3], [-3, 3]]) m.rod([x + dx, Q, z + dz], [x + dx * 0.5, Q + h, z + dz * 0.5], 0.36, 0.28, 5, c);
    for (let i = 0; i < 6; i++) {
      const k = 1 - (i / 6) * 0.5;
      const y = Q + (h * i) / 6;
      for (const [a, b, d, e] of [[-3, -3, 3, -3], [3, -3, 3, 3], [3, 3, -3, 3], [-3, 3, -3, -3]]) {
        m.rod([x + a * k, y, z + b * k], [x + d * (k - 0.083), y + h / 6, z + e * (k - 0.083)], 0.13, 0.13, 4, c);
        if (i) m.rod([x + a * k, y, z + b * k], [x + d * k, y, z + e * k], 0.13, 0.13, 4, c);
      }
    }
    const cs = Math.cos(turn);
    const sn = Math.sin(turn);
    const at = (f: number, y: number, w: number): V3 => [x + cs * f - sn * w, Q + h + y, z + sn * f + cs * w];
    m.box(x, Q + h, z, 5, 3.4, 4, '#d8d2c2', { turn });
    for (const w of [-1.1, 1.1]) m.rod(at(-13, 3.4, w), at(36, 3.4, w), 0.3, 0.26, 4, c);
    for (let f = -12; f < 35; f += 3) m.rod(at(f, 3.4, -1.1), at(f + 3, 3.4, 1.1), 0.12, 0.12, 3, c);
    m.rod(at(0, 3.6, 0), at(0, 12, 0), 0.36, 0.26, 5, c);
    m.rod(at(0, 12, 0), at(34, 3.6, 0), 0.1, 0.1, 3, '#30383c');
    m.rod(at(0, 12, 0), at(17, 3.6, 0), 0.1, 0.1, 3, '#30383c');
    m.rod(at(0, 12, 0), at(-12, 3.6, 0), 0.1, 0.1, 3, '#30383c');
    const w = at(-11.5, 1.2, 0);
    m.box(w[0], w[1], w[2], 4, 3.6, 3.4, '#5b656a', { turn });
    m.rod(at(24, 3.4, 0), at(24, -9, 0), 0.06, 0.06, 3, '#30383c');
    const hook = at(24, -10, 0);
    m.box(hook[0], hook[1], hook[2], 0.8, 1.1, 0.8, '#c78f2c');
  };
  const h = Math.max(24, tall * 1.35);
  crane(-14, -gap - 8, h, 0.5, '#3f6f7c');
  crane(20, -gap - 9, h * 1.12, 0.95, '#3f6f7c');
  crane(58, -gap - 12, h * 0.94, 2.4, '#a8492b');
  // Hallen mit Sägedach, Kesselhaus und Schlot
  const hall = (x: number, z: number, w: number, d: number, t: number, n: number, wall: string): void => {
    m.box(x, Q, z, w, t, d, wall, { top: '#5b656a' });
    for (let i = 0; i < n; i++) {
      const x0 = x - w / 2 + (i * w) / n;
      const x1 = x0 + w / n;
      const y = Q + t;
      const p = 4.4;
      m.quad([x0, y, z + d / 2], [x1, y, z + d / 2], [x1, y, z - d / 2], [x0, y, z - d / 2], '#5b656a');
      m.quad([x0, y, z - d / 2], [x0, y, z + d / 2], [x0, y + p, z + d / 2], [x0, y + p, z - d / 2], '#8fa5a8');
      m.quad([x0, y + p, z + d / 2], [x1, y, z + d / 2], [x1, y, z - d / 2], [x0, y + p, z - d / 2], '#6b7478');
      m.tri([x0, y, z + d / 2], [x1, y, z + d / 2], [x0, y + p, z + d / 2], wall);
      m.tri([x1, y, z - d / 2], [x0, y, z - d / 2], [x0, y + p, z - d / 2], wall);
    }
    for (let i = 0; i < n * 2; i++) m.box(x - w / 2 + ((i + 0.5) * w) / (n * 2), Q + t * 0.35, z + d / 2, 1.9, t * 0.42, 0.3, '#46565e');
    m.box(x - w / 2, Q, z, 0.3, t * 0.75, d * 0.42, '#46525a');
  };
  hall(118, -10, 60, 46, 17, 5, '#a5573f');
  hall(66, -gap - 62, 72, 34, 14, 6, '#8c4a36');
  hall(-6, -gap - 70, 44, 26, 10, 4, '#a5573f');
  m.rod([96, Q, -gap - 34], [96, 52, -gap - 34], 2.6, 1.6, 12, '#96503a');
  m.rod([96, 49, -gap - 34], [96, 50.4, -gap - 34], 2.1, 2.1, 12, '#efe9da');
  for (let i = 0; i < 8; i++) m.box(-24 + i * 9, Q, -gap - 26 - rand() * 12, 5, 1.6 + rand() * 2.6, 4, ['#6d5a48', '#5d7466', '#7c4a3d'][i % 3], { turn: rand() });
  // Publikum: vorn dicht an dicht, hinten vereinzelt
  const coat = ['#2f3c46', '#7a2a16', '#1d3f72', '#d8cfb8', '#4a5b3f', '#8c3a1f', '#59636a', '#e8a20c', '#3a3440'];
  const person = (x: number, y: number, z: number, i: number): void => {
    const t = 1.05 + rand() * 0.24;
    const turn = rand() * 3;
    m.box(x, y, z, 0.5, t, 0.36, coat[i % coat.length], { turn, taper: 0.76 });
    m.ball(x, y + t + 0.17, z, 0.2, 6, '#e6bd98');
    if (i % 3) m.rod([x, y + t + 0.26, z], [x, y + t + 0.46, z], 0.21, 0.18, 6, ['#2f3438', '#5b4a3a', '#7a2a16'][i % 7 % 3], true);
  };
  for (let i = 0; i < 210; i++) {
    const s = i % 3 ? 1 : -1;
    person(-31 + rand() * 66, Q, s * (gap + 1.5 + rand() ** 1.8 * 9), Math.floor(rand() * 97));
  }
  // Taufkanzel vor dem Bug
  const top = ramp(33) + Math.max(5.5, tall * 0.3);
  for (const [x, z] of [[33.4, -2], [38, -2], [38, 2], [33.4, 2]]) m.rod([x, 1, z], [x, top, z], 0.2, 0.2, 5, '#8a6a48');
  m.box(35.7, top, 0, 5.6, 0.3, 5, '#8a6a48', { top: '#b5352b' });
  for (const s of [-1, 1]) {
    m.box(35.7, top + 0.3, s * 2.45, 5.6, 1, 0.08, '#efe9da');
    m.box(35.7, top + 0.55, s * 2.5, 5.6, 0.3, 0.08, '#1d3f72');
  }
  m.box(33, top + 0.3, 0, 0.08, 1, 5, '#efe9da');
  for (let i = 0; i < 6; i++) person(33.8 + (i % 3) * 1.3, top + 0.3, -1.5 + (i % 2) * 2 + rand(), i * 5);
  for (let i = 0; i < 12; i++) m.box(39.2 + i * 0.62, Q + ((12 - i) / 12) * (top - Q) - 0.3, 0, 0.7, 0.22, 2.4, '#9a7850');
  for (const s of [-1, 1]) m.rod([38.6, top + 0.1, s * 1.25], [46.6, Q, s * 1.25], 0.16, 0.16, 4, '#8a6a48');

  const group = new Group();
  const body = new Mesh(m.build(), new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
  body.receiveShadow = true;
  body.castShadow = true;
  group.add(body);
  return { group, tick: () => {}, dispose: () => (body.geometry.dispose(), body.material.dispose()) };
}

/** Kette bunter Wimpel zwischen zwei Punkten. */
export function bunting(a: V3, b: V3, n: number, size: number, colors: readonly string[]): Mesh<BufferGeometry, MeshLambertMaterial> {
  const m = new Mesher();
  const p = (t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * size * 2.2, a[2] + (b[2] - a[2]) * t];
  for (let i = 0; i < n; i++) {
    const u = p(i / n);
    const v = p((i + 0.82) / n);
    m.tri(u, v, [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2 - size * 1.35, (u[2] + v[2]) / 2 + size * 0.16], colors[i % colors.length]);
    m.rod(u, p((i + 1) / n), size * 0.03, size * 0.03, 3, '#30383c');
  }
  return new Mesh(m.build(), new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }));
}

