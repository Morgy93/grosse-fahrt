import { aims } from '../../sim/data/aims.ts';
import { difficultyOf, type Level } from '../../sim/data/levels.ts';
import type { NewGame } from '../../sim/game.ts';
import type { Difficulty } from '../../sim/types.ts';
import { prefs } from '../einstellungen.svelte.ts';

/** Was man vor einer freien Partie festlegt. */
export interface Vorgaben {
  /** Kennung aus `aims`, leer ohne Ziel. */
  ziel: string;
  /** 0 ohne Ende, −1 so weit die Zeitgeschichte reicht. */
  jahre: number;
  level: Level;
  werte: Difficulty;
}

export const vorgaben = (ziel: string, jahre: number): Vorgaben => ({ ziel, jahre, level: 'normal', werte: difficultyOf('eigen', prefs.all.regeln ?? undefined) });

export const DAUER = [5, 10, 15, 20, 30, 40, 50, 80];

/** Übersetzt die Auswahl für den Spielstart. */
export function alsStart(v: Vorgaben, year: number, capital: number): Pick<NewGame, 'level' | 'difficulty' | 'goals' | 'years'> {
  const goal = aims(year, capital).flatMap((g) => g.list).find((x) => x.id === v.ziel)?.goal;
  return { level: v.level, difficulty: v.level === 'eigen' ? { ...v.werte } : undefined, goals: goal ? [goal] : [], years: v.jahre < 0 ? undefined : v.jahre };
}
