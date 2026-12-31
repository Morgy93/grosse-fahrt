import { BufferAttribute, BufferGeometry, Color, Matrix4, Mesh, ShaderMaterial, Vector2, Vector3, Vector4, type Texture } from 'three';
import { noiseTexture } from './noise.ts';
import { SKY_GLSL, skyUniforms, type Light } from './sky.ts';

const WAVES = 6;
/** So viele Lichter spiegeln sich höchstens: fünf am Schiff und ein Leuchtfeuer. */
export const LAMPS = 6;
/** Wellenlänge in Schiffseinheiten, Richtung gegen den Wind, Steilheit. */
const SET: readonly (readonly [number, number, number])[] = [[64, 0.1, 0.2], [43, -0.42, 0.19], [29, 0.55, 0.17], [19, -0.8, 0.15], [12.5, 0.95, 0.13], [8.2, -0.2, 0.12]];

/**
 * Seegang aus wenigen überlagerten Wellen. Dieselbe Formel rechnet im
 * Grafikchip für das Bild und hier für die Bewegung des Schiffes.
 */
export class Waves {
  /** Richtung x, z, Wellenzahl, Ausschlag. */
  readonly data = Array.from({ length: WAVES }, () => new Vector4());
  readonly phase = new Float32Array(WAVES);
  readonly speed = new Float32Array(WAVES);
  readonly steep = new Float32Array(WAVES);

  /** `scale` streckt die Wellen, `sea` steht für den Seegang von 0 bis 1. */
  set(heading: number, scale: number, sea: number): void {
    SET.forEach(([len, turn, steep], i) => {
      const k = (Math.PI * 2) / (len * scale * (0.8 + sea * 0.5));
      const a = heading + turn;
      const s = steep * (0.18 + sea * 0.92) * (i > 2 ? 0.75 + sea * 0.25 : 1);
      this.data[i].set(Math.cos(a), Math.sin(a), k, s / k);
      this.steep[i] = s;
      this.speed[i] = Math.sqrt(9.81 * k * 0.55);
    });
  }
  /** Zeit läuft, und das Schiff fährt um dx weiter. */
  advance(dt: number, dx: number): void {
    for (let i = 0; i < WAVES; i++) {
      const w = this.data[i];
      this.phase[i] = (this.phase[i] + w.x * w.z * dx - this.speed[i] * dt) % (Math.PI * 2);
    }
  }
  height(x: number, z: number): number {
    let y = 0;
    for (let i = 0; i < WAVES; i++) {
      const w = this.data[i];
      y += w.w * Math.sin(w.z * (w.x * x + w.y * z) + this.phase[i]);
    }
    return y;
  }
}

/** Ringe um den Fußpunkt der Kamera, außen immer gröber. */
function rings(around: number, out: number, first: number, grow: number): BufferGeometry {
  const pos = new Float32Array((around + 1) * (out + 1) * 3);
  const idx: number[] = [];
  let r = 0;
  let step = first;
  for (let j = 0; j <= out; j++) {
    for (let i = 0; i <= around; i++) {
      const a = (i / around) * Math.PI * 2;
      const o = (j * (around + 1) + i) * 3;
      pos[o] = Math.cos(a) * r;
      pos[o + 1] = step;
      pos[o + 2] = Math.sin(a) * r;
    }
    r += step;
    step *= grow;
  }
  for (let j = 0; j < out; j++) {
    for (let i = 0; i < around; i++) {
      const a = j * (around + 1) + i;
      const b = a + around + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

export interface WaterUniforms {
  [k: string]: { value: unknown };
}

export function makeWater(l: Light, w: Waves, small: boolean): Mesh<BufferGeometry, ShaderMaterial> {
  const mat = new ShaderMaterial({
    uniforms: {
      ...skyUniforms(l), uNoise: { value: noiseTexture() }, uWave: { value: w.data }, uPhase: { value: w.phase }, uSteep: { value: w.steep },
      uEye: { value: new Vector2() }, uTime: { value: 0 }, uShift: { value: new Vector2() }, uDeep: { value: l.deep }, uShallow: { value: l.shallow },
      uSea: { value: 0.3 }, uPower: { value: 1 }, uMirror: { value: new Matrix4() }, uReflect: { value: null as Texture | null }, uFlash: { value: 0 },
      /** Halbe Länge, halbe Breite, Fahrt, Sichtbarkeit des Kielwassers. */
      uHull: { value: new Vector4(30, 5, 1, 1) }, uShip: { value: new Vector3() }, uHaze: { value: 0.0011 }, uGrain: { value: 1 },
      /** Lichter: Ort und Reichweite, Farbe mal Stärke, Sektor. `uLit` ist die Stärke insgesamt, tags also 0. */
      uLamp: { value: Array.from({ length: LAMPS }, () => new Vector4()) }, uLampTone: { value: Array.from({ length: LAMPS }, () => new Color(0)) },
      uLampFace: { value: Array.from({ length: LAMPS }, () => new Vector3()) }, uLit: { value: 0 }, uPath: { value: 1 },
    },
    vertexShader: /* glsl */ `
      uniform vec4 uWave[${WAVES}];
      uniform float uPhase[${WAVES}];
      uniform float uSteep[${WAVES}];
      uniform vec2 uEye;
      uniform vec4 uHull;
      uniform vec3 uShip;
      varying vec3 vW;
      varying vec3 vN;
      varying float vCrest;
      varying vec2 vFlat;
      void main() {
        float cell = position.y;
        vec2 p = position.xz + uEye;
        vec3 q = vec3(p.x, 0.0, p.y);
        vec3 n = vec3(0.0, 1.0, 0.0);
        float fold = 0.0;
        for (int i = 0; i < ${WAVES}; i++) {
          vec4 w = uWave[i];
          // Was feiner ist als das Netz an dieser Stelle, fällt weg.
          float keep = 1.0 - smoothstep(0.12, 0.38, cell * w.z / 6.2831853);
          float f = w.z * dot(w.xy, p) + uPhase[i];
          float c = cos(f);
          float s = sin(f);
          float a = w.w * keep;
          q.xz += w.xy * a * c * 0.82;
          q.y += a * s;
          n.xz -= w.xy * uSteep[i] * keep * c;
          fold += uSteep[i] * keep * s;
        }
        vW = q;
        vN = n;
        vCrest = fold;
        vFlat = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${SKY_GLSL}
      uniform sampler2D uNoise;
      uniform sampler2D uReflect;
      uniform mat4 uMirror;
      uniform vec2 uShift;
      uniform float uTime;
      uniform vec3 uDeep;
      uniform vec3 uShallow;
      uniform float uSea;
      uniform float uPower;
      uniform float uFlash;
      uniform vec4 uHull;
      uniform vec3 uShip;
      uniform float uHaze;
      uniform float uGrain;
      uniform vec4 uLamp[${LAMPS}];
      uniform vec3 uLampTone[${LAMPS}];
      uniform vec3 uLampFace[${LAMPS}];
      uniform float uLit;
      uniform float uPath;
      varying vec3 vW;
      varying vec3 vN;
      varying float vCrest;
      varying vec2 vFlat;
      /** Schaum als Netz aus Fetzen, mehr oder weniger dicht. */
      float froth(vec2 p, float amount) {
        vec2 q = p * uGrain;
        q += (texture2D(uNoise, q * 0.07 + uTime * 0.004).ba - 0.5) * 2.4;
        float a = texture2D(uNoise, q * 0.09).g;
        float b = texture2D(uNoise, q * 0.27 + 0.3).r;
        float c = texture2D(uNoise, q * 0.71 + 0.7).g;
        float web = 1.0 - abs(b * 0.6 + c * 0.4 - 0.5) * 7.0;
        float lump = (a * 0.6 + b * 0.4 - 0.5) * 2.2 + 0.5;
        return smoothstep(1.0 - amount, 1.3 - amount * 0.8, max(web, 0.0) * 0.55 + lump * 0.62);
      }
      void main() {
        vec3 toEye = cameraPosition - vW;
        float dist = length(toEye);
        vec3 v = toEye / dist;
        vec2 q = vFlat + uShift;
        float t = uTime;
        vec2 g = q * uGrain;
        vec2 r1 = texture2D(uNoise, g * 0.017 + vec2(t * 0.011, t * 0.006)).ba - 0.5;
        vec2 r2 = texture2D(uNoise, g * 0.049 - vec2(t * 0.013, -t * 0.017)).ba - 0.5;
        vec2 r3 = texture2D(uNoise, g * 0.151 + vec2(-t * 0.04, t * 0.031)).ba - 0.5;
        float far = smoothstep(60.0, 1100.0, dist);
        vec2 r = r1 * 0.55 + r2 * 0.62 + r3 * 0.5 * (1.0 - far);

        // Kielwasser: Wirbel hinter dem Heck und zwei Bugwellen
        vec2 s = vFlat - uShip.xy;
        float cs = cos(uShip.z);
        float sn = sin(uShip.z);
        s = vec2(s.x * cs + s.y * sn, -s.x * sn + s.y * cs);
        float aft = -uHull.x - s.x;
        float side = abs(s.y);
        float swirl = smoothstep(-3.0, 2.0, aft) * exp(-max(aft, 0.0) / 130.0) * (1.0 - smoothstep(uHull.y * 0.35, uHull.y * 0.95 + max(aft, 0.0) * 0.05, side));
        float run = uHull.x * 0.97 - s.x;
        float arm = uHull.y * 0.1 + run * 0.3;
        float ridge = step(0.0, run) * exp(-run / 95.0) * exp(-pow((side - arm) / (1.1 + run * 0.05), 2.0));
        float u = clamp(s.x / uHull.x, -1.0, 1.0);
        float half_ = uHull.y * (u > 0.0 ? pow(1.0 - pow(u, 2.4), 0.62) : pow(1.0 - pow(-u, 7.0), 0.5));
        float gap = side - half_;
        float skin = step(abs(s.x), uHull.x) * smoothstep(2.6, 0.0, gap) * (0.35 + 0.65 * smoothstep(-0.2, 1.0, u));
        float go = uHull.z * uHull.w;
        r += vec2(0.0, sign(s.y)) * ridge * go * 0.5 + (r3 * 1.6) * swirl * go;

        float rough = mix(1.0, 0.3, far) * (0.34 + uSea * 0.6);
        vec3 n = normalize(vec3(vN.x + r.x * rough, vN.y, vN.z + r.y * rough));
        float facing = max(dot(n, v), 0.0);
        float f = 0.025 + 0.975 * pow(1.0 - facing, 5.0);
        // In der Ferne sieht man nie ganz flach auf die Wellen.
        f = min(f, mix(0.96, 0.62, far));
        vec3 rd = reflect(-v, n);
        rd.y = abs(rd.y) + 0.02;
        vec3 sky = skyTone(normalize(rd));
        vec4 m = uMirror * vec4(vW.x, 0.0, vW.z, 1.0);
        vec2 mu = m.xy / m.w + n.xz * vec2(0.035, 0.075);
        // Bewegtes Wasser verwischt das Spiegelbild vor allem in der Höhe.
        float smear = (0.0035 + 0.007 * uSea) * (1.0 + r3.x);
        vec4 ship = (texture2D(uReflect, mu) + texture2D(uReflect, mu + vec2(n.z * 0.006, smear)) + texture2D(uReflect, mu + vec2(-n.z * 0.006, -smear)) + texture2D(uReflect, mu + vec2(n.x * 0.01, -smear * 2.3))) * 0.25;
        // Das Spiegelbild ist mit seiner Deckung schon malgenommen, wo kein Schiff ist, ist es leer.
        sky = sky * (1.0 - ship.a * 0.92) + ship.rgb * 0.92;

        float crest = clamp(vCrest * 1.3 + 0.4, 0.0, 1.0);
        vec3 body = mix(uDeep, uShallow, crest * 0.62 + facing * 0.12);
        // Licht, das von hinten durch die Kämme scheint
        body += uShallow * uBeam * uPower * 0.16 * pow(max(dot(-v, uSun), 0.0), 3.0) * smoothstep(0.35, 1.0, crest);
        vec3 c = mix(body, sky, f);
        vec3 h = normalize(v + uSun);
        float glint = pow(max(dot(n, h), 0.0), mix(420.0, 90.0, far));
        c += uBeam * uPower * uPath * glint * mix(0.85, 0.42, far) * (1.0 - uNight * 0.45);

        // Lichter ziehen sich auf bewegtem Wasser zu Streifen: Jede kleine Wellenfläche, die gerade passend geneigt
        // ist, wirft das Licht zum Auge. Der Streifen läuft deshalb immer auf den Betrachter zu.
        if (uLit > 0.004) {
          // Kleine Lampen treffen nur die flacheren Stellen, ihr Streifen ist schmaler als der von Sonne und Mond.
          vec3 smooth_ = normalize(vec3(n.x * 0.62, n.y, n.z * 0.62));
          for (int i = 0; i < ${LAMPS}; i++) {
            vec3 to = uLamp[i].xyz - vW;
            float d2 = dot(to, to);
            vec3 mid = normalize(v + to * inversesqrt(d2));
            float hit = max(dot(smooth_, mid), 0.0);
            float spark = pow(hit, 900.0) + pow(hit, 190.0) * 0.14;
            float seen = smoothstep(uLampFace[i].z - 0.14, uLampFace[i].z + 0.14, dot(normalize(-to.xz), uLampFace[i].xy));
            float mirror = 0.03 + 0.97 * pow(1.0 - max(dot(v, mid), 0.0), 5.0);
            c += uLampTone[i] * spark * mirror * seen * uLamp[i].w / (uLamp[i].w + d2);
          }
        }

        float white = 0.0;
        // Schaumkronen brechen am Kamm und laufen in Streifen den Rücken hinunter.
        float cap = smoothstep(0.3, 0.62, vCrest);
        white += froth(q, 0.42 + cap * 0.5) * smoothstep(0.12, 0.5, vCrest) * smoothstep(0.35, 0.95, uSea);
        white = max(white, froth(vec2(q.x * 0.35 + q.y * 0.2, q.y * 1.5), 0.42) * 0.55 * smoothstep(0.55, 1.0, uSea));
        white = max(white, froth(vFlat + vec2(uShift.x, 0.0), 0.5 + swirl * 0.4) * swirl * go);
        white = max(white, froth(q * 1.4, 0.72) * ridge * go * 0.9);
        white = max(white, froth(q * 2.1, 0.66) * skin * (0.25 + go * 0.75));
        white *= 1.0 - smoothstep(300.0, 1400.0, dist);
        vec3 foam = (uHorizon * 0.62 + uZenith * 0.2) + uBeam * uPower * 0.13 * max(uSun.y + 0.3, 0.0);
        c = mix(c, foam, clamp(white, 0.0, 0.93));

        c += uFlash * vec3(0.12, 0.15, 0.19) * (0.4 + f);
        float haze = 1.0 - exp(-pow(dist * uHaze, 1.6));
        vec3 hd = normalize(vec3(-v.x, 0.012, -v.z));
        c = mix(c, skyTone(hd) + uFlash * vec3(0.55, 0.62, 0.75), haze);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const m = new Mesh(small ? rings(120, 124, 0.9, 1.05) : rings(200, 176, 0.62, 1.038), mat);
  m.frustumCulled = false;
  return m;
}
