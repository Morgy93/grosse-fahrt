import { GOODS, goodName } from '../sim/data/goods.ts';
import { PORTS, portName } from '../sim/data/ports.ts';
import { SHIP_CLASS } from '../sim/data/ships.ts';
import type { ShipLook } from '../scene/ship.ts';
import { freeSpace, today, yearNow } from '../sim/market.ts';
import type { GameState, Livery, Lot, Offer, Ship } from '../sim/types.ts';
import { knotsOf } from '../sim/voyage.ts';
import { tage } from './format.ts';

/** Bezeichnungen, die vom Spieljahr abhängen. */
export const hafen = (g: GameState, port: number): string => (port < 0 ? '' : portName(PORTS[port], yearNow(g)));
export const ware = (g: GameState, l: Pick<Offer | Lot, 'good' | 'note'>): string => l.note ?? goodName(GOODS[l.good], yearNow(g));
export const typ = (s: Pick<Ship, 'spec'>): string => SHIP_CLASS[s.spec.cls].name;

/** Rest der Reise in Tagen bei gleichbleibender Fahrt. */
export const restDays = (g: GameState, s: Ship): number => Math.max(0, s.total - s.done) / (knotsOf(g, s) * 24);

export type Lage = 'warten' | 'fahrt' | 'hafen' | 'dock' | 'ruhe' | 'leer';

/** Was ein Schiff gerade tut, in einem Satz. */
export function lage(g: GameState, s: Ship): { art: Lage; text: string; part: number } {
  const at = hafen(g, s.port);
  const now = today(g);
  const cap = g.captains.find((c) => c.id === s.captain);
  if (s.state === 'sea') return { art: 'fahrt', text: `Nach ${hafen(g, s.dest)}, noch ${tage(Math.max(1, Math.round(restDays(g, s))))}`, part: s.total ? s.done / s.total : 0 };
  if (s.state === 'work') {
    const go = s.next >= 0;
    if (g.ports[s.port].shutUntil > now) return { art: 'hafen', text: `Festgelegt in ${at}: ${g.ports[s.port].shutWhy}`, part: 0 };
    return { art: 'hafen', text: go ? `Lädt in ${at} für ${hafen(g, s.next)}` : `Löscht in ${at}`, part: s.workTotal ? 1 - s.work / s.workTotal : 0 };
  }
  if (s.state === 'repair') return { art: 'dock', text: `Im Dock in ${at}, noch ${tage(Math.max(1, Math.round(s.until - now)))}`, part: 0 };
  if (s.state === 'laid') return { art: 'ruhe', text: `Aufgelegt in ${at}`, part: 0 };
  if (!cap) return { art: 'leer', text: `Ohne Kapitän in ${at}`, part: 0 };
  if (cap.exam) return { art: 'ruhe', text: `${at}: Prüfung läuft noch ${tage(Math.max(1, Math.round(cap.exam - now)))}`, part: 0 };
  if (s.state === 'wait') return { art: 'ruhe', text: `Wartet in ${at} auf Ladung`, part: 0 };
  return s.mode === 'hand' ? { art: 'warten', text: `Wartet in ${at} auf Order`, part: 0 } : { art: 'ruhe', text: `Liegt in ${at}`, part: 0 };
}

export const MODE_NAME: Record<Ship['mode'], string> = { hand: 'nach Order', tramp: 'Trampfahrt', linie: 'Linie', charter: 'verchartert' };

/** Aussehen eines Schiffes. Der Füllstand ändert sich nur in groben Stufen. */
export const aussehen = (s: Pick<Ship, 'spec' | 'built' | 'hull' | 'id'>, l: Livery, load = 1): ShipLook => ({ spec: s.spec, built: s.built, a: l.a, b: l.b, c: l.c, hull: s.hull || l.hull, load, seed: s.id });
export const fuellung = (s: Ship): number => 1 - freeSpace(s) / s.spec.tdw;
