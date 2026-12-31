import { bestPlan, reachable } from '../sim/ai.ts';
import { GOODS } from '../sim/data/goods.ts';
import { PORTS } from '../sim/data/ports.ts';
import { forecast, type LineForecast } from '../sim/lines.ts';
import { carries, expectSale, freeSpace, sellQuote, spaceFor, today, tradesNow, yearNow } from '../sim/market.ts';
import { skillOf, tidyStops } from '../sim/modes.ts';
import { cargoFor, freshAfter, freshness, ownLots, shop, wants } from '../sim/trade.ts';
import type { GameState, Offer, Ship, SpeedMode } from '../sim/types.ts';
import { dailyCost, estimate, maskOf, orderStops, shipById, whyNot, type Estimate } from '../sim/voyage.ts';

/** Angebot, wie es an Bord käme: ganz oder als Teilmenge. */
export interface Part {
  offer: Offer;
  tons: number;
  pay: number;
  /** Laderaum in Tonnen Tragfähigkeit. */
  space: number;
}

/** Posten auf dem Einkaufszettel. */
export interface Purchase {
  good: number;
  tons: number;
}
/** Eigene Ware auf der Reise, je Sorte ein Posten, ob schon an Bord oder noch zu kaufen. */
export interface Goods extends Purchase {
  cost: number;
  /** Der Halt, der am meisten dafür zahlt, sonst −1. */
  to: number;
  /** Was sie dort voraussichtlich bringt. */
  income: number;
}

/** Order auf dem Papier, noch nicht unterschrieben. */
export interface Draft {
  ship: number;
  picks: number[];
  /** Eigene Ware, die vor dem Ablegen gekauft wird. Verkauft wird sie am zusätzlichen Ziel. */
  buy: Purchase[];
  /** Zusätzliches Ziel ohne fremde Ladung, sonst −1. */
  extra: number;
  /** Zuerst anzulaufender Hafen, sonst −1. */
  first: number;
  speed: SpeedMode;
}

export interface Resolved {
  parts: Part[];
  /** Was vom Einkaufszettel möglich ist, mit Preis. */
  buys: (Purchase & { cost: number })[];
  goods: Goods[];
  stops: number[];
  /** Die Reise selbst. Fremde Fracht ist eingerechnet, eigene Ware nur mit Liegezeit. */
  est: Estimate | null;
  /** Ergebnis der ganzen Fahrt samt eigener Ware, die unterwegs einen Käufer findet. */
  profit: number;
  perDay: number;
  used: number;
  free: number;
  /** Was das Ablegen verhindert. */
  why: string;
}

export type Tone = 'gut' | 'mau' | 'schlecht';
/** Grün lohnt sich, Gelb ist besser als liegen, Rot ist schlechter als nichts. */
export const toneOf = (g: GameState, ship: Ship, perDay: number): Tone => (perDay > 0 ? 'gut' : perDay > -dailyCost(g, ship) ? 'mau' : 'schlecht');

const asLots = (parts: readonly Part[]): { good: number; tons: number; to: number; pay: number; due: number }[] => parts.map((p) => ({ good: p.offer.good, tons: p.tons, to: p.offer.to, pay: p.pay, due: p.offer.due }));

/** Belädt der Reihe nach, bis nichts mehr passt. */
export function stow(ship: Ship, offers: readonly Offer[], room = freeSpace(ship)): Part[] {
  const out: Part[] = [];
  for (const o of offers) {
    if (!carries(ship.spec, o.good)) continue;
    const unit = spaceFor(ship.spec, o.good, 1);
    let tons = o.tons;
    if (tons * unit > room + 0.5) {
      if (!o.split) continue;
      tons = Math.floor(room / unit);
      if (tons < Math.min(50, o.tons * 0.1)) continue;
    }
    out.push({ offer: o, tons, pay: Math.round((o.pay * tons) / o.tons), space: tons * unit });
    room -= tons * unit;
  }
  return out;
}

export const heldStops = (ship: Ship): number[] => [...new Set(ship.lots.filter((l) => l.to >= 0 && l.to !== ship.port).map((l) => l.to))];

/** Eigene Ware an Bord und auf dem Zettel. Dieselbe Sorte zählt zusammen, denn sie drückt auch zusammen den Preis. */
function ownGoods(g: GameState, ship: Ship, buys: Resolved['buys']): (Purchase & { cost: number; since: number })[] {
  const out = new Map<number, Purchase & { cost: number; since: number }>();
  for (const l of [...ownLots(ship).map((x) => ({ good: x.good, tons: x.tons, cost: x.cost, since: x.day })), ...buys.map((x) => ({ ...x, since: today(g) }))]) {
    const e = out.get(l.good);
    if (e) {
      e.since = (e.since * e.tons + l.since * l.tons) / (e.tons + l.tons);
      e.tons += l.tons;
      e.cost += l.cost;
    } else out.set(l.good, { ...l });
  }
  return [...out.values()];
}

export function resolve(g: GameState, ship: Ship, d: Draft): Resolved {
  const offers = d.picks.map((id) => g.ports[ship.port].offers.find((o) => o.id === id)).filter((o): o is Offer => !!o);
  const buys = shop(g, ship, d.buy);
  const bought = buys.reduce((a, x) => a + spaceFor(ship.spec, x.good, x.tons), 0);
  const parts = stow(ship, offers, freeSpace(ship) - bought);
  const aim = [...new Set([...heldStops(ship), ...parts.map((p) => p.offer.to), ...(d.extra >= 0 && d.extra !== ship.port ? [d.extra] : [])])];
  let stops = orderStops(ship.port, aim, maskOf(g, ship));
  if (stops.length < aim.length) stops = aim;
  if (d.first >= 0 && stops.includes(d.first) && stops[0] !== d.first) stops = [d.first, ...orderStops(d.first, stops.filter((s) => s !== d.first), maskOf(g, ship))];
  const free = freeSpace(ship);
  const used = bought + parts.reduce((a, p) => a + p.space, 0);
  if (!stops.length) return { parts, buys, goods: [], stops, est: null, profit: 0, perDay: 0, used, free, why: '' };
  // Erst die Reise ohne eigene Ware. Danach steht fest, wann das Schiff wo ist und was die Ware dort bringt.
  const now = today(g);
  const plain = estimate(g, ship, asLots(parts), stops, d.speed);
  const goods = ownGoods(g, ship, buys).map(({ since, ...x }): Goods => {
    const at = stops.map((s, i) => ({ to: s, income: expectSale(g, s, x.good, plain.arrive[i] - now)(x.tons) * freshAfter(x.good, plain.arrive[i] - since) }));
    return { ...x, ...at.reduce((a, b) => (b.income > a.income ? b : a), { to: -1, income: 0 }) };
  });
  const own = (good: number): { to: number; pay: number; due: number } => ({ to: goods.find((x) => x.good === good)!.to, pay: 0, due: Infinity });
  // Was schon an Bord ist, muss nur noch von Bord. Was auf dem Zettel steht, auch noch hinein.
  const est = goods.length ? estimate(g, { ...ship, lots: ship.lots.map((l) => (l.to < 0 ? { ...l, ...own(l.good) } : l)) }, [...asLots(parts), ...buys.map((x) => ({ good: x.good, tons: x.tons, ...own(x.good) }))], stops, d.speed) : plain;
  const profit = est.profit + goods.reduce((a, x) => a + (x.to < 0 ? 0 : x.income - x.cost), 0);
  const why = whyNot(g, ship, stops[0], est.arrive[0]) || (Number.isFinite(est.nm) ? '' : 'Dorthin führt gerade kein Seeweg.');
  return { parts, buys, goods, stops, est, profit, perDay: est.days > 0 ? profit / est.days : 0, used, free, why };
}

export interface Choice {
  to: number;
  /** Beste Zusammenstellung für dieses Ziel. */
  picks: number[];
  all: Offer[];
  est: Estimate;
  tone: Tone;
}

/** Lohnt sich ein Posten überhaupt, oder kostet das Laden mehr, als er bringt? */
function fill(g: GameState, ship: Ship, list: readonly Offer[], stops: readonly number[], speed: SpeedMode): { parts: Part[]; est: Estimate } {
  const rank = [...list].sort((a, b) => b.pay / spaceFor(ship.spec, b.good, b.tons) - a.pay / spaceFor(ship.spec, a.good, a.tons));
  let take: Offer[] = [];
  let parts: Part[] = [];
  let est = estimate(g, ship, [], stops, speed);
  for (const o of rank) {
    const next = stow(ship, [...take, o]);
    if (next.length <= parts.length) continue;
    const e = estimate(g, ship, asLots(next), stops, speed);
    if (parts.length && e.perDay <= est.perDay) continue;
    take = [...take, o];
    parts = next;
    est = e;
  }
  return { parts, est };
}

/** Alle Ziele, für die hier passende Ladung liegt, das lohnendste zuerst. */
export function choices(g: GameState, ship: Ship, speed: SpeedMode = ship.speed): Choice[] {
  const groups = new Map<number, Offer[]>();
  for (const o of g.ports[ship.port].offers) {
    if (!carries(ship.spec, o.good) || (!o.split && spaceFor(ship.spec, o.good, o.tons) > ship.spec.tdw)) continue;
    const l = groups.get(o.to);
    if (l) l.push(o);
    else groups.set(o.to, [o]);
  }
  const held = heldStops(ship);
  const mask = maskOf(g, ship);
  const out: Choice[] = [];
  for (const [to, all] of groups) {
    if (whyNot(g, ship, to)) continue;
    const stops = orderStops(ship.port, [...new Set([...held, to])], mask);
    // Heiße Ware wählt nur, wer es ausdrücklich will.
    const clean = all.filter((o) => o.tag !== 'heiss');
    const { parts, est } = fill(g, ship, clean.length ? clean : all, stops, speed);
    if (!Number.isFinite(est.nm)) continue;
    out.push({ to, picks: parts.map((p) => p.offer.id), all: all.sort((a, b) => b.pay - a.pay), est, tone: toneOf(g, ship, est.perDay) });
  }
  return out.sort((a, b) => b.est.perDay - a.est.perDay);
}

/** Angebote, die das Schiff grundsätzlich fahren kann, die aber gerade nicht gehen, samt Grund. */
export function blocked(g: GameState, ship: Ship): { offer: Offer; why: string }[] {
  const out: { offer: Offer; why: string }[] = [];
  for (const o of g.ports[ship.port].offers) {
    if (!carries(ship.spec, o.good)) out.push({ offer: o, why: `${GOODS[o.good].name} kann dieses Schiff nicht laden.` });
    else if (!o.split && spaceFor(ship.spec, o.good, o.tons) > ship.spec.tdw) out.push({ offer: o, why: 'Der Posten ist zu groß und lässt sich nicht teilen.' });
    else {
      const why = whyNot(g, ship, o.to);
      if (why) out.push({ offer: o, why });
    }
  }
  return out;
}

export interface Hint {
  draft: Draft;
  /** Hafen, in dem die vorgeschlagene Ladung wartet. */
  at: number;
  to: number;
  perDay: number;
  good: number;
  /** Ein anderes Ziel brächte im Augenblick mehr, aber von diesem geht es besser weiter. */
  onward: boolean;
}

/** Vorschlag des Kapitäns. Derselbe Tag ergibt immer denselben Rat. */
export function suggest(g: GameState, ship: Ship): Hint | null {
  const keep = g.rng;
  g.rng = (ship.id * 7349 + Math.floor(today(g)) * 131) | 0;
  const far = bestPlan(g, ship, skillOf(g, ship));
  const near = bestPlan(g, ship, skillOf(g, ship), true);
  g.rng = keep;
  // Leer fahren rät nur, wer damit deutlich mehr verdient als mit der Ladung vor der Nase.
  const p = far && far.at !== ship.port && near && near.perDay > 0 && near.perDay > far.perDay * 0.75 ? near : far;
  const list = choices(g, ship);
  const top = list[0];
  const here = p?.at === ship.port;
  // Derselbe Betrag wie in der Liste, sonst glaubt man ihm nicht.
  const c = here ? list.find((x) => x.to === p.to) : undefined;
  // Liegen kostet auch Geld. Was noch mehr verliert, empfiehlt niemand.
  const idle = -dailyCost(g, ship);
  const best = c?.est.perDay ?? p?.perDay ?? -Infinity;
  // Eine gute Anschlussladung darf etwas kosten, aber kein ganzes Drittel. Über zwei Jahre gerechnet fährt man damit am besten.
  if (!p || (top && top.est.perDay >= best && (!here || best < top.est.perDay * 0.7))) {
    if (!top || top.est.perDay < idle) return null;
    return { draft: { ship: ship.id, picks: top.picks, buy: [], extra: -1, first: -1, speed: ship.speed }, at: ship.port, to: top.to, perDay: top.est.perDay, good: top.all[0].good, onward: false };
  }
  if (best < idle) return null;
  return { draft: { ship: ship.id, picks: c?.picks ?? (here ? p.offers.map((o) => o.id) : []), buy: [], extra: here ? -1 : p.at, first: -1, speed: ship.speed }, at: p.at, to: p.to, perDay: best, good: p.offers[0].good, onward: here && !!top && best < top.est.perDay * 0.95 };
}

// ---------------------------------------------------------------- Eigene Ware

/** Fahrt mit eigener Ware zu einem Käufer. Liste, Karte und Rechnung zeigen dieselben Zahlen. */
export interface Venture {
  to: number;
  buy: Purchase[];
  r: Resolved;
  tone: Tone;
}
function venture(g: GameState, ship: Ship, to: number, speed: SpeedMode, buy: Purchase[]): Venture {
  const r = resolve(g, ship, { ship: ship.id, picks: [], buy, extra: to, first: -1, speed });
  return { to, buy, r, tone: toneOf(g, ship, r.perDay) };
}
/** Die beste Ladung für einen Hafen, auf Wunsch nur aus bestimmten Waren. */
export function ventureTo(g: GameState, ship: Ship, to: number, speed: SpeedMode, only?: readonly number[]): Venture | null {
  const c = cargoFor(g, { ...ship, speed }, to, ship.port, undefined, only);
  return c && venture(g, ship, to, speed, c.items.map(({ good, tons }) => ({ good, tons })));
}
const byDay = (a: Venture, b: Venture): number => b.r.perDay - a.r.perDay;

/** Alle erreichbaren Käufer für das, was hier zu haben ist, der einträglichste zuerst. */
export function ventures(g: GameState, ship: Ship, speed: SpeedMode, only?: readonly number[]): Venture[] {
  const year = yearNow(g);
  const ok = reachable(g, ship);
  const goal = new Set(tradesNow(ship.port, year).filter((t) => t.dir > 0 && (!only || only.includes(t.good)) && carries(ship.spec, t.good)).flatMap((t) => wants(t.good, year)));
  return [...goal].filter((to) => ok[to]).map((to) => ventureTo(g, ship, to, speed, only)).filter((x): x is Venture => !!x && Number.isFinite(x.r.perDay)).sort(byDay);
}
/** Wohin mit der Ware, die schon an Bord ist? Wird sie auch hier gehandelt, zählen nur Häfen, in denen nach der Reise mehr übrig bleibt. */
export function outlets(g: GameState, ship: Ship, speed: SpeedMode): Venture[] {
  const year = yearNow(g);
  const ok = reachable(g, ship);
  const held = ownLots(ship);
  const here = held.filter((l) => tradesNow(ship.port, year).some((t) => t.good === l.good));
  const now = here.length ? here.reduce((a, l) => a + sellQuote(g, ship.port, l.good, l.tons) * freshness(g, l.good, l.day) - l.cost, 0) : -Infinity;
  const goal = new Set(held.flatMap((l) => wants(l.good, year)));
  return [...goal].filter((to) => ok[to] && to !== ship.port).map((to) => venture(g, ship, to, speed, [])).filter((x) => Number.isFinite(x.r.perDay) && x.r.profit > now).sort(byDay);
}

// ---------------------------------------------------------------- Linien

/** Linie in Planung. `id` −1 ist eine neue. */
export interface LineDraft {
  id: number;
  name: string;
  stops: number[];
  speed: SpeedMode;
  ships: number[];
}
export interface LineView {
  ships: Ship[];
  stops: number[];
  f: LineForecast;
  /** Was ein weiterer Halt im Monat zusätzlich bringt, je Hafen. */
  next: Map<number, number>;
}

/** Rechnet die geplante Linie durch und probiert jeden Hafen als nächsten Halt. */
export function lineView(g: GameState, d: LineDraft, zone: number): LineView {
  const ships = d.ships.map((id) => shipById(g, id)).filter((s) => s !== undefined);
  const stops = tidyStops(d.stops);
  const f = forecast(g, 0, stops, ships, d.speed, d.id);
  const next = new Map<number, number>();
  if (ships.length && d.stops.length && d.stops.length < 10) {
    const base = f.problems.length ? 0 : f.profit;
    PORTS.forEach((p, i) => {
      if (p.zone > zone || i === d.stops[d.stops.length - 1]) return;
      const t = tidyStops([...d.stops, i]);
      if (t.length < 2 || t.length === stops.length) return;
      const x = forecast(g, 0, t, ships, d.speed, d.id);
      if (!x.problems.length) next.set(i, x.profit - base);
    });
  }
  return { ships, stops, f, next };
}

/** Sucht das einträglichste Hafenpaar und hängt weitere Häfen an, solange sie sich lohnen. */
export async function proposeLine(g: GameState, d: LineDraft, zone: number): Promise<number[]> {
  const ships = d.ships.map((id) => shipById(g, id)).filter((s) => s !== undefined);
  if (!ships.length) return [];
  const open = PORTS.map((_, i) => i).filter((i) => PORTS[i].zone <= zone && ships.every((s) => !whyNot(g, s, i) || whyNot(g, s, i).includes('vereist')));
  let best: number[] = [];
  let top = 0;
  let clock = performance.now();
  const rest = async (): Promise<void> => {
    if (performance.now() - clock < 10) return;
    await new Promise((r) => setTimeout(r));
    clock = performance.now();
  };
  for (let i = 0; i < open.length; i++) {
    for (let k = i + 1; k < open.length; k++) {
      const f = forecast(g, 0, [open[i], open[k]], ships, d.speed, d.id);
      if (!f.problems.length && f.profit > top) {
        top = f.profit;
        best = [open[i], open[k]];
      }
      await rest();
    }
  }
  for (let more = best.length === 2; more && best.length < 5; ) {
    more = false;
    const from = best;
    for (const p of open) {
      if (from.includes(p)) continue;
      for (let at = 1; at <= from.length; at++) {
        const t = [...from.slice(0, at), p, ...from.slice(at)];
        const f = forecast(g, 0, t, ships, d.speed, d.id);
        if (!f.problems.length && f.profit > top * 1.04) {
          top = f.profit;
          best = t;
          more = true;
        }
      }
      await rest();
    }
  }
  return best;
}
