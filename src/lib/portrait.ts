/**
 * Zeichnet Köpfe im Stil eines Linolschnitts: wenige Flächen, eine
 * Schattenseite, kräftige Umrisse. Aus derselben Zahl wird immer derselbe Kopf.
 */
export interface Stroke {
  d: string;
  fill?: string;
  line?: string;
  w?: number;
}
export type Hat = '' | 'schirm' | 'elb' | 'pudel' | 'hut';
export interface Face {
  seed: number;
  female: boolean;
  age: number;
  hat?: Hat;
  hair?: number;
  beard?: number;
  glasses?: boolean;
  top?: 'uniform' | 'pulli' | 'jacke' | 'anzug';
  skin?: number;
  tone?: number;
  back?: string;
}

const SKINS: readonly [string, string][] = [['#efcfb4', '#d9ab8a'], ['#e8c09c', '#cc9771'], ['#d6a57c', '#b67f56'], ['#b98257', '#965f3a'], ['#8d5c3b', '#6b4128'], ['#6a432c', '#4b2d1d']];
const HAIRS: readonly [string, string][] = [['#2a2421', '#171311'], ['#4b3425', '#332318'], ['#7c5230', '#5b3a20'], ['#b98a4e', '#94693a'], ['#a4502b', '#7d391c'], ['#8f9698', '#6c7477'], ['#dfe0da', '#b6bbb8']];
const BACKS = ['#7fa3ab', '#c8a24a', '#b4685a', '#7c9a7d', '#8a8fb0', '#a98a6b'];

function rng(seed: number): () => number {
  let s = (seed * 2654435761) | 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const n = (v: number): string => (Math.round(v * 10) / 10).toString();

/** Fläche 100 mal 110. */
export function portrait(f: Face): Stroke[] {
  const r = rng(f.seed);
  const a = [...Array(24)].map(() => r());
  const out: Stroke[] = [];
  const add = (d: string, fill?: string, line?: string, w?: number): void => void out.push({ d, ...(fill ? { fill } : {}), ...(line ? { line, w: w ?? 1.6 } : {}) });
  const INK = '#1f2a30';
  const skin = SKINS[f.skin ?? Math.min(5, Math.floor(a[0] * a[0] * 6.4))];
  const dark = (f.skin ?? Math.floor(a[0] * a[0] * 6.4)) >= 3;
  const old = f.age > 56 ? 6 : f.age > 47 ? 5 : -1;
  const hair = HAIRS[f.tone ?? (old >= 0 && a[1] < 0.8 ? old : dark ? 0 : Math.floor(a[1] * 5))];
  const style = f.hair ?? Math.floor(a[2] * 4);
  const beard = f.female ? 0 : (f.beard ?? (a[3] < 0.42 ? 0 : 1 + Math.floor(a[4] * 4)));
  const hat = f.hat ?? (a[5] < 0.52 ? 'schirm' : a[5] < 0.72 ? 'elb' : a[5] < 0.82 ? 'pudel' : '');
  const glasses = f.glasses ?? a[6] < 0.22;
  const top = f.top ?? (a[7] < 0.6 ? 'uniform' : a[7] < 0.85 ? 'pulli' : 'jacke');

  const cx = 50;
  const w = (f.female ? 16.6 : 18) + a[8] * 3;
  const chin = 73 + a[9] * 5;
  const jaw = (f.female ? 0.46 : 0.6) + a[10] * 0.26;
  const eye = 48 + a[11] * 1.5;

  add('M0 0H100V110H0Z', f.back ?? BACKS[Math.floor(a[12] * BACKS.length)]);

  // Haar hinter dem Kopf
  if (f.female) {
    if (style === 0) add(`M${n(cx - w - 5)} 44C${n(cx - w - 9)} 20 ${n(cx + w + 9)} 20 ${n(cx + w + 5)} 44L${n(cx + w + 6)} 78C${n(cx + 10)} 84 ${n(cx - 10)} 84 ${n(cx - w - 6)} 78Z`, hair[1]);
    else if (style === 1) add(`M${n(cx - w - 4)} 44C${n(cx - w - 7)} 20 ${n(cx + w + 7)} 20 ${n(cx + w + 4)} 44L${n(cx + w + 3)} 66L${n(cx - w - 3)} 66Z`, hair[1]);
    else if (style === 2) add(`M${n(cx + w - 6)} 30C${n(cx + w + 16)} 26 ${n(cx + w + 15)} 58 ${n(cx + w + 7)} 80C${n(cx + w + 4)} 70 ${n(cx + w + 4)} 50 ${n(cx + w - 6)} 44Z`, hair[1]);
    else add(`M${cx} 12a10 10 0 1 1-.1 0ZM${n(cx - w - 3)} 46C${n(cx - w - 6)} 20 ${n(cx + w + 6)} 20 ${n(cx + w + 3)} 46Z`, hair[1]);
  }

  // Schultern
  const coat = top === 'uniform' ? '#22303f' : top === 'anzug' ? '#3c4148' : top === 'jacke' ? ['#2f5b4a', '#c08a1e', '#7c3029'][Math.floor(a[13] * 3)] : ['#e6e0cf', '#33506b', '#7b2f2c', '#3e5a4c'][Math.floor(a[13] * 4)];
  add('M4 110C6 92 24 87 38 84L62 84C76 87 94 92 96 110Z', coat);
  add('M62 84C76 87 94 92 96 110H72C74 100 70 92 60 86Z', 'rgb(10 18 26 / 0.28)');
  if (top === 'uniform' || top === 'anzug') {
    add('M39 83L50 104L61 83Z', '#f2efe6');
    add('M48 90h4l3 16-5 5-5-5z', top === 'uniform' ? '#141c24' : ['#8c2a2a', '#2f5d7c', '#8a6a1f'][Math.floor(a[14] * 3)]);
    add('M38 83.500L50 108M62 83.500L50 108', undefined, 'rgb(255 255 255 / 0.18)', 1.4);
    if (top === 'uniform') add('M20 97l12-3M80 97l-12-3M20 101l12-3M80 101l-12-3', undefined, '#d3a63c', 1.7);
  } else if (top === 'pulli') {
    add('M36 86C40 95 60 95 64 86L62 78H38Z', coat);
    add('M37 85C42 92 58 92 63 85M38 81C43 87 57 87 62 81', undefined, 'rgb(10 18 26 / 0.3)', 1.3);
  } else add('M39 83L46 100L50 92L54 100L61 83Z', '#ece7da');

  // Hals und Ohren
  add(`M42 66L41 86C45 92 55 92 59 86L58 66Z`, skin[1]);
  add(`M${n(cx - w)} ${n(eye - 1)}c-5-3-6 9 .5 10ZM${n(cx + w)} ${n(eye - 1)}c5-3 6 9-.5 10Z`, skin[1]);

  // Gesicht mit Schattenseite
  const L = `M${n(cx - w)} 43C${n(cx - w)} 21 ${n(cx + w)} 21 ${n(cx + w)} 43C${n(cx + w)} 58 ${n(cx + w * jaw)} ${n(chin - 1)} ${cx} ${n(chin)}C${n(cx - w * jaw)} ${n(chin - 1)} ${n(cx - w)} 58 ${n(cx - w)} 43Z`;
  add(L, skin[0]);
  add(`M${n(cx + w * 0.5)} 27C${n(cx + w)} 30 ${n(cx + w)} 38 ${n(cx + w)} 43C${n(cx + w)} 58 ${n(cx + w * jaw)} ${n(chin - 1)} ${cx} ${n(chin)}C${n(cx + w * 0.62)} ${n(chin - 10)} ${n(cx + w * 0.42)} 56 ${n(cx + w * 0.72)} 44Z`, skin[1]);

  // Bart
  const lip = chin - 9.5;
  if (beard === 1 || beard === 4) {
    const lo = beard === 4 ? chin + 7 : chin + 2.5;
    add(`M${n(cx - w)} 48C${n(cx - w + 2)} 58 ${n(cx - 8)} ${n(lip - 6)} ${cx} ${n(lip - 5)}C${n(cx + 8)} ${n(lip - 6)} ${n(cx + w - 2)} 58 ${n(cx + w)} 48C${n(cx + w + 1)} 64 ${n(cx + w * 0.7)} ${n(lo)} ${cx} ${n(lo + 1)}C${n(cx - w * 0.7)} ${n(lo)} ${n(cx - w - 1)} 64 ${n(cx - w)} 48Z`, hair[0]);
    add(`M${n(cx + w)} 48C${n(cx + w + 1)} 64 ${n(cx + w * 0.7)} ${n(lo)} ${cx} ${n(lo + 1)}C${n(cx + w * 0.4)} ${n(lo - 6)} ${n(cx + w * 0.7)} 60 ${n(cx + w)} 48Z`, hair[1]);
  } else if (beard === 2) add(`M${n(cx - 9)} ${n(lip - 1)}C${n(cx - 6)} ${n(lip - 7)} ${n(cx - 1)} ${n(lip - 6)} ${cx} ${n(lip - 4)}C${n(cx + 1)} ${n(lip - 6)} ${n(cx + 6)} ${n(lip - 7)} ${n(cx + 9)} ${n(lip - 1)}C${n(cx + 4)} ${n(lip - 2.5)} ${n(cx - 4)} ${n(lip - 2.5)} ${n(cx - 9)} ${n(lip - 1)}Z`, hair[0]);
  else if (beard === 3) add(`M${n(cx - w * jaw - 2)} ${n(chin - 8)}C${n(cx - 8)} ${n(chin - 3)} ${n(cx + 8)} ${n(chin - 3)} ${n(cx + w * jaw + 2)} ${n(chin - 8)}C${n(cx + w * jaw)} ${n(chin + 1)} ${n(cx + 5)} ${n(chin + 3)} ${cx} ${n(chin + 3)}C${n(cx - 5)} ${n(chin + 3)} ${n(cx - w * jaw)} ${n(chin + 1)} ${n(cx - w * jaw - 2)} ${n(chin - 8)}Z`, hair[0]);
  add(`M${n(cx - 4.5)} ${n(lip + a[15])}Q${cx} ${n(lip + 0.5 + a[16] * 3)} ${n(cx + 4.5)} ${n(lip + a[15] * 0.6)}`, undefined, f.female ? '#9c3a3f' : beard === 1 || beard === 4 ? '#e2b49a' : '#7c4636', f.female ? 2.2 : 1.7);

  // Nase, Augen, Brauen
  add(`M${n(cx + 1)} ${n(eye + 1)}C${n(cx + 3 + a[17] * 2)} ${n(eye + 8)} ${n(cx + 5)} ${n(eye + 11)} ${n(cx - 1.5)} ${n(eye + 11.5)}`, undefined, skin[1] === '#4b2d1d' ? '#2d1a10' : '#8a5a40', 1.7);
  const gap = 7.4 + a[18] * 1.3;
  for (const s of [-1, 1]) {
    add(`M${n(cx + s * gap - 1.5)} ${n(eye + 1.5)}a1.600 1.900 0 1 1 3 0a1.600 1.900 0 1 1-3 0Z`, INK);
    add(`M${n(cx + s * gap - 4)} ${n(eye - 4.5 + (s < 0 ? a[19] : 0))}Q${n(cx + s * gap)} ${n(eye - 7.5 + a[20])} ${n(cx + s * gap + 4)} ${n(eye - 4.5 + (s > 0 ? a[19] : 0))}`, undefined, old === 6 ? '#b9bcb6' : hair[1], f.female ? 1.6 : 2.4);
    if (f.age > 45) add(`M${n(cx + s * (gap + 5))} ${n(eye + 1)}l${s * 2.6} -1M${n(cx + s * (gap + 5))} ${n(eye + 3)}l${s * 2.6} 1`, undefined, '#a8755a', 0.9);
  }

  // Haar vorn
  const crown = (drop: number, part: number): string => `M${n(cx - w - 1.5)} ${n(44 + drop)}C${n(cx - w - 4)} 16 ${n(cx + w + 4)} 16 ${n(cx + w + 1.5)} ${n(44 + drop)}C${n(cx + w - 2)} 34 ${n(cx + part + 8)} 31 ${n(cx + part)} 29C${n(cx + part - 10)} 33 ${n(cx - w + 3)} 34 ${n(cx - w - 1.5)} ${n(44 + drop)}Z`;
  if (!hat) {
    if (f.female) add(crown(style === 0 || style === 1 ? 10 : 2, a[21] * 10 - 5), hair[0]);
    else if (style === 0) add(`M${n(cx - w - 1)} 46C${n(cx - w - 3)} 36 ${n(cx - w)} 30 ${n(cx - w + 3)} 30L${n(cx - w + 2)} 42ZM${n(cx + w + 1)} 46C${n(cx + w + 3)} 36 ${n(cx + w)} 30 ${n(cx + w - 3)} 30L${n(cx + w - 2)} 42Z`, hair[0]);
    else add(crown(1, style === 1 ? -7 : style === 2 ? 6 : 0), hair[0]);
  } else if (!f.female) add(`M${n(cx - w - 1)} 47L${n(cx - w)} 34L${n(cx - w + 4)} 34L${n(cx - w + 2)} 45ZM${n(cx + w + 1)} 47L${n(cx + w)} 34L${n(cx + w - 4)} 34L${n(cx + w - 2)} 45Z`, hair[0]);

  // Mütze
  const y = 36;
  if (hat === 'schirm') {
    const white = a[22] < 0.6;
    add(`M${n(cx - w - 7)} 26C${n(cx - w - 6)} 12 ${n(cx - 12)} 9 ${cx} 9C${n(cx + 12)} 9 ${n(cx + w + 6)} 12 ${n(cx + w + 7)} 26L${n(cx + w + 1)} 31H${n(cx - w - 1)}Z`, white ? '#f0ede2' : '#24313f');
    add(`M${n(cx + 8)} 9.500C${n(cx + 16)} 10 ${n(cx + w + 6)} 13 ${n(cx + w + 7)} 26L${n(cx + w + 1)} 31H${n(cx + 13)}C${n(cx + 17)} 23 ${n(cx + 14)} 15 ${n(cx + 8)} 9.500Z`, 'rgb(20 30 40 / 0.2)');
    add(`M${n(cx - w - 1.5)} 28.500H${n(cx + w + 1.500)}V${y}H${n(cx - w - 1.500)}Z`, '#141c25');
    add(`M${n(cx - w - 1.500)} ${y - 1.500}H${n(cx + w + 1.500)}C${n(cx + w + 2)} ${y + 5} ${n(cx + 10)} ${y + 5.500} ${cx} ${y + 5.500}C${n(cx - 10)} ${y + 5.500} ${n(cx - w - 2)} ${y + 5} ${n(cx - w - 1.500)} ${y - 1.500}Z`, '#0d1319');
    add(`M${cx} 21.500l1.800 4.500 4.700.300-3.600 3 1.200 4.600-4.100-2.500-4.100 2.500 1.200-4.600-3.600-3 4.700-.3Z`, '#d3a63c');
  } else if (hat === 'elb') {
    add(`M${n(cx - w - 5)} 29C${n(cx - w - 4)} 16 ${n(cx - 10)} 14 ${cx} 14C${n(cx + 12)} 14 ${n(cx + w + 5)} 17 ${n(cx + w + 5)} 29L${n(cx + w + 1)} 33H${n(cx - w - 1)}Z`, '#27394a');
    add(`M${n(cx - w - 1.500)} 30.500H${n(cx + w + 1.500)}V${y}H${n(cx - w - 1.500)}Z`, '#1a2733');
    add(`M${n(cx - w - 1)} ${y - 1}H${n(cx + w + 1)}C${n(cx + w)} ${y + 5} ${n(cx + 8)} ${y + 5.500} ${cx} ${y + 5.500}C${n(cx - 8)} ${y + 5.500} ${n(cx - w)} ${y + 5} ${n(cx - w - 1)} ${y - 1}Z`, '#101820');
  } else if (hat === 'pudel') {
    const c = ['#8c3a2b', '#2d5f56', '#3a4f70'][Math.floor(a[22] * 3)];
    add(`M${n(cx - w - 2)} 34C${n(cx - w - 3)} 12 ${n(cx + w + 3)} 12 ${n(cx + w + 2)} 34Z`, c);
    add(`M${n(cx - w - 3)} 31H${n(cx + w + 3)}V39H${n(cx - w - 3)}Z`, c);
    add(`M${n(cx - w - 3)} 31H${n(cx + w + 3)}V39H${n(cx - w - 3)}Z`, 'rgb(10 18 26 / 0.24)');
  } else if (hat === 'hut') {
    add(`M${n(cx - 15)} 30C${n(cx - 16)} 12 ${n(cx - 6)} 13 ${cx} 16C${n(cx + 6)} 13 ${n(cx + 16)} 12 ${n(cx + 15)} 30Z`, '#6b5a44');
    add(`M${n(cx - 15.500)} 26H${n(cx + 15.500)}V31H${n(cx - 15.500)}Z`, '#33291f');
    add(`M${n(cx - w - 12)} 30C${n(cx - 14)} 35 ${n(cx + 14)} 35 ${n(cx + w + 12)} 29C${n(cx + 14)} 41 ${n(cx - 14)} 41 ${n(cx - w - 12)} 30Z`, '#5a4a37');
  }
  if (glasses) add(`M${n(cx - gap - 5.500)} ${n(eye - 3)}h10.500v7.500a3 3 0 0 1-3 2h-4.500a3 3 0 0 1-3-2ZM${n(cx + gap - 5)} ${n(eye - 3)}h10.500v7.500a3 3 0 0 1-3 2h-4.500a3 3 0 0 1-3-2ZM${n(cx - gap + 5)} ${n(eye - 1)}h${n(gap * 2 - 10)}M${n(cx - w)} ${n(eye - 1)}h${n(w - gap - 5)}M${n(cx + w)} ${n(eye - 1)}h-${n(w - gap - 5)}`, undefined, INK, 1.5);
  return out;
}

/** Feste Figuren der Geschichte. */
export const PEOPLE: Record<'alma' | 'overbeck' | 'fiete' | 'onno', Face> = {
  alma: { seed: 77, female: true, age: 57, hair: 3, hat: '', tone: 5, skin: 0, glasses: true, top: 'jacke', back: '#c8a24a' },
  overbeck: { seed: 12, female: false, age: 58, hair: 0, hat: '', tone: 5, skin: 1, beard: 0, glasses: true, top: 'anzug', back: '#7f8fa3' },
  fiete: { seed: 31, female: false, age: 44, hair: 1, hat: 'hut', tone: 2, skin: 1, beard: 2, glasses: false, top: 'anzug', back: '#7c9a7d' },
  onno: { seed: 4711, female: false, age: 43, hat: 'elb', tone: 2, skin: 1, beard: 1, glasses: false, top: 'pulli', back: '#7fa3ab' },
};
