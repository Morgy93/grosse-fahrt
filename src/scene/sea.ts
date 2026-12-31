import { BufferAttribute, BufferGeometry, Color, DirectionalLight, FogExp2, HemisphereLight, LineBasicMaterial, LineSegments, Matrix4, PCFShadowMap, PerspectiveCamera, Plane, Scene, Vector2, Vector3, Vector4, WebGLRenderer, WebGLRenderTarget, type Group, type Mesh } from 'three';
import type { Livery } from '../sim/types.ts';
import { clamp, lerp } from '../sim/util.ts';
import { DIRECT } from './mesh.ts';
import { bunting, Gulls, makeCoast, makeYard, Puffs, rng, SLIP, type Coast } from './props.ts';
import type { ShipLook } from './ship.ts';
import { Light, lightOf, makeSky, type Mood } from './sky.ts';
import { SPAN, Vessel } from './vessel.ts';
import { LAMPS, makeWater, Waves } from './water.ts';

export type Stage = 'titel' | 'fahrt' | 'helling';

export interface Subject {
  look: ShipLook;
  livery: Livery;
  name: string;
  /** Deutsche Flagge am Heck. */
  german?: boolean;
}

export interface SeaOptions {
  stage: Stage;
  mood: Mood;
  /** Keine Kamerafahrt und wenig Bewegung. */
  calm: boolean;
  small: boolean;
}

const UP = new Vector3(0, 1, 0);
/** Sektor eines Lichts, das rundum scheint. */
const ROUND = new Vector3(1, 0, -2);
const BIAS = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

/** Schiff auf See, vor der Küste oder auf der Helling. */
export class SeaScene {
  readonly mood: Mood;
  /** Ziel, dem sich Wetter und Tageszeit langsam nähern. */
  goal: Mood;
  /** Anteil des Bildes, um den das Schiff aus der Mitte rückt. */
  readonly shift = { x: 0, y: 0 };
  /** Fahrt durchs Wasser, 0 bis 1. */
  pace = 1;
  /** Drehung der Kamera durch den Spieler. */
  readonly orbit = { az: 0, el: 0, zoom: 1 };
  onSplash: () => void = () => {};
  /** Dreht den Lauf der Sonne um das Schiff. */
  turn: number;

  private readonly spin: number;
  private readonly stage: Stage;
  private readonly calm: boolean;
  private readonly host: HTMLElement;
  private readonly gl: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly world = new Scene();
  private readonly camera = new PerspectiveCamera(27, 1, 0.5, 6000);
  private readonly mirror = new PerspectiveCamera();
  private readonly pool: WebGLRenderTarget;
  private readonly light = new Light();
  private readonly waves = new Waves();
  private readonly sky: ReturnType<typeof makeSky>;
  private readonly water: ReturnType<typeof makeWater>;
  private readonly sun = new DirectionalLight('#fff', 3);
  private readonly air = new HemisphereLight('#fff', '#456', 1);
  private readonly smoke: Puffs;
  private readonly spray: Puffs;
  private readonly gulls: Gulls;
  private readonly rain: LineSegments<BufferGeometry, LineBasicMaterial>;
  private readonly drops: Float32Array;
  private coast: Coast | null = null;
  private readonly flags: Mesh[] = [];
  private vessel: Vessel | null = null;
  private readonly watch: ResizeObserver;
  private readonly clip = [new Plane(new Vector3(0, 1, 0), 0.08)];
  private t = 0;
  private pulse = 16;
  private count = 0;
  private sharp: number;
  private last = 0;
  private way = 0;
  private flash = 0;
  private puffTime = 0;
  /** Größe eines Punktes von einer Einheit in Bildpunkten bei Abstand eins. */
  private dot = 400;
  private w = 1;
  private h = 1;
  private readonly pose = { y: 0, pitch: 0, roll: 0, x: 0 };
  /** Stapellauf: verstrichene Zeit seit der Taufe, vorher −1. */
  private slip = -1;
  private speed = 0;
  private afloat = false;
  /** Zeit seit dem Aufschwimmen, für das Nachwippen. */
  private bob = 9;
  private readonly at = new Vector3();
  private grip: { x: number; y: number; id: number } | null = null;

  constructor(host: HTMLElement, o: SeaOptions) {
    this.host = host;
    this.stage = o.stage;
    this.calm = o.calm;
    // Auf Fahrt bescheint die Sonne vormittags die sichtbare Bordwand und geht abends hinter dem Schiff im Bild unter.
    // Das gelingt nur, wenn sie links herum läuft wie auf der Südhalbkugel.
    this.spin = o.stage === 'fahrt' ? -1 : 1;
    this.turn = o.stage === 'titel' ? 2.5 : o.stage === 'helling' ? 0.5 : 5.25;
    this.mood = { ...o.mood };
    this.goal = { ...o.mood };
    const gl = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.gl = gl;
    this.sharp = Math.min(devicePixelRatio || 1, o.small ? 1.25 : 2);
    gl.setPixelRatio(this.sharp);
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = PCFShadowMap;
    gl.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
    gl.domElement.setAttribute('aria-hidden', 'true');
    host.append(gl.domElement);

    this.pool = new WebGLRenderTarget(4, 4, { samples: 4 });
    this.sky = makeSky(this.light);
    this.water = makeWater(this.light, this.waves, o.small);
    this.water.material.uniforms.uReflect.value = this.pool.texture;
    this.scene.add(this.sky, this.water, this.world);
    this.world.fog = new FogExp2(0, 0.0011);
    this.scene.fog = this.world.fog;

    const s = this.sun;
    s.castShadow = true;
    s.shadow.mapSize.setScalar(o.small ? 1024 : 2048);
    Object.assign(s.shadow.camera, { left: -38, right: 38, top: 30, bottom: -26, near: 1, far: 220 });
    s.shadow.bias = -0.0006;
    s.shadow.normalBias = 0.06;
    this.scene.add(s, s.target, this.air);

    this.smoke = new Puffs(90, '#7d7a76');
    this.spray = new Puffs(o.small ? 260 : 620, '#ffffff', 0.72);
    this.spray.gravity = 9;
    this.spray.drag = 0.35;
    this.gulls = new Gulls(o.stage === 'fahrt' ? 5 : 8);
    this.scene.add(this.smoke.points, this.spray.points, this.gulls.mesh);

    const n = o.small ? 500 : 900;
    this.drops = new Float32Array(n * 6);
    const rand = rng(9);
    for (let i = 0; i < n; i++) this.drops.set([(rand() - 0.5) * 120, rand() * 60, (rand() - 0.5) * 120], i * 6);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(this.drops, 3));
    this.rain = new LineSegments(g, new LineBasicMaterial({ color: '#c8d4da', transparent: true, opacity: 0.34, depthWrite: false }));
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    this.scene.add(this.rain);
    this.camera.layers.enable(DIRECT);
    for (const x of [this.sky, this.water, this.rain, this.gulls.mesh, this.spray.points, this.smoke.points]) x.layers.set(DIRECT);

    if (o.stage === 'titel') {
      this.coast = makeCoast();
      this.coast.group.position.set(-36, 0, -262);
      this.coast.group.rotation.y = -0.16;
      this.scene.add(this.coast.group);
    }
    this.watch = new ResizeObserver(() => this.resize());
    this.watch.observe(host);
    this.resize();
    this.listen();
  }

  // ---------------------------------------------------------------- Schiff

  setShip(s: Subject): void {
    const old = this.vessel;
    const v = new Vessel(s.look, s.livery, s.name, s.german ?? true);
    this.vessel = v;
    this.scene.add(v.group);
    if (old) {
      this.scene.remove(old.group);
      old.dispose();
    }
    this.smoke.points.material.uniforms.uColor.value.set(v.smoke.tone);
    const u = this.water.material.uniforms;
    (u.uHull.value as Vector4).set(SPAN / 2, (v.model.beam * v.k) / 2, 1, 1);
    this.setWaves();
    if (this.stage === 'helling') this.dress(s);
  }
  private setWaves(): void {
    // Große Schiffe sehen groß aus, weil die Wellen neben ihnen klein sind.
    const scale = this.vessel ? clamp((0.95 * this.vessel.k) ** 0.72, 0.2, 1.15) : 1;
    this.waves.set(2.7, scale, this.mood.wind);
    this.water.material.uniforms.uGrain.value = clamp(1 / scale, 0.9, 2.6);
  }
  /** Werft um das Schiff und Wimpel über die Toppen. */
  private dress(s: Subject): void {
    const v = this.vessel!;
    const m = v.model;
    if (!this.coast) {
      const yard = makeYard(m.beam * v.k, m.top * v.k);
      this.coast = yard;
      this.scene.add(yard.group);
    }
    for (const f of this.flags) f.removeFromParent();
    this.flags.length = 0;
    const top: [number, number, number] = [m.flag[0] * v.k, m.flag[1] * v.k, 0];
    const colors = ['#b5352b', '#f2d24b', '#1d3f72', '#f6f1e4', '#1f7a4d', s.livery.a];
    for (const x of [SPAN / 2 - 1, -SPAN / 2 + 1]) {
      const b = bunting(top, [x, (m.side + 1.5) * v.k + 0.6, 0], Math.max(6, Math.round(Math.abs(x - top[0]) / 1.5)), 0.72, colors);
      v.group.add(b);
      this.flags.push(b);
    }
  }
  /** Die Flasche ist geflogen, das Schiff läuft ab. */
  launch(): void {
    if (this.slip < 0) this.slip = 0;
  }
  /** Der Ablauf ist vorüber, das Schiff liegt im Wasser. */
  get launched(): boolean {
    return this.afloat && this.bob > 1.5;
  }

  // ---------------------------------------------------------------- Bedienung

  private listen(): void {
    const el = this.gl.domElement;
    el.addEventListener('pointerdown', (e) => {
      this.grip = { x: e.clientX, y: e.clientY, id: e.pointerId };
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (this.grip?.id !== e.pointerId) return;
      this.orbit.az -= (e.clientX - this.grip.x) * 0.0052;
      this.orbit.el = clamp(this.orbit.el + (e.clientY - this.grip.y) * 0.003, -0.16, 0.7);
      this.grip.x = e.clientX;
      this.grip.y = e.clientY;
    });
    const end = (): void => {
      this.grip = null;
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.orbit.zoom = clamp(this.orbit.zoom * Math.exp(e.deltaY * 0.0011), 0.55, 1.9);
    }, { passive: false });
  }

  resize(): void {
    this.w = Math.max(1, this.host.clientWidth);
    this.h = Math.max(1, this.host.clientHeight);
    this.gl.setSize(this.w, this.h, false);
    const s = Math.min(1, 1100 / Math.max(this.w, this.h));
    this.pool.setSize(Math.max(64, Math.round(this.w * s)), Math.max(64, Math.round(this.h * s)));
  }

  // ---------------------------------------------------------------- Bild für Bild

  frame(now: number): void {
    const gap = now - this.last;
    const dt = Math.min(0.05, Math.max(0, gap / 1000));
    this.last = now;
    if (gap < 200) this.adapt(gap);
    this.step(this.calm ? dt * 0.5 : dt);
    this.draw();
  }

  /** Kommt die Grafikkarte nicht mit, sinkt die Auflösung Stufe um Stufe. */
  private adapt(gap: number): void {
    this.pulse += (gap - this.pulse) * 0.05;
    if (++this.count < 70 || this.pulse < 25 || this.sharp <= 0.6) return;
    this.sharp = Math.max(0.6, this.sharp * 0.78);
    this.count = 0;
    this.pulse = 16;
    this.gl.setPixelRatio(this.sharp);
    this.resize();
  }

  private step(dt: number): void {
    this.t += dt;
    const m = this.mood;
    const ease = 1 - Math.exp(-dt * 0.5);
    m.cloud += (this.goal.cloud - m.cloud) * ease;
    m.wind += (this.goal.wind - m.wind) * ease;
    m.rain += (this.goal.rain - m.rain) * ease;
    let dh = this.goal.hour - m.hour;
    if (dh < -12) dh += 24;
    if (dh > 12) dh -= 24;
    m.hour = (m.hour + dh * ease + 24) % 24;
    lightOf(m, this.turn, this.spin, this.light);

    const v = this.vessel;
    const speed = this.stage === 'helling' ? 0 : 7.5 * this.pace;
    this.way += speed * dt;
    this.setWaves();
    this.waves.advance(dt, speed * dt);

    // ------------------------------------------------ Lage des Schiffes
    const p = this.pose;
    const b = v ? (v.model.beam * v.k) / 2 : 5;
    if (this.stage === 'helling' && !this.afloat) this.slide(dt);
    else {
      const w = this.waves;
      let y = 0;
      let slope = 0;
      for (const x of [-26, -13, 0, 13, 26]) {
        const h = w.height(x + p.x, 0);
        y += h / 5;
        slope += (h * x) / 1690;
      }
      const roll = (w.height(p.x, b) - w.height(p.x, -b)) / (b * 2);
      const k = 1 - Math.exp(-dt * 3.2);
      p.y += (y * 0.85 - p.y) * k;
      p.pitch += (Math.atan(slope) * 0.95 - p.pitch) * k;
      p.roll += (clamp(-roll, -0.3, 0.3) * 0.62 + Math.sin(this.t * 0.83) * 0.012 * (0.4 + m.wind) - p.roll) * k;
      if (this.stage === 'helling') {
        this.bob += dt;
        this.speed *= Math.exp(-dt * 0.3);
        p.x -= this.speed * dt;
        const swing = Math.exp(-this.bob * 0.5);
        p.pitch += Math.sin(this.bob * 1.7) * swing * 0.05 * dt * 3;
        p.y -= Math.sin(this.bob * 2.1) * swing * 0.5 * dt * 3;
      }
    }
    if (v) {
      v.group.position.set(p.x, p.y, 0);
      v.group.rotation.set(p.roll, 0, p.pitch);
      v.tick(this.t, dt, clamp(m.wind + 0.25 * this.pace, 0, 1), this.stage === 'helling' ? 2.6 : Math.PI - 0.35, clamp(this.light.night * 1.5 + m.cloud * m.wind * 0.35, 0, 1), this.dot);
      this.puff(dt, v);
      // Der Bug taucht ein und wirft Gischt.
      if (m.wind > 0.55 && this.stage === 'fahrt') {
        const dip = this.waves.height(28, 0) - (p.y + Math.sin(p.pitch) * 28);
        if (dip > 0.7 && Math.random() < dt * 26) for (const s of [1, -1]) this.burst([27 + Math.random() * 3, 0.6, s * b * 0.4], [3, 4 + dip * 2.4, s * (3 + dip * 2)], 5, 2.6);
      }
    }
    this.spray.tick(dt, 0.55, [-3, 0, 0]);
    this.gulls.mesh.visible = m.wind < 0.75 && this.light.night < 0.4;
    if (this.gulls.mesh.visible) {
      this.gulls.mesh.position.x = p.x * 0.6;
      this.gulls.tick(this.t, m.wind);
    }

    // ------------------------------------------------ Regen und Blitze
    this.rain.visible = m.rain > 0.05;
    if (this.rain.visible) this.pour(dt);
    if (m.rain > 0.6 && !this.calm && Math.random() < dt * 0.09) this.flash = 1;
    this.flash = Math.max(0, this.flash - dt * (this.flash > 0.6 ? 7 : 2.2));

    if (this.coast) {
      // Die Küste zieht erst vorbei und bleibt dann weit draußen fast stehen.
      // Der Leuchtturm soll gleich zu Anfang frei neben dem Mast stehen, im schmalen Hochformat also weiter links.
      if (this.stage === 'titel') this.coast.group.position.x = (this.h > this.w ? -156 : -118) - 120 * (1 - Math.exp(-this.way / 1100));
      this.coast.tick(this.t, Math.max(this.light.night, clamp(0.55 - Math.abs(m.hour - 5.6) * 0.5, 0, 0.45)));
    }
    this.aim();
    this.shine();
  }

  /**
   * Ablauf von der Helling: erst zögert das Schiff, dann gibt es kein Halten.
   * Das Heck schwimmt zuerst auf, der Bug rutscht noch auf der Bahn.
   */
  private slide(dt: number): void {
    const p = this.pose;
    const v = this.vessel;
    if (!v) return;
    const t = Math.tan(SLIP.tilt);
    const keel = v.model.draft * v.k;
    const base = SLIP.base + 0.5 + keel;
    if (this.slip >= 0) {
      this.slip += dt;
      const lift0 = 30 - (keel * 0.9 + 0.5 + SLIP.base) / t;
      const lift1 = -base / t - 30;
      const lift = clamp((lift0 - p.x) / (lift0 - lift1), 0, 1);
      const wet = clamp((-p.x - 2) / 60, 0, 1);
      const push = this.slip < 1.2 ? 0.05 : 1.25 * (1 - lift);
      this.speed = Math.max(0, this.speed + (push - (0.0075 * this.speed ** 2 + 0.03 * this.speed) * wet) * dt);
      const before = p.x;
      p.x -= this.speed * dt;
      p.pitch = SLIP.tilt * (1 - lift ** 1.4);
      p.y = SLIP.base + 0.5 + keel + (p.x + 30) * t - 30 * Math.sin(p.pitch);
      if (p.x < -5 && this.speed > 2 && this.slip < 26) {
        const b = (v.model.beam * v.k) / 2;
        const power = clamp(this.speed / 10, 0, 1.2) * (1 - lift * 0.8);
        // Wo die Bordwand ins Wasser taucht, schießt es zur Seite weg.
        const line = Math.min(-p.y / Math.max(Math.sin(p.pitch), 0.012) + p.x, p.x + 28);
        const stern = p.x - 30;
        for (let n = 0; n < 2; n++) {
          if (Math.random() > dt * 60 * power) continue;
          for (const s of [1, -1]) this.burst([lerp(stern, Math.max(stern + 6, line), Math.random()), 0.2, s * (b + 0.2)], [-this.speed * 0.4, 2 + 6 * power, s * (2.5 + 5 * power)], 4, 1.7);
          this.burst([stern - 0.6, 0.2, (Math.random() - 0.5) * b * 1.6], [-this.speed * 1.1, 2.5 + 6 * power, (Math.random() - 0.5) * 7], 5, 1.9);
        }
      }
      if (p.x < -12 && before >= -12) this.onSplash();
      if (p.y <= 0.02) {
        this.afloat = true;
        this.bob = 0;
      }
      return;
    }
    p.x = 0;
    p.y = base;
    p.pitch = SLIP.tilt;
  }
  private burst(p: [number, number, number], v: [number, number, number], n: number, size: number): void {
    for (let i = 0; i < n; i++) this.spray.add([p[0] + (Math.random() - 0.5) * 2, p[1], p[2]], [v[0] + (Math.random() - 0.5) * 5, v[1] * (0.5 + Math.random() * 0.7), v[2] * (0.4 + Math.random() * 0.9)], 0.9 + Math.random() * 0.9, size * 0.3, size * (0.7 + Math.random() * 0.8));
  }
  private puff(dt: number, v: Vessel): void {
    const steam = this.stage === 'helling' ? 0 : v.smoke.power;
    this.puffTime -= dt;
    const at = this.at.set(v.smoke.x, v.smoke.y, v.smoke.z).applyEuler(v.group.rotation).add(v.group.position);
    if (steam && this.puffTime <= 0) {
      this.puffTime = 0.085;
      const r = Math.max(0.7, v.k * 1.4);
      this.smoke.add([at.x, at.y, at.z], [-1.5 + Math.random(), 4.2 + Math.random() * 1.6, (Math.random() - 0.5) * 0.8], 5.5 + Math.random() * 2, r * 1.2, r * 9);
    }
    this.smoke.tick(dt, steam, [-7 - this.mood.wind * 8 - this.pace * 4, 1.3 - this.mood.wind * 0.7, 2.4 + this.mood.wind * 3]);
  }
  private pour(dt: number): void {
    const d = this.drops;
    const c = this.camera.position;
    const fall = 58 * dt;
    const drift = -22 * dt;
    for (let i = 0; i < d.length; i += 6) {
      d[i] += drift;
      d[i + 1] -= fall;
      if (d[i + 1] < -2 || Math.abs(d[i] - c.x) > 62 || Math.abs(d[i + 2] - c.z) > 62) {
        d[i] = c.x + (Math.random() - 0.5) * 120;
        d[i + 1] = c.y + Math.random() * 34;
        d[i + 2] = c.z + (Math.random() - 0.5) * 120;
      }
      d[i + 3] = d[i] + 0.62;
      d[i + 4] = d[i + 1] + 1.7;
      d[i + 5] = d[i + 2];
    }
    this.rain.geometry.getAttribute('position').needsUpdate = true;
    this.rain.geometry.setDrawRange(0, Math.round((d.length / 3) * clamp(this.mood.rain * 1.2, 0, 1)));
  }

  /** Kamera um das Schiff, mit langsamer eigener Bewegung. */
  private aim(): void {
    const o = this.orbit;
    const v = this.vessel;
    const tall = v ? v.model.top * v.k : 12;
    const portrait = this.h > this.w;
    const slow = this.calm ? 0 : this.t;
    const cam = this.camera;
    let az: number;
    let el: number;
    let dist: number;
    const t = this.at;
    if (this.stage === 'helling') {
      // Erst am Bug bei der Taufe, dann schwenkt der Blick zur Wasserseite.
      const p = this.pose;
      const u = clamp((this.slip - 0.6) / 7.5, 0, 1);
      const s = this.calm ? (this.slip > 0.6 ? 1 : 0) : u * u * (3 - 2 * u);
      az = lerp(1.02, -0.86, s) + o.az + Math.sin(slow * 0.11) * 0.03;
      el = lerp(0.1, 0.085, s) + o.el;
      dist = lerp(66, 120, s);
      t.set(p.x * 0.92 + lerp(15, -4, s), lerp(8 + tall * 0.12, 5.5 + tall * 0.1, s), 0);
    } else {
      az = (this.stage === 'titel' ? 0.66 : 0.72) + o.az + Math.sin(slow * 0.05) * 0.1;
      el = 0.075 + o.el + Math.sin(slow * 0.037) * 0.014;
      dist = this.stage === 'titel' ? 112 : 108;
      t.set(0, 3.4 + tall * 0.22, 0);
    }
    // Im Hochformat muss das Schiff in die Breite passen.
    const fit = clamp(1.36 / (this.w / this.h), 1, 2.5);
    dist *= o.zoom * lerp(1, fit, portrait ? 0.86 : 0.7);
    cam.position.set(t.x + Math.sin(az) * Math.cos(el) * dist, Math.max(2.1, t.y + Math.sin(el) * dist), t.z + Math.cos(az) * Math.cos(el) * dist);
    const over = this.waves.height(cam.position.x, cam.position.z) + 1.3;
    if (cam.position.y < over) cam.position.y = over;
    cam.lookAt(t);
    cam.aspect = this.w / this.h;
    cam.setViewOffset(this.w, this.h, -this.shift.x * this.w, this.shift.y * this.h, this.w, this.h);
    cam.updateMatrixWorld();
  }

  private shine(): void {
    const l = this.light;
    const m = this.mood;
    const u = this.water.material.uniforms;
    const s = this.sky.material.uniforms;
    s.uNight.value = u.uNight.value = l.night;
    s.uTime.value = u.uTime.value = this.t;
    s.uCloud.value = m.cloud;
    s.uStars.value = l.stars;
    s.uFace.value = l.face;
    s.uFlash.value = u.uFlash.value = this.flash;
    (s.uDrift.value as Vector3).set(this.t * 0.006 * (0.5 + m.wind * 2) + this.way * 0.0004, 0, this.t * 0.003);
    (u.uEye.value as Vector2).set(this.camera.position.x, this.camera.position.z);
    (u.uShift.value as Vector2).set(this.way, 0);
    u.uSea.value = m.wind;
    u.uPower.value = l.power * 0.42;
    u.uPath.value = l.path;
    const hull = u.uHull.value as Vector4;
    const back = this.stage === 'helling';
    hull.z = back ? clamp(this.speed / 7, 0, 1.3) : 0.35 + this.pace * 0.65;
    hull.w = back && this.pose.x > -6 ? 0 : 1;
    // Beim Ablauf fährt das Schiff mit dem Heck voran.
    (u.uShip.value as Vector3).set(this.pose.x, 0, back ? Math.PI : 0);
    const haze = 0.00085 + m.rain * 0.0016 + m.cloud * 0.0004;
    u.uHaze.value = haze;
    const fog = this.world.fog as FogExp2;
    fog.density = haze * 1.02;
    fog.color.copy(l.horizon).lerp(l.glow, 0.12);

    this.sun.color.copy(l.beam);
    this.sun.intensity = l.power + this.flash * 2;
    this.sun.position.copy(l.sun).multiplyScalar(100);
    if (l.sun.y < 0.16) this.sun.position.y = 16;
    this.sun.target.position.set(this.pose.x, 4, 0);
    this.sun.position.add(this.sun.target.position);
    this.air.color.copy(l.above).lerp(white, 0.35);
    this.air.groundColor.copy(l.below).lerp(white, 0.1);
    this.air.intensity = l.ambient * 1.5 + this.flash * 2.5;
    const soft = this.smoke.points.material.uniforms;
    const lit = (soft.uLight.value as Color).copy(l.above).lerp(l.beam, 0.45).multiplyScalar(lerp(1.15, 0.5, l.night));
    // Ohne diesen Blaustich sähe der Rauch vor dem Nachthimmel braun aus.
    lit.r *= lerp(1, 0.6, l.night);
    lit.b *= lerp(1, 1.4, l.night);
    (this.spray.points.material.uniforms.uLight.value as Color).copy(lit);
    this.lamps();
    this.dot = (this.h * this.gl.getPixelRatio()) / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    soft.uScale.value = this.dot;
    this.spray.points.material.uniforms.uScale.value = this.dot;
  }

  /** Meldet dem Wasser alle Lichter, die sich darin spiegeln. */
  private lamps(): void {
    const u = this.water.material.uniforms;
    const at = u.uLamp.value as Vector4[];
    const tone = u.uLampTone.value as Color[];
    const face = u.uLampFace.value as Vector3[];
    let n = 0;
    let lit = 0;
    const put = (g: Group, p: Vector3, reach: number, color: Color, power: number, sector: Vector3): void => {
      if (n >= LAMPS) return;
      const w = this.at.copy(p).applyEuler(g.rotation).add(g.position);
      at[n].set(w.x, w.y, w.z, reach * reach);
      tone[n].copy(color).multiplyScalar(power);
      face[n++].copy(sector);
      lit += power;
    };
    const v = this.vessel;
    if (v && v.glow > 0.02) for (const l of v.lights) put(v.group, l.at, 40, l.color, l.cast * v.glow * 3.4, l.face);
    const b = this.coast?.beacon;
    if (b && this.light.night > 0.02) put(this.coast!.group, b.at, 260, b.color, b.power * this.light.night * 3, ROUND);
    for (; n < LAMPS; n++) tone[n].setScalar(0);
    u.uLit.value = lit;
  }

  private draw(): void {
    const { gl, camera: c, mirror: r } = this;
    gl.shadowMap.autoUpdate = true;
    // Spiegelbild von Schiff und Küste, von unter der Wasserfläche gesehen
    if (this.vessel) {
      const look = c.getWorldDirection(this.at);
      r.position.set(c.position.x, -c.position.y, c.position.z);
      const target = new Vector3(c.position.x + look.x, -(c.position.y + look.y), c.position.z + look.z);
      const up = UP.clone().applyQuaternion(c.quaternion);
      r.up.set(up.x, -up.y, up.z);
      r.lookAt(target);
      r.projectionMatrix.copy(c.projectionMatrix);
      r.projectionMatrixInverse.copy(c.projectionMatrixInverse);
      r.updateMatrixWorld();
      (this.water.material.uniforms.uMirror.value as Matrix4).copy(BIAS).multiply(r.projectionMatrix).multiply(r.matrixWorldInverse);
      gl.clippingPlanes = this.clip;
      gl.setRenderTarget(this.pool);
      gl.setClearColor(0, 0);
      gl.clear();
      gl.render(this.scene, r);
      gl.setRenderTarget(null);
      gl.clippingPlanes = [];
      // Die Schatten dieses Bildes stehen damit schon fest.
      gl.shadowMap.autoUpdate = false;
    }
    gl.render(this.scene, c);
  }

  dispose(): void {
    this.watch.disconnect();
    this.vessel?.dispose();
    this.coast?.dispose();
    this.smoke.dispose();
    this.spray.dispose();
    this.gulls.dispose();
    this.rain.geometry.dispose();
    this.rain.material.dispose();
    this.sky.geometry.dispose();
    this.sky.material.dispose();
    this.water.geometry.dispose();
    this.water.material.dispose();
    for (const f of this.flags) f.geometry.dispose();
    this.pool.dispose();
    this.gl.dispose();
    this.gl.forceContextLoss();
    this.gl.domElement.remove();
  }
}
const white = new Color('#fff');
