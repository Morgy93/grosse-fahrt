import type { Difficulty, GameState } from '../types.ts';

export type Level = GameState['level'];
/** Fertige Stufen. Daneben gibt es `eigen` mit selbst gewählten Werten. */
export type LevelId = Exclude<Level, 'eigen'>;

const EVEN: Difficulty = { pay: 1, risk: 1, time: 1, rivals: 1, supply: 1, demand: 1, margin: 1, upkeep: 1, fees: 1 };

export const LEVELS: Record<LevelId, { name: string; text: string; difficulty: Difficulty }> = {
  leicht: { name: 'Ruhige See', text: 'Gute Raten und Preise, großzügige Fristen, zahme Konkurrenz.', difficulty: { ...EVEN, pay: 1.1, margin: 1.1, risk: 0.55, time: 1.3, rivals: 0.65 } },
  normal: { name: 'Frische Brise', text: 'So war es gedacht.', difficulty: EVEN },
  schwer: { name: 'Orkan', text: 'Knappe Raten und Preise, enge Fristen, hellwache Konkurrenz.', difficulty: { ...EVEN, pay: 0.94, margin: 0.94, risk: 1.4, time: 0.86, rivals: 1.4 } },
};
export const LEVEL_IDS = Object.keys(LEVELS) as LevelId[];
export const levelName = (level: Level): string => (level === 'eigen' ? 'Eigene Werte' : (LEVELS[level]?.name ?? ''));

/** Die einzelnen Stellschrauben mit dem Bereich, in dem das Spiel spielbar bleibt. */
export interface Rule {
  id: keyof Difficulty;
  name: string;
  text: string;
  min: number;
  max: number;
}
export const RULES: readonly Rule[] = [
  { id: 'supply', name: 'Angebot', text: 'So viel Fracht und Ware liegt in den Häfen bereit.', min: 0.5, max: 2 },
  { id: 'demand', name: 'Nachfrage', text: 'So viel nimmt ein Hafen ab, ehe der Preis fällt.', min: 0.5, max: 2 },
  { id: 'margin', name: 'Gewinnspanne', text: 'Abstand zwischen Einkauf und Verkauf bei eigener Ware.', min: 0.5, max: 2 },
  { id: 'pay', name: 'Frachtraten', text: 'Was fremde Kunden für den Transport zahlen.', min: 0.5, max: 2 },
  { id: 'upkeep', name: 'Unterhalt', text: 'Mannschaft, Vorräte und Werft.', min: 0.5, max: 2 },
  { id: 'fees', name: 'Gebühren', text: 'Hafengeld und Kanäle.', min: 0, max: 2 },
  { id: 'time', name: 'Fristen', text: 'Je mehr, desto mehr Zeit bleibt bis zum Liefertermin.', min: 0.7, max: 2 },
  { id: 'risk', name: 'Pannen', text: 'Sturmschäden, Streiks und anderer Ärger.', min: 0, max: 2 },
  { id: 'rivals', name: 'Mitbewerber', text: 'Wie schnell die anderen Reedereien wachsen.', min: 0, max: 2 },
];

/** Werte für eine neue Partie. Eigene Werte bleiben im spielbaren Bereich, was fehlt, ist normal. */
export function difficultyOf(level: Level, own?: Partial<Difficulty>): Difficulty {
  if (level !== 'eigen') return { ...LEVELS[level].difficulty };
  const out = { ...EVEN };
  for (const r of RULES) {
    const v = Number(own?.[r.id] ?? 1);
    out[r.id] = Number.isFinite(v) ? Math.min(r.max, Math.max(r.min, v)) : 1;
  }
  return out;
}
