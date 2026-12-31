import type { Goal } from '../types.ts';
import { curve } from '../util.ts';

/** Startgeld auf eigene Rechnung: fünf Millionen im Jahr 1995, zu anderen Zeiten so viel, wie dieselbe Ladung damals kostete. */
export const tradeCapital = (year: number): number => Math.round((5e6 * curve([1955, 0.5, 1965, 0.56, 1975, 0.9, 1995, 1, 2005, 1.35, 2015, 1.5, 2025, 1.8], year)) / 1e5) * 1e5;

/** Runde Beträge, wie man sie sich vornimmt: 1, 2, 2,5 oder 5 mit Nullen dahinter. */
function round(v: number): number {
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].reduce((a, b) => (Math.abs(b - v / p) < Math.abs(a - v / p) ? b : a)) * p;
}
const short = (v: number): string => v.toLocaleString('de-DE', { maximumFractionDigits: 1 });
/** Betrag in Worten, etwa „2,5 Millionen Dollar“. */
export const inWords = (v: number): string => (v === 1e9 ? 'einer Milliarde Dollar' : v > 1e9 ? `${short(v / 1e9)} Milliarden Dollar` : `${short(v / 1e6)} Millionen Dollar`);

export interface AimGroup {
  name: string;
  list: { id: string; goal: Goal }[];
}
/** Seit diesem Jahr gibt es genug Mitbewerber, dass ein Platz unter den ersten drei etwas wert ist. */
const CROWD = 1969;
/** Ziele, die man sich vor einer freien Partie aussucht. Geldbeträge richten sich nach dem Startgeld. */
export function aims(year: number, capital: number): AimGroup[] {
  const sums = [5, 20, 100, 400].map((x) => round(capital * x)).filter((x) => x <= 1e10);
  return [
    { name: 'Vermögen', list: sums.map((v, i) => ({ id: `worth${i}`, goal: { kind: 'worth', value: v, text: `Vermögen von ${inWords(v)}` } })) },
    { name: 'Handel', list: sums.map((v, i) => ({ id: `sold${i}`, goal: { kind: 'sold', value: v * 4, text: `Umsatz von ${inWords(v * 4)} mit eigener Ware` } })) },
    { name: 'Flotte', list: [5, 15, 40].map((n) => ({ id: `ships${n}`, goal: { kind: 'ships', value: n, text: `Flotte von ${n} Schiffen` } })) },
    { name: 'Rang', list: [{ id: 'rank3', goal: { kind: 'rank' as const, value: 3, text: 'Unter den drei größten Reedereien der Welt' } }, { id: 'rank1', goal: { kind: 'rank' as const, value: 1, text: 'Größte Reederei der Welt' } }].filter((x) => x.goal.value < 3 || year >= CROWD) },
  ];
}
