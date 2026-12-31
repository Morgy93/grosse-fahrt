import { hull, hz, INSTRUMENTE, osc, pass, rauschen } from './instrumente.ts';

/** Einzelne Geräusche. Jedes setzt sich ab `t` selbst in Gang und räumt sich danach weg. */
export type Geraeusch = (c: BaseAudioContext, out: AudioNode, t: number, o: { tiefe: number }) => void;

export function burst(c: BaseAudioContext, out: AudioNode, t: number, type: BiquadFilterType, f: number, q: number, peak: number, attack: number, decay: number, rate = 1): BiquadFilterNode {
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.setTargetAtTime(0, t + attack, decay);
  g.connect(out);
  const b = pass(c, type, f, q, g);
  rauschen(c, t, t + attack + decay * 7, b, rate);
  return b;
}
export function ping(c: BaseAudioContext, out: AudioNode, t: number, f: number, peak: number, decay: number): void {
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + 0.0015);
  g.gain.setTargetAtTime(0, t + 0.002, decay);
  g.connect(out);
  osc(c, 'sine', f, 0, t, t + decay * 8 + 0.02, g);
}

/** Schiffsglocke: Unterton, Prime, Mollterz und was sonst noch in Bronze steckt. */
const BRONZE = [[0.5, 0.3, 1.5], [1, 0.5, 1.05], [1.19, 0.36, 0.72], [1.51, 0.16, 0.5], [2, 0.34, 0.42], [2.51, 0.12, 0.25], [2.66, 0.1, 0.22], [3.01, 0.12, 0.17], [4.17, 0.08, 0.1], [5.43, 0.05, 0.06]] as const;
export function bronze(c: BaseAudioContext, out: AudioNode, t: number, f: number, v: number): void {
  for (const [k, a, d] of BRONZE) ping(c, out, t, f * k * (1 + (Math.random() - 0.5) * 0.002), a * v, d);
  burst(c, out, t, 'bandpass', 3400, 0.8, v * 0.16, 0.001, 0.007);
}

/** Typhon. Große Schiffe tuten tiefer. */
const horn: Geraeusch = (c, out, t, { tiefe }) => {
  const f0 = 196 * 2 ** (-1.35 * tiefe);
  const end = t + 1 + tiefe * 0.7;
  const stop = end + 0.7;
  const g = hull(c, t, end, 0.16, 0.07, 0.9, 0.4, 0.09);
  g.connect(out);
  const f = pass(c, 'lowpass', 420 + f0 * 3, 0.7, g);
  const growl = c.createGain();
  growl.gain.value = 0.14;
  growl.connect(g.gain);
  // Das Schnarren der Membran
  osc(c, 'sine', 27, 0, t + 0.1, end, growl).frequency.setTargetAtTime(24, t, 0.5);
  for (const [k, a] of [[1, 0.6], [1.5, 0.34], [2.01, 0.16]] as const) {
    const h = c.createGain();
    h.gain.value = a;
    h.connect(f);
    for (const d of [-5, 6]) {
      const o = osc(c, 'sawtooth', f0 * k, d, t, stop, h);
      o.detune.setValueAtTime(d - 90, t);
      o.detune.setTargetAtTime(d, t, 0.06);
      o.detune.setTargetAtTime(d - 70, end, 0.12);
    }
  }
  burst(c, g, t, 'bandpass', 900, 0.6, 0.05, 0.05, 0.3);
};

const glocke: Geraeusch = (c, out, t) => {
  bronze(c, out, t, 830, 0.17);
  bronze(c, out, t + 0.3, 830, 0.12);
};

const kasse: Geraeusch = (c, out, t) => {
  burst(c, out, t, 'bandpass', 1500, 1.4, 0.16, 0.002, 0.012);
  burst(c, out, t + 0.055, 'bandpass', 2300, 1.6, 0.13, 0.002, 0.014);
  for (const [d, f, v] of [[0.1, 2093, 0.07], [0.165, 2637, 0.075]] as const) {
    ping(c, out, t + d, f, v, 0.17);
    ping(c, out, t + d, f * 2.76, v * 0.3, 0.05);
    ping(c, out, t + d, f * 1.003, v * 0.6, 0.24);
  }
  burst(c, out, t + 0.2, 'lowpass', 700, 0.5, 0.08, 0.01, 0.03);
};

const papier: Geraeusch = (c, out, t) => {
  for (let i = 0, x = 0; i < 13; i++, x += 0.012 + Math.random() * 0.034) burst(c, out, t + x, 'bandpass', 2200 + Math.random() * 3600, 0.9, (0.035 + Math.random() * 0.055) * (1 - i / 20), 0.004, 0.008 + Math.random() * 0.018);
};
const blatt: Geraeusch = (c, out, t) => {
  const f = burst(c, out, t, 'bandpass', 1300, 0.7, 0.1, 0.09, 0.05);
  f.frequency.setValueAtTime(1100, t);
  f.frequency.exponentialRampToValueAtTime(4200, t + 0.2);
  burst(c, out, t + 0.17, 'bandpass', 2600, 0.9, 0.035, 0.003, 0.016);
};

const stempel: Geraeusch = (c, out, t) => {
  const g = c.createGain();
  g.gain.setValueAtTime(0.34, t);
  g.gain.setTargetAtTime(0, t + 0.008, 0.045);
  g.connect(out);
  const o = osc(c, 'sine', 150, 0, t, t + 0.45, g);
  o.frequency.setValueAtTime(170, t);
  o.frequency.setTargetAtTime(62, t, 0.018);
  burst(c, out, t, 'lowpass', 1500, 0.5, 0.17, 0.001, 0.014);
  burst(c, out, t + 0.13, 'bandpass', 1900, 1, 0.03, 0.008, 0.014);
};
const klick: Geraeusch = (c, out, t) => {
  burst(c, out, t, 'bandpass', 2300, 1.1, 0.075, 0.001, 0.006);
  ping(c, out, t, 620, 0.045, 0.012);
};

const warnung: Geraeusch = (c, out, t) => {
  for (const [d, m] of [[0, 57], [0.19, 52]] as const) {
    const g = c.createGain();
    g.gain.setValueAtTime(0, t + d);
    g.gain.linearRampToValueAtTime(0.17, t + d + 0.004);
    g.gain.setTargetAtTime(0, t + d + 0.01, 0.1);
    g.connect(out);
    const o = osc(c, 'triangle', hz(m), 0, t + d, t + d + 1, pass(c, 'lowpass', 1100, 0.5, g));
    const mod = c.createGain();
    mod.gain.setValueAtTime(hz(m) * 1.5, t + d);
    mod.gain.setTargetAtTime(0, t + d, 0.03);
    mod.connect(o.frequency);
    osc(c, 'sine', hz(m) * 2.4, 0, t + d, t + d + 0.4, mod);
  }
};

const erfolg: Geraeusch = (c, out, t) => {
  [62, 69, 74, 78, 81].forEach((m, i) => INSTRUMENTE.vibrafon(c, out, t + i * 0.085, m, 0.5, 0.2 + i * 0.025));
  for (const m of [50, 57, 62, 66]) INSTRUMENTE.quetsche(c, out, t + 0.34, m, 0.75, 0.2);
};

/** Die Flasche zerspringt am Bug. */
const glas: Geraeusch = (c, out, t) => {
  burst(c, out, t, 'lowpass', 420, 0.6, 0.4, 0.002, 0.03);
  burst(c, out, t, 'highpass', 3200, 0.4, 0.3, 0.001, 0.045);
  for (let i = 0; i < 34; i++) {
    const d = Math.random() ** 2 * 0.65;
    ping(c, out, t + d, 2400 + Math.random() * 6600, 0.045 * (1 - d) * (0.4 + Math.random()), 0.015 + Math.random() * 0.07);
  }
  const fizz = burst(c, out, t + 0.05, 'highpass', 5200, 0.3, 0.06, 0.1, 0.5);
  fizz.frequency.setTargetAtTime(7600, t + 0.2, 0.5);
};

/** Der Rumpf rauscht ins Wasser. */
const platsch: Geraeusch = (c, out, t) => {
  const f = burst(c, out, t, 'lowpass', 2600, 0.3, 0.5, 0.07, 0.62);
  f.frequency.setValueAtTime(700, t);
  f.frequency.linearRampToValueAtTime(3400, t + 0.12);
  f.frequency.setTargetAtTime(420, t + 0.15, 0.6);
  burst(c, out, t, 'lowpass', 110, 0.8, 0.9, 0.04, 0.4);
  const back = burst(c, out, t + 0.7, 'bandpass', 900, 0.4, 0.16, 0.5, 0.8);
  back.frequency.setTargetAtTime(380, t + 1.2, 0.8);
  for (let i = 0; i < 46; i++) {
    const d = 0.18 + Math.random() * 1.7;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t + d);
    g.gain.linearRampToValueAtTime(0.03 * Math.random(), t + d + 0.004);
    g.gain.setTargetAtTime(0, t + d + 0.005, 0.014);
    g.connect(out);
    const o = osc(c, 'sine', 700 + Math.random() * 1500, 0, t + d, t + d + 0.14, g);
    o.frequency.setTargetAtTime(1900 + Math.random() * 1200, t + d, 0.03);
  }
};

/** Hurra und Beifall einer kleinen Werft. */
const jubel: Geraeusch = (c, out, t) => {
  for (let i = 0; i < 26; i++) {
    const woman = i % 3 === 0;
    const f0 = (woman ? 250 : 130) * (0.85 + Math.random() * 0.5);
    const from = t + Math.random() * 0.25;
    const end = from + 0.9 + Math.random() * 0.9;
    const g = hull(c, from, end, 0.05, 0.06, 0.85, 0.4, 0.16);
    g.connect(out);
    // Aus dem U wird ein A: zwei Formanten wandern.
    for (const [a, b, q, amp] of [[330, 760, 5, 1], [800, 1250, 7, 0.7], [2400, 2700, 8, 0.3]] as const) {
      const lvl = c.createGain();
      lvl.gain.value = amp;
      lvl.connect(g);
      const f = pass(c, 'bandpass', a, q, lvl);
      f.frequency.setValueAtTime(a, from);
      f.frequency.linearRampToValueAtTime(b * (0.92 + Math.random() * 0.16), from + 0.4);
      const o = osc(c, 'sawtooth', f0, 0, from, end + 1, f);
      o.frequency.setValueAtTime(f0, from);
      o.frequency.linearRampToValueAtTime(f0 * 1.5, from + 0.35);
      o.frequency.linearRampToValueAtTime(f0 * 1.05, end + 0.3);
    }
  }
  for (let i = 0; i < 210; i++) {
    const d = 0.35 + Math.random() ** 0.8 * 2.9;
    burst(c, out, t + d, 'bandpass', 900 + Math.random() * 1500, 1.3, 0.15 * (1 - Math.max(0, d - 1.4) / 2.4) * (0.5 + Math.random() * 0.5), 0.001, 0.008 + Math.random() * 0.007);
  }
};

export const GERAEUSCHE = { klick, kasse, horn, glocke, papier, stempel, warnung, erfolg, blatt, glas, jubel, platsch } satisfies Record<string, Geraeusch>;
export type Klang = keyof typeof GERAEUSCHE;

/** Möwe: ein heiserer Ruf, der erst steigt und dann abkippt, meist mehrmals nacheinander. */
export function moewe(c: BaseAudioContext, out: AudioNode, t: number, v: number): void {
  const high = 0.85 + Math.random() * 0.35;
  const calls = 2 + Math.floor(Math.random() * 5);
  let at = t;
  for (let i = 0; i < calls; i++) {
    const len = (i === 0 ? 0.5 : 0.26) * (0.85 + Math.random() * 0.3);
    const g = c.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(v * (1 - i * 0.08), at + len * 0.25);
    g.gain.linearRampToValueAtTime(v * 0.6, at + len * 0.7);
    g.gain.linearRampToValueAtTime(0, at + len);
    g.connect(out);
    const f = pass(c, 'bandpass', 2300 * high, 1.1, g);
    const o = osc(c, 'sawtooth', 900, 0, at, at + len + 0.05, f);
    o.frequency.setValueAtTime(820 * high, at);
    o.frequency.exponentialRampToValueAtTime(1500 * high, at + len * 0.28);
    o.frequency.exponentialRampToValueAtTime(980 * high, at + len);
    const rough = c.createGain();
    rough.gain.value = 70;
    rough.connect(o.frequency);
    osc(c, 'sine', 62 + Math.random() * 20, 0, at, at + len + 0.05, rough);
    at += len + 0.05 + Math.random() * 0.07;
  }
}
