import { GOODS } from './data/goods.ts';
import { storeCapacity, storeUsed } from './finance.ts';
import { buyQuote, carries, freeSpace, officeAt, pressPrice, sellQuote, spaceFor, stockOf, today, yearNow } from './market.ts';
import { award } from './goals.ts';
import { emit } from './signals.ts';
import type { GameState, Lot, Ship } from './types.ts';
import { clamp } from './util.ts';
import { book, handleDays, shipLog } from './voyage.ts';

/** Eigene Ware an Bord. */
export const ownLots = (ship: Ship): Lot[] => ship.lots.filter((l) => l.to < 0);

/** Frischegrad verderblicher Ware, 1 ist einwandfrei. */
export function freshness(g: GameState, good: number, since: number): number {
  const max = GOODS[good].fresh;
  if (!max) return 1;
  const age = today(g) - since;
  return age <= max ? 1 : clamp(1 - (age - max) * 0.03, 0.3, 1);
}

/** So viel lässt sich hier höchstens kaufen: Laderaum, Angebot und Kasse begrenzen. */
export function buyMax(g: GameState, ship: Ship, good: number): number {
  if (!carries(ship.spec, good)) return 0;
  const byRoom = freeSpace(ship) / spaceFor(ship.spec, good, 1);
  return affordable(g, ship.port, good, Math.min(byRoom, stockOf(g, ship.port, good)));
}

function affordable(g: GameState, port: number, good: number, max: number): number {
  const cash = g.companies[0].cash;
  let lo = 0;
  let hi = Math.floor(max);
  if (hi <= 0) return 0;
  if (buyQuote(g, port, good, hi) <= cash) return hi;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (buyQuote(g, port, good, m) <= cash) lo = m;
    else hi = m;
  }
  return lo;
}

function putAboard(g: GameState, ship: Ship, good: number, tons: number, cost: number, since: number): void {
  const lot = ship.lots.find((l) => l.to < 0 && l.good === good);
  if (lot) {
    lot.day = (lot.day * lot.tons + since * tons) / (lot.tons + tons);
    lot.tons += tons;
    lot.cost += cost;
  } else ship.lots.push({ good, tons, from: ship.port, to: -1, pay: 0, due: 0, cost, tag: '', ref: 0, day: since });
  ship.work += handleDays(g, ship, good, tons, ship.port);
}

function takeAshore(g: GameState, ship: Ship, lot: Lot, tons: number): number {
  const cost = lot.cost * (tons / lot.tons);
  lot.tons -= tons;
  lot.cost -= cost;
  if (lot.tons < 0.5) ship.lots = ship.lots.filter((l) => l !== lot);
  ship.work += handleDays(g, ship, lot.good, tons, ship.port);
  return cost;
}

/** Kauft Ware auf eigene Rechnung und lädt sie. */
export function buyGoods(g: GameState, ship: Ship, good: number, tons: number): string {
  if (ship.state !== 'idle') return 'Das Schiff ist beschäftigt.';
  const t = Math.min(Math.floor(tons), buyMax(g, ship, good));
  if (t <= 0) return 'Davon passt oder reicht gerade nichts.';
  const cost = buyQuote(g, ship.port, good, t);
  book(g, 0, 'handel', -cost);
  pressPrice(g, ship.port, good, t);
  putAboard(g, ship, good, t, cost, today(g));
  return '';
}

/** Verkauft eigene Ware aus dem Laderaum. Gibt den Gewinn gegenüber dem Einkauf zurück. */
export function sellGoods(g: GameState, ship: Ship, good: number, tons: number): { error: string; gain: number } {
  if (ship.state !== 'idle') return { error: 'Das Schiff ist beschäftigt.', gain: 0 };
  const lot = ship.lots.find((l) => l.to < 0 && l.good === good);
  if (!lot) return { error: 'Davon ist nichts an Bord.', gain: 0 };
  const t = Math.min(tons, lot.tons);
  const income = sellQuote(g, ship.port, good, t) * freshness(g, good, lot.day);
  const cost = takeAshore(g, ship, lot, t);
  book(g, 0, 'handel', income);
  pressPrice(g, ship.port, good, -t);
  ship.months[ship.months.length - 1] += income - cost;
  ship.earned += income - cost;
  if (cost > 1000 && income > cost * 2) award(g, 'coup');
  shipLog(g, ship, `${GOODS[good].name} verkauft, ${income >= cost ? 'Gewinn' : 'Verlust'} ${Math.round(Math.abs(income - cost)).toLocaleString('de-DE')} $.`);
  emit({ kind: 'pay', ship: ship.id, port: ship.port, value: income });
  return { error: '', gain: income - cost };
}

// ---------------------------------------------------------------- Lager

export function storeGoods(g: GameState, ship: Ship, good: number, tons: number): string {
  const o = officeAt(g.companies[0], ship.port);
  if (!o) return 'Dafür brauchst du hier ein Kontor.';
  if (ship.state !== 'idle') return 'Das Schiff ist beschäftigt.';
  const lot = ship.lots.find((l) => l.to < 0 && l.good === good);
  if (!lot) return 'Davon ist nichts an Bord.';
  const t = Math.min(tons, lot.tons, storeCapacity(o, yearNow(g)) - storeUsed(o));
  if (t < 1) return 'Das Lager ist voll.';
  const cost = takeAshore(g, ship, lot, t);
  const s = (o.store[good] ??= { tons: 0, cost: 0 });
  s.tons += t;
  s.cost += cost;
  return '';
}

export function unstoreGoods(g: GameState, ship: Ship, good: number, tons: number): string {
  const o = officeAt(g.companies[0], ship.port);
  const s = o?.store[good];
  if (!o || !s) return 'Davon liegt hier nichts.';
  if (ship.state !== 'idle') return 'Das Schiff ist beschäftigt.';
  if (!carries(ship.spec, good)) return 'Dieses Schiff kann das nicht laden.';
  const t = Math.min(tons, s.tons, Math.floor(freeSpace(ship) / spaceFor(ship.spec, good, 1)));
  if (t < 1) return 'Der Laderaum ist voll.';
  const cost = s.cost * (t / s.tons);
  s.tons -= t;
  s.cost -= cost;
  if (s.tons < 0.5) delete o.store[good];
  putAboard(g, ship, good, t, cost, today(g));
  return '';
}

export function buyIntoStore(g: GameState, port: number, good: number, tons: number): string {
  const o = officeAt(g.companies[0], port);
  if (!o) return 'Dafür brauchst du hier ein Kontor.';
  const room = storeCapacity(o, yearNow(g)) - storeUsed(o);
  const t = affordable(g, port, good, Math.min(tons, room, stockOf(g, port, good)));
  if (t < 1) return room < 1 ? 'Das Lager ist voll.' : 'Davon ist gerade nichts zu bekommen.';
  const cost = buyQuote(g, port, good, t);
  book(g, 0, 'handel', -cost);
  pressPrice(g, port, good, t);
  const s = (o.store[good] ??= { tons: 0, cost: 0 });
  s.tons += t;
  s.cost += cost;
  return '';
}

export function sellFromStore(g: GameState, port: number, good: number, tons: number): string {
  const o = officeAt(g.companies[0], port);
  const s = o?.store[good];
  if (!o || !s) return 'Davon liegt hier nichts.';
  const t = Math.min(tons, s.tons);
  const income = sellQuote(g, port, good, t);
  book(g, 0, 'handel', income);
  pressPrice(g, port, good, -t);
  s.cost -= s.cost * (t / s.tons);
  s.tons -= t;
  if (s.tons < 0.5) delete o.store[good];
  emit({ kind: 'pay', ship: -1, port, value: income });
  return '';
}
