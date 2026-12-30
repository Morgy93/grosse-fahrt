import { scoreOf } from '../sim/goals.ts';
import type { GameState, Livery } from '../sim/types.ts';

const KEY = 'grosse-fahrt:ruhm';

/** Das beste Ergebnis je Spielart, für die Auswahl auf dem Titelbild. */
export interface Fame {
  mode: string;
  won: boolean;
  total: number;
  rank: string;
  firm: string;
  livery: Livery;
}

export function fame(): Record<string, Fame> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, Fame>;
  } catch {
    return {};
  }
}
/** Merkt sich eine beendete Partie, wenn sie besser war als die bisherigen. */
export function note(g: GameState): void {
  const all = fame();
  const s = scoreOf(g);
  const old = all[g.mode];
  const won = g.over === 1;
  if (old && (old.won !== won ? old.won : old.total >= s.total)) return;
  all[g.mode] = { mode: g.mode, won, total: s.total, rank: s.rank.name, firm: g.companies[0].name, livery: g.companies[0].livery };
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // Ruhm ist vergänglich.
  }
}
