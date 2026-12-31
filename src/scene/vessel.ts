import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Points, ShaderMaterial, Vector3 } from 'three';
import { ENGINE } from '../sim/data/ships.ts';
import type { Livery } from '../sim/types.ts';
import { clamp } from '../sim/util.ts';
import { DIRECT } from './mesh.ts';
import { Cloth, plate, symbolPlate, wrap } from './props.ts';
import { buildShip, type ShipLook, type ShipModel } from './ship.ts';

/** Länge jedes Schiffes in der Szene. Die Wellen passen sich an. */
export const SPAN = 60;

/** Ein Licht an Bord. Zu sehen ist es als Leuchtpunkt, sein Spiegelbild rechnet das Wasser. */
export interface Lamp {
  /** Ort am Schiff, in Einheiten der Szene. */
  at: Vector3;
  color: Color;
  power: number;
  /** Stärke der Spiegelung. Topplichter leuchten viel weiter als die anderen. */
  cast: number;
  /** Mitte des Sektors in x und z, dazu der Kosinus seines halben Winkels. */
  face: Vector3;
}

// Sektoren, wie sie auf See vorgeschrieben sind: Topplichter 225 Grad voraus, Hecklicht 135 Grad achteraus,
// Seitenlichter je 112,5 Grad. Rot und Grün sieht man zusammen nur genau von vorn.
const AHEAD = [1, 0, -0.383] as const;
const ASTERN = [-1, 0, 0.383] as const;
const STARBOARD = [0.556, 0.831, 0.556] as const;
const PORT = [0.556, -0.831, 0.556] as const;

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
  readonly lights: readonly Lamp[];
  /** Wie hell die Lichter gerade brennen, 0 bis 1. */
  glow = 0;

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
    const lamp = (x: number, y: number, z: number, color: string, power: number, cast: number, face: readonly [number, number, number]): Lamp => ({ at: new Vector3(x, y, z), color: new Color(color), power, cast, face: new Vector3(...face) });
    this.lights = [
      lamp(m.flag[0] * k, m.flag[1] * k + 0.1, 0, '#fff3d6', 1, 1, AHEAD), lamp(m.fore[0] * k, m.fore[1] * k + 0.1, 0, '#fff3d6', 0.8, 0.85, AHEAD), lamp(-SPAN / 2 + 0.3, m.ensign[1] * k, 0, '#fff3d6', 0.7, 0.5, ASTERN),
      lamp(m.flag[0] * k + 1.4, m.flag[1] * k * 0.6, half, '#3df08a', 0.9, 0.42, STARBOARD), lamp(m.flag[0] * k + 1.4, m.flag[1] * k * 0.6, -half, '#ff4a3a', 0.9, 0.5, PORT),
    ];
    const lg = new BufferGeometry();
    const put = (name: string, f: (l: Lamp) => number[]): unknown => lg.setAttribute(name, new BufferAttribute(new Float32Array(this.lights.flatMap(f)), 3));
    put('position', (l) => l.at.toArray());
    // Auf dem Bildschirm wird die Farbe unmittelbar aufaddiert, also braucht sie schon dessen Farbraum.
    put('look', (l) => l.color.clone().convertLinearToSRGB().multiplyScalar(l.power).toArray());
    put('face', (l) => l.face.toArray());
    this.lamps = new Points(lg, new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uPower: { value: 0 }, uScale: { value: 400 } },
      vertexShader: 'attribute vec3 look; attribute vec3 face; varying vec3 vC; uniform float uScale; void main(){ vec3 to = transpose(mat3(modelMatrix)) * (cameraPosition - (modelMatrix * vec4(position, 1.0)).xyz); vC = look * smoothstep(face.z - 0.05, face.z + 0.05, dot(normalize(to.xz), face.xy)); vec4 p = modelViewMatrix * vec4(position, 1.0); gl_PointSize = clamp(2.9 * uScale / max(-p.z, 1.0), 6.0, 90.0); gl_Position = projectionMatrix * p; }',
      fragmentShader: 'varying vec3 vC; uniform float uPower; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float g = pow(max(1.0 - r, 0.0), 3.2) + smoothstep(0.16, 0.05, r); gl_FragColor = vec4(vC * g * uPower, 1.0); }',
    }));
    this.lamps.frustumCulled = false;
    this.lamps.layers.set(DIRECT);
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
    this.glow = dark;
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
