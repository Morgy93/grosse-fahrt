import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
import { clamp, lerp } from '../sim/util.ts';
import { noiseTexture } from './noise.ts';

/** Tageszeit und Wetter einer Szene. */
export interface Mood {
  /** Uhrzeit von 0 bis 24. */
  hour: number;
  /** Bewölkung, Wind und Regen von 0 bis 1. */
  cloud: number;
  wind: number;
  rain: number;
}

/** Alles, was sich aus Tageszeit und Wetter an Licht ergibt, im linearen Farbraum. */
export class Light {
  /** Woher das Licht fällt. */
  readonly sun = new Vector3(0, 1, 0);
  /** Wo Sonne oder Mond am Himmel stehen. Anders als das Licht darf die Sonne unter den Horizont. */
  readonly disc = new Vector3(0, 1, 0);
  /** Deckkraft der Scheibe. Negativ heißt: Es ist der Mond. */
  face = 1;
  /** Stärke der Lichtbahn auf dem Wasser. Sie erlischt, wenn die Sonne untergegangen ist. */
  path = 1;
  readonly zenith = new Color();
  readonly horizon = new Color();
  readonly glow = new Color();
  readonly beam = new Color();
  readonly deep = new Color();
  readonly shallow = new Color();
  readonly above = new Color();
  readonly below = new Color();
  power = 1;
  ambient = 1;
  /** 0 am Tag, 1 in tiefer Nacht. */
  night = 0;
  stars = 0;
}

interface Key {
  e: number;
  zenith: string;
  horizon: string;
  glow: string;
  beam: string;
  deep: string;
  shallow: string;
  power: number;
  ambient: number;
}

/** Stimmungen nach der Höhe der Sonne in Grad. */
const KEYS: readonly Key[] = [
  { e: -20, zenith: '#0a1626', horizon: '#1b3044', glow: '#000000', beam: '#a9c2e6', deep: '#07141f', shallow: '#12303f', power: 0.75, ambient: 0.62 },
  { e: -7, zenith: '#1d3355', horizon: '#7d6a7a', glow: '#8a3a22', beam: '#a9b6dc', deep: '#0f2636', shallow: '#214a5a', power: 0.6, ambient: 0.8 },
  { e: -1, zenith: '#456c90', horizon: '#eea07a', glow: '#e0683a', beam: '#ff9a62', deep: '#17394a', shallow: '#3b6c76', power: 1.5, ambient: 0.95 },
  { e: 6, zenith: '#6ea3bd', horizon: '#f8d2a6', glow: '#f0a050', beam: '#ffc690', deep: '#1c4a5b', shallow: '#4d8b90', power: 2.9, ambient: 1.05 },
  { e: 20, zenith: '#5a9fc2', horizon: '#e9e8d8', glow: '#d8b070', beam: '#ffe6c2', deep: '#17536a', shallow: '#4a969c', power: 3.4, ambient: 1.2 },
  { e: 60, zenith: '#3b86b5', horizon: '#cfe5ea', glow: '#8fa090', beam: '#fff6e6', deep: '#125068', shallow: '#46989f', power: 3.7, ambient: 1.3 },
];

const pick = new Color();
function blend(out: Color, a: string, b: string, t: number): Color {
  return out.set(a).lerp(pick.set(b), t);
}
const grey = new Color();

/** Rechnet das Licht aus. `turn` dreht den Lauf der Sonne um das Schiff, mit `spin` −1 läuft sie links herum. */
export function lightOf(m: Mood, turn: number, spin: number, out: Light): Light {
  const a = ((m.hour - 6) / 12) * Math.PI;
  const e = 54 * Math.sin(a) - 3;
  let i = KEYS.findIndex((k) => k.e > e);
  if (i < 0) i = KEYS.length - 1;
  const lo = KEYS[Math.max(0, i - 1)];
  const hi = KEYS[i];
  const t = lo === hi ? 0 : clamp((e - lo.e) / (hi.e - lo.e), 0, 1);
  blend(out.zenith, lo.zenith, hi.zenith, t);
  blend(out.horizon, lo.horizon, hi.horizon, t);
  blend(out.glow, lo.glow, hi.glow, t);
  blend(out.beam, lo.beam, hi.beam, t);
  blend(out.deep, lo.deep, hi.deep, t);
  blend(out.shallow, lo.shallow, hi.shallow, t);
  out.power = lerp(lo.power, hi.power, t);
  out.ambient = lerp(lo.ambient, hi.ambient, t);
  out.night = clamp((-e - 3) / 9, 0, 1);

  // Unter dicken Wolken wird alles grau, das Licht kommt dann von überall.
  const c = clamp(m.cloud, 0, 1) ** 1.6;
  const lum = (x: Color): number => x.r * 0.25 + x.g * 0.6 + x.b * 0.15;
  const storm = clamp((m.wind - 0.45) / 0.5, 0, 1) * c;
  const l = (lum(out.horizon) * 0.62 + lum(out.zenith) * 0.3) * (1 - storm * 0.42);
  grey.setRGB(l * 0.9, l * 1.0, l * 1.06);
  out.horizon.lerp(grey, c * 0.82);
  grey.multiplyScalar(0.62);
  out.zenith.lerp(grey, c * 0.86);
  out.glow.multiplyScalar(1 - c * 0.92);
  out.beam.lerp(grey.setRGB(0.86, 0.93, 1), c * 0.6);
  out.power *= 1 - c * 0.72;
  out.ambient *= 1 + c * 0.25;
  const wet = grey.setRGB(l * 0.2, l * 0.27, l * 0.3);
  out.deep.lerp(wet, c * 0.55);
  out.shallow.lerp(grey.setRGB(l * 0.42, l * 0.55, l * 0.56), c * 0.5);
  out.above.copy(out.zenith).lerp(out.horizon, 0.45);
  out.below.copy(out.deep).lerp(out.shallow, 0.5);
  out.stars = out.night * (1 - c);

  // Nachts übernimmt der Mond, und zwar von der anderen Seite. Dazwischen liegt ein Augenblick ganz ohne
  // gerichtetes Licht, sonst spränge es beim Wechsel sichtbar um.
  const moon = e < -5;
  out.power *= clamp(Math.abs(e + 5) / 3.6, 0, 1);
  const az = turn + spin * ((m.hour - 12) / 24) * Math.PI * 2 + (moon ? Math.PI : 0);
  const aim = (to: Vector3, deg: number): Vector3 => {
    const el = (deg * Math.PI) / 180;
    return to.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  };
  aim(out.sun, moon ? 30 : Math.max(e, 0.8));
  aim(out.disc, moon ? 30 : e);
  out.face = moon ? -clamp((-e - 6) / 8, 0, 1) : clamp((e + 5) / 3, 0, 1);
  out.path = moon ? 1 : clamp((e + 1.8) / 2, 0, 1);
  return out;
}

/** Gemeinsame Formel für Himmel und Spiegelung im Wasser. */
export const SKY_GLSL = /* glsl */ `
uniform vec3 uSun;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uGlow;
uniform vec3 uBeam;
uniform float uNight;
vec3 skyTone(vec3 d) {
  float h = clamp(d.y, 0.0, 1.0);
  vec3 c = mix(uHorizon, uZenith, 1.0 - pow(1.0 - h, 3.6));
  float s = max(dot(d, uSun), 0.0);
  float low = 1.0 - h;
  return c + uGlow * (pow(s, 5.0) * 0.34 * low + pow(s, 42.0) * 0.55);
}
`;

export function skyUniforms(l: Light): Record<string, { value: unknown }> {
  return { uSun: { value: l.sun }, uZenith: { value: l.zenith }, uHorizon: { value: l.horizon }, uGlow: { value: l.glow }, uBeam: { value: l.beam }, uNight: { value: 0 } };
}

/** Himmelskuppel mit Sonne, Wolken und Sternen. */
export function makeSky(l: Light): Mesh<SphereGeometry, ShaderMaterial> {
  const mat = new ShaderMaterial({
    side: BackSide, depthWrite: false, depthTest: false,
    uniforms: { ...skyUniforms(l), uNoise: { value: noiseTexture() }, uTime: { value: 0 }, uCloud: { value: 0.4 }, uStars: { value: 0 }, uFlash: { value: 0 }, uDrift: { value: new Vector3() }, uDisc: { value: l.disc }, uFace: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      ${SKY_GLSL}
      varying vec3 vDir;
      uniform sampler2D uNoise;
      uniform float uTime;
      uniform float uCloud;
      uniform float uStars;
      uniform float uFlash;
      uniform vec3 uDrift;
      uniform vec3 uDisc;
      uniform float uFace;
      float puff(vec2 p) {
        float a = texture2D(uNoise, p * 0.075).r;
        float b = texture2D(uNoise, p * 0.19 + 0.37).g;
        float c = texture2D(uNoise, p * 0.57 + 0.11).r;
        return clamp((a * 0.54 + b * 0.3 + c * 0.16 - 0.5) * 2.1 + 0.5, 0.0, 1.0);
      }
      float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      /** Höchstens ein Stern je Zelle, an zufälliger Stelle. Die meisten sind schwach, wenige hell. */
      vec3 stars(vec3 d, float cells, float share, float size) {
        vec3 q = d * cells;
        vec3 g = floor(q);
        float n = hash(g);
        if (n > share) return vec3(0.0);
        n /= share;
        vec3 at = 0.5 + (vec3(fract(n * 71.0), fract(n * 131.0), fract(n * 239.0)) - 0.5) * 0.5;
        float mag = pow(fract(n * 517.0), 5.0);
        float r = length(fract(q) - at) / (size * (0.75 + mag * 0.6));
        float beat = 0.82 + 0.18 * sin(uTime * (1.5 + fract(n * 31.0) * 3.0) + n * 90.0);
        // Von rötlich bis bläulich, aber nur ein Hauch
        vec3 tint = mix(vec3(1.0, 0.86, 0.74), vec3(0.8, 0.9, 1.0), fract(n * 17.0));
        return tint * exp(-r * r * 2.2) * (0.16 + mag * 1.15) * beat;
      }
      void main() {
        vec3 d = normalize(vDir);
        vec3 c = skyTone(d);
        float s = max(dot(d, uSun), 0.0);
        // Scheibe von Sonne oder Mond, unten vom Dunst verschluckt
        float o = max(dot(d, uDisc), 0.0);
        float up = smoothstep(-0.002, 0.03, d.y);
        vec3 face = uBeam * 1.5;
        if (uFace < 0.0) face = vec3(0.86, 0.9, 0.96) * (0.72 + texture2D(uNoise, d.xy * 21.0).r * 0.5);
        c = mix(c, face, smoothstep(0.99968, 0.9998, o) * up * abs(uFace));
        c += uBeam * (pow(o, 1500.0) * 0.34 + pow(o, 160.0) * 0.1) * (0.35 + 0.65 * up) * abs(uFace) * (1.0 - uNight * 0.7);
        if (uStars > 0.01 && d.y > 0.0) {
          // Zum Horizont hin schluckt der Dunst die Sterne.
          float clear = uStars * smoothstep(0.01, 0.2, d.y);
          c += (stars(d, 150.0, 0.045, 0.15) + stars(d.zxy, 260.0, 0.05, 0.2) * 0.45) * clear;
          // Milchstraße: ein blasses, fleckiges Band
          float band = abs(dot(d, vec3(0.62, -0.42, 0.66)));
          float milk = exp(-band * band * 22.0) * (0.35 + 1.1 * puff(d.xz * 5.0 + d.y * 3.0));
          c += milk * clear * vec3(0.022, 0.026, 0.034);
        }
        if (d.y > 0.0) {
          vec2 p = d.xz / (d.y + 0.1) * 1.5 + uDrift.xz;
          float n = puff(p);
          float lit = puff(p + normalize(uSun.xz + 1e-4) * 0.42);
          float edge = mix(0.74, 0.08, uCloud);
          float body = smoothstep(edge, edge + 0.24, n);
          float shade = clamp((n - lit) * 1.9 + 0.55, 0.0, 1.0);
          vec3 dark = mix(uHorizon, uZenith, 0.55) * mix(0.96, 0.6, uCloud);
          vec3 light = mix(uHorizon, uBeam, 0.6) * mix(1.02, 0.66, uCloud * uCloud) * (1.0 - uNight * 0.72) + uGlow * pow(s, 3.0) * 0.4;
          vec3 cloud = mix(dark, light, shade * (1.0 - body * 0.28 * uCloud));
          c = mix(c, cloud, body * smoothstep(0.0, 0.16, d.y) * 0.93);
        }
        c += uFlash * vec3(0.55, 0.62, 0.75) * (0.4 + 0.6 * smoothstep(0.7, 0.0, d.y));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const m = new Mesh(new SphereGeometry(1, 40, 24), mat);
  m.frustumCulled = false;
  m.renderOrder = -10;
  return m;
}
