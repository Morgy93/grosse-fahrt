import { bestPlan } from '../sim/ai.ts';
import { GOODS } from '../sim/data/goods.ts';
import { PORTS } from '../sim/data/ports.ts';
import { forecast, type LineForecast } from '../sim/lines.ts';
import { carries, freeSpace, spaceFor, today } from '../sim/market.ts';
import { skillOf, tidyStops } from '../sim/modes.ts';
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

/** Order auf dem Papier, noch nicht unterschrieben. */
export interface Draft {
  ship: number;
  picks: number[];
  /** Zusätzliches Ziel ohne Ladung, sonst −1. */
  extra: number;
  /** Zuerst anzulaufender Hafen, sonst −1. */
  first: number;
  speed: SpeedMode;
}

export interface Resolved {
  parts: Part[];
  stops: number[];
  est: Estimate | null;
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
export function stow(ship: Ship, offers: readonly Offer[]): Part[] {
  let room = freeSpace(ship);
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

export function resolve(g: GameState, ship: Ship, d: Draft): Resolved {
  const offers = d.picks.map((id) => g.ports[ship.port].offers.find((o) => o.id === id)).filter((o): o is Offer => !!o);
  const parts = stow(ship, offers);
  const aim = [...new Set([...heldStops(ship), ...parts.map((p) => p.offer.to), ...(d.extra >= 0 && d.extra !== ship.port ? [d.extra] : [])])];
  let stops = orderStops(ship.port, aim, maskOf(g, ship));
  if (stops.length < aim.length) stops = aim;
  if (d.first >= 0 && stops.includes(d.first) && stops[0] !== d.first) stops = [d.first, ...orderStops(d.first, stops.filter((s) => s !== d.first), maskOf(g, ship))];
  const free = freeSpace(ship);
  const used = parts.reduce((a, p) => a + p.space, 0);
  if (!stops.length) return { parts, stops, est: null, used, free, why: '' };
  const est = estimate(g, ship, asLots(parts), stops, d.speed);
  const why = whyNot(g, ship, stops[0], est.arrive[0]) || (Number.isFinite(est.nm) ? '' : 'Dorthin führt gerade kein Seeweg.');
  return { parts, stops, est, used, free, why };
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
  if (!p || (top && top.est.perDay >= best && (!here || best < 0))) {
    if (!top || top.est.perDay < idle) return null;
    return { draft: { ship: ship.id, picks: top.picks, extra: -1, first: -1, speed: ship.speed }, at: ship.port, to: top.to, perDay: top.est.perDay, good: top.all[0].good };
  }
  if (best < idle) return null;
  return { draft: { ship: ship.id, picks: c?.picks ?? (here ? p.offers.map((o) => o.id) : []), extra: here ? -1 : p.at, first: -1, speed: ship.speed }, at: p.at, to: p.to, perDay: c?.est.perDay ?? p.perDay, good: p.offers[0].good };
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
