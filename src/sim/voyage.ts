import { GOODS } from './data/goods.ts';
import { PORTS, portName, ZONE_NAME } from './data/ports.ts';
import { WAGES } from './data/prices.ts';
import { ageBurden, burnPerDay, draftOf, handlingRate, opexPerDay, SHIP_CLASS, type ShipSpec } from './data/ships.ts';
import {
  canalFee, carries, engineFuel, freeSpace, hasBox, iced, isShut, lookAtPort, officeAt, passMask, portDraft, portFee, portSize, portSpeed, spaceFor, today, yearNow,
} from './market.ts';
import { NODES, portDistance, portVia, positionAt, routeNodes, track, type Position } from './routes.ts';
import type { Captain, Company, GameState, LedgerKey, Lot, News, NewsKind, Offer, Ship, SpeedMode } from './types.ts';
import { emit } from './signals.ts';
import { chance, clamp, curve, TICKS_PER_DAY } from './util.ts';

// ---------------------------------------------------------------- Buchhaltung und Meldungen

export function book(g: GameState, company: number, key: LedgerKey, amount: number): void {
  g.companies[company].cash += amount;
  if (company !== 0) return;
  g.ledger[key] += amount;
  if (key === 'handel' && amount > 0) g.totals.sold += amount;
}

/** Ruf ändern. Je näher an den Enden, desto zäher wird es. */
export function addRep(g: GameState, company: number, delta: number): void {
  const c = g.companies[company];
  const room = delta > 0 ? (100 - c.rep) / 65 : c.rep / 45;
  c.rep = clamp(c.rep + delta * clamp(room, 0.12, 1.4), 0, 100);
}
export function addEco(g: GameState, company: number, delta: number): void {
  g.companies[company].eco = clamp(g.companies[company].eco + delta, 0, 100);
}

export function news(g: GameState, kind: NewsKind, tone: -1 | 0 | 1, title: string, text: string, extra: Partial<News> = {}): News {
  const n: News = { id: g.nextId++, day: today(g), kind, tone, title, text, ship: -1, port: -1, big: false, ...extra };
  g.news.push(n);
  emit({ kind: 'news', ship: n.ship, port: n.port, value: n.tone, text: n.big ? 'big' : '' });
  if (g.news.length > 160) g.news.splice(0, g.news.length - 160);
  return n;
}

export function shipLog(g: GameState, ship: Ship, text: string): void {
  if (ship.owner !== 0) return;
  ship.log.push({ day: today(g), text });
  if (ship.log.length > 60) ship.log.splice(1, ship.log.length - 60);
}

export const shipById = (g: GameState, id: number): Ship | undefined => g.ships.find((s) => s.id === id);
export const captainOf = (g: GameState, ship: Ship): Captain | undefined => (ship.captain < 0 ? undefined : g.captains.find((c) => c.id === ship.captain));
export const ownerOf = (g: GameState, ship: Ship): Company => g.companies[ship.owner];

// ---------------------------------------------------------------- Fahrt

export const SPEED_FACTOR: readonly number[] = [0.74, 1, 1.13];
export const SPEED_NAME: readonly string[] = ['Sparfahrt', 'Marschfahrt', 'Volle Kraft'];

/** Fahrt in Knoten. Ein vernachlässigtes Schiff kommt langsamer voran. */
export const knotsOf = (g: GameState, ship: Ship, mode: SpeedMode = ship.speed): number =>
  ship.spec.speed * SPEED_FACTOR[mode] * (ship.cond < 55 ? 1 - (55 - ship.cond) * 0.005 : 1) * (captainOf(g, ship)?.trait === 'raser' ? 1.04 : 1);

const hasIce = (s: ShipSpec): boolean => s.extras.includes('eis');
export const maskOf = (g: GameState, ship: Ship): number => passMask(g, ship.spec.tdw, hasIce(ship.spec));

/** Liegezeit in Tagen für das Laden oder Löschen eines Postens. */
export function handleDays(g: GameState, ship: Ship, good: number, tons: number, port: number): number {
  const year = yearNow(g);
  const boxed = ship.spec.cls === 'container' && hasBox(port, year);
  const gd = GOODS[good];
  let rate = handlingRate(ship.spec, gd.cls === 'A' && ship.spec.cls !== 'auto' ? 'S' : ship.spec.cls === 'container' ? 'S' : gd.cls, year, boxed) * portSpeed(portSize(port, year));
  if (ship.spec.cls === 'container' && !boxed) rate *= 1.5;
  if (ship.spec.cls === 'stueckgut' || ship.spec.cls === 'kuemo') if (gd.cls === 'B') rate *= ship.spec.cls === 'kuemo' ? 1 : 0.7;
  const off = officeAt(g.companies[ship.owner], port);
  if (off) rate *= 1 + off.level * 0.13;
  if (captainOf(g, ship)?.trait === 'nachteule') rate *= 1.11;
  return ((tons * (ship.spec.cls === 'auto' ? 1 : gd.cls === 'A' ? 2 : 1)) / rate) * g.ports[port].queue;
}

/** Warum ein Schiff einen Hafen nicht anlaufen darf. Leer heißt: darf. */
export function whyNot(g: GameState, ship: Ship, port: number, arrive = today(g)): string {
  const year = yearNow(g);
  const p = PORTS[port];
  const cap = captainOf(g, ship);
  const c = SHIP_CLASS[ship.spec.cls];
  if (!cap) return 'Es ist kein Kapitän an Bord.';
  if (cap.zone < p.zone) return `${cap.name} hat nur das Patent für ${ZONE_NAME[cap.zone]}.`;
  if (c.maxZone < p.zone) return `Ein ${c.name} ist für ${ZONE_NAME[p.zone]} nicht zugelassen.`;
  if (draftOf(ship.spec.tdw) > portDraft(port, year) + 0.25) return `Zu viel Tiefgang: ${draftOf(ship.spec.tdw).toFixed(1).replace('.', ',')} m bei ${portDraft(port, year).toFixed(1).replace('.', ',')} m Wassertiefe.`;
  if (ship.spec.cls === 'container' && !hasBox(port, year) && !ship.spec.extras.includes('kraene')) return `${portName(p, year)} hat kein Containerterminal.`;
  if (iced(g, port, arrive) && !hasIce(ship.spec)) return `${portName(p, year)} ist vereist. Hier kommt nur Eisklasse durch.`;
  return '';
}

export interface Estimate {
  stops: number[];
  nm: number;
  seaDays: number;
  portDays: number;
  days: number;
  revenue: number;
  fuel: number;
  opex: number;
  fees: number;
  canal: number;
  profit: number;
  perDay: number;
  /** Ankunftstag je Halt samt Löschen. */
  arrive: number[];
  late: number;
  via: number;
}

/** Reihenfolge der Häfen mit dem kürzesten Weg. */
export function orderStops(from: number, stops: readonly number[], mask: number): number[] {
  if (stops.length < 2) return [...stops];
  if (stops.length <= 5) {
    let best: number[] = [];
    let min = Infinity;
    const walk = (at: number, rest: readonly number[], path: number[], nm: number): void => {
      if (nm >= min) return;
      if (!rest.length) {
        min = nm;
        best = path;
        return;
      }
      for (const r of rest) walk(r, rest.filter((x) => x !== r), [...path, r], nm + portDistance(at, r, mask));
    };
    walk(from, stops, [], 0);
    return best;
  }
  const out: number[] = [];
  let rest = [...stops];
  let at = from;
  while (rest.length) {
    const here = at;
    rest.sort((a, b) => portDistance(here, a, mask) - portDistance(here, b, mask));
    at = rest[0];
    out.push(at);
    rest = rest.slice(1);
  }
  return out;
}

/** Spielregel, die nur für den Spieler gilt. */
export const ruleOf = (g: GameState, owner: number, rule: 'upkeep' | 'fees' | 'supply'): number => (owner === 0 ? g.difficulty[rule] : 1);

/** Tägliche Kosten eines Schiffes samt Kapitän, ohne Treibstoff. */
export function dailyCost(g: GameState, ship: Ship): number {
  const c = g.companies[ship.owner];
  const cap = captainOf(g, ship);
  const flag = c.flag === 2 ? 0.72 : c.flag === 1 ? 0.86 : 1;
  const year = yearNow(g);
  return (opexPerDay(ship.spec, year) * ageBurden(year - ship.built) * flag + (cap ? captainWage(cap, year) : 0)) * ruleOf(g, ship.owner, 'upkeep');
}
export const captainWage = (c: Captain, year: number): number => Math.round([0, 18, 34, 78][c.zone] * (0.8 + (c.nav + c.trade) / 250) * (c.trait === 'pechvogel' ? 0.6 : 1) * curve(WAGES, year));

/** Treibstoffkosten für eine Strecke. */
export function fuelCost(g: GameState, ship: Ship, nm: number, mode: SpeedMode = ship.speed): number {
  const v = ship.spec.speed * SPEED_FACTOR[mode];
  const cap = captainOf(g, ship);
  const thrift = cap?.trait === 'sparsam' ? 0.91 : 1;
  const wear = 1 + (100 - ship.cond) * 0.0015;
  return burnPerDay(ship.spec, ship.built, v) * (nm / (24 * v)) * engineFuel(g, ship.spec) * thrift * wear;
}

/** Kalkuliert eine Reise mit den Posten an Bord und den gewählten Angeboten. */
export function estimate(g: GameState, ship: Ship, offers: readonly { good: number; tons: number; to: number; pay: number; due: number }[], stops: readonly number[], mode: SpeedMode = ship.speed): Estimate {
  const mask = maskOf(g, ship);
  const v = knotsOf(g, ship, mode) * 24;
  const lots: { good: number; tons: number; to: number; pay: number; due: number }[] = [...ship.lots.filter((l) => l.to >= 0), ...offers];
  let clock = today(g) + ship.work;
  let port = ship.work;
  for (const o of offers) {
    const d = handleDays(g, ship, o.good, o.tons, ship.port);
    clock += d;
    port += d;
  }
  let at = ship.port;
  let nm = 0;
  let sea = 0;
  let fees = 0;
  let canal = 0;
  let via = 0;
  let revenue = 0;
  let late = 0;
  const arrive: number[] = [];
  for (const s of stops) {
    const d = portDistance(at, s, mask);
    nm += d;
    sea += d / v;
    clock += d / v + 0.35;
    port += 0.35;
    const bits = portVia(at, s, mask);
    via |= bits;
    canal += toll(g, ship, bits);
    fees += callFee(g, ship, s);
    for (const l of lots) {
      if (l.to !== s) continue;
      const h = handleDays(g, ship, l.good, l.tons, s);
      clock += h;
      port += h;
      const over = Math.max(0, clock - l.due);
      if (over > 0.5) late = Math.max(late, over);
      revenue += l.pay * latePay(over);
    }
    arrive.push(clock);
    at = s;
  }
  const fuel = fuelCost(g, ship, nm, mode);
  const days = sea + port;
  const opex = days * dailyCost(g, ship);
  const profit = revenue - fuel - opex - fees - canal;
  return { stops: [...stops], nm, seaDays: sea, portDays: port, days, revenue, fuel, opex, fees, canal, profit, perDay: days > 0 ? profit / days : 0, arrive, late, via };
}

/** Anteil der Fracht bei Verspätung. */
export const latePay = (days: number): number => (days < 0.5 ? 1 : clamp(1 - 0.06 * days, 0.25, 1));

export function callFee(g: GameState, ship: Ship, port: number): number {
  const off = officeAt(g.companies[ship.owner], port);
  const bond = ship.owner === 0 ? 1 - g.ports[port].bond * 0.0022 : 1;
  const year = yearNow(g);
  return portFee(ship.spec.tdw, portSize(port, year), year) * (off ? 1 - off.level * 0.12 : 1) * bond * ruleOf(g, ship.owner, 'fees');
}
/** Kanalgebühren für eine Strecke. */
export const toll = (g: GameState, ship: Ship, via: number): number => canalFee(via, ship.spec.tdw, yearNow(g)) * ruleOf(g, ship.owner, 'fees');

// ---------------------------------------------------------------- Laden, Ablegen, Ankommen

/** Nimmt ein Angebot oder einen Teil davon an Bord. Gibt die Tonnen zurück. */
export function loadOffer(g: GameState, ship: Ship, offer: Offer): number {
  const port = g.ports[ship.port];
  const at = port.offers.indexOf(offer);
  if (at < 0 || !carries(ship.spec, offer.good)) return 0;
  const room = freeSpace(ship);
  const unit = spaceFor(ship.spec, offer.good, 1);
  let tons = offer.tons;
  if (tons * unit > room + 0.5) {
    if (!offer.split) return 0;
    tons = Math.floor(room / unit);
    if (tons < Math.min(50, offer.tons * 0.1)) return 0;
  }
  const part = tons / offer.tons;
  const pay = Math.round(offer.pay * part);
  if (part > 0.97) port.offers.splice(at, 1);
  else {
    offer.tons -= tons;
    offer.pay -= pay;
  }
  const h = handleDays(g, ship, offer.good, tons, ship.port);
  ship.work += h;
  ship.lots.push({ good: offer.good, tons, from: ship.port, to: offer.to, pay, due: offer.due, cost: 0, tag: offer.tag, ref: offer.ref, day: today(g), ...(offer.note ? { note: offer.note } : {}) });
  return tons;
}

/** Legt nach getaner Hafenarbeit in Richtung `to` ab. */
export function sail(g: GameState, ship: Ship, to: number): string {
  if (ship.state !== 'idle') return 'Das Schiff ist beschäftigt.';
  if (to === ship.port) return 'Das Schiff liegt schon dort.';
  const mask = maskOf(g, ship);
  const nm = portDistance(ship.port, to, mask);
  if (!Number.isFinite(nm)) return 'Dorthin führt gerade kein Seeweg.';
  const why = whyNot(g, ship, to, today(g) + ship.work + nm / (knotsOf(g, ship) * 24));
  if (why) return why;
  ship.next = to;
  ship.work = Math.max(ship.work, 0.05);
  ship.workTotal = ship.work;
  ship.state = 'work';
  return '';
}

function launch(g: GameState, ship: Ship): void {
  const to = ship.next;
  const mask = maskOf(g, ship);
  const nm = portDistance(ship.port, to, mask);
  if (!Number.isFinite(nm)) {
    ship.state = 'wait';
    ship.until = today(g) + 1;
    return;
  }
  ship.nodes = routeNodes(ship.port, to, mask);
  ship.total = track(ship.nodes).total;
  ship.done = 0;
  ship.dest = to;
  ship.next = -1;
  ship.work = 0;
  ship.state = 'sea';
  // In Zeitcharter zahlt der Charterer Treibstoff, Kanäle und Hafengeld.
  if (ship.mode !== 'charter') {
    const canal = toll(g, ship, portVia(ship.port, to, mask));
    spend(g, ship, 'treibstoff', fuelCost(g, ship, nm));
    if (canal) spend(g, ship, 'hafen', canal);
  }
  if (ship.owner === 0) emit({ kind: 'sail', ship: ship.id, port: ship.port, value: nm });
}

/** Ausgabe, die dem Schiff zugerechnet wird. */
export function spend(g: GameState, ship: Ship, key: LedgerKey, amount: number): void {
  book(g, ship.owner, key, -amount);
  ship.spent += amount;
  ship.months[ship.months.length - 1] -= amount;
}
export function earn(g: GameState, ship: Ship, key: LedgerKey, amount: number): void {
  book(g, ship.owner, key, amount);
  ship.earned += amount;
  ship.months[ship.months.length - 1] += amount;
}

const tmp: Position = { lon: 0, lat: 0, course: 0 };
export function shipPosition(ship: Ship, out: Position = tmp, extra = 0): Position {
  if (ship.state === 'sea' && ship.nodes.length > 1) return positionAt(track(ship.nodes), Math.min(ship.total, ship.done + extra), out);
  const p = PORTS[ship.port];
  out.lon = p.lon;
  out.lat = p.lat;
  out.course = 0;
  return out;
}

/** Rückmeldungen, die über das Schiff hinausgehen, setzt `game.ts` ein. */
export const hooks: {
  idle: (g: GameState, ship: Ship) => void;
  delivered: (g: GameState, ship: Ship, lot: Lot, late: number, pay: number) => void;
  arrived: (g: GameState, ship: Ship) => void;
} = { idle: () => {}, delivered: () => {}, arrived: () => {} };

function arrive(g: GameState, ship: Ship): void {
  ship.port = ship.dest;
  ship.dest = -1;
  ship.nodes = [];
  ship.done = 0;
  ship.trips++;
  ship.state = 'work';
  if (ship.mode !== 'charter') spend(g, ship, 'hafen', callFee(g, ship, ship.port));
  let w = 0.35;
  for (const l of ship.lots) if (l.to === ship.port) w += handleDays(g, ship, l.good, l.tons, ship.port);
  ship.work = w;
  ship.workTotal = w;
  ship.next = -1;
  hooks.arrived(g, ship);
}

function deliver(g: GameState, ship: Ship): void {
  const now = today(g);
  const here = ship.lots.filter((l) => l.to === ship.port);
  if (!here.length) return;
  ship.lots = ship.lots.filter((l) => l.to !== ship.port);
  const cap = captainOf(g, ship);
  let sum = 0;
  for (const l of here) {
    const over = Math.max(0, now - l.due - (cap?.trait === 'puenktlich' ? 1 : 0));
    let pay = l.pay * latePay(over);
    const gd = GOODS[l.good];
    if (gd.fresh) {
      const age = now - l.day;
      const cold = gd.cls === 'K' && ship.cond < 60 ? 1.25 : 1;
      if (age * cold > gd.fresh) pay *= clamp(1 - (age * cold - gd.fresh) * 0.03, 0.3, 1);
    }
    if (l.tag !== 'linie') pay *= ship.owner === 0 ? g.difficulty.pay : 1;
    if (l.tag === 'heiss' && ship.owner === 0 && chance(g, (cap?.trait === 'schlitzohr' ? 0.1 : 0.24) * (0.6 + g.difficulty.risk * 0.4))) {
      customs(g, ship, l, pay);
      continue;
    }
    earn(g, ship, 'fracht', pay);
    sum += pay;
    hooks.delivered(g, ship, l, over, pay);
  }
  if (sum > 0 && ship.owner === 0) emit({ kind: 'pay', ship: ship.id, port: ship.port, value: sum });
}

/** Der Zoll findet, was nicht in den Papieren steht. */
function customs(g: GameState, ship: Ship, lot: Lot, pay: number): void {
  const fine = Math.round((pay * 1.3) / 10) * 10;
  spend(g, ship, 'sonstiges', fine);
  addRep(g, 0, -8);
  const p = g.ports[ship.port];
  p.bond = Math.max(0, p.bond - 15);
  news(g, 'schiff', -1, `Zoll beschlagnahmt Ladung der ${ship.name}`, `Unter „${lot.note ?? GOODS[lot.good].name}“ lag etwas ganz anderes. Keine Fracht, dafür ${fine.toLocaleString('de-DE')} Dollar Strafe.`, { ship: ship.id, port: ship.port });
  shipLog(g, ship, 'Vom Zoll erwischt.');
  emit({ kind: 'bad', ship: ship.id, port: ship.port, value: -fine });
}

function workDone(g: GameState, ship: Ship): void {
  deliver(g, ship);
  ship.work = 0;
  if (ship.next >= 0) launch(g, ship);
  else {
    ship.state = 'idle';
    hooks.idle(g, ship);
  }
}

/** Ein Schritt von drei Stunden für alle Schiffe. */
export function tickShips(g: GameState): void {
  const now = today(g);
  const dt = 1 / TICKS_PER_DAY;
  for (const s of g.ships) {
    if (s.state === 'sea') {
      let v = knotsOf(g, s) * 24 * dt;
      if (s.storm > now - 0.5) v *= 0.55;
      s.done += v;
      s.nm += v;
      const cap = captainOf(g, s);
      if (cap) cap.nm += v;
      if (s.owner === 0) g.totals.nm += v;
      if (s.done >= s.total) arrive(g, s);
    } else if (s.state === 'work') {
      if (isShut(g, s.port)) continue;
      s.work -= dt;
      if (s.work <= 0) workDone(g, s);
    } else if (s.state === 'repair') {
      if (now >= s.until) {
        s.state = 'idle';
        hooks.idle(g, s);
      }
    } else if (s.state === 'wait' && now >= s.until) {
      if (s.next >= 0) launch(g, s);
      else {
        s.state = 'idle';
        hooks.idle(g, s);
      }
    }
  }
}

/** Leitet Schiffe um, deren Weg durch eine frisch gesperrte Durchfahrt führt. */
export function reroute(g: GameState): number {
  let n = 0;
  for (const s of g.ships) {
    if (s.state !== 'sea') continue;
    const mask = maskOf(g, s);
    const tr = track(s.nodes);
    let k = tr.at.findIndex((nm) => nm > s.done);
    if (k < 0) continue;
    // Führt der restliche Weg noch durch eine Sperre?
    const rest = s.nodes.slice(k);
    const ids = rest.map((i) => NODES[i].id);
    const blocked = (g.shut.suez && ids.includes('portsaid') && ids.includes('suez')) || (g.shut.panama && ids.includes('colon') && ids.includes('panaS'));
    if (!blocked) continue;
    const next = s.nodes[k];
    const tail = routeNodes(next, s.dest, mask);
    s.nodes = [...s.nodes.slice(0, k), ...tail];
    s.total = track(s.nodes).total;
    n++;
    if (s.owner === 0) shipLog(g, s, 'Neuer Kurs wegen gesperrter Durchfahrt.');
  }
  return n;
}

/** Merkt sich die Preise, die ein Schiff vor Ort sieht. */
export function reportPrices(g: GameState, ship: Ship): void {
  if (ship.owner === 0) lookAtPort(g, ship.port);
}

