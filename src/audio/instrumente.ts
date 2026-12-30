/**
 * Alle Instrumente der Bordkapelle, aus Schwingungen und Rauschen gebaut.
 * Gezupfte Saiten und das Klavier entstehen einmal als kurze Aufnahme im
 * Speicher, alles andere klingt direkt aus dem Rechner.
 */
export type Klanggeber = (c: BaseAudioContext, out: AudioNode, t: number, midi: number, len: number, vel: number) => void;

export const hz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

// ---------------------------------------------------------------- Werkzeug

interface Vorrat {
  waves: Map<string, PeriodicWave>;
  notes: Map<string, AudioBuffer>;
  noise: AudioBuffer;
}
const stores = new WeakMap<BaseAudioContext, Vorrat>();

function store(c: BaseAudioContext): Vorrat {
  let v = stores.get(c);
  if (!v) {
    const noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    v = { waves: new Map(), notes: new Map(), noise };
    stores.set(c, v);
  }
  return v;
}

const SPECTRA: Record<string, readonly number[]> = {
  zunge: [1, 0.82, 0.7, 0.52, 0.46, 0.33, 0.27, 0.2, 0.17, 0.12, 0.1, 0.08, 0.06, 0.05, 0.04, 0.03],
  klarinette: [1, 0.05, 0.46, 0.06, 0.24, 0.05, 0.13, 0.04, 0.07, 0.02, 0.03],
  floete: [1, 0.46, 0.2, 0.08, 0.04, 0.02],
};
function wave(c: BaseAudioContext, name: string): PeriodicWave {
  const v = store(c);
  let w = v.waves.get(name);
  if (!w) {
    const s = SPECTRA[name];
    w = c.createPeriodicWave(new Float32Array(s.length + 1), new Float32Array([0, ...s]));
    v.waves.set(name, w);
  }
  return w;
}

/** Regler mit Anschlag, Halten und Ausklang. */
export function hull(c: BaseAudioContext, t: number, end: number, peak: number, attack: number, hold: number, sink: number, release: number): GainNode {
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.setTargetAtTime(peak, t, attack);
  g.gain.setTargetAtTime(peak * hold, t + attack * 4, sink);
  g.gain.setTargetAtTime(0, Math.max(end, t + attack * 2), release);
  return g;
}
/** Schwingung von `t` bis `stop`. Ohne Ende läuft sie durch. */
export function osc(c: BaseAudioContext, type: OscillatorType | PeriodicWave, f: number, cents: number, t: number, stop: number, to: AudioNode): OscillatorNode {
  const o = c.createOscillator();
  if (typeof type === 'string') o.type = type as OscillatorType;
  else o.setPeriodicWave(type);
  o.frequency.value = f;
  o.detune.value = cents;
  o.connect(to);
  o.start(t);
  if (stop > t) o.stop(stop);
  return o;
}
export function pass(c: BaseAudioContext, type: BiquadFilterType, f: number, q: number, to: AudioNode): BiquadFilterNode {
  const b = c.createBiquadFilter();
  b.type = type;
  b.frequency.value = f;
  b.Q.value = q;
  b.connect(to);
  return b;
}
export function rauschen(c: BaseAudioContext, t: number, stop: number, to: AudioNode, rate = 1): AudioBufferSourceNode {
  const s = c.createBufferSource();
  s.buffer = store(c).noise;
  s.loop = true;
  s.playbackRate.value = rate;
  s.connect(to);
  s.start(t, Math.random() * 2.5);
  s.stop(stop);
  return s;
}
function vibrato(c: BaseAudioContext, on: OscillatorNode[], rate: number, cents: number, t: number, stop: number): void {
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.setTargetAtTime(cents, t + 0.18, 0.18);
  osc(c, 'sine', rate, 0, t, stop, g);
  for (const o of on) g.connect(o.detune);
}

// ---------------------------------------------------------------- Aufnahmen im Speicher

const RATE = 24000;

/** Gezupfte Saite nach Karplus und Strong: ein Rauschstoß läuft im Kreis und wird dabei weicher. */
function string(c: BaseAudioContext, f: number, seconds: number, ring: number, bright: number, soft: number): AudioBuffer {
  const n = Math.floor(seconds * RATE);
  const buf = c.createBuffer(1, n, RATE);
  const out = buf.getChannelData(0);
  const period = RATE / f;
  const size = Math.floor(period - bright - 0.1);
  const rest = period - size - bright;
  const all = (1 - rest) / (1 + rest);
  const line = new Float32Array(size);
  let low = 0;
  for (let i = 0; i < size; i++) {
    low += (Math.random() * 2 - 1 - low) * soft;
    line[i] = low;
  }
  // Angezupft wird auf einem Siebtel der Saite, das nimmt dem Klang die Schärfe.
  const at = Math.max(1, Math.round(size / 7));
  const raw = line.slice();
  let sum = 0;
  for (let i = 0; i < size; i++) sum += line[i] = raw[i] - raw[(i + size - at) % size] * 0.8;
  let top = 0;
  for (let i = 0; i < size; i++) top = Math.max(top, Math.abs((line[i] -= sum / size)));
  for (let i = 0; i < size; i++) line[i] /= top || 1;
  const rho = 0.001 ** (1 / (f * ring));
  let k = 0;
  let prev = 0;
  let y1 = 0;
  let z1 = 0;
  for (let i = 0; i < n; i++) {
    const x = line[k];
    const y = rho * ((1 - bright) * x + bright * prev);
    prev = x;
    const z = all * y + y1 - all * z1;
    y1 = y;
    z1 = z;
    line[k] = z;
    k = k + 1 === size ? 0 : k + 1;
    out[i] = z * Math.min(1, i / 40) * Math.min(1, (n - i) / 1200);
  }
  return buf;
}

/** Klavier mit Filz auf den Saiten: wenige, leicht gespreizte Obertöne, die verschieden schnell verklingen. */
function felt(c: BaseAudioContext, f: number, seconds: number): AudioBuffer {
  const n = Math.floor(seconds * RATE);
  const buf = c.createBuffer(1, n, RATE);
  const out = buf.getChannelData(0);
  const ring = 5.4 * (220 / f) ** 0.55;
  for (let k = 1; k <= 11; k++) {
    for (const spread of [0, 0.55]) {
      const fk = (f * k + spread * (k === 1 ? 0.6 : 1)) * Math.sqrt(1 + 0.00035 * k * k);
      if (fk > RATE * 0.45) continue;
      const amp = (0.42 / k ** 1.05) * Math.exp(-(k - 1) * 0.17 * (f / 260) ** 0.4) * (k === 7 ? 0.4 : 1);
      const fast = Math.exp(-6.9 / (RATE * Math.max(0.14, (ring * 0.32) / (1 + 0.42 * (k - 1)))));
      const slow = Math.exp(-6.9 / (RATE * Math.max(0.2, ring / (1 + 0.42 * (k - 1)))));
      const w = 2 * Math.cos((2 * Math.PI * fk) / RATE);
      let a = 0;
      let b = Math.sin((-2 * Math.PI * fk) / RATE);
      let e1 = amp * 0.72;
      let e2 = amp * 0.28;
      for (let i = 0; i < n; i++) {
        out[i] += a * (e1 + e2);
        const next = w * a - b;
        b = a;
        a = next;
        e1 *= fast;
        e2 *= slow;
      }
    }
  }
  // Der Hammer selbst, kaum zu hören, aber ohne ihn klingt es nach Orgel.
  let low = 0;
  for (let i = 0; i < 1500; i++) {
    low += (Math.random() * 2 - 1 - low) * 0.09;
    out[i] += low * 0.32 * Math.exp(-i / 260);
  }
  for (let i = 0; i < n; i++) out[i] *= Math.min(1, i / 60) * Math.min(1, (n - i) / 2400);
  return buf;
}

type Aufnahme = 'gitarre' | 'kontrabass' | 'ebass' | 'klavier';
const STEP = 3;
const MAKE: Record<Aufnahme, (c: BaseAudioContext, f: number) => AudioBuffer> = {
  gitarre: (c, f) => string(c, f, 1.7, 2.1, 0.42, 0.5),
  kontrabass: (c, f) => string(c, f, 1.9, 2.4, 0.5, 0.12),
  ebass: (c, f) => string(c, f, 2, 3.2, 0.36, 0.3),
  klavier: (c, f) => felt(c, f, Math.min(4.2, 1.4 + 520 / f)),
};
const RANGE: Record<Aufnahme, readonly [number, number]> = { gitarre: [48, 78], kontrabass: [24, 51], ebass: [24, 51], klavier: [42, 87] };

function sample(c: BaseAudioContext, name: Aufnahme, midi: number): { buffer: AudioBuffer; rate: number } {
  const [lo, hi] = RANGE[name];
  const base = lo + Math.round((Math.min(hi, Math.max(lo, midi)) - lo) / STEP) * STEP;
  const key = `${name}${base}`;
  const v = store(c);
  let buffer = v.notes.get(key);
  if (!buffer) v.notes.set(key, (buffer = MAKE[name](c, hz(base))));
  return { buffer, rate: 2 ** ((midi - base) / 12) };
}

/** Was ein Instrument vor dem ersten Einsatz noch aufnehmen muss. */
export function pending(c: BaseAudioContext, names: readonly string[]): (() => void)[] {
  const v = store(c);
  const jobs: (() => void)[] = [];
  for (const n of names) {
    if (!(n in RANGE)) continue;
    const [lo, hi] = RANGE[n as Aufnahme];
    for (let m = lo; m <= hi; m += STEP) if (!v.notes.has(`${n}${m}`)) jobs.push(() => void sample(c, n as Aufnahme, m));
  }
  return jobs;
}

function tape(c: BaseAudioContext, name: Aufnahme, t: number, midi: number, len: number, peak: number, release: number, to: AudioNode): void {
  const { buffer, rate } = sample(c, name, midi);
  const s = c.createBufferSource();
  s.buffer = buffer;
  s.playbackRate.value = rate;
  const g = c.createGain();
  g.gain.setValueAtTime(peak, t);
  g.gain.setTargetAtTime(0, t + len, release);
  s.connect(g).connect(to);
  s.start(t);
  s.stop(t + len + release * 7);
}

// ---------------------------------------------------------------- Instrumente

/** Akkordeon mit zwei leicht verstimmten Zungen und einer tiefen dazu. */
const quetsche: Klanggeber = (c, out, t, m, len, v) => {
  const end = t + Math.max(0.09, len * 0.93);
  const stop = end + 0.5;
  const g = hull(c, t, end, v * 0.12, 0.022, 0.84, 0.5, 0.05);
  g.connect(out);
  const body = pass(c, 'peaking', 950, 0.8, g);
  body.gain.value = 3;
  const f = pass(c, 'lowpass', 1500 + v * 1500, 0.3, body);
  const w = wave(c, 'zunge');
  osc(c, w, hz(m), -1, t, stop, f);
  osc(c, w, hz(m), 7, t, stop, f);
  const deep = c.createGain();
  deep.gain.value = 0.3;
  deep.connect(f);
  osc(c, w, hz(m - 12), 2, t, stop, deep);
};

const klarinette: Klanggeber = (c, out, t, m, len, v) => {
  const end = t + Math.max(0.1, len * 0.92);
  const stop = end + 0.5;
  const g = hull(c, t, end, v * 0.2, 0.03, 0.86, 0.5, 0.055);
  g.connect(out);
  const f = pass(c, 'lowpass', 1300 + v * 1500, 0.4, g);
  vibrato(c, [osc(c, wave(c, 'klarinette'), hz(m), 0, t, stop, f)], 5.1, 5, t, stop);
  const air = c.createGain();
  air.gain.value = 0.012;
  air.connect(g);
  rauschen(c, t, stop, pass(c, 'bandpass', 2200, 0.7, air));
};

const floete: Klanggeber = (c, out, t, m, len, v) => {
  const end = t + Math.max(0.1, len * 0.92);
  const stop = end + 0.6;
  const g = hull(c, t, end, v * 0.24, 0.035, 0.88, 0.5, 0.07);
  g.connect(out);
  vibrato(c, [osc(c, wave(c, 'floete'), hz(m), 0, t, stop, g)], 5.4, 9, t, stop);
  const air = hull(c, t, end, v * 0.045, 0.012, 0.35, 0.06, 0.05);
  air.connect(out);
  rauschen(c, t, stop, pass(c, 'bandpass', hz(m) * 2, 2.2, air));
};

/** Streicher: verstimmte Sägezähne hinter einem weichen Filter. */
const streicher: Klanggeber = (c, out, t, m, len, v) => {
  const end = t + len * 0.98;
  const stop = end + 1.8;
  const g = hull(c, t, end, v * 0.075, Math.min(0.24, len * 0.2), 0.9, 0.8, 0.3);
  g.connect(out);
  const f = pass(c, 'lowpass', 850 + v * 900, 0.2, g);
  vibrato(c, [osc(c, 'sawtooth', hz(m), -5, t, stop, f), osc(c, 'sawtooth', hz(m), 5, t, stop, f)], 5.2, 5, t, stop);
};

const epiano: Klanggeber = (c, out, t, m, len, v) => {
  const f0 = hz(m);
  const hold = 1.25 * (220 / f0) ** 0.35;
  const end = t + len;
  const stop = end + 0.9;
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(v * 0.26, t + 0.004);
  g.gain.setTargetAtTime(0, t + 0.01, hold);
  g.gain.setTargetAtTime(0, end, 0.09);
  g.connect(out);
  const car = osc(c, 'sine', f0, 0, t, stop, g);
  const warm = c.createGain();
  warm.gain.setValueAtTime(f0 * (0.9 + v * 1.7), t);
  warm.gain.setTargetAtTime(f0 * 0.42, t, 0.3);
  warm.connect(car.frequency);
  osc(c, 'sine', f0, 1, t, stop, warm);
  const tine = c.createGain();
  tine.gain.setValueAtTime(f0 * v * 1.6, t);
  tine.gain.setTargetAtTime(0, t, 0.035);
  tine.connect(car.frequency);
  osc(c, 'sine', Math.min(9000, f0 * 14.02), 0, t, t + 0.4, tine);
};

/** Metallplatten über Röhren, mit dem typischen Zittern. */
const vibrafon: Klanggeber = (c, out, t, m, _len, v) => {
  const f0 = hz(m);
  const wob = c.createGain();
  wob.gain.value = 1;
  wob.connect(out);
  const stop = t + 3.6;
  const lfo = c.createGain();
  lfo.gain.value = 0.16;
  lfo.connect(wob.gain);
  osc(c, 'sine', 5.2, 0, t, stop, lfo);
  for (const [k, a, d] of [[1, 0.26, 0.8], [4, 0.06, 0.22], [9.9, 0.02, 0.05]]) {
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(a * v, t + 0.003);
    g.gain.setTargetAtTime(0, t + 0.005, d);
    g.connect(wob);
    if (f0 * k < 11000) osc(c, 'sine', f0 * k, 0, t, stop, g);
  }
};

/** Glockiger Synthesizer der achtziger Jahre. */
const glocke: Klanggeber = (c, out, t, m, len, v) => {
  const f0 = hz(m);
  const end = t + Math.max(0.2, len);
  const stop = end + 1.8;
  for (const [cents, pan] of [[-5, 1], [5, 1]]) {
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v * 0.115 * pan, t + 0.006);
    g.gain.setTargetAtTime(v * 0.05, t + 0.02, 0.3);
    g.gain.setTargetAtTime(0, end, 0.32);
    g.connect(out);
    const car = osc(c, 'sine', f0, cents, t, stop, g);
    const mod = c.createGain();
    mod.gain.setValueAtTime(f0 * 2.2 * v, t);
    mod.gain.setTargetAtTime(f0 * 0.95, t, 0.2);
    mod.connect(car.frequency);
    osc(c, 'sine', f0 * 2, cents, t, stop, mod);
  }
};

/** Weicher Solo-Synthesizer. */
const solo: Klanggeber = (c, out, t, m, len, v) => {
  const end = t + Math.max(0.12, len * 0.95);
  const stop = end + 0.8;
  const g = hull(c, t, end, v * 0.085, 0.025, 0.8, 0.5, 0.11);
  g.connect(out);
  const f = pass(c, 'lowpass', 900, 1.2, g);
  f.frequency.setValueAtTime(700, t);
  f.frequency.setTargetAtTime(1500 + v * 900, t, 0.06);
  f.frequency.setTargetAtTime(1100, t + 0.25, 0.4);
  vibrato(c, [osc(c, 'sawtooth', hz(m), -6, t, stop, f), osc(c, 'square', hz(m), 6, t, stop, f)], 5.6, 8, t, stop);
};

/** Gezupfter Synthesizer. */
const zupf: Klanggeber = (c, out, t, m, len, v) => {
  const stop = t + Math.max(1.1, len);
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(v * 0.15, t + 0.003);
  g.gain.setTargetAtTime(0, t + 0.01, 0.2);
  g.connect(out);
  const f = pass(c, 'lowpass', 3000, 1.4, g);
  f.frequency.setValueAtTime(1400 + v * 2600, t);
  f.frequency.setTargetAtTime(760, t, 0.1);
  osc(c, 'sawtooth', hz(m), -4, t, stop, f);
  osc(c, 'square', hz(m), 5, t, stop, f);
};

/** Breite Synthesizerfläche, die langsam auf- und zugeht. */
const flaeche: Klanggeber = (c, out, t, m, len, v) => {
  const end = t + len;
  const stop = end + 3;
  const g = hull(c, t, end, v * 0.062, 0.4, 0.95, 1, 0.5);
  g.connect(out);
  const f = pass(c, 'lowpass', 620, 0.8, g);
  f.frequency.setValueAtTime(420, t);
  f.frequency.linearRampToValueAtTime(980, t + len * 0.6);
  f.frequency.linearRampToValueAtTime(560, stop);
  for (const d of [-9, 0, 9]) osc(c, 'sawtooth', hz(m), d, t, stop, f);
};

const kontrabass: Klanggeber = (c, out, t, m, len, v) => {
  const f = pass(c, 'lowpass', 900, 0.4, out);
  tape(c, 'kontrabass', t, m, Math.min(len, 1.5), v * 1.05, 0.07, f);
  // Tiefe Saiten brauchen auf kleinen Lautsprechern etwas Holz.
  tape(c, 'kontrabass', t, m + 12, 0.16, v * 0.16, 0.05, out);
};
const ebass: Klanggeber = (c, out, t, m, len, v) => tape(c, 'ebass', t, m, Math.min(len, 1.6), v * 0.5, 0.05, pass(c, 'lowpass', 1000, 0.5, out));
const synthbass: Klanggeber = (c, out, t, m, len, v) => {
  const end = t + len * 0.85;
  const stop = end + 0.4;
  const g = hull(c, t, end, v * 0.12, 0.004, 0.62, 0.16, 0.05);
  g.connect(out);
  const f = pass(c, 'lowpass', 700, 1.6, g);
  f.frequency.setValueAtTime(1500, t);
  f.frequency.setTargetAtTime(420, t, 0.1);
  osc(c, 'sawtooth', hz(m), 0, t, stop, f);
  osc(c, 'triangle', hz(m), 3, t, stop, g);
};
const tief: Klanggeber = (c, out, t, m, len, v) => {
  const end = t + len * 0.95;
  const stop = end + 0.9;
  const g = hull(c, t, end, v * 0.105, 0.03, 0.7, 0.8, 0.12);
  g.connect(out);
  osc(c, 'sine', hz(m), 0, t, stop, g);
  const h = c.createGain();
  h.gain.value = 0.55;
  h.connect(g);
  osc(c, 'triangle', hz(m + 12), 0, t, stop, h);
};
const gitarre: Klanggeber = (c, out, t, m, len, v) => tape(c, 'gitarre', t, m, Math.min(1.5, len * 1.4), v * 0.3, 0.08, out);
const klavier: Klanggeber = (c, out, t, m, len, v) => tape(c, 'klavier', t, m, Math.min(4, len * 1.15 + 0.1), v * 0.42, 0.16, pass(c, 'lowpass', 900 + v * 3800, 0.2, out));

// ---------------------------------------------------------------- Schlagwerk

function hit(c: BaseAudioContext, out: AudioNode, t: number, type: BiquadFilterType, f: number, q: number, peak: number, attack: number, decay: number): void {
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.setTargetAtTime(0, t + attack, decay);
  g.connect(out);
  rauschen(c, t, t + attack + decay * 7, pass(c, type, f, q, g));
}
const kick: Klanggeber = (c, out, t, _m, _l, v) => {
  const g = c.createGain();
  g.gain.setValueAtTime(v * 0.36, t);
  g.gain.setTargetAtTime(0, t + 0.01, 0.075);
  g.connect(out);
  const o = osc(c, 'sine', 100, 0, t, t + 0.6, g);
  o.frequency.setValueAtTime(105, t);
  o.frequency.setTargetAtTime(47, t, 0.03);
};
const besen: Klanggeber = (c, out, t, _m, _l, v) => hit(c, out, t, 'bandpass', 3300, 0.5, v * 0.075, 0.03, 0.07);
const becken: Klanggeber = (c, out, t, _m, _l, v) => hit(c, out, t, 'highpass', 7200, 0.4, v * 0.032, 0.002, 0.035);
const rassel: Klanggeber = (c, out, t, _m, _l, v) => hit(c, out, t, 'bandpass', 6400, 0.9, v * 0.075, 0.014, 0.026);
const schnapp: Klanggeber = (c, out, t, _m, _l, v) => hit(c, out, t, 'bandpass', 1700, 0.7, v * 0.12, 0.002, 0.055);

export const INSTRUMENTE = {
  quetsche, klarinette, floete, streicher, epiano, vibrafon, glocke, solo, zupf, flaeche,
  kontrabass, ebass, synthbass, tief, gitarre, klavier, kick, besen, becken, rassel, schnapp,
} satisfies Record<string, Klanggeber>;
export type Instrument = keyof typeof INSTRUMENTE;

// ---------------------------------------------------------------- Raum

/** Nachhall eines mittelgroßen Saals als Impulsantwort. */
export function raum(c: BaseAudioContext, seconds: number): AudioBuffer {
  const n = Math.floor(seconds * c.sampleRate);
  const buf = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let low = 0;
    for (let i = 0; i < n; i++) {
      const x = i / n;
      // Höhen verklingen zuerst, deshalb wird das Rauschen zum Ende hin dumpfer.
      low += (Math.random() * 2 - 1 - low) * (0.62 * (1 - x) ** 2 + 0.06);
      d[i] = low * Math.exp(-6.2 * x) * Math.min(1, i / (c.sampleRate * 0.012));
    }
  }
  return buf;
}
