import { CylinderGeometry, DirectionalLight, HemisphereLight, Mesh, MeshStandardMaterial, OrthographicCamera, Scene, WebGLRenderer } from 'three';
import { clamp } from '../sim/util.ts';
import { buildShip, lookKey, type ShipLook } from './ship.ts';

/**
 * Zeichnet Schiffsporträts für Listen und Tafeln. Ein einziger Zeichner für
 * alle Bilder, die Ergebnisse liegen als fertige Flächen im Vorrat.
 */
const W = 1080;
const H = 420;

interface Job {
  look: ShipLook;
  key: string;
  done: ((c: HTMLCanvasElement) => void)[];
}

let gl: WebGLRenderer | null = null;
const scene = new Scene();
const camera = new OrthographicCamera(-1, 1, 1, -1, -10, 10);
const paint = new MeshStandardMaterial({ vertexColors: true, roughness: 0.66, metalness: 0.04 });
const rotorPaint = new MeshStandardMaterial({ color: '#eceadf', roughness: 0.5 });
const shelf = new Map<string, HTMLCanvasElement>();
let jobs: Job[] = [];
let busy = false;

function setup(): WebGLRenderer {
  const r = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  r.setPixelRatio(1);
  r.setSize(W, H, false);
  r.setClearColor(0, 0);
  scene.add(new HemisphereLight('#ffffff', '#7f9196', 1.7));
  const sun = new DirectionalLight('#fff0d6', 2.7);
  sun.position.set(-3, 6, 7);
  scene.add(sun);
  const yaw = 0.3;
  const pitch = 0.1;
  camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  camera.lookAt(0, 0, 0);
  return r;
}

/** Größere Schiffe füllen mehr vom Bild, aber längst nicht maßstäblich. */
export const pictureFill = (tdw: number): number => clamp(0.7 + 0.09 * Math.log10(tdw / 400), 0.68, 0.95);

function draw(look: ShipLook): HTMLCanvasElement {
  gl ??= setup();
  const m = buildShip({ ...look, cut: true }, 2);
  const mesh = new Mesh(m.geometry, paint);
  const span = m.length / pictureFill(look.spec.tdw);
  camera.left = -span / 2;
  camera.right = span / 2;
  const tall = (span * H) / W;
  // Die Wasserlinie liegt immer auf derselben Höhe des Bildes.
  camera.top = tall * 0.8;
  camera.bottom = -tall * 0.2;
  camera.near = -m.length * 2;
  camera.far = m.length * 2;
  camera.updateProjectionMatrix();
  scene.add(mesh);
  const extra: Mesh[] = [];
  for (const [x, y, z] of m.rotors) {
    const h = m.length * 0.13;
    const c = new Mesh(new CylinderGeometry(h * 0.085, h * 0.085, h, 18), rotorPaint);
    c.position.set(x, y + h / 2, z);
    scene.add(c);
    extra.push(c);
  }
  gl.render(scene, camera);
  scene.remove(mesh, ...extra);
  m.geometry.dispose();
  for (const c of extra) c.geometry.dispose();
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  out.getContext('2d')!.drawImage(gl.domElement, 0, 0);
  return out;
}

function work(): void {
  const j = jobs.shift();
  if (!j) {
    busy = false;
    return;
  }
  let c = shelf.get(j.key);
  if (!c) {
    c = draw(j.look);
    shelf.set(j.key, c);
    if (shelf.size > 60) shelf.delete(shelf.keys().next().value!);
  }
  for (const f of j.done) f(c);
  requestAnimationFrame(work);
}

/** Bestellt ein Bild. Es kommt sofort, wenn es schon im Vorrat liegt. */
export function shipPicture(look: ShipLook, done: (c: HTMLCanvasElement) => void): () => void {
  const key = lookKey(look);
  const have = shelf.get(key);
  if (have) {
    done(have);
    return () => {};
  }
  let j = jobs.find((x) => x.key === key);
  if (j) j.done.push(done);
  else jobs.push((j = { look, key, done: [done] }));
  if (!busy) {
    busy = true;
    requestAnimationFrame(work);
  }
  const mine = j;
  return () => {
    mine.done = mine.done.filter((f) => f !== done);
    if (!mine.done.length) jobs = jobs.filter((x) => x !== mine);
  };
}
