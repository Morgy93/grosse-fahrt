import {
  BufferAttribute, BufferGeometry, CanvasTexture, CylinderGeometry, DataTexture, DirectionalLight, DoubleSide, Group, HalfFloatType, HemisphereLight, LinearFilter, Matrix4, Mesh, MeshLambertMaterial, NoColorSpace,
  PCFShadowMap, PerspectiveCamera, PlaneGeometry, RedFormat, RepeatWrapping, Scene, ShaderMaterial, ShadowMaterial, Vector2, Vector3, Vector4, WebGLRenderer, WebGLRenderTarget, type Color, type IUniform,
} from 'three';
import { drawFlag, liveryKey } from '../lib/flag.ts';
import { buildShip, lookKey, type ShipLook } from '../scene/ship.ts';
import { seaward, type Track } from '../sim/routes.ts';
import type { Livery } from '../sim/types.ts';
import { clamp, lerp } from '../sim/util.ts';
import { Border, gridFor } from './border.ts';
import './chart.css';
import { EUROPE, WORLD, Y_MAX, Y_MIN, yOf, type Field, type LandLevel, type LandReply } from './geo.ts';
import CANALS from './kanaele.json';
import { Labels, type PortMark } from './labels.ts';
import { prepareLand } from './land.ts';
import { ROSES, WATERS, compassRose, digits, waterNames } from './print.ts';
import { Ribbon } from './ribbon.ts';
import * as GL from './shaders.ts';
import { COLOR_KEYS, THEMES, colorsOf, type ThemeId } from './theme.ts';
import { Lens, closeness, flight, keep, type Insets, type View } from './view.ts';

export type { PortMark } from './labels.ts';
export type { View } from './view.ts';

export interface ShipMark {
  id: number;
  own: boolean;
  lon: number;
  lat: number;
  /** Kurs in Grad, nur auf See von Bedeutung. */
  course: number;
  tdw: number;
  look: ShipLook;
  /** Hafen, in dem das Schiff liegt, sonst −1. */
  port: number;
  /** Platz am Kai, 0 liegt innen. */
  berth: number;
  track: Track | null;
  /** Zurückgelegte Seemeilen auf der Strecke. */
  done: number;
}
export interface FlagMark {
  port: number;
  lon: number;
  lat: number;
  livery: Livery;
  /** 1 ist die Agentur, 3 das Kontorhaus. */
  level: number;
  own: boolean;
}
export interface StormMark {
  id: number;
  lon: number;
  lat: number;
  /** Halbmesser in Seemeilen. */
  radius: number;
  power: number;
}
export interface IceMark {
  lon: number;
  lat: number;
}
export type Pick = { kind: 'ship'; id: number } | { kind: 'port'; index: number };

export interface ChartOptions {
  theme: ThemeId;
  view: View;
  /** Weniger Bewegung, wenn das System darum bittet. */
  calm: boolean;
  small: boolean;
}

interface Boat {
  mark: ShipMark;
  mesh: Mesh;
  model: ReturnType<typeof buildShip>;
  key: string;
  off: Vector2;
  turn: number;
  fresh: boolean;
  /** Ort auf dem Bildschirm und Länge in Bildpunkten. */
  sx: number;
  sy: number;
  px: number;
}

/** Fahrtgebiete als Rechtecke: West, Süd, Ost, Nord. */
const ZONES: Record<1 | 2, readonly [number, number, number, number]> = { 1: [-5.5, 50.2, 31.5, 66.6], 2: [-19.5, 26.5, 43.5, 71.4] };
const MAX_SPAN: Record<1 | 2 | 3, number> = { 1: 66, 2: 118, 3: 214 };
const MIN_SPAN = 7;

const rad = Math.PI / 180;

export class Chart {
  readonly canvas: HTMLCanvasElement;
  readonly lens = new Lens();
  onPick: (p: Pick | null, double: boolean) => void = () => {};
  onHover: (p: Pick | null, x: number, y: number) => void = () => {};
  onMove: () => void = () => {};

  private host: HTMLElement;
  private renderer: WebGLRenderer;
  private flat = new Scene();
  private live = new Scene();
  private camera = new PerspectiveCamera(28, 1, 1, 10);
  private sheet: WebGLRenderTarget;
  private labels: Labels;
  private border: Border;
  private uniforms: Record<string, IUniform>;
  private theme: ThemeId;
  private colors: Record<string, Color>;
  private blend = 1;
  private from: Record<string, Color> | null = null;
  private sun = new DirectionalLight('#fff1da', 2.5);
  private sky = new HemisphereLight('#ffffff', '#c3c6bd', 2.1);
  private sea: Mesh;
  private fine: Mesh[] = [];
  private coarse: Mesh[] = [];
  private coastFine: Ribbon | null = null;
  private coastCoarse: Ribbon | null = null;
  private lines: Ribbon[] = [];
  private canalEdge: Ribbon;
  private canalWater: Ribbon;
  private route: Ribbon;
  private preview: Ribbon;
  private tails: Ribbon;
  private network: Ribbon[] = [];
  private shade: Mesh;
  private print!: ShaderMaterial;
  private boats = new Map<number, Boat>();
  private models = new Map<string, ReturnType<typeof buildShip>>();
  private ownPaint = new MeshLambertMaterial({ vertexColors: true });
  private otherPaint = new MeshLambertMaterial({ vertexColors: true, color: '#d9dcda' });
  private flags = new Map<string, { group: Group; mark: FlagMark; cloth: ShaderMaterial }>();
  private cloths = new Map<string, CanvasTexture>();
  private poleMaterial = new MeshLambertMaterial({ color: '#e9e4d6' });
  private storms = new Map<number, { mesh: Mesh; mat: ShaderMaterial }>();
  private ice: Mesh[] = [];
  private ring: Mesh;
  private ringMat: ShaderMaterial;
  private hoverRing: Mesh;
  private hoverMat: ShaderMaterial;
  private view: View;
  private fly: { path: ReturnType<typeof flight>; t: number; time: number; end: View; offset: number } | null = null;
  private zoomGoal = 0;
  private zoomAt: [number, number] | null = null;
  private slide = new Vector2();
  private zone: 1 | 2 | 3 = 1;
  private zoneAnim: { from: Vector4; to: Vector4; veil: [number, number]; t: number } | null = null;
  private dpr = 1;
  private sheetDirty = true;
  private liveDirty = true;
  private lensDirty = true;
  private last = 0;
  private ambient = 0;
  private ready = 0;
  private loaded = false;
  private clock = 0;
  private calm: boolean;
  private small: boolean;
  private slow = 0;
  private maxDpr: number;
  private frame: Insets = { left: 0, right: 0, top: 0, bottom: 0 };
  private pointers = new Map<number, { x: number; y: number }>();
  private drag: { x: number; y: number; moved: boolean; t: number } | null = null;
  private pinch: { dist: number; span: number } | null = null;
  private selected: Pick | null = null;
  private hovered: Pick | null = null;
  private watch: ResizeObserver;
  private stop = new AbortController();

  constructor(host: HTMLElement, o: ChartOptions) {
    this.host = host;
    this.calm = o.calm;
    this.small = o.small;
    this.theme = o.theme;
    this.colors = colorsOf(o.theme);
    this.view = { ...o.view };
    this.maxDpr = Math.min(devicePixelRatio || 1, 2);
    host.classList.add('seekarte');
    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance', alpha: false });
    this.canvas = this.renderer.domElement;
    host.append(this.canvas);
    this.renderer.autoClear = false;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.sheet = new WebGLRenderTarget(4, 4, { depthBuffer: false, samples: o.small ? 0 : 4 });
    this.border = new Border(host);
    this.labels = new Labels(host);

    const c = this.colors;
    this.uniforms = {
      uWorld: { value: null }, uEurope: { value: null }, uShelf: { value: null },
      uWorldFrame: { value: new Vector4(WORLD.x, WORLD.y, WORLD.w, WORLD.h) }, uEuropeFrame: { value: new Vector4(EUROPE.x, EUROPE.y, EUROPE.w, EUROPE.h) },
      uLimits: { value: new Vector2(Y_MIN, Y_MAX) }, uPx: { value: 0.1 }, uDpr: { value: 1 }, uGrid: { value: new Vector3(20, 10, 0) }, uReady: { value: 0 },
      uZone: { value: this.zoneBox(1) }, uVeil: { value: 1 }, uDigits: { value: null }, uSound: { value: 0 }, uRes: { value: new Vector2(1, 1) },
    };
    for (const k of COLOR_KEYS) this.uniforms[k] = { value: c[k].clone() };

    const flat = (vertexShader: string, fragmentShader: string, more: Record<string, IUniform> = {}, transparent = false): ShaderMaterial => {
      const m = new ShaderMaterial({ vertexShader, fragmentShader, transparent, depthTest: false, depthWrite: false });
      m.uniforms = { ...this.uniforms, ...more };
      return m;
    };
    this.sea = new Mesh(new PlaneGeometry(1, 1), flat(GL.SEA_VERT, GL.SEA_FRAG));
    this.sea.frustumCulled = false;
    this.sea.scale.set(1400, 900, 1);
    this.flat.add(this.sea);
    const seg = new Float32Array(CANALS.flat());
    this.canalEdge = new Ribbon(this.uniforms, { color: c.coast.clone(), width: 2, order: 3 });
    this.canalWater = new Ribbon(this.uniforms, { color: c.cShoal2.clone(), width: 1.3, order: 4 });
    for (const r of [this.canalEdge, this.canalWater]) {
      r.setSegments(seg);
      this.flat.add(r.group);
      r.group.visible = false;
    }

    // Lebendige Schicht: Schiffe, Schatten, Kurse und Flaggen über dem kopierten Kartenblatt
    const copy = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({ vertexShader: GL.COPY_VERT, fragmentShader: GL.COPY_FRAG, uniforms: { uSheet: { value: this.sheet.texture } }, depthTest: false, depthWrite: false }));
    copy.frustumCulled = false;
    copy.renderOrder = -10;
    this.live.add(copy);
    this.tails = new Ribbon(this.uniforms, { color: c.pencil.clone(), width: 0.75, alpha: 0.75, order: 6 });
    this.tails.material.uniforms.uFade.value = [0, 1];
    this.route = new Ribbon(this.uniforms, { color: c.route.clone(), width: 1.35, dash: [9, 6], order: 7 });
    this.preview = new Ribbon(this.uniforms, { color: c.route.clone(), width: 1.1, alpha: 0.75, dash: [2, 6], order: 7 });
    for (const r of [this.tails, this.route, this.preview]) this.addLine(r);
    this.shade = new Mesh(new PlaneGeometry(1, 1), new ShadowMaterial({ opacity: 0.3, color: '#0c2230', depthWrite: false }));
    this.shade.receiveShadow = true;
    this.shade.renderOrder = 8;
    this.live.add(this.shade);
    const ring = (alpha: number, line: number): [Mesh, ShaderMaterial] => {
      const mat = new ShaderMaterial({ vertexShader: GL.MARK_VERT, fragmentShader: GL.MARK_FRAG, transparent: true, depthTest: false, depthWrite: false, uniforms: { uColor: { value: c.route.clone() }, uAlpha: { value: alpha }, uSize: { value: 20 }, uLine: { value: line }, uTurn: { value: Math.PI / 4 } } });
      const m = new Mesh(new PlaneGeometry(1, 1), mat);
      m.renderOrder = 9;
      m.visible = false;
      this.live.add(m);
      return [m, mat];
    };
    [this.ring, this.ringMat] = ring(1, 0.9);
    [this.hoverRing, this.hoverMat] = ring(0.6, 0.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(o.small ? 1024 : 2048, o.small ? 1024 : 2048);
    this.sun.shadow.radius = 2.2;
    this.live.add(this.sun, this.sun.target, this.sky);

    this.applyLights();
    this.setZone(1, false);
    this.listen();
    this.watch = new ResizeObserver(() => this.resize());
    this.watch.observe(host);
    this.resize();
    void this.loadLand();
    void this.loadPrint();
  }

  // ---------------------------------------------------------------- Laden

  private async loadLand(): Promise<void> {
    while (!this.stop.signal.aborted) {
      try {
        const land = await prepareLand(this.small);
        if (!this.stop.signal.aborted) this.placeLand(land);
        return;
      } catch {
        // Verbindung weg. Ohne Land geht es nicht, also gleich noch einmal.
        await new Promise((r) => setTimeout(r, 2500));
      }
    }
  }
  private placeLand(r: LandReply): void {
    this.uniforms.uWorld.value = this.field(r.world, true);
    this.uniforms.uEurope.value = this.field(r.europe, false);
    this.uniforms.uShelf.value = this.field(r.shelf, true);
    const mat = new ShaderMaterial({ vertexShader: GL.SEA_VERT, fragmentShader: GL.LAND_FRAG, depthTest: false, depthWrite: false, side: DoubleSide });
    mat.uniforms = this.uniforms;
    this.fine = this.landMeshes(r.fine, mat);
    this.coarse = this.landMeshes(r.coarse, mat);
    this.coastFine = new Ribbon(this.uniforms, { color: this.colors.coast.clone(), width: 0.62, order: 2 });
    this.coastFine.setSegments(r.fine.coast);
    this.coastCoarse = new Ribbon(this.uniforms, { color: this.colors.coast.clone(), width: 0.5, order: 2 });
    this.coastCoarse.setSegments(r.coarse.coast);
    this.lines.push(this.coastFine, this.coastCoarse, this.canalEdge, this.canalWater);
    this.flat.add(this.coastFine.group, this.coastCoarse.group);
    this.canalEdge.group.visible = this.canalWater.group.visible = true;
    this.loaded = true;
    this.lensDirty = true;
    this.paintLines();
  }
  private field(f: Field, wrap: boolean): DataTexture {
    const t = new DataTexture(f.data, f.w, f.h, RedFormat, HalfFloatType);
    t.colorSpace = NoColorSpace;
    t.minFilter = t.magFilter = LinearFilter;
    if (wrap) t.wrapS = RepeatWrapping;
    t.needsUpdate = true;
    return t;
  }
  private landMeshes(l: LandLevel, mat: ShaderMaterial): Mesh[] {
    const g = new BufferGeometry();
    const n = l.pos.length / 2;
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      p[i * 3] = l.pos[i * 2];
      p[i * 3 + 1] = l.pos[i * 2 + 1];
    }
    g.setAttribute('position', new BufferAttribute(p, 3));
    g.setIndex(new BufferAttribute(l.idx, 1));
    return [-360, 0, 360].map((x) => {
      const m = new Mesh(g, mat);
      m.position.x = x;
      m.frustumCulled = false;
      m.renderOrder = 1;
      this.flat.add(m);
      return m;
    });
  }
  /** Schrift erst zeichnen, wenn sie geladen ist. */
  private async loadPrint(): Promise<void> {
    try {
      await Promise.all([document.fonts.load('620 15px "Sofia Sans Semi Condensed Variable"'), document.fonts.load('italic 420 60px "Sofia Sans Semi Condensed Variable"')]);
    } catch {
      // Ohne die Schrift druckt die Karte mit der Ersatzschrift.
    }
    if (this.stop.signal.aborted) return;
    this.labels.remeasure();
    this.uniforms.uDigits.value = digits();
    const names = waterNames();
    const pos: number[] = [];
    const uv: number[] = [];
    const kind: number[] = [];
    const quad = (cx: number, cy: number, w: number, h: number, turn: number, u: readonly [number, number, number, number], size: number, sort: number): void => {
      const c = Math.cos(turn * rad);
      const s = Math.sin(turn * rad);
      const at = (a: number, b: number, tu: number, tv: number): void => {
        pos.push(cx + a * w * 0.5 * c - b * h * 0.5 * s, cy + a * w * 0.5 * s + b * h * 0.5 * c, 0);
        uv.push(tu, tv);
        kind.push(size, sort);
      };
      at(-1, -1, u[0], u[1]);
      at(1, -1, u[2], u[1]);
      at(1, 1, u[2], u[3]);
      at(-1, -1, u[0], u[1]);
      at(1, 1, u[2], u[3]);
      at(-1, 1, u[0], u[3]);
    };
    WATERS.forEach((n, i) => {
      const a = names.at[i];
      // Die Schrift füllt gut zwei Drittel der Zeile. Mit der Breite wächst der Maßstab.
      const grow = 1 / Math.cos(n.lat * rad);
      const h = n.size * grow * 1.45;
      quad(n.lon, yOf(n.lat), h * a.ratio, h, n.turn ?? 0, [a.u0, a.v0, a.u1, a.v1], n.size * grow, 0);
    });
    for (const [lon, lat, r] of ROSES) {
      const R = r / Math.cos(lat * rad);
      quad(lon, yOf(lat), R * 2, R * 2, 0, [0, 0, 1, 1], R * 2, 1);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(Float32Array.from(pos), 3));
    g.setAttribute('uvs', new BufferAttribute(Float32Array.from(uv), 2));
    g.setAttribute('kind', new BufferAttribute(Float32Array.from(kind), 2));
    this.print = new ShaderMaterial({ vertexShader: GL.PRINT_VERT, fragmentShader: GL.PRINT_FRAG, transparent: true, depthTest: false, depthWrite: false });
    this.print.uniforms = { uPx: this.uniforms.uPx, uDpr: this.uniforms.uDpr, uNames: { value: names.map }, uRose: { value: compassRose() }, uName: { value: this.colors.name.clone() }, uRoseColor: { value: this.colors.rose.clone() } };
    for (const x of [-360, 0, 360]) {
      const m = new Mesh(g, this.print);
      m.position.x = x;
      m.frustumCulled = false;
      m.renderOrder = 5;
      this.flat.add(m);
    }
    this.lensDirty = true;
  }

  private addLine(r: Ribbon): void {
    r.material.depthTest = true;
    this.lines.push(r);
    this.live.add(r.group);
  }

  // ---------------------------------------------------------------- Farben

  setTheme(id: ThemeId): void {
    if (id === this.theme) return;
    this.from = Object.fromEntries(Object.entries(this.colors).map(([k, v]) => [k, v.clone()]));
    this.theme = id;
    this.colors = colorsOf(id);
    this.blend = this.calm ? 1 : 0;
    this.paint(this.blend);
    this.applyLights();
    this.lensDirty = true;
  }
  private paint(t: number): void {
    const c = (k: string, into: Color): void => {
      if (this.from) into.copy(this.from[k]).lerp(this.colors[k], t);
      else into.copy(this.colors[k]);
    };
    for (const k of COLOR_KEYS) c(k, this.uniforms[k].value as Color);
    if (this.print) {
      c('name', this.print.uniforms.uName.value as Color);
      c('rose', this.print.uniforms.uRoseColor.value as Color);
    }
    for (const r of [this.coastFine, this.coastCoarse, this.canalEdge]) if (r) c('coast', r.material.uniforms.uColor.value as Color);
    c('cShoal2', this.canalWater.material.uniforms.uColor.value as Color);
    c('pencil', this.tails.material.uniforms.uColor.value as Color);
    for (const m of [this.route.material, this.preview.material, this.ringMat, this.hoverMat]) c('route', m.uniforms.uColor.value as Color);
    for (const s of this.storms.values()) {
      c('storm', s.mat.uniforms.uColor.value as Color);
      c('cloud', s.mat.uniforms.uCloud.value as Color);
    }
    this.sheetDirty = this.liveDirty = true;
  }
  private applyLights(): void {
    const k = THEMES[this.theme].light;
    this.sun.intensity = 2.5 * k;
    this.sky.intensity = 2.1 * k;
    (this.shade.material as ShadowMaterial).opacity = this.theme === 'nacht' ? 0.55 : 0.3;
    for (const f of this.flags.values()) f.cloth.uniforms.uLight.value = this.theme === 'nacht' ? 0.8 : 1;
  }
  private paintLines(): void {
    this.paint(this.blend);
  }

  // ---------------------------------------------------------------- Ausschnitt

  get current(): View {
    return { ...this.view };
  }
  setInsets(i: Insets, frame: Insets): void {
    this.lens.insets = { ...i };
    this.frame = { ...frame };
    this.lensDirty = true;
  }
  /** Freie Fläche zwischen den Tafeln. */
  private free(): [number, number] {
    const i = this.lens.insets;
    return [Math.max(120, this.lens.w - i.left - i.right), Math.max(120, this.lens.h - i.top - i.bottom)];
  }
  private maxSpan(): number {
    return MAX_SPAN[this.zone];
  }

  flyTo(v: Partial<View>, ms = 0): void {
    const end: View = { ...this.view, ...v };
    end.x = this.lens.near(end.x);
    keep(end, MIN_SPAN, this.maxSpan());
    this.slide.set(0, 0);
    this.zoomGoal = 0;
    if (this.calm) {
      this.view = end;
      this.lensDirty = true;
      return;
    }
    const path = flight(this.view, end);
    if (path.length < 1e-3) return;
    this.fly = { path, t: 0, time: ms || clamp(420 + path.length * 460, 480, 2600), end, offset: 0 };
  }

  /** Zeigt alle Punkte (Länge, Breite) so groß wie möglich. */
  fit(pts: readonly (readonly [number, number])[], o: { pad?: number; min?: number; max?: number } = {}): void {
    if (!pts.length) return;
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const [raw, lat] of pts) {
      const y = yOf(clamp(lat, -78, 82));
      // Über die Datumsgrenze hinweg zählt der kurze Weg.
      const lon = pts[0][0] + ((((raw - pts[0][0] + 540) % 360) + 360) % 360) - 180;
      x0 = Math.min(x0, lon);
      x1 = Math.max(x1, lon);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
    const [w, h] = this.free();
    const pad = o.pad ?? 1.3;
    const span = clamp(Math.max(((x1 - x0) / w) * this.lens.h, ((y1 - y0) / h) * this.lens.h) * pad, o.min ?? 9, o.max ?? 999);
    this.flyTo({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, span });
  }

  /** Rückt alle Punkte ins Bild, aber nur, wenn sie nicht schon gut zu sehen sind. */
  frameAll(pts: readonly (readonly [number, number])[], min: number): void {
    const i = this.lens.insets;
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const [lon, lat] of pts) {
      const y = yOf(lat);
      const sx = this.lens.sx(this.lens.near(lon), y);
      const sy = this.lens.sy(y);
      x0 = Math.min(x0, sx);
      x1 = Math.max(x1, sx);
      y0 = Math.min(y0, sy);
      y1 = Math.max(y1, sy);
    }
    const [w, h] = this.free();
    const inside = x0 > i.left + 40 && x1 < this.lens.w - i.right - 40 && y0 > i.top + 34 && y1 < this.lens.h - i.bottom - 50;
    // Schon zu sehen, aber winzig: Dann lohnt sich das Heranfahren trotzdem.
    const tiny = this.view.span > min * 1.4 && Math.max((x1 - x0) / w, (y1 - y0) / h) < 0.3;
    if (!inside || tiny) this.fit(pts, { pad: 1.45, min, max: this.maxSpan() });
  }

  /** Schwenkt nur, wenn der Ort nicht ohnehin gut zu sehen ist. */
  reveal(lon: number, lat: number, span = 0): void {
    const gx = this.lens.near(lon);
    const gy = yOf(lat);
    const i = this.lens.insets;
    const sx = this.lens.sx(gx, gy);
    const sy = this.lens.sy(gy);
    const m = 70;
    const inside = sx > i.left + m && sx < this.lens.w - i.right - m && sy > i.top + m && sy < this.lens.h - i.bottom - m;
    if (inside && !span) return;
    this.flyTo({ x: lon, y: gy, span: span || this.view.span });
  }

  zoomBy(f: number, at?: [number, number]): void {
    this.fly = null;
    this.zoomGoal = clamp((this.zoomGoal || this.view.span) * f, MIN_SPAN, this.maxSpan());
    this.zoomAt = at ?? null;
  }
  nudge(dx: number, dy: number): void {
    this.fly = null;
    this.slide.set(dx * this.lens.h * 1.6, dy * this.lens.h * 1.6);
  }

  private zoneBox(z: 1 | 2 | 3): Vector4 {
    const b = z === 3 ? [-40, 0, 60, 74] : ZONES[z];
    const y0 = yOf(b[1]);
    const y1 = yOf(b[3]);
    return new Vector4((b[0] + b[2]) / 2, (y0 + y1) / 2, (b[2] - b[0]) / 2, (y1 - y0) / 2);
  }
  /** Fahrtgebiet, das frei liegt. Beim Aufstieg weitet sich das Fenster und die Karte fährt zurück. */
  setZone(z: 1 | 2 | 3, animate: boolean): void {
    const veil = z === 3 ? 0 : 1;
    if (animate && z !== this.zone && !this.calm) {
      const to = z === 3 ? new Vector4(this.view.x, 20, 260, 200) : this.zoneBox(z);
      this.zoneAnim = { from: (this.uniforms.uZone.value as Vector4).clone(), to, veil: [this.uniforms.uVeil.value as number, veil], t: 0 };
    } else {
      this.uniforms.uZone.value = this.zoneBox(z);
      this.uniforms.uVeil.value = veil;
      this.zoneAnim = null;
    }
    const grown = z !== this.zone && animate;
    this.zone = z;
    if (grown) this.overview();
    this.lensDirty = true;
  }
  /** Liegt der Ort im freigegebenen Teil der Karte? */
  inZone(lon: number, lat: number): boolean {
    if (this.zone === 3) return true;
    const [a, b, c, d] = ZONES[this.zone];
    const x = ((((lon + 180) % 360) + 360) % 360) - 180;
    return x >= a && x <= c && lat >= b && lat <= d;
  }
  /** Ganzes Fahrtgebiet zeigen. */
  overview(): void {
    if (this.zone === 3) this.flyTo({ y: 28, span: this.maxSpan() });
    else {
      const [a, b, c, d] = ZONES[this.zone];
      this.fit([[a, b], [c, d]], { pad: 1.04 });
    }
  }
  /** Startausschnitt eines Fahrtgebiets ohne Bewegung. */
  jump(v: View): void {
    this.view = { ...v };
    keep(this.view, MIN_SPAN, this.maxSpan());
    this.fly = null;
    this.zoomGoal = 0;
    this.slide.set(0, 0);
    this.lensDirty = true;
  }

  // ---------------------------------------------------------------- Inhalte

  setPorts(marks: readonly PortMark[]): void {
    this.labels.set(marks);
    this.lensDirty = true;
  }

  setShips(marks: readonly ShipMark[]): void {
    const seen = new Set<number>();
    for (const m of marks) {
      seen.add(m.id);
      m.look.cut = true;
      const key = `${lookKey(m.look)}|${m.own ? 1 : 0}`;
      let b = this.boats.get(m.id);
      if (!b || b.key !== key) {
        let model = this.models.get(key);
        if (!model) {
          model = buildShip(m.look, m.own && !this.small ? 1 : 0);
          this.models.set(key, model);
        }
        if (!b) {
          const mesh = new Mesh(model.geometry, m.own ? this.ownPaint : this.otherPaint);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.matrixAutoUpdate = false;
          mesh.frustumCulled = false;
          mesh.renderOrder = 10;
          this.live.add(mesh);
          b = { mark: m, mesh, model, key, off: new Vector2(), turn: 0, fresh: true, sx: 0, sy: 0, px: 0 };
          this.boats.set(m.id, b);
        } else {
          b.mesh.geometry = model.geometry;
          b.model = model;
          b.key = key;
        }
      }
      b.mark = m;
    }
    for (const [id, b] of this.boats) {
      if (seen.has(id)) continue;
      this.live.remove(b.mesh);
      this.boats.delete(id);
    }
    this.liveDirty = true;
  }

  /** Schiffe haben sich bewegt. Nötig, wenn die Karte sonst stillsteht. */
  touch(): void {
    this.liveDirty = true;
  }

  private berths = new Map<number, [number, number]>();
  private placeShips(dt: number): boolean {
    const L = this.lens;
    const px = L.px;
    const close = closeness(this.view.span);
    const grow = lerp(0.78, 1.75, close * close * (3 - 2 * close));
    const m = new Matrix4();
    let moving = false;
    const ease = 1 - Math.exp(-dt * 6);
    const tail: number[] = [];
    const run: number[] = [];
    for (const b of this.boats.values()) {
      const k = b.mark;
      const len = (22 + 9 * Math.log10(Math.max(k.tdw, 300) / 300)) * grow * (k.own ? 1 : 0.74);
      let ox = 0;
      let oy = 0;
      let turn = k.course;
      if (k.port >= 0) {
        let d = this.berths.get(k.port);
        if (!d) {
          d = seaward(k.port);
          this.berths.set(k.port, d);
        }
        const row = k.berth % 5;
        const col = Math.floor(k.berth / 5);
        const out = (12 + row * 10.5) * grow;
        ox = d[0] * out + d[1] * col * 46 * grow;
        oy = d[1] * out - d[0] * col * 46 * grow;
        // Längsseits: der Bug zeigt nach rechts, damit man das Schiff gut sieht.
        turn = Math.atan2(d[1], -d[0]) / rad;
        turn = ((turn % 360) + 360) % 360;
        if (turn > 180) turn -= 180;
      }
      if (b.fresh || this.calm) {
        b.off.set(ox, oy);
        b.turn = turn;
        b.fresh = false;
      } else {
        const dx = ox - b.off.x;
        const dy = oy - b.off.y;
        const da = ((((turn - b.turn) % 360) + 540) % 360) - 180;
        if (Math.abs(dx) + Math.abs(dy) > 0.2 || Math.abs(da) > 0.4) moving = true;
        b.off.x += dx * ease;
        b.off.y += dy * ease;
        b.turn += da * ease;
      }
      const gx = L.near(k.lon) + b.off.x * px;
      const gy = yOf(k.lat) + b.off.y * px;
      const s = (len * px) / b.model.length;
      const a = b.turn * rad;
      const hx = Math.sin(a);
      const hy = Math.cos(a);
      const wide = s * 1.42;
      const high = s * 1.5;
      m.set(hx * s, 0, hy * wide, gx, hy * s, 0, -hx * wide, gy, 0, high, 0, 0, 0, 0, 0, 1);
      b.mesh.matrix.copy(m);
      b.mesh.matrixWorldNeedsUpdate = true;
      b.sx = L.sx(gx, gy);
      b.sy = L.sy(gy);
      b.px = len * L.scale(gy);
      b.mesh.visible = b.sx > -80 && b.sx < L.w + 80 && b.sy > -80 && b.sy < L.h + 80;
      if (b.mesh.visible && k.own && k.port < 0 && k.track) this.addTail(k, len * 1.9 * px, tail, run);
    }
    this.tails.setSegments(Float32Array.from(tail), Float32Array.from(run));
    return moving;
  }
  /** Bleistiftspur hinter einem fahrenden Schiff, `reach` in Kartengrad. */
  private addTail(k: ShipMark, reach: number, seg: number[], run: number[]): void {
    const t = k.track!;
    const shift = this.lens.near(k.lon) - k.lon;
    let x = k.lon + shift;
    let y = yOf(k.lat);
    let i = 0;
    let hi = t.cum.length;
    while (i < hi) {
      const mid = (i + hi) >> 1;
      if (t.cum[mid] < k.done) i = mid + 1;
      else hi = mid;
    }
    const wrap = Math.round((k.lon - t.pts[Math.min(i, t.cum.length - 1) * 2]) / 360) * 360;
    let left = reach;
    for (let j = i - 1; j >= 0 && left > 0; j--) {
      let nx = t.pts[j * 2] + shift + wrap;
      let ny = yOf(t.pts[j * 2 + 1]);
      const l = Math.hypot(nx - x, ny - y);
      if (l < 1e-6) continue;
      if (l > left) {
        nx = x + ((nx - x) * left) / l;
        ny = y + ((ny - y) * left) / l;
      }
      seg.push(nx, ny, x, y);
      run.push(Math.max(0, left - l) / reach, left / reach);
      left -= l;
      x = nx;
      y = ny;
    }
  }

  private path(t: Track, from = 0): number[] {
    const out: number[] = [];
    const n = t.cum.length;
    let i = 0;
    while (i < n - 1 && t.cum[i + 1] <= from) i++;
    if (i < n - 1) {
      const f = clamp((from - t.cum[i]) / (t.cum[i + 1] - t.cum[i] || 1), 0, 1);
      out.push(lerp(t.pts[i * 2], t.pts[i * 2 + 2], f), yOf(lerp(t.pts[i * 2 + 1], t.pts[i * 2 + 3], f)));
    }
    for (let j = i + 1; j < n; j++) out.push(t.pts[j * 2], yOf(t.pts[j * 2 + 1]));
    // Die Linie liegt dreimal nebeneinander. Hier genügt es, sie in die Mitte zu rücken.
    const s = Math.round(out[0] / 360) * 360;
    if (s) for (let j = 0; j < out.length; j += 2) out[j] -= s;
    return out;
  }
  /** Kurs des gewählten Schiffes. */
  setRoute(t: Track | null, done = 0): void {
    this.route.setPath(t ? this.path(t, done) : []);
    this.liveDirty = true;
  }
  /** Geplante Reise, noch nicht befohlen. */
  setPreview(list: readonly Track[]): void {
    const all: number[] = [];
    const run: number[] = [];
    let s = 0;
    for (const t of list) {
      const p = this.path(t);
      for (let i = 0; i + 3 < p.length; i += 2) {
        all.push(p[i], p[i + 1], p[i + 2], p[i + 3]);
        run.push(s);
        s += Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]);
        run.push(s);
      }
    }
    this.preview.setSegments(Float32Array.from(all), Float32Array.from(run));
    this.liveDirty = true;
  }
  /** Liniennetz als dünne farbige Züge. */
  setNetwork(list: readonly { tracks: readonly Track[]; color: Color; strong: boolean }[]): void {
    for (const r of this.network) {
      this.live.remove(r.group);
      this.lines.splice(this.lines.indexOf(r), 1);
      r.dispose();
    }
    this.network = list.map((l) => {
      const r = new Ribbon(this.uniforms, { color: l.color, width: l.strong ? 1.6 : 0.9, alpha: l.strong ? 1 : 0.6, order: 6 });
      const seg: number[] = [];
      for (const t of l.tracks) {
        const p = this.path(t);
        for (let i = 0; i + 3 < p.length; i += 2) seg.push(p[i], p[i + 1], p[i + 2], p[i + 3]);
      }
      r.setSegments(Float32Array.from(seg));
      r.material.userData.width = l.strong ? 1.6 : 0.9;
      this.addLine(r);
      return r;
    });
    this.lensDirty = true;
  }

  setFlags(marks: readonly FlagMark[]): void {
    const seen = new Set<string>();
    for (const m of marks) {
      const key = `${m.port}|${m.own ? 1 : 0}|${m.level}|${liveryKey(m.livery)}`;
      seen.add(key);
      if (this.flags.has(key)) continue;
      const lk = liveryKey(m.livery);
      let cloth = this.cloths.get(lk);
      if (!cloth) {
        const c = document.createElement('canvas');
        c.width = 192;
        c.height = 128;
        drawFlag(c.getContext('2d')!, m.livery, 0, 0, 192, 128);
        cloth = new CanvasTexture(c);
        cloth.colorSpace = NoColorSpace;
        cloth.anisotropy = 4;
        this.cloths.set(lk, cloth);
      }
      const mat = new ShaderMaterial({ vertexShader: GL.FLAG_VERT, fragmentShader: GL.FLAG_FRAG, side: DoubleSide, uniforms: { uFlag: { value: cloth }, uTime: { value: 0 }, uPhase: { value: m.port * 1.7 }, uLight: { value: this.theme === 'nacht' ? 0.8 : 1 } } });
      const group = new Group();
      const flag = new Mesh(this.clothShape(), mat);
      const pole = new Mesh(this.poleShape(), this.poleMaterial);
      for (const x of [flag, pole]) {
        x.castShadow = true;
        x.renderOrder = 11;
        x.frustumCulled = false;
      }
      group.add(flag, pole);
      group.matrixAutoUpdate = false;
      this.live.add(group);
      this.flags.set(key, { group, mark: m, cloth: mat });
    }
    for (const [k, f] of this.flags) {
      if (seen.has(k)) continue;
      this.live.remove(f.group);
      f.cloth.dispose();
      this.flags.delete(k);
    }
    this.liveDirty = true;
  }
  private cloth: PlaneGeometry | null = null;
  private pole: CylinderGeometry | null = null;
  /** Tuch von (0, 0) nach (1, 1), Einheiten: Flaggenbreite und Masthöhe. */
  private clothShape(): PlaneGeometry {
    if (!this.cloth) this.cloth = new PlaneGeometry(1, 0.667, 14, 4).translate(0.5, -0.333, 0) as PlaneGeometry;
    return this.cloth;
  }
  private poleShape(): CylinderGeometry {
    if (!this.pole) this.pole = new CylinderGeometry(0.028, 0.045, 1.85, 6).translate(0, -0.9, 0) as CylinderGeometry;
    return this.pole;
  }
  private placeFlags(): void {
    const L = this.lens;
    const close = closeness(this.view.span);
    // Die Masten lehnen nach Norden, damit die Flagge aus jeder Neigung zu lesen ist.
    const lean = 62 * rad - L.tilt;
    const s = Math.sin(lean);
    const c = Math.cos(lean);
    const m = new Matrix4();
    for (const f of this.flags.values()) {
      const k = f.mark;
      const size = (k.own ? 12.5 + k.level * 2.6 : 11) * lerp(0.75, 1.5, close) * L.px;
      const gx = L.near(k.lon);
      const gy = yOf(k.lat);
      const high = size * 1.8;
      m.set(size, 0, 0, gx, 0, s * size, -c * size, gy + s * high, 0, c * size, s * size, c * high, 0, 0, 0, 1);
      f.group.matrix.copy(m);
      f.group.matrixWorldNeedsUpdate = true;
      // Fremde Kontore stören in der Weltansicht.
      f.group.visible = k.own || close > 0.32;
    }
  }

  setStorms(marks: readonly StormMark[]): void {
    const seen = new Set<number>();
    for (const m of marks) {
      seen.add(m.id);
      let s = this.storms.get(m.id);
      if (!s) {
        const mat = new ShaderMaterial({
          vertexShader: GL.STORM_VERT, fragmentShader: GL.STORM_FRAG, transparent: true, depthTest: true, depthWrite: false,
          uniforms: { uColor: { value: this.colors.storm.clone() }, uCloud: { value: this.colors.cloud.clone() }, uTime: { value: 0 }, uPower: { value: m.power }, uSpin: { value: m.lat > 0 ? -1 : 1 }, uSeed: { value: (m.id * 7.31) % 10 }, uFade: { value: 1 } },
        });
        const mesh = new Mesh(new PlaneGeometry(2, 2), mat);
        mesh.renderOrder = 12;
        mesh.frustumCulled = false;
        this.live.add(mesh);
        s = { mesh, mat };
        this.storms.set(m.id, s);
        mesh.position.set(m.lon, yOf(m.lat), 0);
      }
      s.mesh.userData.to = [m.lon, yOf(m.lat), ((m.radius / 60) * 1.25) / Math.cos(m.lat * rad)];
    }
    for (const [id, s] of this.storms) {
      if (seen.has(id)) continue;
      this.live.remove(s.mesh);
      s.mat.dispose();
      this.storms.delete(id);
    }
    this.liveDirty = true;
  }
  private placeStorms(dt: number): void {
    for (const s of this.storms.values()) {
      const [x, y, r] = s.mesh.userData.to as [number, number, number];
      const gx = this.lens.near(x);
      const p = s.mesh.position;
      if (Math.abs(p.x - gx) > 90) p.x = gx;
      const e = 1 - Math.exp(-dt * 1.6);
      p.x += (gx - p.x) * e;
      p.y += (y - p.y) * e;
      // Über den Schiffen schwebend, damit sie im Wirbel verschwinden.
      p.z = 14 * this.lens.px;
      s.mesh.scale.setScalar(r);
      s.mat.uniforms.uTime.value = this.clock;
      // Aus der Nähe nur ein Schleier, sonst verschwindet die Karte darunter.
      s.mat.uniforms.uFade.value = 1 - 0.52 * Math.min(1, Math.max(0, (r / this.lens.px - 110) / 260));
    }
  }

  setIce(marks: readonly IceMark[]): void {
    for (const m of this.ice) {
      this.flat.remove(m);
      (m.material as ShaderMaterial).dispose();
    }
    this.ice = marks.map((k) => {
      const mat = new ShaderMaterial({ vertexShader: GL.ICE_VERT, fragmentShader: GL.ICE_FRAG, transparent: true, depthTest: false, depthWrite: false });
      mat.uniforms = { ...this.uniforms, uAlpha: { value: 0.95 } };
      const m = new Mesh(new PlaneGeometry(2, 2), mat);
      const r = 1.9 / Math.cos(k.lat * rad);
      m.position.set(k.lon, yOf(k.lat), 0);
      m.scale.setScalar(r);
      m.renderOrder = 4;
      this.flat.add(m);
      return m;
    });
    this.sheetDirty = true;
  }

  // ---------------------------------------------------------------- Auswahl

  select(p: Pick | null): void {
    this.selected = p;
    this.labels.selected = p?.kind === 'port' ? p.index : -1;
    this.lensDirty = true;
  }
  highlight(p: Pick | null): void {
    const same = p?.kind === this.hovered?.kind && (p?.kind === 'ship' ? p.id === (this.hovered as { id: number }).id : p?.kind === 'port' ? p.index === (this.hovered as { index: number }).index : true);
    if (same) return;
    this.hovered = p;
    this.labels.hovered = p?.kind === 'port' ? p.index : -1;
    this.lensDirty = true;
  }
  private placeRings(): void {
    const L = this.lens;
    const put = (mesh: Mesh, mat: ShaderMaterial, p: Pick | null): void => {
      let x = 0;
      let y = 0;
      let r = 0;
      if (p?.kind === 'ship') {
        const b = this.boats.get(p.id);
        if (b) {
          const e = b.mesh.matrix.elements;
          x = e[12];
          y = e[13];
          r = (b.px / L.scale(y)) * 0.62 + 7;
        }
      } else if (p?.kind === 'port') {
        const a = this.labels.at(p.index);
        if (a?.seen) {
          y = L.gy(a.y);
          x = L.gx(a.x, y);
          r = 12;
        }
      }
      mesh.visible = r > 0;
      if (!r) return;
      mesh.position.set(x, y, 0);
      mesh.scale.setScalar(2 * r * L.px);
      mat.uniforms.uSize.value = r;
      mat.uniforms.uTurn.value = Math.PI / 4;
    };
    put(this.ring, this.ringMat, this.selected);
    put(this.hoverRing, this.hoverMat, this.hovered);
  }

  pick(sx: number, sy: number, reach = 1): Pick | null {
    let best: Pick | null = null;
    let score = 1;
    for (const b of this.boats.values()) {
      if (!b.mesh.visible) continue;
      const r = Math.max(13, b.px * 0.42) * reach * (b.mark.own ? 1 : 0.7);
      const d = Math.hypot(b.sx - sx, b.sy - b.px * 0.06 - sy) / r + (b.mark.own ? 0 : 0.25);
      if (d < score) {
        score = d;
        best = { kind: 'ship', id: b.mark.id };
      }
    }
    const port = this.labels.hit(sx, sy, 13 * reach);
    if (port >= 0) {
      const a = this.labels.at(port)!;
      const d = Math.hypot(a.x - sx, a.y - sy) / 13;
      if (!best || d < score * 0.8) return { kind: 'port', index: port };
    }
    return best;
  }
  /** Ort eines Schiffes auf dem Bildschirm. */
  shipAt(id: number): { x: number; y: number; px: number; seen: boolean } | null {
    const b = this.boats.get(id);
    return b ? { x: b.sx, y: b.sy, px: b.px, seen: b.mesh.visible } : null;
  }
  portAt(index: number): { x: number; y: number; seen: boolean } | null {
    return this.labels.at(index);
  }

  // ---------------------------------------------------------------- Bedienung

  private listen(): void {
    const o = { signal: this.stop.signal };
    const h = this.host;
    const at = (e: PointerEvent | WheelEvent | MouseEvent): [number, number] => {
      const r = h.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    h.addEventListener('pointerdown', (e) => {
      if (e.button > 1 || (e.target as HTMLElement).closest('[data-ui]')) return;
      h.setPointerCapture(e.pointerId);
      const [x, y] = at(e);
      this.pointers.set(e.pointerId, { x, y });
      this.fly = null;
      this.slide.set(0, 0);
      if (this.pointers.size === 1) this.drag = { x, y, moved: false, t: e.timeStamp };
      else if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        this.pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y), span: this.view.span };
        if (this.drag) this.drag.moved = true;
      }
    }, o);
    h.addEventListener('pointermove', (e) => {
      const [x, y] = at(e);
      const p = this.pointers.get(e.pointerId);
      if (!p) {
        if (e.pointerType === 'mouse') {
          const hit = (e.target as HTMLElement).closest('[data-ui]') ? null : this.pick(x, y);
          h.style.cursor = hit ? 'pointer' : '';
          this.highlight(hit);
          this.onHover(hit, x, y);
        }
        return;
      }
      if (this.pointers.size === 2 && this.pinch) {
        const before = this.mid();
        p.x = x;
        p.y = y;
        const [a, b] = [...this.pointers.values()];
        const m = this.mid();
        this.shift(before[0], before[1], m[0], m[1]);
        this.scaleTo((this.pinch.span * this.pinch.dist) / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), m);
        return;
      }
      const d = this.drag;
      if (d) {
        const far = Math.hypot(x - d.x, y - d.y);
        if (!d.moved && far < (e.pointerType === 'mouse' ? 4 : 9)) return;
        if (!d.moved) {
          d.moved = true;
          h.style.cursor = 'grabbing';
          this.highlight(null);
          this.onHover(null, x, y);
        }
        this.shift(p.x, p.y, x, y);
        const dt = Math.max(4, e.timeStamp - d.t) / 1000;
        d.t = e.timeStamp;
        const k = 0.35;
        this.slide.set(lerp(this.slide.x, (x - p.x) / dt, k), lerp(this.slide.y, (y - p.y) / dt, k));
      }
      p.x = x;
      p.y = y;
    }, o);
    const up = (e: PointerEvent): void => {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      this.pointers.delete(e.pointerId);
      this.pinch = null;
      const d = this.drag;
      if (this.pointers.size) return;
      this.drag = null;
      h.style.cursor = '';
      if (e.type === 'pointercancel' || !d) return;
      if (d.moved) {
        if (e.timeStamp - d.t > 70 || this.calm) this.slide.set(0, 0);
        return;
      }
      this.slide.set(0, 0);
      const [x, y] = at(e);
      this.onPick(this.pick(x, y, e.pointerType === 'mouse' ? 1 : 1.6), false);
    };
    h.addEventListener('pointerup', up, o);
    h.addEventListener('pointercancel', up, o);
    h.addEventListener('pointerleave', () => {
      if (this.pointers.size) return;
      this.highlight(null);
      this.onHover(null, 0, 0);
    }, o);
    h.addEventListener('dblclick', (e) => {
      if ((e.target as HTMLElement).closest('[data-ui]')) return;
      const [x, y] = at(e);
      const hit = this.pick(x, y);
      if (hit) this.onPick(hit, true);
      else this.zoomBy(e.shiftKey ? 2 : 0.5, [x, y]);
    }, o);
    h.addEventListener('wheel', (e) => {
      if ((e.target as HTMLElement).closest('[data-ui]')) return;
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 30 : e.deltaMode === 2 ? 300 : 1;
      // Zweifingergesten auf dem Trackpad kommen als Rad mit Strg und kleinen Schritten.
      const dy = clamp(e.deltaY * unit, -240, 240) * (e.ctrlKey ? 5 : 1);
      this.zoomBy(Math.exp(dy * 0.0021), at(e));
    }, { ...o, passive: false });
    this.canvas.addEventListener('webglcontextlost', (e) => e.preventDefault(), o);
    this.canvas.addEventListener('webglcontextrestored', () => {
      this.lensDirty = true;
    }, o);
  }
  private mid(): [number, number] {
    const [a, b] = [...this.pointers.values()];
    return [(a.x + b.x) / 2, (a.y + b.y) / 2];
  }
  /** Hält den Kartenpunkt unter dem Zeiger fest. */
  private shift(x0: number, y0: number, x1: number, y1: number): void {
    const L = this.lens;
    const g0 = L.gy(y0);
    const g1 = L.gy(y1);
    this.view.x += L.gx(x0, g0) - L.gx(x1, g1);
    this.view.y += g0 - g1;
    this.settle();
  }
  private scaleTo(span: number, at: [number, number] | null): void {
    const L = this.lens;
    const [x, y] = at ?? [L.cx, L.cy];
    const gy = L.gy(y);
    const gx = L.gx(x, gy);
    this.view.span = clamp(span, MIN_SPAN, this.maxSpan());
    L.set(this.view);
    const hy = L.gy(y);
    this.view.x += gx - L.gx(x, hy);
    this.view.y += gy - hy;
    this.settle();
  }
  private settle(): void {
    keep(this.view, MIN_SPAN, this.maxSpan());
    if (this.view.x > 180 || this.view.x < -180) this.view.x = ((((this.view.x + 180) % 360) + 360) % 360) - 180;
    this.lens.set(this.view);
    this.lensDirty = true;
  }

  // ---------------------------------------------------------------- Bild

  resize(): void {
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    this.lens.w = w;
    this.lens.h = h;
    this.dpr = Math.min(this.maxDpr, devicePixelRatio || 1);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(w, h);
    const dw = this.renderer.domElement.width;
    const dh = this.renderer.domElement.height;
    this.sheet.setSize(dw, dh);
    (this.uniforms.uRes.value as Vector2).set(dw / 2, dh / 2);
    this.uniforms.uDpr.value = this.dpr;
    this.border.resize(w, h, Math.min(devicePixelRatio || 1, 2));
    this.lensDirty = true;
  }

  private widths(): void {
    const k = this.dpr;
    const set = (r: Ribbon | null, w: number, dash?: [number, number]): void => {
      if (!r) return;
      r.material.uniforms.uWidth.value = w * k;
      if (dash) r.material.uniforms.uDash.value = [dash[0] * k, dash[1] * k];
    };
    const near = closeness(this.view.span);
    set(this.coastFine, lerp(0.45, 0.8, near));
    set(this.coastCoarse, 0.4);
    set(this.canalEdge, lerp(0.8, 2, near));
    set(this.canalWater, lerp(0.35, 1.25, near));
    set(this.tails, 0.8);
    set(this.route, 1.3, [9, 5]);
    set(this.preview, 1.3, [2.6, 5]);
    for (const r of this.network) set(r, r.material.userData.width as number);
  }

  private place(): void {
    const v = this.view;
    const L = this.lens;
    L.set(v);
    const s = Math.sin(L.tilt);
    const c = Math.cos(L.tilt);
    const cam = this.camera;
    cam.position.set(v.x, v.y - L.dist * s, L.dist * c);
    cam.up.set(0, c, s);
    cam.lookAt(v.x, v.y, 0);
    cam.aspect = L.w / L.h;
    cam.near = L.dist * 0.35;
    cam.far = L.dist * 3;
    cam.setViewOffset(L.w, L.h, (L.insets.right - L.insets.left) / 2, (L.insets.bottom - L.insets.top) / 2, L.w, L.h);
    cam.updateMatrixWorld();
    const u = this.uniforms;
    u.uPx.value = L.px / this.dpr;
    const grid = gridFor(L.px);
    (u.uGrid.value as Vector3).set(...grid);
    u.uSound.value = (this.theme === 'nacht' ? 0.5 : 0.46) * clamp((0.085 - L.px) / 0.035, 0, 1);
    this.sea.position.set(v.x, 30, 0);
    const near = v.span < 46;
    const left = L.gx(0, L.gy(0));
    const right = L.gx(L.w, L.gy(0));
    for (const [list, on] of [[this.fine, near], [this.coarse, !near]] as const) for (const m of list) m.visible = on && m.position.x - 181 < right && m.position.x + 181 > left;
    if (this.loaded) {
      for (const [r, on] of [[this.coastFine!, near], [this.coastCoarse!, !near]] as const) {
        r.group.visible = on;
        for (const m of r.group.children) m.visible = m.position.x - 181 < right && m.position.x + 181 > left;
      }
      this.canalEdge.group.visible = this.canalWater.group.visible = true;
    }
    this.widths();
    // Schatten nur für den sichtbaren Ausschnitt rechnen
    const wide = (L.w / L.h) * v.span * 0.68;
    const tall = v.span * 0.86;
    const ty = v.y + v.span * 0.16 * (L.tilt / 0.75);
    this.sun.target.position.set(v.x, ty, 0);
    this.sun.position.set(v.x - v.span * 0.62, ty + v.span * 0.5, v.span * 0.95);
    const sc = this.sun.shadow.camera;
    sc.left = -wide;
    sc.right = wide;
    sc.top = tall;
    sc.bottom = -tall;
    sc.near = v.span * 0.02;
    sc.far = v.span * 4;
    sc.updateProjectionMatrix();
    this.sun.shadow.normalBias = ((2 * wide) / this.sun.shadow.mapSize.x) * 1.2;
    this.shade.position.set(v.x, ty, 0);
    this.shade.scale.set(wide * 2.4, tall * 2.6, 1);
    const t = THEMES[this.theme];
    this.border.draw(L, this.frame, t.cSea, t.coast, grid);
    this.labels.place(L, closeness(v.span), this.frame);
    this.sheetDirty = this.liveDirty = true;
    this.onMove();
  }

  /** Ein Bild. Gezeichnet wird nur, wenn sich etwas verändert hat. */
  tick(now: number): void {
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.clock += dt;
    if (this.fly) {
      const f = this.fly;
      f.t = Math.min(1, f.t + (dt * 1000) / f.time);
      const e = f.t < 0.5 ? 4 * f.t ** 3 : 1 - (-2 * f.t + 2) ** 3 / 2;
      this.view = f.t >= 1 ? { ...f.end } : f.path.at(e);
      if (f.t >= 1) this.fly = null;
      const x = this.view.x;
      this.view.x = ((((x + 180) % 360) + 360) % 360) - 180;
      this.lensDirty = true;
    } else if (this.zoomGoal) {
      const k = this.calm ? 1 : 1 - Math.exp(-dt * 13);
      const next = this.view.span * Math.exp(Math.log(this.zoomGoal / this.view.span) * k);
      const done = Math.abs(Math.log(this.zoomGoal / next)) < 0.002;
      this.scaleTo(done ? this.zoomGoal : next, this.zoomAt);
      if (done) this.zoomGoal = 0;
    } else if (!this.pointers.size && this.slide.lengthSq() > 40) {
      const { x, y } = this.slide;
      this.shift(this.lens.cx, this.lens.cy, this.lens.cx + x * dt, this.lens.cy + y * dt);
      this.slide.multiplyScalar(Math.exp(-dt * 4.6));
    }
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt * 2.4);
      this.paint(this.blend);
      if (this.blend === 1) this.from = null;
    }
    if (this.loaded && this.ready < 1) {
      this.ready = this.calm ? 1 : Math.min(1, this.ready + dt * 2.2);
      this.uniforms.uReady.value = this.ready;
      this.sheetDirty = true;
    }
    if (this.zoneAnim) {
      const z = this.zoneAnim;
      z.t = Math.min(1, z.t + dt / 2.6);
      const e = z.t < 0.5 ? 4 * z.t ** 3 : 1 - (-2 * z.t + 2) ** 3 / 2;
      (this.uniforms.uZone.value as Vector4).lerpVectors(z.from, z.to, e);
      this.uniforms.uVeil.value = lerp(z.veil[0], z.veil[1], z.veil[1] ? e : clamp(e * 2 - 1, 0, 1));
      this.sheetDirty = true;
      if (z.t >= 1) this.zoneAnim = null;
    }
    if (this.lensDirty) {
      this.lensDirty = false;
      this.place();
    }
    if (!this.calm && now - this.ambient > 32) this.liveDirty = true;
    if (!this.liveDirty && !this.sheetDirty) return;
    this.ambient = now;
    this.liveDirty = false;
    const moving = this.placeShips(dt);
    if (moving) this.liveDirty = true;
    this.placeFlags();
    this.placeStorms(dt);
    this.placeRings();
    for (const f of this.flags.values()) f.cloth.uniforms.uTime.value = this.clock;
    this.route.material.uniforms.uTime.value = this.clock * 9 * this.dpr;
    const r = this.renderer;
    if (this.sheetDirty) {
      this.sheetDirty = false;
      r.setRenderTarget(this.sheet);
      r.render(this.flat, this.camera);
      r.setRenderTarget(null);
    }
    r.clear();
    r.render(this.live, this.camera);
    this.pace(dt);
  }

  /** Auf langsamen Rechnern sinkt die Auflösung, bevor die Bewegung stockt. */
  private pace(dt: number): void {
    if (dt <= 0 || dt >= 0.1 || document.hidden) return;
    this.slow = lerp(this.slow, dt > 0.03 ? 1 : 0, 0.02);
    if (this.slow > 0.75 && (this.fly || this.pointers.size || this.zoomGoal) && this.maxDpr > 1) {
      this.maxDpr = Math.max(1, this.maxDpr - 0.5);
      this.slow = 0;
      this.resize();
    }
  }

  dispose(): void {
    this.stop.abort();
    this.watch.disconnect();
    this.renderer.dispose();
    this.sheet.dispose();
    this.labels.root.remove();
    this.border.canvas.remove();
    this.canvas.remove();
  }
}
