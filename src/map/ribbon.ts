import { BufferAttribute, Color, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial, type IUniform } from 'three';
import { LINE_FRAG, LINE_VERT } from './shaders.ts';

export interface RibbonStyle {
  color: Color;
  /** Halbe Breite in Bildpunkten. */
  width: number;
  alpha?: number;
  /** Strich und Lücke in Bildpunkten. */
  dash?: readonly [number, number];
  order: number;
}

/** Ein Linienzug gleicher Bildbreite, dreimal nebeneinander für den Umlauf um die Welt. */
export class Ribbon {
  readonly group = new Group();
  readonly material: ShaderMaterial;
  private geometry: InstancedBufferGeometry;

  constructor(shared: Record<string, IUniform>, style: RibbonStyle) {
    this.material = new ShaderMaterial({
      vertexShader: LINE_VERT,
      fragmentShader: LINE_FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uRes: shared.uRes, uPx: shared.uPx, uLimits: shared.uLimits, uTime: { value: 0 },
        uColor: { value: style.color }, uWidth: { value: style.width }, uAlpha: { value: style.alpha ?? 1 }, uDash: { value: style.dash ? [...style.dash] : [0, 0] }, uFade: { value: [0, 0] },
      },
    });
    this.geometry = new InstancedBufferGeometry();
    this.geometry.setAttribute('position', new BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
    this.geometry.setIndex([0, 1, 2, 0, 2, 3]);
    this.setSegments(new Float32Array(0));
    for (const x of [-360, 0, 360]) {
      const m = new Mesh(this.geometry, this.material);
      m.position.x = x;
      m.frustumCulled = false;
      m.renderOrder = style.order;
      this.group.add(m);
    }
  }

  /** Einzelne Abschnitte als x0, y0, x1, y1. */
  setSegments(seg: Float32Array, run?: Float32Array): void {
    const n = seg.length / 4;
    this.geometry.setAttribute('seg', new InstancedBufferAttribute(seg, 4));
    this.geometry.setAttribute('run', new InstancedBufferAttribute(run ?? new Float32Array(n * 2), 2));
    this.geometry.instanceCount = n;
    this.group.visible = n > 0;
  }

  /** Zusammenhängende Punkte als x, y im Wechsel. */
  setPath(pts: ArrayLike<number>): void {
    const n = Math.max(0, pts.length / 2 - 1);
    const seg = new Float32Array(n * 4);
    const run = new Float32Array(n * 2);
    let s = 0;
    for (let i = 0; i < n; i++) {
      seg.set([pts[i * 2], pts[i * 2 + 1], pts[i * 2 + 2], pts[i * 2 + 3]], i * 4);
      const l = Math.hypot(pts[i * 2 + 2] - pts[i * 2], pts[i * 2 + 3] - pts[i * 2 + 1]);
      run[i * 2] = s;
      s += l;
      run[i * 2 + 1] = s;
    }
    this.setSegments(seg, run);
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

/** Rundet die Ecken eines Linienzuges, damit Kurswechsel wie gefahren aussehen. */
export function rounded(pts: readonly number[], radius: number): number[] {
  const n = pts.length / 2;
  if (n < 3) return [...pts];
  const out = [pts[0], pts[1]];
  for (let i = 1; i + 1 < n; i++) {
    const [ax, ay, bx, by, cx, cy] = pts.slice(i * 2 - 2, i * 2 + 4);
    const la = Math.hypot(bx - ax, by - ay) || 1e-6;
    const lc = Math.hypot(cx - bx, cy - by) || 1e-6;
    const r = Math.min(radius, la * 0.45, lc * 0.45);
    const p = [bx + ((ax - bx) / la) * r, by + ((ay - by) / la) * r];
    const q = [bx + ((cx - bx) / lc) * r, by + ((cy - by) / lc) * r];
    const turn = Math.abs(((bx - ax) * (cy - by) - (by - ay) * (cx - bx)) / (la * lc));
    const steps = turn < 0.03 ? 1 : 5;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      out.push((1 - t) ** 2 * p[0] + 2 * t * (1 - t) * bx + t * t * q[0], (1 - t) ** 2 * p[1] + 2 * t * (1 - t) * by + t * t * q[1]);
    }
  }
  out.push(pts[n * 2 - 2], pts[n * 2 - 1]);
  return out;
}
