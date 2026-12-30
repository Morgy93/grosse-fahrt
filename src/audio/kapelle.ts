import { INSTRUMENTE, pending, raum, type Instrument } from './instrumente.ts';
import { arrange, STUECKE, type Satz, type Stimme, type Stueck } from './noten.ts';

/** Besetzung der Kapelle. Sie geht mit der Zeit. */
export interface Besetzung {
  /** Ab diesem Jahr. */
  from: number;
  name: string;
  voices: Partial<Record<Stimme, Instrument>>;
  /** Feinabgleich der Gesamtlautstärke. */
  gain: number;
}

export const BESETZUNGEN: Besetzung[] = [
  { from: 0, name: 'Akkordeon und Kontrabass', gain: 1, voices: { lead: 'quetsche', second: 'klarinette', chords: 'gitarre', arp: 'gitarre', bass: 'kontrabass', pad: 'quetsche', snare: 'besen', hat: 'becken' } },
  { from: 1970, name: 'Querflöte und E-Piano', gain: 1, voices: { lead: 'floete', second: 'vibrafon', chords: 'epiano', arp: 'epiano', bass: 'ebass', pad: 'streicher', kick: 'kick', snare: 'schnapp', hat: 'rassel' } },
  { from: 1984, name: 'Synthesizer', gain: 1.4, voices: { lead: 'glocke', second: 'solo', chords: 'zupf', arp: 'zupf', bass: 'synthbass', pad: 'flaeche', kick: 'kick', snare: 'schnapp', hat: 'rassel' } },
  { from: 2002, name: 'Klavier und Streicher', gain: 1.2, voices: { lead: 'klavier', second: 'streicher', chords: 'klavier', arp: 'klavier', bass: 'tief', pad: 'streicher' } },
];
export const besetzung = (year: number): Besetzung => BESETZUNGEN.findLast((b) => b.from <= year) ?? BESETZUNGEN[0];

/** Mischpult: Lautstärke, Platz im Raum und Hallanteil je Stimme. */
const PULT: Record<Stimme, readonly [number, number, number]> = {
  lead: [1, -0.1, 0.26], second: [0.8, 0.28, 0.3], chords: [0.62, -0.26, 0.2], arp: [0.72, 0.18, 0.32], bass: [0.92, 0, 0.05], pad: [0.6, 0, 0.42], kick: [0.75, 0, 0.04], snare: [0.8, 0.12, 0.16], hat: [0.8, -0.2, 0.1],
};
/** Am Ende wird das Stück über so viele Achtel hinweg langsamer. */
const CALM = 16;

/** Zeitpunkt eines Achtels in Sekunden, mit Swing und dem Bremsen am Schluss. */
export function moment(p: Stueck, length: number, at: number): number {
  const e = 60 / p.tempo;
  let x = at;
  if (p.groove === 'swing') {
    const pair = Math.floor(x / 2) * 2;
    const r = x - pair;
    x = pair + (r < 1 ? r * 1.24 : 1.24 + (r - 1) * 0.76);
  }
  const late = Math.max(0, x - (length - CALM));
  return e * (x + (0.42 * late * late) / (2 * CALM));
}

export class Kapelle {
  private readonly c: BaseAudioContext;
  private readonly out: GainNode;
  private readonly desks = {} as Record<Stimme, GainNode>;
  private piece: Stueck | null = null;
  private band: Besetzung = BESETZUNGEN[0];
  private satz: Satz = { tones: [], length: 0 };
  private next = 0;
  private start = 0;
  /** Ende des laufenden Stücks auf der Uhr des Klangrechners. */
  end = 0;

  constructor(c: BaseAudioContext, to: AudioNode) {
    this.c = c;
    this.out = c.createGain();
    this.out.connect(to);
    const wet = c.createConvolver();
    wet.buffer = raum(c, 2.4);
    const back = c.createGain();
    back.gain.value = 0.9;
    wet.connect(back).connect(this.out);
    for (const [k, [gain, pan, send]] of Object.entries(PULT) as [Stimme, readonly [number, number, number]][]) {
      const g = c.createGain();
      g.gain.value = gain;
      const p = c.createStereoPanner();
      p.pan.value = pan;
      const s = c.createGain();
      s.gain.value = send;
      g.connect(p).connect(this.out);
      p.connect(s).connect(wet);
      this.desks[k] = g;
    }
  }

  get title(): string {
    return this.piece ? this.piece.name : '';
  }
  get cast(): string {
    return this.band.name;
  }
  get playing(): boolean {
    return !!this.piece;
  }

  /** Aufnahmen, die vor dem Stück noch fehlen. */
  prepare(b: Besetzung): (() => void)[] {
    return pending(this.c, Object.values(b.voices));
  }

  play(p: Stueck, b: Besetzung, when: number): void {
    this.piece = p;
    this.band = b;
    this.satz = arrange(p);
    this.next = 0;
    this.start = when;
    this.end = when + moment(p, this.satz.length, this.satz.length) + 2;
    this.out.gain.cancelScheduledValues(this.c.currentTime);
    this.out.gain.setValueAtTime(b.gain, this.c.currentTime);
  }

  /** Bringt alles auf den Weg, was bis `until` erklingen soll. Wahr, solange das Stück noch läuft. */
  tick(until: number): boolean {
    const p = this.piece;
    if (!p) return false;
    const { tones, length } = this.satz;
    while (this.next < tones.length) {
      const n = tones[this.next];
      const t = this.start + moment(p, length, n.at);
      if (t > until) return true;
      this.next++;
      const name = this.band.voices[n.voice];
      if (!name) continue;
      const len = moment(p, length, n.at + n.len) - moment(p, length, n.at);
      // Niemand in dieser Kapelle ist eine Maschine.
      const loose = n.voice === 'lead' || n.voice === 'second' ? 0.012 : 0.007;
      INSTRUMENTE[name](this.c, this.desks[n.voice], Math.max(this.c.currentTime + 0.002, t + Math.random() * loose), n.midi, len, Math.min(1, n.vel * (0.95 + Math.random() * 0.1)));
    }
    if (until > this.end) this.piece = null;
    return true;
  }

  /** Blendet das laufende Stück aus. */
  stop(seconds: number): void {
    const t = this.c.currentTime;
    this.piece = null;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setValueAtTime(this.out.gain.value, t);
    this.out.gain.linearRampToValueAtTime(0, t + seconds);
  }
}

export const stueck = (id: string): Stueck => STUECKE.find((s) => s.id === id) ?? STUECKE[0];
