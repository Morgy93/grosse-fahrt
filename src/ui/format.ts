import { dateOf } from '../sim/util.ts';

const de = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
const de1 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const de2 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const neg = (v: number, s: string): string => (v < 0 ? `−${s}` : s);

export const zahl = (v: number): string => neg(Math.round(v), de.format(Math.abs(Math.round(v))));
export const komma = (v: number, stellen: 1 | 2 = 1): string => neg(v, (stellen === 1 ? de1 : de2).format(Math.abs(v)));

/** Betrag in Dollar. Ab zehn Millionen gekürzt, vorher auf den Dollar genau. */
export function geld(v: number): string {
  const a = Math.abs(v);
  if (a >= 9.9995e8) return `${neg(v, de2.format(a / 1e9))}\u00a0Mrd.\u00a0$`;
  if (a >= 9.9995e6) return `${neg(v, (a >= 1e8 ? de1 : de2).format(a / 1e6))}\u00a0Mio.\u00a0$`;
  return `${zahl(v)}\u00a0$`;
}
/** Preis je Tonne. Bei billiger Ware zählen auch die Cent. */
export const preis = (v: number): string => (v < 99.5 ? `${komma(v, 2)}\u00a0$` : geld(v));
/** Kurzform für enge Stellen. */
export function geldKurz(v: number): string {
  const a = Math.abs(v);
  if (a >= 9.95e8) return `${neg(v, de1.format(a / 1e9))}\u00a0Mrd.\u00a0$`;
  if (a >= 9.995e5) return `${neg(v, (a >= 1e8 ? de : de1).format(a / 1e6))}\u00a0Mio.\u00a0$`;
  return `${zahl(v)}\u00a0$`;
}
/** Mit Vorzeichen, für Gewinne und Verluste. */
export const plusminus = (v: number, kurz = false): string => (Math.round(v) > 0 ? '+' : '') + (kurz ? geldKurz(v) : geld(v));
/** Ohne Währung, für die Schilder auf der Karte. */
export function schild(v: number): string {
  const a = Math.abs(v);
  const s = a >= 1e6 ? `${de1.format(a / 1e6)} Mio.` : a >= 1e5 ? `${de.format(a / 1e3)} Tsd.` : de.format(a);
  return `${v < -0.5 ? '−' : '+'}${s}`;
}
export const farbe = (v: number): string => (v > 0.5 ? 'plus' : v < -0.5 ? 'minus' : '');

export const tonnen = (v: number): string => `${zahl(v)}\u00a0t`;
export const prozent = (v: number): string => `${zahl(v)}\u00a0%`;
export const knoten = (v: number): string => `${komma(v)}\u00a0kn`;
export const meilen = (v: number): string => `${zahl(v)}\u00a0sm`;

export function tage(n: number): string {
  const r = n < 9.5 ? Math.round(n * 2) / 2 : Math.round(n);
  if (r === 1) return '1\u00a0Tag';
  return `${Number.isInteger(r) ? r : komma(r)}\u00a0Tage`;
}
/** Nach „in“ oder „seit“: in 3 Tagen. */
export function tagen(n: number): string {
  const r = Math.max(0, Math.round(n));
  return r === 1 ? '1\u00a0Tag' : `${r}\u00a0Tagen`;
}
/** Spanne in der Einheit, in der man darüber redet. */
export function spanne(days: number): string {
  if (days < 45) return tage(Math.max(1, Math.round(days)));
  if (days < 700) return `${Math.round(days / 30.4)} Monate`;
  return `${Math.round(days / 365.25)} Jahre`;
}

export const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const KURZ = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

export function datum(day: number): string {
  const d = dateOf(Math.floor(day));
  return `${d.d}. ${MONATE[d.m]} ${d.y}`;
}
export function datumKurz(day: number): string {
  const d = dateOf(Math.floor(day));
  return `${d.d}. ${KURZ[d.m]} ${d.y}`;
}
export function tagMonat(day: number): string {
  const d = dateOf(Math.floor(day));
  return `${d.d}. ${MONATE[d.m]}`;
}
export function monatJahr(day: number): string {
  const d = dateOf(Math.floor(day));
  return `${KURZ[d.m]} ${d.y}`;
}

/** Zählt auf. „Papier und Zellstoff“ verträgt kein zweites „und“. */
export const reihe = (l: readonly string[]): string => (l.length < 2 || l.some((x) => x.includes(' und ')) ? l.join(', ') : `${l.slice(0, -1).join(', ')} und ${l[l.length - 1]}`);
export const mehr = (n: number, eins: string, viele: string): string => `${zahl(n)} ${n === 1 ? eins : viele}`;
