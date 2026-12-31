import { GOODS } from './data/goods.ts';
import { storeCapacity, storeUsed } from './finance.ts';
import { reachable } from './ai.ts';
import { buyQuote, carries, expectCost, expectSale, freeSpace, IMPORTERS, officeAt, pressPrice, sellQuote, spaceFor, stockOf, today, tradesNow, yearNow } from './market.ts';
import { award } from './goals.ts';
import { emit } from './signals.ts';
import type { GameState, Lot, Ship } from './types.ts';
import { clamp, curve } from './util.ts';
import { book, estimate, handleDays, shipLog, type Estimate } from './voyage.ts';

/** Eigene Ware an Bord. */
export const ownLots = (ship: Ship): Lot[] => ship.lots.filter((l) => l.to < 0);

/** Frischegrad nach so vielen Tagen, 1 ist einwandfrei. */
export function freshAfter(good: number, days: number): number {
  const max = GOODS[good].fresh;
  return !max || days <= max ? 1 : clamp(1 - (days - max) * 0.03, 0.3, 1);
}
export const freshness = (g: GameState, good: number, since: number): number => freshAfter(good, today(g) - since);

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
  if (cost > 1000 && income > cost * 1.5) award(g, 'coup');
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

// ---------------------------------------------------------------- Planung

/** Ein mögliches Geschäft: eine Ware hier kaufen und dort verkaufen. */
export interface Deal {
  good: number;
  to: number;
  tons: number;
  cost: number;
  income: number;
  /** Was nach Einkauf und allen Kosten der Reise bleibt. */
  profit: number;
  perDay: number;
  days: number;
}

/** Reise zu einem Käufer. Kosten und Liegezeit wachsen gleichmäßig mit der Menge, also genügt je Ware eine Schätzung für die Tonne. */
interface Trip {
  /** Ergebnis der Reise ohne die Ware, meist negativ. */
  profit: number;
  days: number;
  /** Kosten und Tage je Tonne. */
  perTon: number;
  daysPerTon: number;
}
function tripFor(g: GameState, ship: Ship, good: number, to: number): Trip {
  const at = (tons: number): Estimate => estimate(g, ship, [{ good, tons, to, pay: 0, due: Infinity }], [to]);
  const none = at(0);
  const some = at(1000);
  return { profit: none.profit, days: none.days, perTon: (none.profit - some.profit) / 1000, daysPerTon: (some.days - none.days) / 1000 };
}

/** Rechnet ein Geschäft durch. Ohne Mengenangabe sucht es die Menge mit dem höchsten Gewinn je Tag. */
export function dealFor(g: GameState, ship: Ship, good: number, to: number, max: number, tons?: number, buy = expectCost(g, ship.port, good)): Deal {
  const trip = tripFor(g, ship, good, to);
  const sell = expectSale(g, to, good, trip.days);
  const at = (n: number): Deal => {
    const days = trip.days + n * trip.daysPerTon;
    const cost = buy(n);
    const income = sell(n) * freshAfter(good, days);
    const profit = income - cost + trip.profit - n * trip.perTon;
    return { good, to, tons: n, cost, income, profit, perDay: profit / days, days };
  };
  if (tons !== undefined) return at(tons);
  let lo = 0;
  let hi = max;
  while (hi - lo > Math.max(1, max * 0.002)) {
    const a = lo + (hi - lo) / 3;
    const b = hi - (hi - lo) / 3;
    if (at(a).perDay < at(b).perDay) lo = a;
    else hi = b;
  }
  return at(clamp(Math.round((lo + hi) / 2), 1, max));
}

/** Das Schiff, wie es in einem anderen Hafen mit leeren Räumen läge. */
const placed = (ship: Ship, port: number): Ship => (port === ship.port ? ship : { ...ship, port, lots: [], work: 0 });
const wants = (good: number, year: number): number[] => IMPORTERS[good].filter((x) => curve(x.weight, year) > 0.02).map((x) => x.port);

/** Alle Geschäfte ab einem Hafen, je Ware und Käufer eines, das einträglichste zuerst. */
export function dealsFrom(g: GameState, own: Ship, port = own.port, ok: readonly boolean[] = reachable(g, own)): Deal[] {
  const year = yearNow(g);
  const ship = placed(own, port);
  const out: Deal[] = [];
  for (const t of tradesNow(port, year)) {
    if (t.dir < 0 || !carries(ship.spec, t.good)) continue;
    const max = buyMax(g, ship, t.good);
    if (max < 1) continue;
    const buy = expectCost(g, port, t.good);
    for (const to of wants(t.good, year)) if (to !== port && ok[to]) out.push(dealFor(g, ship, t.good, to, max, undefined, buy));
  }
  return out.sort((a, b) => b.perDay - a.perDay);
}

/** Eine Ladung aus mehreren Waren für einen Zielhafen. */
export interface Cargo {
  to: number;
  items: { good: number; tons: number; cost: number; income: number }[];
  cost: number;
  income: number;
  profit: number;
  perDay: number;
  days: number;
}

/** In so vielen Schritten wird der Laderaum gefüllt. */
const STEPS = 30;

/**
 * Stellt die beste Mischung für einen Zielhafen zusammen. Schritt für Schritt kommt dazu, was für den
 * nächsten Teil Laderaum und Geld am meisten bringt, bis eine weitere Tonne den Gewinn je Tag nur noch drückt.
 */
export function cargoFor(g: GameState, own: Ship, to: number, port = own.port, budget = Math.max(0, g.companies[0].cash)): Cargo | null {
  const year = yearNow(g);
  const ship = placed(own, port);
  const room = freeSpace(ship);
  if (to === port || room < 1 || budget < 1) return null;
  const goods = tradesNow(port, year)
    .filter((t) => t.dir > 0 && carries(ship.spec, t.good) && wants(t.good, year).includes(to))
    .map((t) => {
      const trip = tripFor(g, ship, t.good, to);
      return { good: t.good, tons: 0, cost: 0, income: 0, unit: spaceFor(ship.spec, t.good, 1), stock: stockOf(g, port, t.good), buy: expectCost(g, port, t.good), sell: expectSale(g, to, t.good, trip.days), trip };
    });
  if (!goods.length) return null;
  const { profit: start, days: way } = goods[0].trip;
  let days = way;
  let profit = start;
  let space = room;
  let cash = budget;
  for (let n = 0; n < STEPS * 2; n++) {
    let best: { x: (typeof goods)[number]; tons: number; cost: number; income: number; gain: number; days: number } | null = null;
    let top = 0;
    for (const x of goods) {
      const step = Math.min(room / STEPS, space) / x.unit;
      let more = Math.min(step, x.stock - x.tons);
      if (more < step * 0.05) continue;
      let cost = x.buy(x.tons + more) - x.cost;
      if (cost > cash) {
        more *= (cash / cost) * 0.98;
        cost = x.buy(x.tons + more) - x.cost;
        if (more < step * 0.05 || cost > cash) continue;
      }
      const income = x.sell(x.tons + more) * freshAfter(x.good, way) - x.income;
      const gain = income - cost - more * x.trip.perTon;
      const time = more * x.trip.daysPerTon;
      // Solange die Reise noch nichts verdient, zählt jeder Gewinn. Danach muss er die zusätzlichen Tage wert sein.
      const value = gain - Math.max(0, profit / days) * time;
      const share = (more * x.unit) / room + cost / budget;
      if (value > 0 && value / share > top) {
        top = value / share;
        best = { x, tons: more, cost, income, gain, days: time };
      }
    }
    if (!best) break;
    best.x.tons += best.tons;
    best.x.cost += best.cost;
    best.x.income += best.income;
    space -= best.tons * best.x.unit;
    cash -= best.cost;
    profit += best.gain;
    days += best.days;
  }
  const items = goods.filter((x) => x.tons >= 1).map(({ good, tons, cost, income }) => ({ good, tons: Math.floor(tons), cost, income })).sort((a, b) => b.income - b.cost - (a.income - a.cost));
  if (!items.length) return null;
  return { to, items, cost: items.reduce((a, x) => a + x.cost, 0), income: items.reduce((a, x) => a + x.income, 0), profit, perDay: profit / days, days };
}

/** Die beste gemischte Ladung ab einem Hafen, zu welchem Ziel auch immer. */
export function bestCargo(g: GameState, own: Ship, port = own.port, ok: readonly boolean[] = reachable(g, own), budget?: number): Cargo | null {
  const year = yearNow(g);
  const goal = new Set(tradesNow(port, year).filter((t) => t.dir > 0 && carries(own.spec, t.good)).flatMap((t) => wants(t.good, year)));
  let best: Cargo | null = null;
  for (const to of goal) {
    const c = ok[to] ? cargoFor(g, own, to, port, budget) : null;
    if (c && (!best || c.perDay > best.perDay)) best = c;
  }
  return best;
}
