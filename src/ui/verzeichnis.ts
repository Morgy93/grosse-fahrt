import { GOODS, type CargoClass } from '../sim/data/goods.ts';
import { PORTS } from '../sim/data/ports.ts';
import { canCarry, SHIP_CLASSES, type ShipClass, type ShipClassId, type ShipSpec } from '../sim/data/ships.ts';
import { tradesNow, yearNow } from '../sim/market.ts';
import type { GameState } from '../sim/types.ts';
import { curve } from '../sim/util.ts';
import { hafen, ware } from './worte.ts';

/** Verzeichnis zum Nachschlagen: wer was verkauft, wer es sucht und in welches Schiff es passt. */

export interface Ort {
  port: number;
  name: string;
  zone: number;
}
export interface Sorte {
  good: number;
  name: string;
}
export interface Warenzeile extends Sorte {
  cls: CargoClass;
  /** Weltmarktpreis je Tonne in diesem Jahr. */
  price: number;
  fresh: number;
  from: Ort[];
  to: Ort[];
  ships: ShipClass[];
}
export interface Hafenzeile extends Ort {
  sells: Sorte[];
  seeks: Sorte[];
}
export interface Schiffszeile {
  cls: ShipClass;
  goods: Sorte[];
  /** Was erst mit passender Ausstattung geht. */
  extra: Sorte[];
  /** Tragfähigkeit der kleinsten und größten Neubauten. */
  size: readonly [number, number];
}

const byName = (a: { name: string }, b: { name: string }): number => a.name.localeCompare(b.name, 'de');
const carries = (cls: ShipClassId, good: number, extras: ShipSpec['extras'] = []): boolean => canCarry({ cls, extras } as ShipSpec, GOODS[good].cls, GOODS[good].alt);
/** Mit allem ausgerüstet, was die Werft für diese Ladung anbietet. */
const could = (cls: ShipClassId, good: number): boolean => carries(cls, good, ['reefer']);

export function sorten(g: GameState): Sorte[] {
  const year = yearNow(g);
  const seen = new Set(PORTS.flatMap((_, p) => tradesNow(p, year).map((t) => t.good)));
  return [...seen].map((good) => ({ good, name: ware(g, { good }) })).sort(byName);
}

export function waren(g: GameState, cls: ShipClassId | '' = ''): Warenzeile[] {
  const year = yearNow(g);
  const ports = PORTS.map((p, port) => ({ port, name: hafen(g, port), zone: p.zone, trades: tradesNow(port, year) })).sort(byName);
  const side = (good: number, dir: 1 | -1): Ort[] => ports.filter((p) => p.trades.some((t) => t.good === good && (dir > 0 ? t.dir > 0 : t.dir < 0))).map(({ port, name, zone }) => ({ port, name, zone }));
  return sorten(g)
    .filter((x) => !cls || could(cls, x.good))
    .map((x) => ({ ...x, cls: GOODS[x.good].cls, price: curve(GOODS[x.good].price, year), fresh: GOODS[x.good].fresh ?? 0, from: side(x.good, 1), to: side(x.good, -1), ships: SHIP_CLASSES.filter((c) => c.from <= year && could(c.id, x.good)) }));
}

export function haefen(g: GameState, cls: ShipClassId | '' = ''): Hafenzeile[] {
  const year = yearNow(g);
  return PORTS.map((p, port) => {
    const list = tradesNow(port, year).filter((t) => !cls || could(cls, t.good));
    const side = (sells: boolean): Sorte[] => list.filter((t) => t.dir > 0 === sells).map((t) => ({ good: t.good, name: ware(g, t) })).sort(byName);
    return { port, name: hafen(g, port), zone: p.zone, sells: side(true), seeks: side(false) };
  }).sort(byName);
}

export function schiffe(g: GameState): Schiffszeile[] {
  const year = yearNow(g);
  const all = sorten(g);
  return SHIP_CLASSES.map((cls) => {
    const y = Math.max(year, cls.from);
    return { cls, goods: all.filter((x) => carries(cls.id, x.good)), extra: all.filter((x) => !carries(cls.id, x.good) && could(cls.id, x.good)), size: [curve(cls.min, y), curve(cls.max, y)] as const };
  });
}
