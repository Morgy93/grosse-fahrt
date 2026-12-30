import { GOODS } from './data/goods.ts';
import { PORTS, portName } from './data/ports.ts';
import { basePrice, opexPerDay, SHIP_CLASS } from './data/ships.ts';
import { bestPlan, onwardPlan, reachable } from './ai.ts';
import { ageOf, canRepair, maxCond, repair, repairCost } from './fleet.ts';
import { lineName, lineStop } from './lines.ts';
import { rateOf, today, yearNow } from './market.ts';
import { portDistance } from './routes.ts';
import type { GameState, Ship, ShipMode, SpeedMode } from './types.ts';
import { clamp, nice, pickWeighted } from './util.ts';
import { captainOf, captainWage, loadOffer, maskOf, news, sail, shipLog } from './voyage.ts';

/** Anteil der Fracht, den ein selbstständiger Kapitän behält. */
export const COMMISSION = 0.08;
/** Unter diesem Zustand fahren automatische Schiffe ins Dock. */
const DOCK_AT = 58;

/** Verhandlungsgeschick des Kapitäns als Güte der Ladungssuche, 0 bis 1. */
export function skillOf(g: GameState, ship: Ship): number {
  if (ship.owner !== 0) return clamp(0.5 + 0.18 * g.difficulty.rivals, 0.3, 0.9);
  const c = captainOf(g, ship);
  return c ? clamp(0.3 + c.trade / 150 + (c.trait === 'haendler' ? 0.18 : 0), 0, 1) : 0;
}

function rest(g: GameState, ship: Ship, days: number): void {
  ship.state = 'wait';
  ship.next = -1;
  ship.until = today(g) + days;
}

/** Braucht das Schiff ein Dock, und ist hier oder in der Nähe eines? */
function toDock(g: GameState, ship: Ship): boolean {
  if (ship.owner === 0 && !g.opts.autoDock) return false;
  const top = maxCond(ageOf(g, ship));
  if (ship.cond > Math.min(DOCK_AT, top - 8)) return false;
  const cost = repairCost(g, ship, top);
  if (g.companies[ship.owner].cash < cost * 1.4) return false;
  if (canRepair(g, ship.port, ship.spec.tdw)) {
    if (ship.lots.length && ship.cond > 38) return false;
    return repair(g, ship) === '';
  }
  if (ship.lots.length || ship.cond > 44) return false;
  const ok = reachable(g, ship);
  const mask = maskOf(g, ship);
  let best = -1;
  let nm = Infinity;
  for (let p = 0; p < PORTS.length; p++) {
    if (!ok[p] || p === ship.port || !canRepair(g, p, ship.spec.tdw)) continue;
    const d = portDistance(ship.port, p, mask);
    if (d < nm) {
      nm = d;
      best = p;
    }
  }
  return best >= 0 && sail(g, ship, best) === '';
}

/** Ein selbstständig fahrendes Schiff liegt frei im Hafen. */
export function dispatch(g: GameState, ship: Ship): void {
  if (ship.state !== 'idle' || ship.mode === 'hand') return;
  if (!captainOf(g, ship)) return;
  if (ship.mode === 'charter') {
    charterLeg(g, ship);
    return;
  }
  if (toDock(g, ship)) return;
  if (ship.mode === 'linie') {
    if (!lineStop(g, ship)) rest(g, ship, 1);
    return;
  }
  const onward = onwardPlan(g, ship);
  if (onward) {
    for (const o of onward.offers) loadOffer(g, ship, o);
    for (const s of onward.stops) if (sail(g, ship, s) === '') return;
    rest(g, ship, 1.5);
    return;
  }
  const plan = bestPlan(g, ship, skillOf(g, ship));
  if (!plan) {
    rest(g, ship, 1.5);
    return;
  }
  if (plan.at === ship.port) {
    for (const o of plan.offers) loadOffer(g, ship, o);
    if (sail(g, ship, plan.stops[0]) === '') return;
  } else if (sail(g, ship, plan.at) === '') return;
  rest(g, ship, 1);
}

// ---------------------------------------------------------------- Zeitcharter

/** Tagesrate, die ein Charterer für diese Laufzeit zahlt. */
export function charterRate(g: GameState, ship: Ship, days: number): number {
  const lead = SHIP_CLASS[ship.spec.cls].holds[0];
  const spot = rateOf(g, lead);
  // Lange Verträge richten sich nach dem geglätteten Markt, kurze nach dem heutigen.
  const w = clamp(days / 700, 0.15, 0.8);
  const market = spot * (1 - w) + g.lagged[lead] * w;
  const age = ageOf(g, ship);
  const usable = clamp(1.05 - age * 0.012, 0.5, 1.05) * (0.7 + 0.3 * (ship.cond / 100));
  const year = yearNow(g);
  const cost = opexPerDay(ship.spec, year) + basePrice(ship.spec, year) * 0.00028;
  const cap = captainOf(g, ship);
  return nice(cost * usable * clamp(0.32 + 0.88 * market ** 1.25, 0.42, 5) * (0.94 + g.companies[ship.owner].rep / 900) + (cap ? captainWage(cap, year) * 0.6 : 0));
}

export function startCharter(g: GameState, ship: Ship, days: number): string {
  if (ship.state !== 'idle') return 'Nur ein freies Schiff im Hafen lässt sich verchartern.';
  if (ship.lots.length) return 'An Bord ist noch Ladung.';
  if (!captainOf(g, ship)) return 'Ohne Kapitän nimmt es niemand.';
  if (ship.cond < 45) return 'In diesem Zustand will es niemand chartern.';
  ship.charterRate = charterRate(g, ship, days);
  ship.charterUntil = today(g) + days;
  ship.mode = 'charter';
  ship.line = -1;
  shipLog(g, ship, `Verchartert für ${Math.round(days / 30.4)} Monate zu ${ship.charterRate.toLocaleString('de-DE')} $ am Tag.`);
  dispatch(g, ship);
  return '';
}

function charterLeg(g: GameState, ship: Ship): void {
  const now = today(g);
  if (now >= ship.charterUntil) {
    ship.mode = 'hand';
    ship.charterRate = 0;
    shipLog(g, ship, 'Charter beendet.');
    if (ship.owner === 0) news(g, 'schiff', 0, `${ship.name} ist zurück`, `Die Charter ist ausgelaufen. Das Schiff liegt in ${portName(PORTS[ship.port], yearNow(g))} und wartet auf Order.`, { ship: ship.id, port: ship.port });
    return;
  }
  const ok = reachable(g, ship);
  const mask = maskOf(g, ship);
  const to = pickWeighted(g, PORTS.map((_, i) => i).filter((i) => ok[i] && i !== ship.port), (i) => {
    const d = portDistance(ship.port, i, mask);
    return Number.isFinite(d) && d > 120 ? 1 / (1 + (d / (ship.spec.tdw < 4000 ? 600 : 3500)) ** 2) : 0;
  });
  ship.work = 1.6 + Math.min(7, ship.spec.tdw ** 0.35 * 0.09);
  if (to === undefined || sail(g, ship, to) !== '') rest(g, ship, 2);
}

// ---------------------------------------------------------------- Auflegen

/** Tage, bis ein aufgelegtes Schiff wieder fahrbereit ist. */
export const WAKE_DAYS = 5;
export const LAID_COST = 0.2;

export function layUp(g: GameState, ship: Ship): string {
  if (ship.state !== 'idle') return 'Nur ein freies Schiff im Hafen lässt sich auflegen.';
  if (ship.lots.length) return 'An Bord ist noch Ladung.';
  ship.state = 'laid';
  ship.mode = 'hand';
  ship.line = -1;
  shipLog(g, ship, `Aufgelegt in ${portName(PORTS[ship.port], yearNow(g))}.`);
  return '';
}
export function wakeUp(g: GameState, ship: Ship): string {
  if (ship.state !== 'laid') return 'Das Schiff liegt nicht auf.';
  rest(g, ship, WAKE_DAYS);
  shipLog(g, ship, 'Wieder in Fahrt gesetzt.');
  return '';
}

/** Was einem Schiff im Weg steht, bevor es auf eine Linie mit diesen Häfen gehen kann. */
export function lineHurdle(g: GameState, ship: Ship, stops: readonly number[]): string {
  if (ship.mode === 'charter' && today(g) < ship.charterUntil) return 'Das Schiff ist noch verchartert.';
  if (ship.state === 'laid') return 'Das Schiff liegt auf.';
  const held = ship.lots.find((x) => x.to < 0);
  if (held) return `An Bord ist noch eigene Ware: ${GOODS[held.good].name}.`;
  // Fremde Ladung für einen Hafen abseits der Linie käme sonst nie an.
  const stray = ship.lots.find((x) => x.to >= 0 && x.tag !== 'linie' && !stops.includes(x.to) && !(ship.state === 'sea' && ship.dest === x.to));
  return stray ? `An Bord ist noch Ladung für ${portName(PORTS[stray.to], yearNow(g))}.` : '';
}

/** Schaltet zwischen Fahrt nach Order, freier Trampfahrt und Linie um. */
export function setMode(g: GameState, ship: Ship, mode: ShipMode, line = -1): string {
  if (ship.mode === 'charter' && today(g) < ship.charterUntil) return 'Das Schiff ist noch verchartert.';
  if (ship.state === 'laid') return 'Das Schiff liegt auf.';
  if (mode === 'linie') {
    const l = g.lines.find((x) => x.id === line && x.owner === ship.owner);
    if (!l) return 'Diese Linie gibt es nicht.';
    const why = lineHurdle(g, ship, l.stops);
    if (why) return why;
    ship.line = line;
    ship.leg = 0;
  } else ship.line = -1;
  ship.mode = mode;
  if (ship.state === 'wait' && mode === 'hand' && ship.next < 0) ship.state = 'idle';
  if (ship.state === 'idle') dispatch(g, ship);
  return '';
}

/** Zweimal derselbe Hafen hintereinander ist kein Halt, auch nicht über das Ende des Umlaufs hinweg. */
export function tidyStops(stops: readonly number[]): number[] {
  const out = stops.filter((p, i) => i === 0 || p !== stops[i - 1]);
  while (out.length > 1 && out[0] === out[out.length - 1]) out.pop();
  return out;
}

/** Legt eine Linie an oder ändert sie und teilt ihr genau diese Schiffe zu. Text als Ergebnis heißt: Es ging nicht. */
export function runLine(g: GameState, d: { id: number; name: string; stops: readonly number[]; speed: SpeedMode; ships: readonly number[] }): string {
  const stops = tidyStops(d.stops);
  if (stops.length < 2) return 'Eine Linie braucht mindestens zwei Häfen.';
  const ships = g.ships.filter((s) => s.owner === 0 && d.ships.includes(s.id));
  if (!ships.length) return 'Teile der Linie mindestens ein Schiff zu.';
  // Erst alles prüfen, dann umstellen. Sonst fährt am Ende nur die halbe Linie.
  for (const s of ships) {
    const why = lineHurdle(g, s, stops);
    if (why) return `${s.name}: ${why}`;
  }
  let line = g.lines.find((l) => l.id === d.id && l.owner === 0);
  if (!line) {
    line = { id: g.nextId++, owner: 0, name: '', stops, speed: d.speed, pool: {}, since: today(g), earned: 0, months: [0] };
    g.lines.push(line);
  }
  line.name = d.name.trim() || lineName(stops, yearNow(g));
  line.stops = stops;
  line.speed = d.speed;
  for (const key of Object.keys(line.pool)) {
    const [a, b] = key.split('-').map(Number);
    if (!stops.includes(a) || !stops.includes(b)) delete line.pool[key];
  }
  for (const s of g.ships) if (s.owner === 0 && s.line === line.id && !d.ships.includes(s.id)) setMode(g, s, 'hand');
  for (const s of ships) if (s.mode !== 'linie' || s.line !== line.id) setMode(g, s, 'linie', line.id);
  return '';
}
