import { GOODS, type CargoClass } from './data/goods.ts';
import { PORTS } from './data/ports.ts';
import { draftOf, handlingRate, SHIP_CLASS } from './data/ships.ts';
import { carries, hasBox, iced, isShut, officeAt, portDraft, portFee, portSize, portSpeed, today, yearNow } from './market.ts';
import { PORT_COUNT, portDistance, portVia } from './routes.ts';
import type { Captain, GameState, Offer, Ship } from './types.ts';
import { gauss } from './util.ts';
import { captainOf, dailyCost, estimate, fuelCost, knotsOf, latePay, maskOf, orderStops, ruleOf, toll, type Estimate } from './voyage.ts';

export interface Plan {
  /** Hafen, in dem geladen wird. Weicht er vom Liegeplatz ab, geht es erst leer dorthin. */
  at: number;
  offers: Offer[];
  to: number;
  stops: number[];
  perDay: number;
  profit: number;
}

/** Häfen, die das Schiff zurzeit anlaufen darf. */
export function reachable(g: GameState, ship: Ship): boolean[] {
  const year = yearNow(g);
  const cap = captainOf(g, ship);
  const zone = Math.min(cap?.zone ?? 0, SHIP_CLASS[ship.spec.cls].maxZone);
  const draft = draftOf(ship.spec.tdw) - 0.25;
  const ice = ship.spec.extras.includes('eis');
  const box = ship.spec.cls === 'container' && !ship.spec.extras.includes('kraene');
  const soon = today(g) + 12;
  return PORTS.map((p, i) => p.zone <= zone && draft <= portDraft(i, year) && (ice || !p.ice || (!iced(g, i) && !iced(g, i, soon))) && (!box || hasBox(i, year)) && !isShut(g, i));
}

interface Quick {
  offers: Offer[];
  to: number;
  profit: number;
  days: number;
}

/**
 * Sucht für ein freies Schiff die beste Fahrt: Ladung von hier, oder leer zu
 * einem anderen Hafen und dort laden. `skill` von 0 bis 1 streut die Auswahl.
 */
export function bestPlan(g: GameState, ship: Ship, skill = 1, localOnly = false): Plan | null {
  const year = yearNow(g);
  const now = today(g);
  const ok = reachable(g, ship);
  const mask = maskOf(g, ship);
  const v = knotsOf(g, ship) * 24;
  const daily = dailyCost(g, ship);
  const perNm = fuelCost(g, ship, 1000) / 1000;
  const tdw = ship.spec.tdw;
  const isBox = ship.spec.cls === 'container';
  const isAuto = ship.spec.cls === 'auto';
  const fee = portFee(tdw, 3, year) * ruleOf(g, ship.owner, 'fees');
  const company = g.companies[ship.owner];
  const rates: Partial<Record<CargoClass, number>> = {};
  const rateFor = (cls: CargoClass): number => (rates[cls] ??= handlingRate(ship.spec, isBox ? 'S' : cls === 'A' && !isAuto ? 'S' : cls, year, isBox));
  const speedAt = new Float64Array(PORT_COUNT);
  for (let p = 0; p < PORT_COUNT; p++) if (ok[p]) speedAt[p] = (portSpeed(portSize(p, year)) * (1 + (officeAt(company, p)?.level ?? 0) * 0.13) * (isBox && !hasBox(p, year) ? 0.09 : 1)) / g.ports[p].queue;
  speedAt[ship.port] ||= portSpeed(portSize(ship.port, year));

  /** Beste Ladung ab einem Hafen zu genau einem Ziel. */
  const from = (p: number, wait: number): Quick[] => {
    const byDest = new Map<number, Offer[]>();
    for (const o of g.ports[p].offers) {
      if (!ok[o.to] || o.until < now + wait || !carries(ship.spec, o.good) || (ship.owner === 0 ? o.tag === 'heiss' : o.tag === 'rahmen')) continue;
      const l = byDest.get(o.to);
      if (l) l.push(o);
      else byDest.set(o.to, [o]);
    }
    const out: Quick[] = [];
    for (const [to, list] of byDest) {
      const unit = (o: Offer): number => (isAuto ? 1 : GOODS[o.good].stow);
      list.sort((a, b) => b.pay / (b.tons * unit(b)) - a.pay / (a.tons * unit(a)));
      let room = tdw;
      let work = 0.35;
      const nm = portDistance(p, to, mask);
      const sea = nm / v;
      let pay = 0;
      const take: Offer[] = [];
      for (const o of list) {
        const space = o.tons * unit(o);
        let part = 1;
        if (space > room) {
          if (!o.split || room < tdw * 0.05) continue;
          part = room / space;
        }
        const t = (o.tons * part * (GOODS[o.good].cls === 'A' && !isAuto ? 2 : 1)) / rateFor(GOODS[o.good].cls);
        const w = t / speedAt[p] + t / speedAt[to];
        const over = now + wait + work + w + sea - o.due;
        const get = o.pay * part * (over > 0.5 ? latePay(over) : 1);
        if (get < w * daily * 0.9) continue;
        room -= space * part;
        work += w;
        pay += get;
        take.push(o);
        if (room < tdw * 0.04) break;
      }
      if (!take.length) continue;
      const days = work + sea;
      const profit = pay - days * daily - nm * perNm - fee - toll(g, ship, portVia(p, to, mask));
      out.push({ offers: take, to, profit, days });
    }
    return out;
  };

  // Was ein Hafen als nächster Ausgangspunkt wert ist.
  const worth = new Float64Array(PORT_COUNT);
  const cache: (Quick[] | undefined)[] = [];
  for (let p = 0; p < PORT_COUNT; p++) {
    if (!ok[p] || p === ship.port) continue;
    const nm = portDistance(ship.port, p, mask);
    const q = from(p, localOnly ? 6 : nm / v);
    cache[p] = q;
    let best = -daily * 0.6;
    for (const x of q) best = Math.max(best, x.profit / x.days);
    worth[p] = best;
  }

  const H = 14 + Math.min(16, tdw / 4000);
  let best: Plan | null = null;
  let top = localOnly ? -Infinity : -daily * 0.45;
  const noise = (): number => 1 + gauss(g) * (1 - skill) * 0.3;
  const consider = (at: number, q: Quick, ballastNm: number): void => {
    const wait = ballastNm / v;
    const cost = ballastNm > 0 ? wait * daily + ballastNm * perNm + fee + toll(g, ship, portVia(ship.port, at, mask)) : 0;
    const days = wait + q.days;
    const profit = q.profit - cost;
    const score = ((profit + worth[q.to] * H) / (days + H)) * (skill < 1 ? noise() : 1);
    if (score > top) {
      top = score;
      best = { at, offers: q.offers, to: q.to, stops: [q.to], perDay: profit / days, profit };
    }
  };
  for (const q of from(ship.port, ship.work)) consider(ship.port, q, 0);
  if (!localOnly) {
    const reach = tdw < 3000 ? 1500 : tdw < 20_000 ? 4500 : tdw < 60_000 ? 9000 : 14_000;
    for (let p = 0; p < PORT_COUNT; p++) {
      const list = cache[p];
      if (!list?.length) continue;
      const nm = portDistance(ship.port, p, mask);
      if (nm > reach) continue;
      for (const q of list) consider(p, q, nm);
    }
  }
  if (!best) return null;
  const plan: Plan = best;
  // Restlichen Laderaum mit Ladung für Häfen am Weg füllen.
  if (plan.at === ship.port && skill > 0.35) addOnTheWay(g, ship, plan, ok);
  return plan;
}

/** Weiterfahrt mit Ladung an Bord: nächste Ziele in guter Reihenfolge, freien Raum unterwegs füllen. */
export function onwardPlan(g: GameState, ship: Ship): Plan | null {
  const rest = [...new Set(ship.lots.filter((l) => l.to >= 0).map((l) => l.to))];
  if (!rest.length) return null;
  const stops = orderStops(ship.port, rest, maskOf(g, ship));
  const est = estimate(g, ship, [], stops);
  const plan: Plan = { at: ship.port, offers: [], to: stops[0], stops, perDay: est.perDay, profit: est.profit };
  addOnTheWay(g, ship, plan, reachable(g, ship));
  return plan;
}

/** Ergänzt Ladung, deren Ziel ohne großen Umweg erreichbar ist. */
export function addOnTheWay(g: GameState, ship: Ship, plan: Plan, ok: readonly boolean[]): void {
  const mask = maskOf(g, ship);
  const space = (o: Offer): number => o.tons * (ship.spec.cls === 'auto' ? 1 : GOODS[o.good].stow);
  const held = ship.lots.filter((l) => l.to >= 0).map((l) => l.to);
  let free = ship.spec.tdw - plan.offers.reduce((a, o) => a + space(o), 0) - ship.lots.reduce((a, l) => a + l.tons * GOODS[l.good].stow, 0);
  if (free < ship.spec.tdw * 0.12) return;
  let est: Estimate = estimate(g, ship, plan.offers, plan.stops);
  const rest = g.ports[ship.port].offers.filter((o) => !plan.offers.includes(o) && ok[o.to] && carries(ship.spec, o.good) && space(o) <= free && o.tag !== 'heiss' && (ship.owner === 0 || o.tag !== 'rahmen')).sort((a, b) => b.pay - a.pay).slice(0, 9);
  for (const o of rest) {
    if (space(o) > free) continue;
    const offers = [...plan.offers, o];
    const aim = [...new Set([...held, ...offers.map((x) => x.to)])];
    if (aim.length > 3 && !plan.stops.includes(o.to)) continue;
    const stops = orderStops(ship.port, aim, mask);
    const e = estimate(g, ship, offers, stops);
    if (e.perDay > est.perDay * 1.02 && e.late < 1) {
      plan.offers = offers;
      plan.stops = stops;
      plan.to = stops[0];
      est = e;
      free -= space(o);
    }
  }
  plan.perDay = est.perDay;
  plan.profit = est.profit;
}

export interface Outlook {
  /** Erwarteter Gewinn je Tag in freier Fahrt. */
  perDay: number;
  /** Monate, bis der Preis verdient ist. Unendlich, wenn sich das Schiff nicht trägt. */
  months: number;
}

/** Kennung des gedachten Kapitäns auf Probefahrt. Echte Kennungen kommen nie so hoch. */
const PROBE = 1e9;

/** Schätzt, was ein Schiff zurzeit verdienen würde: Probefahrten aus mehreren Häfen am heutigen Markt. */
export function outlook(g: GameState, spec: Ship['spec'], built: number, cond: number, price: number): Outlook {
  const year = yearNow(g);
  const zone = SHIP_CLASS[spec.cls].maxZone;
  const deep = draftOf(spec.tdw) - 0.25;
  const starts = PORTS.map((_, i) => i)
    .filter((i) => PORTS[i].zone <= zone && !PORTS[i].ice && deep <= portDraft(i, year) && (spec.cls !== 'container' || hasBox(i, year)))
    .sort((a, b) => portSize(b, year) - portSize(a, year));
  const captain: Captain = { id: PROBE, name: '', female: false, zone, nm: 0, nav: 50, trade: 50, trait: 'glueck', born: 1900, face: 0, owner: 0, ship: -1, joined: 0, exam: 0 };
  const ship: Ship = {
    id: -77, owner: 0, name: '', spec, built, cond: Math.max(60, cond), state: 'idle', mode: 'hand', port: 0, dest: -1, nodes: [], total: 0, done: 0, work: 0, workTotal: 0, next: -1, until: 0, lots: [], speed: 1, captain: PROBE,
    line: -1, leg: 0, charterRate: 0, charterUntil: 0, nm: 0, trips: 0, earned: 0, spent: 0, months: [0], log: [], storm: -9, bought: 0, price: 0, hull: '',
  };
  g.captains.push(captain);
  let sum = 0;
  let n = 0;
  const step = Math.max(1, Math.floor(starts.length / 9));
  for (let i = 0; i < starts.length && n < 9; i += step) {
    ship.port = starts[i];
    const p = bestPlan(g, ship, 1);
    const idle = -dailyCost(g, ship);
    sum += p ? Math.min(p.perDay, idle * -9) : idle;
    n++;
  }
  g.captains.pop();
  // Auf dem Papier klappt immer alles. Wetter, Wartezeit und Werft kosten erfahrungsgemäß ein gutes Drittel.
  const best = n ? sum / n : 0;
  const perDay = best > 0 ? best * 0.62 - dailyCost(g, { ...ship, captain: -1 }) * 0.12 : best;
  return { perDay, months: perDay > 0 ? price / (perDay * 30.4) : Infinity };
}
