import { bronze, burst, GERAEUSCHE, moewe, ping } from './geraeusche.ts';
import { hull, osc, pass, rauschen } from './instrumente.ts';
import type { Klangbild } from './klangbild.ts';
import type { Meer } from './meer.ts';

/** Ein Laut am Kai. `ton` ist die Tonlage des Hafens, um 1 herum. Gibt zurück, nach wie vielen Sekunden er verklungen ist. */
type Laut = (c: BaseAudioContext, out: AudioNode, t: number, o: { ton: number; alt: boolean }) => number;

const zufall = (a: number, b: number): number => a + Math.random() * (b - a);

/** Elektrische Winde: Anlaufen, Hub, Bremse, dann schlägt der Haken an. */
const winde: Laut = (c, out, t, { ton }) => {
  const len = zufall(1.4, 3);
  const g = hull(c, t, t + len, 0.3, 0.12, 0.9, 0.5, 0.12);
  g.connect(out);
  const f = pass(c, 'bandpass', 640 * ton, 0.9, g);
  for (const [k, d] of [[1, 0], [2.02, 7], [3.98, -5]] as const) {
    const f0 = 70 * ton * k;
    const o = osc(c, 'sawtooth', f0, d, t, t + len + 1, f);
    o.frequency.setValueAtTime(f0 * 0.4, t);
    o.frequency.setTargetAtTime(f0, t, 0.28);
    o.frequency.setTargetAtTime(f0 * 0.35, t + len, 0.22);
  }
  const hit = t + len + zufall(0.35, 0.8);
  for (const [k, a, d] of [[1, 0.3, 0.16], [1.47, 0.2, 0.1], [2.09, 0.14, 0.07], [2.93, 0.08, 0.04]] as const) ping(c, out, hit, 740 * ton * k, a, d);
  burst(c, out, hit, 'lowpass', 500, 0.7, 0.5, 0.002, 0.03);
  return len + 3;
};

/** Ein Container setzt auf: erst der dumpfe Kasten, dann das Blech. */
const kiste: Laut = (c, out, t, { ton }) => {
  const n = 1 + Math.floor(Math.random() * 3);
  let at = t;
  for (let i = 0; i < n; i++, at += zufall(0.16, 0.65)) {
    const v = i ? 0.42 : 1;
    const g = c.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(v * 0.9, at + 0.004);
    g.gain.setTargetAtTime(0, at + 0.01, 0.13);
    g.connect(out);
    const o = osc(c, 'sine', 80 * ton, 0, at, at + 1.2, g);
    o.frequency.setValueAtTime(96 * ton, at);
    o.frequency.setTargetAtTime(45 * ton, at, 0.06);
    for (const [f, a, d] of [[163, 0.3, 0.3], [251, 0.21, 0.24], [397, 0.16, 0.17], [583, 0.1, 0.12], [911, 0.06, 0.07]] as const) ping(c, out, at, f * ton * zufall(0.97, 1.03), v * a, d);
    burst(c, out, at, 'bandpass', 700, 0.5, v * 0.45, 0.002, 0.05);
  }
  return at - t + 3;
};

/** Ein Greifer öffnet sich über dem Haufen. */
const greifer: Laut = (c, out, t, { ton }) => {
  const f = burst(c, out, t, 'bandpass', 520 * ton, 0.45, 0.7, 0.22, 0.5);
  f.frequency.setTargetAtTime(260 * ton, t + 0.4, 0.5);
  for (let i = 0; i < 40; i++) {
    const d = 0.1 + Math.random() ** 1.6 * 2.1;
    burst(c, out, t + d, 'bandpass', zufall(500, 2000), 1.6, 0.5 * (1 - d / 2.4), 0.001, zufall(0.006, 0.018));
  }
  return 5;
};

/** Ein Ventil bläst ab, manchmal schlägt danach noch das Rohr. */
const ventil: Laut = (c, out, t, { ton }) => {
  const len = zufall(0.4, 1.6);
  const g = hull(c, t, t + len, 0.3, 0.02, 0.5, 0.3, 0.16);
  g.connect(out);
  rauschen(c, t, t + len + 1.3, pass(c, 'bandpass', 2700 * ton, 0.6, g));
  if (Math.random() < 0.5) for (let i = 0; i < 3; i++) ping(c, out, t + len + 0.3 + i * 0.24, 310 * ton, 0.22 - i * 0.05, 0.06);
  return len + 3;
};

/** Gattersäge: Sie heult auf, frisst sich fest und kommt wieder frei. */
const saege: Laut = (c, out, t, { ton }) => {
  const len = zufall(1.2, 2.4);
  const f0 = 235 * ton;
  const g = hull(c, t, t + len, 0.22, 0.09, 0.8, 0.3, 0.2);
  g.connect(out);
  const f = pass(c, 'bandpass', 1300 * ton, 1.1, pass(c, 'lowpass', 2400, 0.4, g));
  for (const [k, d] of [[1, 0], [2.01, 9]] as const) {
    const o = osc(c, 'sawtooth', f0 * k, d, t, t + len + 1.5, f);
    o.frequency.setValueAtTime(f0 * k * 1.26, t);
    o.frequency.setTargetAtTime(f0 * k, t + 0.2, 0.1);
    o.frequency.setTargetAtTime(f0 * k * 1.3, t + len, 0.12);
  }
  rauschen(c, t + 0.15, t + len + 1, f);
  return len + 3;
};

/** Hammerschläge auf Stahl. Früher wurde auch noch genietet. */
const hammer: Laut = (c, out, t, { ton, alt }) => {
  const niet = alt && Math.random() < 0.55;
  const n = Math.floor(niet ? zufall(9, 16) : zufall(3, 7));
  const gap = niet ? 0.075 : zufall(0.4, 0.56);
  for (let i = 0; i < n; i++) {
    const at = t + i * gap * zufall(0.97, 1.03);
    const v = zufall(0.7, 1) * (niet ? 0.5 : 1);
    for (const [k, a, d] of [[1, 0.24, 0.09], [1.62, 0.18, 0.07], [2.41, 0.12, 0.045], [3.9, 0.06, 0.025]] as const) ping(c, out, at, 690 * ton * k, v * a, d * (niet ? 0.5 : 1));
    burst(c, out, at, 'bandpass', 1900, 0.8, v * 0.3, 0.001, 0.008);
  }
  return n * gap + 3;
};

/** Werkspfeife oder Rangierlok: ein Akkord, der mit einem Zischen beginnt. */
const pfeife: Laut = (c, out, t, { ton }) => {
  const soft = pass(c, 'lowpass', 2300, 0.3, out);
  const calls = Math.random() < 0.5 ? [[0, zufall(0.5, 1.1)]] : [[0, 0.2], [0.5, zufall(0.4, 0.9)]];
  for (const [d, len] of calls) {
    const at = t + d;
    const g = hull(c, at, at + len, 0.2, 0.03, 0.9, 0.3, 0.07);
    g.connect(soft);
    for (const [k, a] of [[1, 0.5], [1.26, 0.4], [1.5, 0.34]] as const) {
      const h = c.createGain();
      h.gain.value = a;
      h.connect(g);
      const o = osc(c, 'triangle', 470 * ton * k, 0, at, at + len + 0.8, h);
      o.frequency.setValueAtTime(470 * ton * k * 0.93, at);
      o.frequency.setTargetAtTime(470 * ton * k, at, 0.05);
    }
    burst(c, soft, at, 'bandpass', 1700, 0.5, 0.12, 0.02, 0.12);
  }
  return 4;
};

/** Beim Rangieren schlagen die Puffer der Reihe nach aneinander. */
const waggons: Laut = (c, out, t, { ton }) => {
  const n = Math.floor(zufall(5, 11));
  const gap = zufall(0.1, 0.17);
  for (let i = 0; i < n; i++) {
    const v = 1 - i / (n + 2);
    ping(c, out, t + i * gap, 210 * ton, v * 0.36, 0.07);
    ping(c, out, t + i * gap, 343 * ton, v * 0.24, 0.05);
    burst(c, out, t + i * gap, 'lowpass', 900, 0.6, v * 0.4, 0.002, 0.02);
  }
  return n * gap + 2.5;
};

/** Stapler im Rückwärtsgang, weit weg. */
const piepen: Laut = (c, out, t, { ton }) => {
  const n = Math.floor(zufall(4, 8));
  for (let i = 0; i < n; i++) {
    const at = t + i * 0.56;
    const g = hull(c, at, at + 0.26, 0.055, 0.008, 1, 1, 0.012);
    g.connect(out);
    osc(c, 'sine', 1150 * ton, 0, at, at + 0.4, g);
  }
  return n * 0.56 + 2;
};

/** Eis arbeitet: Ein Riss läuft durch die Decke, die hohen Töne kommen zuerst an. */
const eis: Laut = (c, out, t, { ton }) => {
  for (let i = 0, at = t; i < 1 + Math.floor(Math.random() * 3); i++, at += zufall(0.12, 0.7)) {
    const g = c.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.4 - i * 0.1, at + 0.002);
    g.gain.setTargetAtTime(0, at + 0.02, 0.09);
    g.connect(out);
    const o = osc(c, 'sine', 2600 * ton, 0, at, at + 0.9, g);
    o.frequency.setValueAtTime(2600 * ton, at);
    o.frequency.exponentialRampToValueAtTime(170 * ton, at + zufall(0.16, 0.3));
  }
  const g = hull(c, t + 0.6, t + 1.9, 0.4, 0.3, 0.8, 0.4, 0.3);
  g.connect(out);
  const o = osc(c, 'sawtooth', 52 * ton, 0, t + 0.6, t + 4, pass(c, 'bandpass', 240, 2, g));
  o.frequency.setTargetAtTime(37 * ton, t + 0.8, 0.5);
  return 5;
};

/** Wasser schwappt gegen die Kaimauer und läuft wieder ab. */
const schwappen: Laut = (c, out, t, { ton }) => {
  const n = 3 + Math.floor(Math.random() * 4);
  let at = t;
  for (let i = 0; i < n; i++, at += zufall(0.35, 1.1)) {
    const v = zufall(0.4, 1);
    const f = burst(c, out, at, 'lowpass', 900, 0.6, v * 0.75, 0.06, 0.09);
    f.frequency.setValueAtTime(380 * ton, at);
    f.frequency.linearRampToValueAtTime(1500 * ton, at + 0.07);
    f.frequency.setTargetAtTime(420 * ton, at + 0.08, 0.09);
    for (let k = 0; k < 5; k++) {
      const d = at + zufall(0.08, 0.5);
      const g = c.createGain();
      g.gain.setValueAtTime(0, d);
      g.gain.linearRampToValueAtTime(v * zufall(0.02, 0.09), d + 0.005);
      g.gain.setTargetAtTime(0, d + 0.006, 0.02);
      g.connect(out);
      osc(c, 'sine', zufall(500, 1100), 0, d, d + 0.2, g).frequency.setTargetAtTime(zufall(1200, 2000), d, 0.03);
    }
  }
  return at - t + 2;
};

/** Der Wind schlägt ein loses Fall gegen den Mast. Zu hören, wo sonst wenig los ist. */
const takel: Laut = (c, out, t, { ton }) => {
  const n = Math.floor(zufall(8, 18));
  let at = t;
  for (let i = 0; i < n; i++, at += Math.random() < 0.2 ? zufall(0.5, 0.9) : zufall(0.17, 0.34)) {
    const v = zufall(0.35, 1);
    for (const [k, a, d] of [[1, 0.13, 0.11], [2.32, 0.09, 0.06], [4.25, 0.05, 0.03]] as const) ping(c, out, at, 1180 * ton * k, v * a, d);
  }
  return at - t + 2;
};

/** Eine Grille zirpt eine Weile und schweigt dann wieder. */
const grille: Laut = (c, out, t, { ton }) => {
  const n = Math.floor(zufall(5, 13));
  const gap = zufall(0.36, 0.5);
  const f = zufall(3300, 4100) * ton;
  for (let i = 0; i < n; i++) {
    const at = t + i * gap;
    const g = hull(c, at, at + 0.15, 0.09 * Math.min(1, 0.5 + i * 0.2), 0.012, 1, 1, 0.015);
    g.connect(out);
    const an = c.createGain();
    an.gain.value = 0.5;
    an.connect(g);
    const puls = c.createGain();
    puls.gain.value = 0.5;
    puls.connect(an.gain);
    osc(c, 'sine', 38, 0, at, at + 0.3, puls);
    osc(c, 'sine', f, 0, at, at + 0.3, an);
  }
  return n * gap + 1.5;
};

/** Schlepper melden sich kurz und hell. */
const schlepper: Laut = (c, out, t) => {
  const g = c.createGain();
  g.gain.value = 0.9;
  g.connect(pass(c, 'lowpass', 760, 0.3, out));
  GERAEUSCHE.horn(c, g, t, { tiefe: zufall(0, 0.3) });
  return 5;
};
const tonne: Laut = (c, out, t, { ton }) => {
  const g = pass(c, 'lowpass', 1500, 0.3, out);
  for (let i = 0, at = t; i < 3; i++, at += zufall(0.7, 1.9)) bronze(c, g, at, 560 * ton, zufall(0.3, 0.5));
  return 9;
};
const rufe: Laut = (c, out, t) => {
  moewe(c, out, t, zufall(0.25, 0.6));
  return 5;
};

/** Was sich wie laut und wie oft meldet. Die Pegel sind gegen das Rauschen im Hintergrund gemessen, damit nichts untergeht und nichts erschreckt. */
export const LAUTE: readonly [Laut, number, (b: Klangbild) => number][] = [
  [rufe, 0.8, (b) => b.moewen],
  [grille, 1, (b) => b.grillen * 0.7],
  [winde, 1.3, (b) => b.kran * 1.1],
  [kiste, 1.1, (b) => b.kisten * 1.5],
  [greifer, 0.6, (b) => b.schutt * 0.8],
  [ventil, 0.45, (b) => b.pumpen * 0.7 + b.dampf * 0.25],
  [saege, 0.6, (b) => (b.saege > 0.4 ? b.saege * 0.45 : 0)],
  [hammer, 1.1, (b) => b.werk * 0.8],
  [pfeife, 2.4, (b) => b.dampf * 0.5],
  [waggons, 2.2, (b) => Math.max(b.schutt, b.werk) * 0.35],
  [piepen, 1.8, (b) => b.piepen * 0.35],
  [eis, 0.7, (b) => b.eis * 1.6],
  [schwappen, 1, (b) => 0.45 - b.groesse * 0.2],
  [takel, 0.65, (b) => (1 - b.groesse) * 0.6],
  [schlepper, 2.2, (b) => 0.15 + b.groesse * 0.2],
  [tonne, 1.3, () => 0.14],
];

/** Der Hafen, in dem der Spieler gerade steht. Läuft nur, solange einer gewählt ist. */
export class Hafen {
  private readonly c: BaseAudioContext;
  private readonly meer: Meer;
  private readonly out: GainNode;
  private readonly fenster: BiquadFilterNode;
  private bild: Klangbild | null = null;
  private alt = true;
  /** Lautstärke und höchster Ton, die gerade gelten. Firefox verrät beides nicht, solange ein Regler noch wandert. */
  private laut = 0;
  private grenze = 6000;
  private szene: { g: GainNode; laufen: AudioScheduledSourceNode[] } | null = null;
  private next = 0;
  private zuletzt = -1;

  constructor(c: BaseAudioContext, to: AudioNode, meer: Meer) {
    this.c = c;
    this.meer = meer;
    this.out = c.createGain();
    this.out.connect(to);
    this.fenster = pass(c, 'lowpass', 6000, 0.2, this.out);
  }

  get da(): boolean {
    return !!this.bild;
  }

  set(b: Klangbild | null, naehe: number, jahr: number): void {
    const t = this.c.currentTime;
    this.abbauen(t);
    this.bild = b;
    if (!b) return;
    this.alt = jahr < 1975;
    this.laut = 0.1 + naehe * 0.2;
    this.grenze = naehe ? 2500 + naehe * 5000 : 420;
    this.out.gain.setTargetAtTime(this.laut, t, 0.5);
    this.fenster.frequency.setTargetAtTime(this.grenze, t, 0.4);
    this.aufbauen(b, t);
    this.next = t + zufall(0.5, 1.8);
  }

  private get ton(): number {
    return 0.84 + (this.bild?.eigen ?? 0.5) * 0.32;
  }

  /** Was ohne Pause läuft: fernes Brummen, Förderband, Pumpen. */
  private aufbauen(b: Klangbild, t: number): void {
    const { c, ton } = this;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.setTargetAtTime(1, t, 0.9);
    g.connect(this.fenster);
    const laufen: AudioScheduledSourceNode[] = [];
    const regler = (v: number): GainNode => {
      const x = c.createGain();
      x.gain.value = v;
      x.connect(g);
      return x;
    };
    /** Lässt einen Regler an- und abschwellen. */
    const wogen = (x: GainNode, hz: number, depth: number, type: OscillatorType = 'sine'): void => {
      const d = c.createGain();
      d.gain.value = x.gain.value * depth;
      d.connect(x.gain);
      laufen.push(osc(c, type, hz, 0, t, 0, d));
    };
    const bett = (to: AudioNode, rate: number): void => {
      const s = c.createBufferSource();
      s.buffer = this.meer.bett;
      s.loop = true;
      s.playbackRate.value = rate;
      s.connect(to);
      s.start(t, Math.random() * 9);
      laufen.push(s);
    };
    const fern = regler(0.22 + b.groesse * (0.2 + b.werk * 0.45));
    wogen(fern, 0.07, 0.3);
    bett(pass(c, 'lowpass', 190 * ton, 0.5, fern), 0.8);
    if (b.schutt > 0.2) {
      const band = regler(b.schutt * 0.3);
      wogen(band, 7.7 * ton, 0.4);
      wogen(band, 0.11, 0.35);
      bett(pass(c, 'bandpass', 430 * ton, 0.8, band), 1.3);
    }
    if (b.pumpen > 0.2) {
      const pumpe = regler(b.pumpen * 0.13);
      wogen(pumpe, 1.7 * ton, 0.45);
      const tief = pass(c, 'lowpass', 210, 0.6, pumpe);
      laufen.push(osc(c, 'triangle', 47 * ton, 0, t, 0, tief), osc(c, 'triangle', 94.7 * ton, 0, t, 0, tief), osc(c, 'sawtooth', 141 * ton, 0, t, 0, tief));
    }
    this.szene = { g, laufen };
  }

  private abbauen(t: number): void {
    const s = this.szene;
    this.szene = null;
    if (!s) return;
    s.g.gain.cancelScheduledValues(t);
    s.g.gain.setTargetAtTime(0, t, 0.35);
    for (const x of s.laufen) x.stop(t + 3);
    s.laufen[0].onended = () => s.g.disconnect();
  }

  tick(now: number): void {
    const b = this.bild;
    if (!b || now < this.next) return;
    this.next = now + zufall(2.2, 7.7) / (0.45 + b.groesse * 0.9);
    // Zweimal hintereinander derselbe Laut klingt nach Schleife.
    const lose = LAUTE.map(([, , w], i) => w(b) * (i === this.zuletzt ? 0.2 : 1));
    let r = Math.random() * lose.reduce((a, x) => a + x, 0);
    const i = Math.max(0, lose.findIndex((x) => (r -= x) <= 0));
    this.zuletzt = i;
    const { c } = this;
    const [laut, pegel] = LAUTE[i];
    const p = c.createStereoPanner();
    p.pan.value = zufall(-0.8, 0.8);
    const weit = Math.random();
    // Der Nachhall geht nicht durchs Fenster, deshalb wird schon hier gedämpft.
    const luft = pass(c, 'lowpass', Math.min(this.grenze, 5200 - weit * 3400), 0.2, p);
    const trocken = c.createGain();
    trocken.gain.value = pegel * (0.75 - weit * 0.4);
    p.connect(trocken).connect(this.fenster);
    const nass = c.createGain();
    nass.gain.value = pegel * this.laut * (0.5 + weit * 0.5);
    p.connect(nass).connect(this.meer.hall);
    const dauer = laut(c, luft, now + 0.05, { ton: this.ton * zufall(0.97, 1.03), alt: this.alt });
    setTimeout(() => p.disconnect(), (dauer + 4) * 1000);
  }
}
