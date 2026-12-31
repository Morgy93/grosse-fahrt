import { bronze, GERAEUSCHE, moewe } from './geraeusche.ts';
import { osc, pass, raum } from './instrumente.ts';

/** Wo der Spieler gerade steht. Danach richtet sich, was im Hintergrund zu hören ist. */
export type Ort = 'still' | 'titel' | 'karte' | 'kontor' | 'bord' | 'werft';

/** Brandung, Wind, Maschine, Lebenszeichen. */
const ORTE: Record<Ort, { see: number; hell: number; wind: number; diesel: number; leben: number }> = {
  still: { see: 0, hell: 500, wind: 0, diesel: 0, leben: 0 },
  titel: { see: 0.3, hell: 1500, wind: 0.1, diesel: 0, leben: 1 },
  karte: { see: 0.2, hell: 1000, wind: 0.03, diesel: 0, leben: 0.55 },
  // Hinter dem Kontorfenster bleibt von der See nur ein Brummen.
  kontor: { see: 0.12, hell: 360, wind: 0, diesel: 0, leben: 0.12 },
  bord: { see: 0.6, hell: 1900, wind: 0.2, diesel: 1, leben: 0.12 },
  werft: { see: 0.35, hell: 1200, wind: 0.05, diesel: 0, leben: 0.9 },
};

/** Zehn Sekunden Rauschen mit weichem Übergang vom Ende zum Anfang. */
function bed(c: BaseAudioContext, dark: number): AudioBuffer {
  const n = c.sampleRate * 10;
  const lap = c.sampleRate;
  const buf = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    const raw = new Float32Array(n + lap);
    let low = 0;
    let top = 0;
    for (let i = 0; i < raw.length; i++) {
      low += (Math.random() * 2 - 1 - low) * dark;
      raw[i] = low;
    }
    for (let i = 0; i < n; i++) {
      const k = i < lap ? i / lap : 1;
      d[i] = raw[i] * Math.sqrt(k) + (i < lap ? raw[n + i] * Math.sqrt(1 - k) : 0);
      top = Math.max(top, Math.abs(d[i]));
    }
    for (let i = 0; i < n; i++) d[i] /= top;
  }
  return buf;
}

export class Meer {
  private readonly c: BaseAudioContext;
  private readonly out: GainNode;
  /** Nachhall und Rauschen, die auch der Hafen benutzt. */
  readonly hall: GainNode;
  readonly bett: AudioBuffer;
  private readonly see: GainNode;
  private readonly hell: BiquadFilterNode;
  private readonly wind: GainNode;
  private readonly pfeifen: BiquadFilterNode;
  private readonly diesel: GainNode;
  private ort: Ort = 'still';
  private sturm = 0;
  private fahrt = false;
  /** Hinter der Mole kommt von der See nur noch die Hälfte an. */
  private mole = 1;
  private next = 0;

  constructor(c: BaseAudioContext, to: AudioNode) {
    this.c = c;
    this.out = c.createGain();
    this.out.connect(to);
    const room = c.createConvolver();
    room.buffer = raum(c, 3.2);
    this.hall = c.createGain();
    this.hall.connect(room).connect(this.out);

    this.see = c.createGain();
    this.see.gain.value = 0;
    this.see.connect(this.out);
    this.hell = pass(c, 'lowpass', 900, 0.2, this.see);
    // Zwei Brandungen mit ungleichem Takt, damit sich nichts hörbar wiederholt.
    this.bett = bed(c, 0.09);
    for (const [rate, period, depth, buffer] of [[1, 9.1, 0.42, this.bett], [0.71, 14.3, 0.5, bed(c, 0.035)]] as const) {
      const g = c.createGain();
      g.gain.value = 0.5;
      g.connect(this.hell);
      const s = c.createBufferSource();
      s.buffer = buffer;
      s.loop = true;
      s.playbackRate.value = rate;
      s.connect(g);
      s.start(0, Math.random() * 9);
      const lfo = c.createGain();
      lfo.gain.value = depth * 0.5;
      lfo.connect(g.gain);
      osc(c, 'sine', 1 / period, 0, 0, 0, lfo);
      osc(c, 'sine', 1 / (period * 1.618), 0, 0, 0, lfo);
    }

    this.wind = c.createGain();
    this.wind.gain.value = 0;
    this.wind.connect(this.out);
    this.pfeifen = pass(c, 'bandpass', 520, 1.6, this.wind);
    const w = c.createBufferSource();
    w.buffer = bed(c, 0.4);
    w.loop = true;
    w.connect(this.pfeifen);
    w.start();
    const gust = c.createGain();
    gust.gain.value = 170;
    gust.connect(this.pfeifen.frequency);
    osc(c, 'sine', 0.13, 0, 0, 0, gust);
    osc(c, 'sine', 0.31, 0, 0, 0, gust);

    // Langsamläufer: ein dumpfes Klopfen, rund zwei Schläge in der Sekunde.
    this.diesel = c.createGain();
    this.diesel.gain.value = 0;
    this.diesel.connect(this.out);
    const deck = pass(c, 'lowpass', 150, 0.9, this.diesel);
    const beat = c.createGain();
    beat.gain.value = 0.55;
    beat.connect(deck);
    const thump = c.createGain();
    thump.gain.value = 0.42;
    thump.connect(beat.gain);
    osc(c, 'sine', 4.4, 0, 0, 0, thump);
    osc(c, 'sine', 2.2, 0, 0, 0, thump);
    osc(c, 'sawtooth', 44, -6, 0, 0, beat);
    osc(c, 'sawtooth', 55, 5, 0, 0, beat);
  }

  /** `sturm` von 0 (Flaute) bis 1 (Orkan), `fahrt` ob die Maschine läuft. */
  set(ort: Ort, sturm: number, fahrt: boolean): void {
    this.ort = ort;
    this.sturm = sturm;
    this.fahrt = fahrt;
    const o = ORTE[ort];
    const t = this.c.currentTime;
    const slide = (p: AudioParam, v: number, s = 0.7): void => {
      p.cancelScheduledValues(t);
      p.setTargetAtTime(v, t, s);
    };
    slide(this.see.gain, o.see * this.mole * (0.55 + sturm * 0.9));
    slide(this.hell.frequency, o.hell * (0.75 + sturm * 0.8));
    slide(this.wind.gain, (o.wind * (0.15 + sturm * 2.4)) ** 1.1);
    slide(this.pfeifen.frequency, 420 + sturm * 420, 1.6);
    slide(this.diesel.gain, fahrt ? o.diesel * 0.2 : 0, 0.9);
    this.next = Math.max(this.next, t + 2 + Math.random() * 4);
  }

  imHafen(ja: boolean): void {
    const mole = ja ? 0.5 : 1;
    if (this.mole === mole) return;
    this.mole = mole;
    this.set(this.ort, this.sturm, this.fahrt);
    // Nach dem Ablegen ist es erst einmal still.
    this.next = this.c.currentTime + 4 + Math.random() * 9;
  }

  /** Ab und zu meldet sich jemand: eine Möwe, eine Tonne, ein Schiff am Horizont. */
  tick(now: number): void {
    const o = ORTE[this.ort];
    if (!o.leben || now < this.next) return;
    this.next = now + (9 + Math.random() * 26) / Math.max(0.2, o.leben);
    const v = o.leben * (1 - this.sturm * 0.7);
    const p = this.c.createStereoPanner();
    p.pan.value = Math.random() * 1.5 - 0.75;
    const dry = this.c.createGain();
    dry.gain.value = 0.35;
    p.connect(dry).connect(this.out);
    p.connect(this.hall);
    const r = Math.random();
    if (r < 0.62) {
      const far = this.c.createGain();
      far.gain.value = 0.35 + Math.random() * 0.65;
      far.connect(p);
      moewe(this.c, far, now + 0.05, v * 0.03);
    } else if (r < 0.88) {
      const far = pass(this.c, 'lowpass', 1500, 0.3, p);
      let t = now + 0.05;
      for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++, t += 0.7 + Math.random() * 1.3) bronze(this.c, far, t, 560, v * (0.02 + Math.random() * 0.02));
    } else {
      const far = this.c.createGain();
      far.gain.value = v * 0.22;
      far.connect(pass(this.c, 'lowpass', 480, 0.3, p));
      GERAEUSCHE.horn(this.c, far, now + 0.05, { tiefe: 0.5 + Math.random() * 0.5 });
    }
    setTimeout(() => p.disconnect(), 12000);
  }
}
