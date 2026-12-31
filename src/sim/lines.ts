import { GOOD_INDEX, GOODS, type CargoClass } from './data/goods.ts';
import { PORTS, portName } from './data/ports.ts';
import { canCarry, SHIP_CLASS, type ShipSpec } from './data/ships.ts';
import { calmFreight, coastal, embargo, freeSpace, hasBox, icy, marketFreight, officeAt, portFee, portSize, today, TRADES, WORLD_TRADE, yearNow } from './market.ts';
import { portDistance, portVia } from './routes.ts';
import type { GameState, Line, Ship, SpeedMode } from './types.ts';
import { clamp, curve, type Curve } from './util.ts';
import { upkeepPerDay } from './fleet.ts';
import { captainOf, dailyCost, fuelCost, handleDays, knotsOf, maskOf, ruleOf, sail, SPEED_FACTOR, toll, whyNot } from './voyage.ts';

const SAMMEL = GOOD_INDEX.sammel;

export interface Flow {
  good: number;
  /** Tonnen je Tag über alle Reedereien. */
  tons: number;
}

const UNIT: Record<CargoClass, number> = { S: 5, K: 9, B: 26, T: 36, G: 22, A: 5 };

/** Ladungsstrom einer Ladungsart zwischen zwei Häfen. */
export function flow(from: number, to: number, cls: CargoClass, year: number): Flow {
  const ban = embargo(from, to, year);
  if (!ban) return { good: SAMMEL, tons: 0 };
  const growth = curve(WORLD_TRADE, year);
  const nm = portDistance(from, to, 7);
  const near = nm < 350 ? 0.6 : nm < 900 ? 0.85 : 1;
  let best = -1;
  let top = 0;
  let sum = 0;
  for (const a of TRADES[from]) {
    if (a.dir < 0 || GOODS[a.good].cls !== cls) continue;
    const b = TRADES[to].find((t) => t.good === a.good && t.dir < 0);
    if (!b) continue;
    const f = curve(a.weight, year) * curve(b.weight, year) * curve(GOODS[a.good].volume, year) * growth ** 0.8 * UNIT[cls];
    sum += f;
    if (f > top) {
      top = f;
      best = a.good;
    }
  }
  if (cls === 'S') {
    // Stückgutlinien leben vom Gemisch: je größer beide Häfen, desto mehr Kisten.
    sum += 30 * (portSize(from, year) * portSize(to, year)) ** 1.5 * growth ** 0.9 * near;
    best = SAMMEL;
  } else sum *= near;
  return { good: best < 0 ? SAMMEL : best, tons: best < 0 ? 0 : sum * ban };
}

/** Abfahrten je Monat, die eine Linie bei dieser Flotte bietet. */
export function rotation(g: GameState, stops: readonly number[], ships: readonly Ship[], speed: number): number {
  if (!ships.length || stops.length < 2) return 0;
  let days = 0;
  const s = ships[0];
  const mask = maskOf(g, s);
  for (let i = 0; i < stops.length; i++) {
    const nm = portDistance(stops[i], stops[(i + 1) % stops.length], mask);
    days += nm / (s.spec.speed * SPEED_FACTOR[speed] * 24) + 0.6;
  }
  return days;
}

/** Marktanteil, den die Linie auf einer Strecke erreicht. */
export function lineShare(g: GameState, owner: number, from: number, to: number, perMonth: number, spec: ShipSpec, self = -1): number {
  const c = g.companies[owner];
  const year = yearNow(g);
  const lv = (officeAt(c, from)?.level ?? 0) + (officeAt(c, to)?.level ?? 0);
  let s = 0.055 + 0.13 * (c.rep / 100) + 0.036 * lv;
  s *= 1 - Math.exp(-0.62 * perMonth);
  s *= (spec.speed / curve(SHIP_CLASS[spec.cls].speed[1], year)) ** 0.5;
  if (spec.cls !== 'container' && (spec.cls === 'stueckgut' || spec.cls === 'kuemo') && hasBox(from, year) && hasBox(to, year)) s *= curve([1967, 1, 1978, 0.6, 1990, 0.28, 2005, 0.14], year);
  // Eigene Linien teilen sich dieselben Kunden, fremde werben sie ab.
  let own = 0;
  for (const l of g.lines) {
    if (l.id === self || !l.stops.includes(from) || !l.stops.includes(to)) continue;
    if (l.owner === owner) own++;
    else s *= 0.9;
  }
  return clamp(s / (1 + own), 0, 0.45) * ruleOf(g, owner, 'supply');
}

/** Ladungsarten, die auf dieser Linie fahren können. */
export function lineClasses(ships: readonly Ship[]): CargoClass[] {
  const out = new Set<CargoClass>();
  for (const s of ships) for (const c of ['S', 'K', 'B', 'T', 'G', 'A'] as const) if (canCarry(s.spec, c)) out.add(c);
  // Stückgutschiffe holen ihre Linienladung aus dem Stückgut, Schüttgut bleibt der Trampfahrt.
  if (out.has('S')) out.delete('B');
  return [...out];
}

/** Anteil vom freien Frachtsatz, den Containerlinien bekommen. Mit jeder neuen Reederei auf der Strecke wird es weniger. */
const BOX_CUT: Curve = [1967, 0.8, 1976, 0.73, 1985, 0.6, 2000, 0.555, 2035, 0.55];
/** Dasselbe für Stückgutlinien. Seit die Kisten fahren, nehmen sie, was übrig bleibt. */
const LOOSE_CUT: Curve = [1955, 0.78, 1970, 0.76, 1977, 0.66, 1984, 0.6, 2000, 0.58];

/** Erlös je Tonne auf der Linie. Tarife schwanken schwächer als der freie Markt. */
export function lineRate(g: GameState, good: number, tons: number, from: number, to: number, boxed: boolean): number {
  const cls = GOODS[good].cls;
  const spot = marketFreight(g, good, tons, from, to);
  const calm = calmFreight(g, good, tons, from, to);
  // Feste Fahrpläne füllen das Schiff besser, dafür verlangt der Kunde einen Nachlass.
  const year = yearNow(g);
  const cut = coastal(from, to) ? 0.62 : boxed && hasBox(from, year) && hasBox(to, year) ? curve(BOX_CUT, year) : curve(LOOSE_CUT, year);
  return ((spot * 0.45 + calm * 0.55) * cut * (cls === 'S' ? 1 : 0.95)) / tons;
}

export interface LineForecast {
  /** Tage für einen Umlauf. */
  round: number;
  perMonth: number;
  /** Auslastung je Teilstrecke, 0 bis 1. */
  load: number[];
  revenue: number;
  cost: number;
  /** Gewinn je Monat für die ganze Linie. */
  profit: number;
  tons: number;
  /** Was die Linie unmöglich macht. */
  problems: string[];
  /** Was man wissen sollte. */
  notes: string[];
}

/**
 * Rechnet eine Linie im eingeschwungenen Zustand durch. Ein gedachtes Schiff
 * fährt den Umlauf mehrmals ab und lädt dabei genauso wie die echten.
 */
export function forecast(g: GameState, owner: number, stops: readonly number[], ships: readonly Ship[], speed: SpeedMode, self = -1): LineForecast {
  const out: LineForecast = { round: 0, perMonth: 0, load: [], revenue: 0, cost: 0, profit: 0, tons: 0, problems: [], notes: [] };
  if (stops.length < 2) {
    out.problems.push('Eine Linie braucht mindestens zwei Häfen.');
    return out;
  }
  if (!ships.length) {
    out.problems.push('Noch ist kein Schiff zugeteilt.');
    return out;
  }
  const year = yearNow(g);
  const s = ships[0];
  for (const p of new Set(stops)) {
    for (const x of ships) {
      const why = whyNot(g, x, p, today(g));
      if (why && !why.includes('vereist')) out.problems.push(`${x.name}: ${why}`);
    }
    if (PORTS[p].ice && icy(g, p) && ships.some((x) => !x.spec.extras.includes('eis'))) out.notes.push(`${portName(PORTS[p], year)} ist im Winter vereist. Ohne Eisklasse fällt der Halt dann aus.`);
  }
  const mask = maskOf(g, s);
  const classes = lineClasses(ships);
  const n = stops.length;
  const unitOf = (good: number): number => (s.spec.cls === 'auto' ? 1 : GOODS[good].stow);
  const legNm = stops.map((p, i) => portDistance(p, stops[(i + 1) % n], mask));
  const calls = stops.map((p) => stops.filter((q) => q === p).length);
  const v = knotsOf(g, s, speed) * 24;
  let round = rotation(g, stops, ships, speed);
  let loads: number[] = [];
  let revenue = 0;
  let tons = 0;
  // Liegezeit hängt an der Ladung und die Ladung am Takt, daher wenige Durchläufe bis zum Gleichgewicht.
  for (let pass = 0; pass < 4; pass++) {
    const gap = round / ships.length;
    out.perMonth = 30 / gap;
    const wants = stops.map((from, i) => {
      const list: { k: number; space: number; tons: number; pay: number; good: number; value: number }[] = [];
      const seen = new Set<number>([from]);
      for (let k = 1; k < n; k++) {
        const to = stops[(i + k) % n];
        if (seen.has(to)) continue;
        seen.add(to);
        for (const cls of classes) {
          const f = flow(from, to, cls, year);
          const t = Math.min((f.tons * lineShare(g, owner, from, to, out.perMonth, s.spec, self) * gap) / calls[i], s.spec.tdw);
          if (t < 5) continue;
          const unit = unitOf(f.good);
          const rate = lineRate(g, f.good, Math.max(200, t), from, to, s.spec.cls === 'container');
          list.push({ k, space: t * unit, tons: t, pay: rate * t, good: f.good, value: rate / unit / k });
        }
      }
      return list.sort((a, b) => b.value - a.value);
    });
    const work = new Array<number>(n).fill(0);
    let aboard: { left: number; space: number; tons: number; pay: number; good: number }[] = [];
    revenue = 0;
    tons = 0;
    loads = new Array<number>(n).fill(0);
    const rounds = 3;
    for (let at = 0; at < n * rounds; at++) {
      const i = at % n;
      const count = at >= n * (rounds - 1);
      let w = 0.35;
      for (const l of aboard) l.left--;
      for (const l of aboard) {
        if (l.left > 0) continue;
        w += handleDays(g, s, l.good, l.tons, stops[i]);
        if (count) {
          revenue += l.pay;
          tons += l.tons;
        }
      }
      aboard = aboard.filter((l) => l.left > 0);
      let room = s.spec.tdw - aboard.reduce((a, l) => a + l.space, 0);
      for (const x of wants[i]) {
        const part = clamp(room / x.space, 0, 1);
        if (part * x.tons < 3) continue;
        room -= x.space * part;
        w += handleDays(g, s, x.good, x.tons * part, stops[i]);
        aboard.push({ left: x.k, space: x.space * part, tons: x.tons * part, pay: x.pay * part, good: x.good });
      }
      if (count) {
        work[i] = w;
        loads[i] = 1 - room / s.spec.tdw;
      }
    }
    round = legNm.reduce((a, nm) => a + nm / v, 0) + work.reduce((a, w) => a + w, 0);
  }
  let cost = 0;
  for (let i = 0; i < n; i++) {
    const to = stops[(i + 1) % n];
    cost += fuelCost(g, s, legNm[i], speed) + toll(g, s, portVia(stops[i], to, mask)) + portFee(s.spec.tdw, portSize(to, year), year) * (1 - (officeAt(g.companies[owner], to)?.level ?? 0) * 0.12) * ruleOf(g, owner, 'fees');
  }
  const rounds = (30 / round) * ships.length;
  out.round = round;
  out.load = loads;
  out.revenue = revenue * rounds;
  out.cost = cost * rounds + ships.reduce((a, x) => a + dailyCost(g, x) + upkeepPerDay(g, x), 0) * 30;
  out.profit = out.revenue - out.cost;
  out.tons = tons * rounds;
  return out;
}

export const lineShips = (g: GameState, line: Line): Ship[] => g.ships.filter((s) => s.line === line.id && s.mode === 'linie');

/** Sammelt täglich neue Ladung in den Häfen der Linien. */
export function dailyLines(g: GameState): void {
  const year = yearNow(g);
  for (const line of g.lines) {
    const ships = lineShips(g, line);
    if (!ships.length || line.stops.length < 2) continue;
    const classes = lineClasses(ships);
    const round = Math.max(4, rotation(g, line.stops, ships, line.speed) + 3);
    const perMonth = (30 / round) * ships.length;
    const spec = ships[0].spec;
    const ports = [...new Set(line.stops)];
    for (const a of ports) {
      if (g.ports[a].shutUntil > today(g)) continue;
      for (const b of ports) {
        if (a === b) continue;
        for (const cls of classes) {
          const f = flow(a, b, cls, year);
          if (f.tons <= 0) continue;
          const add = f.tons * lineShare(g, line.owner, a, b, perMonth, spec, line.id);
          const key = `${a}-${b}-${f.good}`;
          // Kunden warten höchstens ein paar Wochen, auf seltenen Abfahrten etwas länger.
          const cap = add * Math.max(34, (round / ships.length) * 1.4);
          line.pool[key] = Math.min(cap, (line.pool[key] ?? add * 9) + add);
        }
      }
    }
  }
}

/** Ein Linienschiff liegt frei im Hafen: laden und weiter zum nächsten Halt. */
export function lineStop(g: GameState, ship: Ship): boolean {
  const line = g.lines.find((l) => l.id === ship.line);
  if (!line || line.stops.length < 2) return false;
  ship.speed = line.speed;
  const n = line.stops.length;
  if (!captainOf(g, ship)) return false;
  // Der Halt kann mehrfach vorkommen, deshalb zählt zuerst der gemerkte Platz im Umlauf.
  let at = line.stops[ship.leg % n] === ship.port ? ship.leg % n : line.stops.indexOf(ship.port);
  if (at < 0) {
    const mask = maskOf(g, ship);
    const near = line.stops.map((p, i) => ({ i, nm: portDistance(ship.port, p, mask) })).sort((a, b) => a.nm - b.nm)[0];
    ship.leg = near.i;
    return sail(g, ship, line.stops[near.i]) === '';
  }
  for (let k = 1; k < n; k++) {
    const next = (at + k) % n;
    if (line.stops[next] === ship.port) continue;
    if (g.ports[line.stops[next]].shutUntil > today(g) + 6 || whyNot(g, ship, line.stops[next], today(g) + 3)) continue;
    loadLine(g, ship, line, at);
    ship.leg = next;
    return sail(g, ship, line.stops[next]) === '';
  }
  return false;
}

function loadLine(g: GameState, ship: Ship, line: Line, at: number): void {
  const n = line.stops.length;
  const wants: { key: string; to: number; good: number; tons: number; value: number }[] = [];
  const seen = new Set<number>([ship.port]);
  for (let k = 1; k < n; k++) {
    const to = line.stops[(at + k) % n];
    if (seen.has(to)) continue;
    seen.add(to);
    for (const [key, tons] of Object.entries(line.pool)) {
      const [a, b, good] = key.split('-').map(Number);
      if (a !== ship.port || b !== to || tons < 5 || !canCarry(ship.spec, GOODS[good].cls)) continue;
      const unit = ship.spec.cls === 'auto' ? 1 : GOODS[good].stow;
      const load = Math.min(tons, freeSpace(ship) / unit);
      if (load < 3) continue;
      wants.push({ key, to, good, tons: load, value: lineRate(g, good, Math.max(200, load), a, b, ship.spec.cls === 'container') / unit / k });
    }
  }
  wants.sort((a, b) => b.value - a.value);
  for (const w of wants) {
    const unit = ship.spec.cls === 'auto' ? 1 : GOODS[w.good].stow;
    const tons = Math.floor(Math.min(w.tons, freeSpace(ship) / unit));
    if (tons < 3) continue;
    const pay = Math.round(lineRate(g, w.good, Math.max(200, tons), ship.port, w.to, ship.spec.cls === 'container') * tons);
    line.pool[w.key] -= tons;
    ship.work += handleDays(g, ship, w.good, tons, ship.port);
    ship.lots.push({ good: w.good, tons, from: ship.port, to: w.to, pay, due: today(g) + 400, cost: 0, tag: 'linie', ref: line.id, day: today(g) });
  }
}

/** Stellt eine Linie ein. Ihre Schiffe warten im nächsten Hafen auf Order, übrige Ladung bleibt an Bord. */
export function closeLine(g: GameState, id: number): void {
  for (const s of g.ships) {
    if (s.line !== id) continue;
    s.line = -1;
    if (s.mode === 'linie') s.mode = 'hand';
    if (s.state === 'wait' && s.next < 0) s.state = 'idle';
  }
  g.lines = g.lines.filter((l) => l.id !== id);
}

/** Vorschlag für den Namen einer Linie. */
export function lineName(stops: readonly number[], year: number): string {
  if (stops.length < 2) return 'Neue Linie';
  const mask = 7;
  let a = stops[0];
  let b = stops[1];
  let max = -1;
  for (const x of stops) for (const y of stops) {
    const d = portDistance(x, y, mask);
    if (d > max) {
      max = d;
      a = x;
      b = y;
    }
  }
  if (stops.indexOf(b) < stops.indexOf(a)) [a, b] = [b, a];
  return `${portName(PORTS[a], year)}–${portName(PORTS[b], year)}`;
}
