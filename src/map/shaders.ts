/** Schattierer der Seekarte. Alle Farben kommen als Uniforms, damit Tag- und Nachtkarte überblenden können. */

/** Wandelt lineare Farben für den Bildschirm. Alle flachen Schichten rechnen selbst um, damit das Zwischenbild unverändert kopiert werden kann. */
const SRGB = /* glsl */ `
vec3 srgb(vec3 c) { return mix(1.055 * pow(max(c, 0.0), vec3(0.41666)) - 0.055, c * 12.92, step(c, vec3(0.0031308))); }
`;

const COMMON = /* glsl */ `
precision highp float;
precision highp sampler2D;
${SRGB}
uniform sampler2D uWorld;
uniform sampler2D uEurope;
uniform sampler2D uShelf;
uniform vec4 uWorldFrame;
uniform vec4 uEuropeFrame;
uniform vec2 uLimits;
/** Kartengrad je Gerätepixel in der Bildmitte und Gerätepixel je Bildpunkt. */
uniform float uPx;
uniform float uDpr;
/** Gradnetz: grobe und feine Weite in Grad, Deckkraft der feinen. */
uniform vec3 uGrid;
uniform float uReady;
uniform vec4 uZone;
uniform float uVeil;
uniform vec3 cSea, cShoal1, cShoal2, cShoal3, cLand, cLand2, cEdge, cInk, cContour, cVeil, cDesk;

float hash1(ivec2 p) {
  uint n = uint(p.x) * 1597334677u ^ uint(p.y) * 3812015801u;
  n = (n ^ (n >> 15)) * 2246822519u;
  n = (n ^ (n >> 13)) * 3266489917u;
  return float(n ^ (n >> 16)) / 4294967295.0;
}
float noise(vec2 p) {
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash1(i), hash1(i + ivec2(1, 0)), f.x), mix(hash1(i + ivec2(0, 1)), hash1(i + ivec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  return noise(p) * 0.52 + noise(p * 2.13 + 7.1) * 0.27 + noise(p * 4.41 + 3.7) * 0.14 + noise(p * 9.2 + 1.3) * 0.07;
}
vec2 wrapped(vec2 p) { return vec2(mod(p.x + 180.0, 360.0) - 180.0, p.y); }

/** Abstand zur Küste in Kartengrad, über See positiv. */
float shore(vec2 q) {
  float d = textureLod(uWorld, (q - uWorldFrame.xy) / uWorldFrame.zw, 0.0).r;
  vec2 e = (q - uEuropeFrame.xy) / uEuropeFrame.zw;
  vec2 m = min(e, 1.0 - e);
  float k = clamp(min(m.x, m.y) * 24.0, 0.0, 1.0);
  if (k > 0.0) d = mix(d, textureLod(uEurope, e, 0.0).r, k);
  return d;
}
/** Wassertiefe in Metern aus Küstenabstand, Flachmeeren und etwas Rauschen. */
float depthOf(vec2 q, float d) {
  float nm = max(d, 0.0) * 60.0 / cosh(radians(q.y));
  float shelf = textureLod(uShelf, (q - uWorldFrame.xy) / uWorldFrame.zw, 0.0).r;
  float n = fbm(q * 1.15) - 0.5;
  float open = 1.0 + 200.0 * pow(nm / 34.0, 1.6);
  float flat_ = 2.0 + 58.0 * pow(nm / 70.0, 0.8);
  return min(exp(mix(log(open), log(flat_), shelf) + n * 1.7), 7200.0);
}
float line(float v, float width) { return 1.0 - smoothstep(width * uDpr - 0.6, width * uDpr + 0.6, v); }

/** Gradnetz: feine Linien, deren Abstand mit dem Maßstab wechselt. */
float graticule(vec2 p) {
  float lat = degrees(2.0 * atan(exp(radians(p.y))) - 1.5707963);
  vec2 v = vec2(p.x, lat);
  vec2 w = fwidth(v);
  vec2 a = abs(fract(v / uGrid.x - 0.5) - 0.5) * uGrid.x / w;
  float major = max(line(a.x, 0.5), line(a.y, 0.5));
  vec2 b = abs(fract(v / uGrid.y - 0.5) - 0.5) * uGrid.y / w;
  float minor = max(line(b.x, 0.5), line(b.y, 0.5));
  return max(major, minor * uGrid.z);
}
/** Papier: feine Körnung und die Falze eines oft gefalteten Blattes. */
vec3 paper(vec3 c, vec2 p) {
  float g = hash1(ivec2(gl_FragCoord.xy)) - 0.5;
  c += g * 0.012;
  vec2 fold = vec2(p.x / 45.0, (p.y - uLimits.x) / ((uLimits.y - uLimits.x) / 4.0));
  vec2 f = (fract(fold + 0.5) - 0.5) * vec2(45.0, 54.0) / (uPx * uDpr);
  float crease = exp(-abs(f.x) / 9.0) * sign(f.x) + exp(-abs(f.y) / 9.0) * sign(f.y);
  float worn = exp(-abs(f.x) / 1.6) + exp(-abs(f.y) / 1.6);
  return c * (1.0 + crease * 0.022) + worn * 0.02;
}
/** Außerhalb des eigenen Fahrtgebiets liegt ein Schleier über der Karte. */
vec3 veil(vec3 c, vec2 p) {
  if (uVeil <= 0.0) return c;
  vec2 q = abs(p - uZone.xy) - uZone.zw + 6.0;
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 6.0;
  float wx = fwidth(d);
  float out_ = smoothstep(-wx, wx, d);
  float hatch = line(abs(fract((gl_FragCoord.x + gl_FragCoord.y) / (11.0 * uDpr)) - 0.5) * 11.0 * uDpr, 0.4);
  c = mix(c, mix(c, cVeil, 0.62) - hatch * 0.02, out_ * uVeil);
  float dash = step(0.36, fract((atan(p.y - uZone.y, p.x - uZone.x) * 40.0)));
  return mix(c, cContour, line(abs(d) / wx, 1.0) * dash * uVeil * 0.9);
}
`;

export const SEA_VERT = /* glsl */ `
varying vec2 vP;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vP = w.xy;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const SEA_FRAG = /* glsl */ `
${COMMON}
varying vec2 vP;
uniform sampler2D uDigits;
uniform float uSound;

/** Tiefenangaben: In jeder Zelle steht höchstens eine Zahl, gedruckt wie auf einer echten Karte. */
float soundings(vec2 p, vec2 dx, vec2 dy, float cell, float size) {
  vec2 g = p / cell;
  ivec2 id = ivec2(floor(g));
  vec2 c = (vec2(id) + 0.27 + 0.46 * vec2(hash1(id), hash1(id + 919))) * cell;
  vec2 q = (p - c) / size;
  if (abs(q.y) > 0.62 || abs(q.x) > 1.5) return 0.0;
  if (hash1(id + 77) < 0.16) return 0.0;
  vec2 w = wrapped(c);
  float d = shore(w);
  if (d < size * 1.7) return 0.0;
  float m = depthOf(w, d);
  int v = m < 100.0 ? int(m + 0.5) : m < 1000.0 ? int(m / 10.0 + 0.5) * 10 : int(m / 50.0 + 0.5) * 50;
  int n = v > 999 ? 4 : v > 99 ? 3 : v > 9 ? 2 : 1;
  float wide = 0.56;
  float x = q.x / wide + float(n) * 0.5;
  if (x < 0.0 || x >= float(n)) return 0.0;
  int k = int(x);
  int t = n - 1 - k;
  int digit = (t == 0 ? v : t == 1 ? v / 10 : t == 2 ? v / 100 : v / 1000) % 10;
  vec2 uv = vec2((float(digit) + 0.5 + (fract(x) - 0.5) * 0.98) / 10.0, q.y / 1.24 + 0.5);
  vec2 s = vec2(0.098 / wide, 1.0 / 1.24) / size;
  return textureGrad(uDigits, uv, dx * s, dy * s).r;
}

void main() {
  vec2 p = vP;
  vec2 dx = dFdx(p);
  vec2 dy = dFdy(p);
  if (p.y < uLimits.x || p.y > uLimits.y) {
    // Rand des Blattes, darunter der Tisch.
    float o = max(uLimits.x - p.y, p.y - uLimits.y);
    float w = fwidth(p.y);
    vec3 rim = cSea;
    float band = step(0.5, fract(p.x / 10.0));
    rim = mix(rim, cInk, (o > 1.0 && o < 1.7) ? band : 0.0);
    rim = mix(rim, cInk, max(line(abs(o - 1.0) / w, 0.6), line(abs(o - 1.7) / w, 0.6)));
    rim = mix(rim, cInk, line(o / w, 0.8));
    vec3 desk = cDesk * (0.94 + 0.1 * noise(p * vec2(0.6, 7.0))) * (0.72 + 0.28 * smoothstep(3.4, 9.0, o));
    gl_FragColor = vec4(srgb(mix(rim, desk, smoothstep(3.4 - w, 3.4 + w, o))), 1.0);
    return;
  }
  vec2 q = wrapped(p);
  float d = shore(q);
  float m = depthOf(q, d);
  float ld = log2(max(m, 0.5));
  float wl = max(fwidth(ld), 1e-4);
  vec3 c = cSea;
  c = mix(cShoal3, c, smoothstep(-wl, wl, ld - log2(90.0)));
  c = mix(cShoal2, c, smoothstep(-wl, wl, ld - log2(28.0)));
  c = mix(cShoal1, c, smoothstep(-wl, wl, ld - log2(10.0)));
  // Tiefenlinien. Wo sie zu dicht lägen, treten sie zurück.
  float calm = 1.0 - smoothstep(0.12, 0.5, wl);
  float con = 0.0;
  con = max(con, line(abs(ld - log2(10.0)) / wl, 0.55));
  con = max(con, line(abs(ld - log2(28.0)) / wl, 0.5) * 0.8);
  con = max(con, line(abs(ld - log2(90.0)) / wl, 0.5) * 0.7);
  con = max(con, line(abs(ld - log2(500.0)) / wl, 0.4) * 0.42);
  con = max(con, line(abs(ld - log2(2400.0)) / wl, 0.4) * 0.34);
  c = mix(c, cContour, con * calm * 0.62);
  // In der Weltansicht hält ein Saum in Bildpunkten die Küsten lesbar.
  float px = d / (uPx * uDpr);
  float far_ = smoothstep(0.03, 0.12, uPx * uDpr);
  c = mix(c, cShoal2, far_ * 0.75 * exp(-max(px, 0.0) / 7.0));
  c = mix(c, cContour, far_ * 0.5 * max(line(abs(px - 5.0) * uDpr, 0.45) * 0.7, max(line(abs(px - 10.0) * uDpr, 0.4) * 0.42, line(abs(px - 16.0) * uDpr, 0.35) * 0.22)));
  if (uSound > 0.0) {
    // Die Zahlen bleiben auf dem Schirm gleich groß, nur ihr Raster springt in Zweierschritten.
    float l = log2(uPx * uDpr * 58.0);
    float k = fract(l);
    float cell = exp2(floor(l) + 1.0);
    float size = 10.0 * uPx * uDpr;
    float t = smoothstep(0.5, 1.0, k);
    float s = soundings(p, dx, dy, cell, size) * (1.0 - t) + soundings(p, dx, dy, cell * 2.0, size) * t;
    c = mix(c, cInk, min(s, 1.0) * uSound);
  }
  c = mix(cSea, c, uReady);
  c = mix(c, cInk, graticule(p) * 0.19);
  c = veil(c, p);
  gl_FragColor = vec4(srgb(paper(c, p)), 1.0);
}
`;

export const LAND_FRAG = /* glsl */ `
${COMMON}
varying vec2 vP;
void main() {
  vec2 p = vP;
  if (p.y < uLimits.x || p.y > uLimits.y) discard;
  float d = -shore(wrapped(p)) / (uPx * uDpr);
  vec3 c = mix(cLand, cLand2, 0.6 * smoothstep(0.3, 0.75, fbm(p * 0.19 + 4.0)));
  c = mix(c, cEdge, uReady * 0.55 * exp(-max(d, 0.0) / 5.0));
  c = mix(c, cInk, graticule(p) * 0.15);
  c = veil(c, p);
  gl_FragColor = vec4(srgb(paper(c, p)), 1.0);
}
`;

/** Linien gleicher Breite in Bildpunkten: ein Rechteck je Abschnitt. */
export const LINE_VERT = /* glsl */ `
attribute vec4 seg;
attribute vec2 run;
uniform vec2 uRes;
uniform float uWidth;
varying vec2 vP;
varying float vRun;
varying float vSide;
void main() {
  vec4 a = projectionMatrix * modelViewMatrix * vec4(seg.xy, 0.0, 1.0);
  vec4 b = projectionMatrix * modelViewMatrix * vec4(seg.zw, 0.0, 1.0);
  vec2 na = a.xy / a.w * uRes;
  vec2 nb = b.xy / b.w * uRes;
  vec2 dir = nb - na;
  float len = length(dir);
  dir = len > 1e-4 ? dir / len : vec2(1.0, 0.0);
  vec4 p = mix(a, b, position.x);
  float half_ = uWidth + 1.0;
  p.xy += (vec2(-dir.y, dir.x) * position.y * half_ + dir * (position.x * 2.0 - 1.0) * uWidth * 0.5) / uRes * p.w;
  vSide = position.y * half_;
  vRun = mix(run.x, run.y, position.x);
  vP = mix(seg.xy, seg.zw, position.x);
  gl_Position = p;
}
`;

export const LINE_FRAG = /* glsl */ `
precision highp float;
${SRGB}
uniform vec3 uColor;
uniform float uAlpha;
uniform float uWidth;
uniform float uPx;
uniform vec2 uDash;
uniform vec2 uLimits;
uniform float uTime;
uniform vec2 uFade;
varying vec2 vP;
varying float vRun;
varying float vSide;
void main() {
  if (vP.y < uLimits.x || vP.y > uLimits.y) discard;
  float a = 1.0 - smoothstep(uWidth - 0.5, uWidth + 0.5, abs(vSide));
  if (uDash.x > 0.0) {
    float s = mod(vRun / uPx - uTime, uDash.x + uDash.y);
    a *= smoothstep(-0.5, 0.5, s) * (1.0 - smoothstep(uDash.x - 0.5, uDash.x + 0.5, s));
  }
  if (uFade.y > uFade.x) a *= smoothstep(uFade.x, uFade.y, vRun);
  if (a < 0.004) discard;
  gl_FragColor = vec4(srgb(uColor), a * uAlpha);
}
`;

/** Sturm: ein Wirbel aus gezogenen Federstrichen. */
export const STORM_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv * 2.0 - 1.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
export const STORM_FRAG = /* glsl */ `
precision highp float;
${SRGB}
uniform vec3 uColor;
uniform vec3 uCloud;
uniform float uTime;
uniform float uPower;
uniform float uSpin;
uniform float uSeed;
uniform float uFade;
varying vec2 vUv;
float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1)) + uSeed) * 43758.5453); }
float n(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  float r = length(vUv);
  if (r > 1.0) discard;
  float a = atan(vUv.y, vUv.x) * uSpin;
  float swirl = a + 5.2 * log(r + 0.06) + uTime * 0.9;
  vec2 q = vec2(cos(swirl), sin(swirl)) * (1.4 + r * 2.2);
  float cloud = n(q * 2.1 + r * 3.0) * 0.6 + n(q * 5.3) * 0.4;
  float arms = 0.5 + 0.5 * cos(swirl * 2.0);
  float body = smoothstep(1.0, 0.45, r) * smoothstep(0.05, 0.16, r);
  float w = body * (0.25 + 0.75 * arms) * smoothstep(0.25, 0.75, cloud + 0.25 * arms);
  float s = abs(fract(swirl * 7.0 / 6.2831853) - 0.5) * 2.0;
  float strokes = smoothstep(0.82, 0.96, s) * body * smoothstep(0.42, 0.7, cloud + arms * 0.2);
  vec3 c = mix(mix(uColor, uCloud, 0.62 + 0.38 * cloud), uColor, strokes * 0.75);
  float al = clamp(w * (0.55 + uPower * 0.12) + strokes * 0.7, 0.0, 0.92);
  gl_FragColor = vec4(srgb(c), al * uFade);
}
`;

/** Wintereis vor den Häfen: weiße Schollen mit blauer Schraffur. */
export const ICE_FRAG = /* glsl */ `
${COMMON}
varying vec2 vUv;
varying vec2 vP;
uniform float uAlpha;
void main() {
  float r = length(vUv);
  float d = shore(wrapped(vP));
  if (d < 0.0 || r > 1.0) discard;
  float n = fbm(vP * 2.4);
  float edge = smoothstep(1.0, 0.75, r + (n - 0.5) * 0.55);
  float floe = smoothstep(0.42, 0.5, n + 0.22 * edge);
  float hatch = line(abs(fract((gl_FragCoord.x - gl_FragCoord.y) / (8.0 * uDpr)) - 0.5) * 8.0 * uDpr, 0.4);
  vec3 c = mix(vec3(1.0), cContour, hatch * 0.5);
  gl_FragColor = vec4(srgb(c), edge * floe * uAlpha * 0.85);
}
`;
export const ICE_VERT = /* glsl */ `
varying vec2 vUv;
varying vec2 vP;
void main() {
  vUv = uv * 2.0 - 1.0;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vP = w.xy;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

/** Meeresnamen und Kompassrosen: gedruckte Schrift, die mit der Karte wächst. */
export const PRINT_VERT = /* glsl */ `
attribute vec2 uvs;
/** Schrifthöhe in Kartengrad und Sorte: 0 Name, 1 Rose. */
attribute vec2 kind;
uniform float uPx;
uniform float uDpr;
varying vec2 vUvs;
varying float vKind;
varying float vFade;
void main() {
  vUvs = uvs;
  vKind = kind.y;
  float px = kind.x / (uPx * uDpr);
  vFade = kind.y < 0.5 ? smoothstep(8.0, 11.0, px) * (1.0 - smoothstep(34.0, 58.0, px)) : smoothstep(26.0, 60.0, px) * (1.0 - smoothstep(300.0, 460.0, px));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
export const PRINT_FRAG = /* glsl */ `
precision highp float;
${SRGB}
uniform sampler2D uNames;
uniform sampler2D uRose;
uniform vec3 uName;
uniform vec3 uRoseColor;
varying vec2 vUvs;
varying float vKind;
varying float vFade;
void main() {
  float a = vKind < 0.5 ? texture2D(uNames, vUvs).r * 0.9 : texture2D(uRose, vUvs).r * 0.42;
  a *= vFade;
  if (a < 0.004) discard;
  gl_FragColor = vec4(srgb(vKind < 0.5 ? uName : uRoseColor), a);
}
`;

/** Kopiert das vorbereitete Kartenblatt auf den Bildschirm. */
export const COPY_VERT = /* glsl */ `
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }
`;
export const COPY_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uSheet;
void main() { gl_FragColor = vec4(texelFetch(uSheet, ivec2(gl_FragCoord.xy), 0).rgb, 1.0); }
`;

/** Peilmarke um Schiffe und Häfen: ein Kreis mit vier Lücken. */
export const MARK_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 2.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
export const MARK_FRAG = /* glsl */ `
precision highp float;
${SRGB}
uniform vec3 uColor;
uniform float uAlpha;
uniform float uSize;
uniform float uLine;
uniform float uTurn;
varying vec2 vUv;
void main() {
  float r = length(vUv) * uSize;
  float w = fwidth(r);
  float ring = 1.0 - smoothstep(uLine - w * 0.5, uLine + w * 0.5, abs(r - uSize + uLine * 2.0));
  float a = atan(vUv.y, vUv.x) + uTurn;
  float gap = abs(fract(a / 1.5707963 + 0.5) - 0.5) * 1.5707963 * r;
  ring *= smoothstep(uSize * 0.16, uSize * 0.16 + w, gap);
  vec2 q = abs(vec2(cos(a), sin(a))) * r;
  float tick = min(q.x, q.y) < uLine && r > uSize * 0.72 && r < uSize - uLine ? 1.0 : 0.0;
  float o = max(ring, tick);
  if (o < 0.01) discard;
  gl_FragColor = vec4(srgb(uColor), o * uAlpha);
}
`;

/** Wehende Flagge am Kontor. */
export const FLAG_VERT = /* glsl */ `
uniform float uTime;
uniform float uPhase;
varying vec2 vUv;
varying float vShade;
void main() {
  vUv = uv;
  float t = uTime * 5.0 + uPhase;
  float a = uv.x * uv.x * 0.16 + uv.x * 0.05;
  float w = sin(uv.x * 7.5 - t + uv.y * 0.9) * a;
  float slope = cos(uv.x * 7.5 - t + uv.y * 0.9) * a * 7.5;
  vShade = slope;
  vec3 p = position + vec3(-abs(slope) * 0.02 * uv.x, -uv.x * uv.x * 0.05, w);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;
export const FLAG_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uFlag;
uniform float uLight;
varying vec2 vUv;
varying float vShade;
void main() {
  vec3 c = texture2D(uFlag, vUv).rgb;
  gl_FragColor = vec4(c * clamp(0.93 - vShade * 0.42, 0.55, 1.08) * uLight, 1.0);
}
`;
