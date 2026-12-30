/**
 * Die Musik des Spiels: sechs eigene Stücke in knapper Notenschrift und der
 * Satz dazu. Großbuchstaben liegen in der eingestrichenen Oktave, kleine eine
 * darüber, Zahlen sind Längen in Achteln, Akkorde stehen in Anführungszeichen.
 */
export interface Note {
  /** Beginn in Achteln. */
  at: number;
  len: number;
  midi: number;
}
export interface Akkord {
  at: number;
  len: number;
  root: number;
  /** Töne über dem Grundton in Halbtönen. */
  tones: readonly number[];
  bass: number;
}
export interface Teil {
  notes: Note[];
  chords: Akkord[];
  /** Länge jedes Taktes in Achteln. */
  bars: number[];
  length: number;
}

const LETTER: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const KEYS: Record<string, Record<string, number>> = { C: {}, G: { F: 1 }, D: { F: 1, C: 1 }, F: { B: -1 }, Bb: { B: -1, E: -1 } };
const QUALITY: Record<string, readonly number[]> = {
  '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9],
  dim: [0, 3, 6], m7b5: [0, 3, 6, 10], sus4: [0, 5, 7], '7sus4': [0, 5, 7, 10],
};
export const TOKEN = /"([^"]+)"|(\|)|(-)|([\^_=]?)([A-Ga-gz])([,']*)(\d*)/g;

const pitch = (name: string): number => LETTER[name[0]] + (name[1] === '#' ? 1 : name[1] === 'b' ? -1 : 0);

export function readChord(name: string): Omit<Akkord, 'at' | 'len'> {
  const [head, low] = name.split('/');
  const m = /^([A-G][#b]?)(.*)$/.exec(head);
  const tones = m && QUALITY[m[2]];
  if (!m || !tones) throw new Error(`Akkord ${name} ist unbekannt`);
  const root = (pitch(m[1]) + 12) % 12;
  return { root, tones, bass: low ? (pitch(low) + 12) % 12 : root };
}

export function readPart(text: string, key: string): Teil {
  const sig = KEYS[key];
  const notes: Note[] = [];
  const chords: Akkord[] = [];
  const bars: number[] = [];
  let at = 0;
  let start = 0;
  let tie = false;
  let marks: Record<string, number> = {};
  for (const m of text.matchAll(TOKEN)) {
    if (m[1]) chords.push({ at, len: 0, ...readChord(m[1]) });
    else if (m[2]) {
      if (at > start) bars.push(at - start);
      start = at;
      marks = {};
    } else if (m[3]) tie = true;
    else {
      const len = Number(m[7] || 1);
      const name = m[5].toUpperCase();
      if (m[5] !== 'z') {
        if (m[4]) marks[name] = m[4] === '^' ? 1 : m[4] === '_' ? -1 : 0;
        let midi = 60 + LETTER[name] + (marks[name] ?? sig[name] ?? 0) + (m[5] === name ? 0 : 12);
        for (const c of m[6]) midi += c === ',' ? -12 : 12;
        const last = notes.at(-1);
        if (tie && last?.midi === midi) last.len += len;
        else notes.push({ at, len, midi });
      }
      tie = false;
      at += len;
    }
  }
  chords.forEach((c, i) => (c.len = (chords[i + 1]?.at ?? at) - c.at));
  return { notes, chords, bars, length: at };
}

export type Groove = 'walzer' | 'wiege' | 'swing' | 'jig' | 'nacht' | 'shanty';
export type Stimme = 'lead' | 'second' | 'chords' | 'arp' | 'bass' | 'pad' | 'kick' | 'snare' | 'hat';

interface Abschnitt {
  part: string;
  /** Lautstärke des Abschnitts. */
  amp: number;
  /** Eine zweite Stimme geht mit. */
  duo?: boolean;
  /** Die Melodie wandert zum zweiten Instrument. */
  swap?: boolean;
  /** Nur die Begleitung, so viele Takte lang. */
  only?: number;
}
export interface Stueck {
  id: string;
  name: string;
  key: string;
  /** Achtel je Takt und je Minute. */
  bar: number;
  tempo: number;
  groove: Groove;
  /** Verschiebung in Halbtönen, damit die Melodie angenehm liegt. */
  up: number;
  parts: Record<string, string>;
  form: Abschnitt[];
}

export const STUECKE: Stueck[] = [
  {
    id: 'fahrt', name: 'Große Fahrt', key: 'D', bar: 6, tempo: 192, groove: 'walzer', up: -5,
    parts: {
      A: `"D"A4d2|"D/F#"e4f2|"G"g3fe2|"D/F#"f4d2|"Em7"e3dB2|"G"d4B2|"A7sus4"A6|"A7"A4z2|
          "D"A4d2|"D/F#"e4f2|"G"g3fe2|"D"a4f2|"G"b3ag2|"D/A"f4d2|"A7"e4c2|"D"d6|`,
      B: `"Bm"f4d2|"F#m"c4A2|"G"B3cd2|"D"A6|"Em"G3AB2|"G"d3cB2|"A7sus4"A6|"A7"A2B2c2|
          "Bm"f4d2|"F#m"c4f2|"G"g3fd2|"D/F#"f4A2|"Em"B3cd2|"G"e3fg2|"A7sus4"a6|"A7"g4e2|`,
    },
    form: [{ part: 'A', amp: 0.6, only: 4 }, { part: 'A', amp: 0.78 }, { part: 'A', amp: 0.86, duo: true }, { part: 'B', amp: 0.8, swap: true }, { part: 'A', amp: 1, duo: true }],
  },
  {
    id: 'nebel', name: 'Nebelbank', key: 'C', bar: 6, tempo: 150, groove: 'wiege', up: 0,
    parts: {
      A: `"Am"E3A2B|"Em/G"G3E3|"F"A2cB2A|"C/E"G6|"Dm"F2Ad2c|"Am/C"B2AE3|"F"F2ED2C|"E"E6|
          "Am"E3A2B|"C/G"c3e3|"F"f2ec2A|"G"B3d3|"Am"c2BA2E|"Dm"F2Ad3|"E7"B2cB2^G|"Am"A6|`,
      B: `"C"e3g2e|"G/B"d3B3|"Am"c2de2c|"Em"B6|"F"A2cf2e|"C/E"e3c3|"Dm"d2ef2d|"E7"e6|
          "Am"a3e2c|"Em/G"g3e2B|"F"f2ec2A|"C/E"G3c3|"Dm"d2cA2F|"Am/C"E3A3|"E7"B2cd2B|"Am"A6|`,
    },
    form: [{ part: 'A', amp: 0.55, only: 4 }, { part: 'A', amp: 0.72, swap: true }, { part: 'B', amp: 0.82 }, { part: 'A', amp: 0.8, duo: true }],
  },
  {
    id: 'kontor', name: 'Kontorstunden', key: 'F', bar: 8, tempo: 232, groove: 'swing', up: -3,
    parts: {
      A: `"F6"c2A2F2A2|"Dm7"d3cA4|"Gm7"B2d2g2f2|"C7"e3dc4|"F6"a2f2c2A2|"F7"_e3dc4|"Bb"d2B2"Bdim"=B2d2|"C7"c6z2|`,
      C: `"F6"c2A2F2A2|"Dm7"d3cA4|"Gm7"B2d2g2f2|"C7"e3dc4|"F6"a2f2c2A2|"D7"^f3ed4|"Gm7"g2f2"C7"e2G2|"F6"F6z2|`,
      B: `"Bbmaj7"d4f3d|"Bbm6"_d4f3_d|"F/A"c4f3c|"D7"c3A^F4|"G7"=B2d2f2a2|"G7"g3fd4|"C7"e2f2g2b2|"C7"a2g2e2c2|`,
    },
    form: [{ part: 'A', amp: 0.6, only: 4 }, { part: 'A', amp: 0.78 }, { part: 'C', amp: 0.84, duo: true }, { part: 'B', amp: 0.8, swap: true }, { part: 'C', amp: 0.86 }, { part: 'A', amp: 0.76, swap: true }, { part: 'B', amp: 0.86 }, { part: 'C', amp: 0.96, duo: true }],
  },
  {
    id: 'leinen', name: 'Leinen los', key: 'G', bar: 6, tempo: 306, groove: 'jig', up: -2,
    parts: {
      A: `"G"G2Bd2B|"C"c2e"G"d3|"Em"g2fe2d|"Am"c2B"D7"A3|"G"G2Bd2B|"C"c2ea2g|"D7"f2dc2A|"G"G6|`,
      B: `"Em"e2fg2e|"Bm"d2ef2d|"C"e2cG2c|"D"d3A3|"Em"e2fg2e|"C"g2ab2g|"D7"a2fd2F|"G"G6|`,
    },
    form: [
      { part: 'A', amp: 0.6, only: 2 }, { part: 'A', amp: 0.76 }, { part: 'A', amp: 0.84, duo: true }, { part: 'B', amp: 0.82 }, { part: 'B', amp: 0.88, duo: true },
      { part: 'A', amp: 0.74, swap: true }, { part: 'A', amp: 0.86 }, { part: 'B', amp: 0.86, duo: true }, { part: 'B', amp: 0.96, duo: true }, { part: 'A', amp: 0.92, duo: true },
    ],
  },
  {
    id: 'nacht', name: 'Nachtwache', key: 'Bb', bar: 8, tempo: 124, groove: 'nacht', up: 0,
    parts: {
      A: `"Bbmaj7"d4f4|"F/A"c6A2|"Gm7"B4d4|"Ebmaj7"G6z2|"Cm7"c3de4|"Bb/D"d4B4|"Ebmaj7"G4B4|"F7sus4"c6z2|
          "Bbmaj7"d4f4|"F/A"a6f2|"Gm7"g4d4|"Ebmaj7"f4e4|"Cm7"e3dc4|"F7sus4"B4A4|"Bb6"B8|"Bb6"z8|`,
      B: `"Ebmaj7"g6f2|"Bb/D"f6d2|"Cm7"e6d2|"Gm7"d4B4|"Ebmaj7"G4B4|"Cm7"c4e4|"F7sus4"f8|"F7"f4c4|`,
    },
    form: [{ part: 'A', amp: 0.6, only: 2 }, { part: 'A', amp: 0.74 }, { part: 'B', amp: 0.8, swap: true }, { part: 'A', amp: 0.82, duo: true }],
  },
  {
    id: 'hoorn', name: 'Kap Hoorn', key: 'C', bar: 8, tempo: 180, groove: 'shanty', up: 0,
    parts: {
      A: `"Dm"A3AA2G2|"C"E3FG4|"Dm"F2E2D2F2|"Am"E6z2|"Dm"A3AA2c2|"G"d3cB4|"Dm"A2F2"C"G2E2|"Dm"D6z2|`,
      B: `"F"c3cc2A2|"C"G2c2e4|"Dm"d3ef2d2|"Am"c6A2|"Dm"d3cA2F2|"G"G2B2d4|"C"c2G2E2G2|"Dm"D6z2|`,
    },
    form: [{ part: 'A', amp: 0.6, only: 2 }, { part: 'A', amp: 0.76, swap: true }, { part: 'A', amp: 0.86, duo: true }, { part: 'B', amp: 0.84 }, { part: 'A', amp: 0.84, duo: true }, { part: 'B', amp: 0.94, duo: true }, { part: 'A', amp: 0.98, duo: true }],
  },
];

// ---------------------------------------------------------------- Satz

export interface Ton {
  at: number;
  len: number;
  midi: number;
  vel: number;
  voice: Stimme;
}
export interface Satz {
  tones: Ton[];
  /** Gesamtlänge in Achteln, samt Schlussakkord. */
  length: number;
}

const mean = (l: readonly number[]): number => l.reduce((a, b) => a + b, 0) / l.length;

/** Drei Töne des Akkords in enger Lage rund um `near`. Bei vier Tönen bleibt der Grundton dem Bass. */
export function voicing(c: Akkord, near: number): number[] {
  const pcs = (c.tones.length > 3 ? c.tones.slice(1) : c.tones).map((x) => (x + c.root) % 12);
  let best: number[] = [];
  let gap = Infinity;
  for (let i = 0; i < 3; i++) {
    const order = [pcs[i], pcs[(i + 1) % 3], pcs[(i + 2) % 3]];
    for (const base of [36, 48, 60, 72]) {
      const l: number[] = [];
      for (const pc of order) {
        let m = base + pc;
        while (l.length && m <= l[l.length - 1]) m += 12;
        l.push(m);
      }
      const d = Math.abs(mean(l) - near);
      if (d < gap) {
        gap = d;
        best = l;
      }
    }
  }
  return best;
}

const lowBass = (pc: number): number => (pc >= 4 ? 28 + pc - 4 : 40 + pc - 4);

/** Zweite Stimme: Akkordtöne, eine Terz bis Sexte unter der Melodie. */
export function under(notes: readonly Note[], chordAt: (at: number) => Akkord): Note[] {
  let last = 0;
  return notes.map((n) => {
    const c = chordAt(n.at);
    const pcs = c.tones.map((x) => (x + c.root) % 12);
    let best = n.midi - 12;
    let cost = Infinity;
    for (let d = 3; d <= 9; d++) {
      const m = n.midi - d;
      if (!pcs.includes(((m % 12) + 12) % 12)) continue;
      const k = Math.abs(d - 5) * 0.5 + (last ? Math.abs(m - last) * 0.6 : 0);
      if (k < cost) {
        cost = k;
        best = m;
      }
    }
    last = best;
    return { at: n.at, len: n.len, midi: best };
  });
}

const COMP = [[0, 3], [3, 6], [2, 5], [0, 3, 6]];

/** Setzt ein Stück für die ganze Kapelle aus. */
export function arrange(p: Stueck): Satz {
  const lift = (pc: number): number => (pc + p.up + 24) % 12;
  const parts = new Map(
    Object.entries(p.parts).map(([k, t]) => {
      const r = readPart(t, p.key);
      return [k, { ...r, notes: r.notes.map((n) => ({ ...n, midi: n.midi + p.up })), chords: r.chords.map((c) => ({ ...c, root: lift(c.root), bass: lift(c.bass) })) }];
    }),
  );
  const tones: Ton[] = [];
  let at = 0;
  let centre = 58;
  p.form.forEach((f, nr) => {
    const part = parts.get(f.part)!;
    const bars = f.only ?? part.bars.length;
    const chordAt = (x: number): Akkord => part.chords.findLast((c) => c.at <= x % part.length + 1e-6) ?? part.chords[0];
    const add = (voice: Stimme, x: number, len: number, midi: number, vel: number): void => void tones.push({ at: at + x, len, midi, vel: vel * f.amp, voice });
    if (!f.only) {
      const swell = (x: number): number => 0.86 + 0.14 * Math.sin(((x % (p.bar * 8)) / (p.bar * 8)) * Math.PI);
      for (const n of part.notes) add(f.swap ? 'second' : 'lead', n.at, n.len, n.midi, swell(n.at) * (n.at % p.bar === 0 ? 1 : 0.92));
      if (f.duo) for (const n of under(part.notes, chordAt)) add(f.swap ? 'lead' : 'second', n.at, n.len, n.midi, swell(n.at) * 0.5);
    }
    for (let b = 0; b < bars; b++) {
      const x = b * p.bar;
      const c = chordAt(x);
      const next = chordAt((b + 1 < bars ? x : -p.bar) + p.bar);
      const low = lowBass(c.bass);
      const root = lowBass(c.root);
      const fifth = root + 7 > 43 ? root - 5 : root + 7;
      const goal = lowBass(next.bass);
      const v = voicing(c, centre);
      centre = centre * 0.6 + (mean(v) + 58) * 0.2;
      const turn = b % 4 === 3;
      if (p.groove === 'walzer') {
        add('bass', 0 + x, turn ? 3.6 : 5, low, 0.95);
        if (turn && goal !== low) add('bass', x + 4, 1.8, Math.abs(goal - low) < 3 ? low : goal + (goal > low ? -2 : 2), 0.6);
        for (const m of v) {
          add('chords', x + 2, 1.4, m, 0.5);
          add('chords', x + 4, 1.2, m, 0.42);
        }
        if (nr === p.form.length - 1 || f.swap) add('pad', x, p.bar, v[1], 0.5);
      } else if (p.groove === 'wiege') {
        const run = [v[0], v[1], v[2], v[0] + 12, v[2], v[1]];
        add('bass', x, 5.6, low, 0.8);
        run.forEach((m, i) => add('arp', x + i, 6 - i, m, i === 0 ? 0.6 : 0.44 - (i === 5 ? 0.08 : 0)));
        for (const m of v) add('pad', x, p.bar, m, 0.34);
      } else if (p.groove === 'swing') {
        const mid = chordAt(x + 4);
        const second = mid !== c;
        const line = second ? [root, root + c.tones[1], lowBass(mid.root), goal + (goal >= lowBass(mid.root) ? -1 : 1)] : [low, low === root ? root + c.tones[1] : root, fifth, goal + (goal >= fifth ? -1 : 1)];
        line.forEach((m, i) => add('bass', x + i * 2, 1.8, m, i % 2 ? 0.8 : 0.92));
        for (const k of COMP[(b + nr) % COMP.length]) for (const m of voicing(chordAt(x + k), centre + 3)) add('chords', x + k, k % 2 ? 0.8 : 1.3, m, 0.4);
        for (const k of [0, 2, 3, 4, 6, 7]) add('hat', x + k, 0.5, 60, k % 4 === 2 ? 0.75 : k % 2 ? 0.34 : 0.45);
        add('snare', x + 2, 0.5, 60, 0.5);
        add('snare', x + 6, 0.5, 60, 0.55);
      } else if (p.groove === 'jig') {
        const mid = chordAt(x + 3);
        add('bass', x, 1.9, low, 0.95);
        add('bass', x + 3, 1.9, mid === c ? fifth : lowBass(mid.bass), 0.8);
        for (const m of v) add('chords', x + 2, 0.7, m, 0.46);
        for (const m of voicing(mid, centre)) add('chords', x + 5, 0.7, m, 0.42);
        for (const k of [0, 2, 3, 5]) add('hat', x + k, 0.4, 60, k % 3 ? 0.3 : 0.5);
        add('kick', x, 0.5, 60, 0.6);
        add('snare', x + 3, 0.5, 60, 0.4);
      } else if (p.groove === 'nacht') {
        add('bass', x, 7.6, low, 0.75);
        for (const m of v) add('pad', x, p.bar, m, 0.5);
        const wide = [v[0], v[2], v[1] + 12, v[2]];
        [0, 2, 3, 5].forEach((k, i) => add('arp', x + k, 7 - k, wide[i], 0.42 - i * 0.05));
      } else {
        const mid = chordAt(x + 4);
        add('bass', x, 3.4, low, 0.95);
        add('bass', x + 4, 3, mid === c ? fifth : lowBass(mid.bass), 0.8);
        for (const m of v) add('chords', x + 2, 1.2, m, 0.5);
        for (const m of voicing(mid, centre)) add('chords', x + 6, 1.2, m, 0.46);
        add('kick', x, 0.5, 60, 0.7);
        add('kick', x + 4, 0.5, 60, 0.5);
        add('snare', x + 2, 0.5, 60, 0.35);
        add('snare', x + 6, 0.5, 60, 0.4);
        for (let k = 0; k < 8; k += 2) add('hat', x + k + 1, 0.4, 60, 0.24);
      }
    }
    at += bars * p.bar;
  });
  // Schluss auf der Tonika, langsam aufgeblättert.
  const last = parts.get(p.form[p.form.length - 1].part)!.chords.at(-1)!;
  const v = voicing(last, 60);
  const root = lowBass(last.root);
  tones.push({ at, len: p.bar * 2, midi: root, vel: 0.7, voice: 'bass' });
  [v[0], v[1], v[2], v[0] + 12, v[1] + 12].forEach((m, i) => tones.push({ at: at + i * 0.8, len: p.bar * 2 - i * 0.8, midi: m, vel: 0.5 - i * 0.04, voice: p.groove === 'wiege' || p.groove === 'nacht' ? 'arp' : 'chords' }));
  tones.sort((a, b) => a.at - b.at);
  return { tones, length: at + p.bar * 2 };
}
