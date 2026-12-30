import { AdditiveBlending, BufferAttribute, BufferGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Points, ShaderMaterial } from 'three';
import { ENGINE } from '../sim/data/ships.ts';
import type { Livery } from '../sim/types.ts';
import { clamp } from '../sim/util.ts';
import { Cloth, plate, symbolPlate, wrap } from './props.ts';
import { buildShip, type ShipLook, type ShipModel } from './ship.ts';

/** Länge jedes Schiffes in der Szene. Die Wellen passen sich an. */
export const SPAN = 60;

const paint = new MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.05 });
const rotorPaint = new MeshStandardMaterial({ color: '#eceadf', roughness: 0.5 });

/** Schiff mit allem, was dazugehört: Name, Schornsteinmarke, Flaggen und Rotoren. */
export class Vessel {
  readonly group = new Group();
  readonly model: ShipModel;
  /** Maßstab von Metern in die Szene. */
  readonly k: number;
  readonly smoke: { x: number; y: number; z: number; tone: string; power: number };
  private readonly hull: Mesh<BufferGeometry, MeshStandardMaterial>;
  private readonly cloths: Cloth[] = [];
  private readonly rotors: Mesh[] = [];
  private readonly plates: Mesh[] = [];
  private readonly panes: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly lamps: Points<BufferGeometry, ShaderMaterial>;

  constructor(look: ShipLook, livery: Livery, name: string, german: boolean) {
    const m = buildShip(look, 2);
    this.model = m;
    const k = SPAN / m.length;
    this.k = k;
    this.hull = new Mesh(m.geometry, paint);
    this.hull.scale.setScalar(k);
    this.hull.castShadow = true;
    this.hull.receiveShadow = true;
    this.group.add(this.hull);

    // Name am Bug, auf beiden Seiten
    const light = parseInt(look.hull.slice(1, 3), 16) * 0.3 + parseInt(look.hull.slice(3, 5), 16) * 0.6 + parseInt(look.hull.slice(5, 7), 16) * 0.1;
    const ink = look.spec.cls === 'kuehl' || light > 140 ? '#22303c' : '#f3efe2';
    const text = name.toUpperCase();
    const h = clamp(Math.max(m.name.h, 0.62 / k), 0.7, m.side * 0.5);
    const w = Math.min(h * Math.max(2, text.length * 0.58), m.length * 0.2);
    const skin = m.geometry.getAttribute('position').array;
    for (const side of [1, -1] as const) {
      const p = plate(w * k, h * k, 512, (c, W, H) => {
        c.font = `750 ${H * 0.94}px "Sofia Sans Semi Condensed Variable", "Arial Narrow", sans-serif`;
        c.letterSpacing = `${H * 0.06}px`;
        c.fillStyle = ink;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(text, W / 2, H * 0.55, W);
      });
      if (wrap(p, skin, m.name.x - w * 0.5, Math.max(m.name.y, m.side * 0.5 + h * 0.3), w, h, side, k)) this.plates.push(p);
    }
    // Zeichen der Reederei am Schornstein
    if (m.mark.r > 0) {
      for (const side of [1, -1]) {
        const p = symbolPlate(livery, m.mark.r * 2.1 * k);
        if (!p) continue;
        p.position.set(m.mark.x * k, m.mark.y * k, side * (m.mark.z * k + 0.03));
        if (side < 0) p.rotation.y = Math.PI;
        this.plates.push(p);
      }
    }
    this.group.add(...this.plates);

    // Licht hinter den Bullaugen, aber nicht in jeder Kammer
    const lit: number[] = [];
    m.panes.forEach((at, i) => {
      if ((i * 7919 + 13) % 10 > 5) return;
      for (let j = 0; j < 18; j += 3) lit.push(skin[at + j] + 0.02, skin[at + j + 1], skin[at + j + 2] + Math.sign(skin[at + 2]) * 0.02);
    });
    const pg = new BufferGeometry();
    pg.setAttribute('position', new BufferAttribute(new Float32Array(lit), 3));
    this.panes = new Mesh(pg, new MeshBasicMaterial({ color: '#ffd68a', transparent: true, opacity: 0, side: DoubleSide }));
    this.panes.scale.setScalar(k);
    this.group.add(this.panes);
    // Topplichter weiß, Backbord rot, Steuerbord grün, Hecklicht weiß
    const half = (m.beam / 2) * k;
    // Das vordere Licht sitzt auf dem höchsten Punkt des Vorschiffs.
    let fore = [m.length * 0.4, 0, 0];
    for (let i = 0; i < skin.length; i += 3) if (skin[i] > m.length * 0.12 && skin[i + 1] > fore[1]) fore = [skin[i], skin[i + 1], skin[i + 2]];
    const lamps: [number, number, number, string, number][] = [
      [m.flag[0] * k, m.flag[1] * k + 0.1, 0, '#fff3d6', 1], [fore[0] * k, fore[1] * k + 0.1, fore[2] * k, '#fff3d6', 0.8], [-SPAN / 2 + 0.3, m.ensign[1] * k, 0, '#fff3d6', 0.7],
      [m.flag[0] * k + 1.4, m.flag[1] * k * 0.6, half, '#3df08a', 0.9], [m.flag[0] * k + 1.4, m.flag[1] * k * 0.6, -half, '#ff4a3a', 0.9],
    ];
    const lg = new BufferGeometry();
    lg.setAttribute('position', new BufferAttribute(new Float32Array(lamps.flatMap((l) => [l[0], l[1], l[2]])), 3));
    lg.setAttribute('look', new BufferAttribute(new Float32Array(lamps.flatMap((l) => [1, 3, 5].map((c) => (parseInt(l[3].slice(c, c + 2), 16) / 255) * l[4]))), 3));
    this.lamps = new Points(lg, new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uPower: { value: 0 }, uScale: { value: 400 } },
      vertexShader: 'attribute vec3 look; varying vec3 vC; uniform float uScale; void main(){ vC = look; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_PointSize = clamp(2.9 * uScale / max(-p.z, 1.0), 6.0, 90.0); gl_Position = projectionMatrix * p; }',
      fragmentShader: 'varying vec3 vC; uniform float uPower; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float g = pow(max(1.0 - r, 0.0), 3.2) + smoothstep(0.16, 0.05, r); gl_FragColor = vec4(vC * g * uPower, 1.0); }',
    }));
    this.lamps.frustumCulled = false;
    this.group.add(this.lamps);

    const size = Math.max(2.1, 3.1 * k);
    const house = Cloth.house(livery, size);
    house.mesh.position.set(m.flag[0] * k, m.flag[1] * k, m.flag[2] * k);
    this.cloths.push(house);
    if (german) {
      const e = Cloth.ensign(size * 0.92);
      e.mesh.position.set(m.ensign[0] * k - 0.1, m.ensign[1] * k + size * 0.72, 0);
      this.cloths.push(e);
      const pole = new Mesh(new CylinderGeometry(0.05, 0.06, size * 0.85, 5), rotorPaint);
      pole.position.set(m.ensign[0] * k, m.ensign[1] * k + size * 0.36, 0);
      this.plates.push(pole);
      this.group.add(pole);
    }
    this.group.add(...this.cloths.map((c) => c.mesh));

    for (const [x, y, z] of m.rotors) {
      const tall = 13 + m.length * 0.055;
      const r = 1.4 + m.length * 0.0055;
      const g = new Mesh(new CylinderGeometry(r * k, r * k, tall * k, 9), rotorPaint);
      g.position.set(x * k, (y + 1.6 + tall / 2) * k, z * k);
      g.castShadow = true;
      this.rotors.push(g);
      this.group.add(g);
    }

    const engine = look.spec.engine;
    const clean = ENGINE[engine].co2 < 0.5;
    this.smoke = { x: m.smoke[0] * k, y: m.smoke[1] * k, z: m.smoke[2] * k, tone: engine === 'dampf' ? '#4a4744' : clean ? '#eef3f4' : engine === 'lng' ? '#b9bdbd' : '#7d7a76', power: engine === 'dampf' ? 0.5 : clean ? 0.16 : engine === 'lng' ? 0.14 : 0.36 };
  }

  /** `turn` ist die Richtung, in die der Wind an Bord weht. */
  tick(t: number, dt: number, wind: number, turn: number, dark: number, scale: number): void {
    this.panes.visible = this.lamps.visible = dark > 0.02;
    this.panes.material.opacity = dark;
    this.lamps.material.uniforms.uPower.value = dark;
    this.lamps.material.uniforms.uScale.value = scale;
    for (const c of this.cloths) {
      c.mesh.rotation.y = turn + Math.sin(t * 0.7) * 0.12;
      c.tick(t, wind);
    }
    for (const r of this.rotors) r.rotation.y += dt * 9;
  }
  dispose(): void {
    this.hull.geometry.dispose();
    for (const c of this.cloths) c.dispose();
    for (const r of this.rotors) r.geometry.dispose();
    for (const p of this.plates) p.geometry.dispose();
    this.panes.geometry.dispose();
    this.panes.material.dispose();
    this.lamps.geometry.dispose();
    this.lamps.material.dispose();
  }
}
