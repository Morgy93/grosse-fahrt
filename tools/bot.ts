import { bestPlan, onwardPlan, outlook } from '../src/sim/ai.ts';
import { acceptContract, openContracts } from '../src/sim/contracts.ts';
import { borrow, creditLimit, interestRate, mortgage, netWorth, repay, setOffice, officeCost } from '../src/sim/finance.ts';
import { ageOf, buyUsed, shipValue, canExam, canRepair, examCost, hire, hireCost, maxCond, newbuildPrice, orderShip, repair, repairCost, sellShip, startExam, yardMax, yardsNow } from '../src/sim/fleet.ts';
import { newGame, step, waiting, type NewGame } from '../src/sim/game.ts';
import { resolveEvent, viewEvent } from '../src/sim/events.ts';
import { has } from '../src/sim/goals.ts';
import { forecast, lineName, lineShips } from '../src/sim/lines.ts';
import { hasBox, portDraft, portSize, today, yearNow } from '../src/sim/market.ts';
import { dispatch, setMode } from '../src/sim/modes.ts';
import { PORTS } from '../src/sim/data/ports.ts';
import { SHIP_CLASS, type ShipClassId, type ShipSpec } from '../src/sim/data/ships.ts';
import type { Captain, GameState, Ship } from '../src/sim/types.ts';
import { curve, dateOf, TICKS_PER_DAY } from '../src/sim/util.ts';
import { bestCargo, buyGoods, ownLots, sellGoods } from '../src/sim/trade.ts';
import { captainOf, captainWage, loadOffer, sail } from '../src/sim/voyage.ts';

export interface BotStyle {
  /** Güte der Handauswahl von 0 bis 1. */
  skill: number;
  /** Ab so vielen Schiffen fahren die übrigen selbstständig. */
  hand: number;
  lines: boolean;
  builds: boolean;
  borrows: boolean;
  maxShips: number;
  /** Kauft auf eigene Rechnung, wo das mehr bringt als Fracht. Oder `immer`, solange überhaupt etwas zu verdienen ist. */
  trades?: boolean | 'immer';
}

export const STYLES: Record<string, BotStyle> = {
  geschickt: { skill: 1, hand: 3, lines: true, builds: true, borrows: true, maxShips: 30 },
  haendler: { skill: 1, hand: 3, lines: true, builds: true, borrows: true, maxShips: 30, trades: true },
  kraemer: { skill: 1, hand: 30, lines: false, builds: true, borrows: true, maxShips: 30, trades: 'immer' },
  tramp: { skill: 0.85, hand: 2, lines: false, builds: false, borrows: true, maxShips: 30 },
  vorsichtig: { skill: 0.6, hand: 2, lines: false, builds: true, borrows: false, maxShips: 20 },
  neuling: { skill: 0.3, hand: 2, lines: false, builds: false, borrows: true, maxShips: 12 },
};

export interface Sample {
  year: number;
  worth: number;
  cash: number;
  loan: number;
  ships: number;
  tdw: number;
  rep: number;
  rivals: number[];
}

const mine = (g: GameState): Ship[] => g.ships.filter((s) => s.owner === 0);

/** Zu alt oder seit über einem Jahr im Minus. */
const tired = (g: GameState, s: Ship): boolean => ageOf(g, s) > 27 || (today(g) - s.bought > 500 && s.months.reduce((a, x) => a + x, 0) < 0);

function order(g: GameState, s: Ship, b: BotStyle): void {
  const me = g.companies[0];
  const cap = captainOf(g, s);
  if (!cap) return;
  for (const l of [...ownLots(s)]) sellGoods(g, s, l.good, l.tons);
  if (canExam(cap) && SHIP_CLASS[s.spec.cls].maxZone > cap.zone && me.cash > examCost(cap.zone, yearNow(g)) * 1.6 && !startExam(g, cap)) return;
  if (s.cond < Math.min(62, maxCond(ageOf(g, s)) - 8) && canRepair(g, s.port, s.spec.tdw) && me.cash > repairCost(g, s, maxCond(ageOf(g, s))) * 1.2 && !repair(g, s)) return;
  // Ausgemusterte Schiffe gehen weg, bevor sie noch einmal auslaufen.
  if (tired(g, s) && !s.lots.length && mine(g).length > 2 && !sellShip(g, s, ageOf(g, s) > 27)) return;
  if (mine(g).filter((x) => x.mode === 'hand').length > b.hand && has(g, 'kapitaene')) {
    setMode(g, s, 'tramp');
    return;
  }
  const plan = onwardPlan(g, s) ?? bestPlan(g, s, b.skill);
  if (b.trades && has(g, 'handel') && !s.lots.length) {
    const c = bestCargo(g, s, s.port, undefined, me.cash * 0.8);
    if (c && c.perDay > (b.trades === 'immer' ? 0 : (plan?.perDay ?? 0))) {
      for (const x of c.items) buyGoods(g, s, x.good, x.tons);
      if (s.lots.length && !sail(g, s, c.to)) return;
    }
  }
  if (!plan) {
    s.state = 'wait';
    s.until = today(g) + 1;
    return;
  }
  if (plan.at === s.port) for (const o of plan.offers) loadOffer(g, s, o);
  if (sail(g, s, plan.at === s.port ? plan.stops[0] : plan.at)) {
    s.state = 'wait';
    s.until = today(g) + 1;
  }
}

/** Passender Kapitän: Patent reicht für das Schiff, danach zählt, was er für seine Heuer kann. */
function choose(g: GameState, cls: ShipClassId): Captain | undefined {
  const year = yearNow(g);
  const zone = Math.min(SHIP_CLASS[cls].maxZone, cls === 'kuemo' ? 2 : 3);
  const free = g.captains.filter((c) => c.owner < 0);
  const fit = free.filter((c) => c.zone >= Math.min(zone, 2));
  return (fit.length ? fit : free).sort((a, c) => (c.trade + c.nav + 60) / (captainWage(c, year) + 25) - (a.trade + a.nav + 60) / (captainWage(a, year) + 25))[0];
}

/** Ergebnis der eigenen Schiffe in den letzten drei vollen Monaten. */
const recent = (g: GameState): number => mine(g).reduce((a, s) => a + s.months.slice(-4, -1).reduce((x, y) => x + y, 0), 0);

/** Rendite eines Gebrauchtschiffs nach Bauchgefühl: jung, groß, günstig. */
function shop(g: GameState, b: BotStyle): void {
  if (!has(g, 'markt') || mine(g).length + g.orders.filter((o) => o.owner === 0).length >= b.maxShips) return;
  const me = g.companies[0];
  const year = yearNow(g);
  // Wer gerade draufzahlt oder rostet, kauft nicht noch mehr davon.
  const fleet = mine(g);
  if (fleet.length > 1 && recent(g) < fleet.reduce((a, s) => a + s.spec.tdw, 0) * 0.4) return;
  if (fleet.filter((s) => s.cond < 52).length > fleet.length * 0.25) return;
  const worn = fleet.reduce((a, s) => a + repairCost(g, s, Math.max(s.cond, Math.min(80, maxCond(ageOf(g, s))))), 0);
  const reserve = 6000 + worn * 0.6 + fleet.reduce((a, s) => a + s.spec.tdw * 1.1 + 1500, 0);
  // Bis zu drei Vierteln dessen, was die Bank samt dem neuen Schiff geben würde.
  const credit = (value: number): number => (b.borrows ? Math.max(0, mortgage(g, value) - creditLimit(g, 0, value) * 0.25) : 0);
  const room = credit(0);
  const budget = me.cash + room - reserve;
  const top = Math.max(1, ...g.captains.filter((c) => c.owner === 0).map((c) => c.zone));
  const zoneOk = (cls: ShipClassId): boolean => cls === 'kuemo' || top >= 2;
  // Ein neues Schiff soll die Reederei spürbar voranbringen, sonst wird lieber gespart.
  const least = fleet.length > 3 ? netWorth(g, 0) * 0.09 : 0;
  const best = g.used
    .filter((u) => u.price < me.cash + credit(u.price) - reserve && u.price > least && zoneOk(u.spec.cls) && year - u.built < 19 && u.cond > 45)
    .sort((a, c) => c.price - a.price)
    .slice(0, 5)
    .map((u) => {
      const v = b.skill > 0.4 ? outlook(g, u.spec, u.built, u.cond, u.price) : { perDay: u.spec.tdw, months: 20 };
      // Viele Schiffe derselben Art nehmen sich gegenseitig die Ladung weg.
      const crowd = 1 + fleet.filter((s) => s.spec.cls === u.spec.cls).length / (u.spec.cls === 'kuemo' ? 7 : 14);
      return { u, v: { perDay: v.perDay / crowd, months: v.months * crowd } };
    })
    .filter((x) => x.v.months < (b.borrows ? 42 : 34))
    .sort((a, c) => c.v.perDay - a.v.perDay)[0]?.u;
  if (best) {
    const zone = SHIP_CLASS[best.spec.cls].maxZone;
    const need = g.captains.filter((c) => c.owner === 0 && c.ship < 0 && !c.exam && c.zone >= Math.min(zone, 2));
    const cand = choose(g, best.spec.cls);
    if (!need.length && !cand) return;
    const s = buyUsed(g, 0, best, undefined, credit(best.price));
    if (typeof s === 'string') return;
    if (s.captain < 0 && cand && me.cash > hireCost(cand, year)) hire(g, 0, cand, s);
    return;
  }
  if (b.builds && has(g, 'werft') && budget > 2e6 * curve([1955, 1, 1980, 3, 2000, 8], year)) {
    const classes: ShipClassId[] = year < 1970 ? ['stueckgut', 'massengut', 'tanker'] : ['container', 'massengut', 'container', 'tanker'];
    const cls = classes[g.nextId % classes.length];
    if (g.lagged[SHIP_CLASS[cls].holds[0]] > 1.45) return;
    const yard = yardsNow(year).sort((a, c) => curve(a.price, year) - curve(c.price, year))[0];
    if (!yard) return;
    const hi = Math.min(yardMax(yard, cls, year), curve(SHIP_CLASS[cls].max, year));
    for (const f of [0.8, 0.5, 0.3, 0.15]) {
      const spec: ShipSpec = { cls, tdw: Math.round((hi * f) / 500) * 500, speed: curve(SHIP_CLASS[cls].speed[1], year), engine: year > 2030 ? 'methanol' : year > 1984 ? 'diesel2' : 'diesel', extras: cls === 'tanker' && year > 1990 ? ['doppel'] : [], quality: 1 };
      if (spec.tdw < curve(SHIP_CLASS[cls].min, year)) continue;
      const price = newbuildPrice(g, spec, yard);
      if (price * 0.75 > budget || (cls !== 'container' && outlook(g, spec, year, 100, price).months > 110)) continue;
      if (price * 0.3 > me.cash) borrow(g, Math.min(room, price * 0.3 - me.cash + reserve));
      orderShip(g, 0, '', spec, yard);
      return;
    }
  }
}

function manage(g: GameState, b: BotStyle): void {
  const me = g.companies[0];
  const year = yearNow(g);
  // Übergabe von Neubauten absichern
  for (const o of g.orders) if (o.owner === 0 && o.ready <= today(g) + 3 && me.cash < o.price - o.paid) borrow(g, Math.min(creditLimit(g, 0) - me.loan, o.price - o.paid - me.cash + 1000));
  if (me.cash < 0) {
    const room = creditLimit(g, 0) - me.loan;
    if (room > 1000) borrow(g, Math.min(room, -me.cash + 5000));
    // Reicht der Kredit nicht, geht das Schiff mit der schwächsten Rendite.
    if (me.cash < 0 && mine(g).length > 1) {
      const weak = mine(g).filter((s) => s.mode !== 'charter').sort((a, c) => a.months.reduce((x, y) => x + y, 0) / shipValue(g, a) - c.months.reduce((x, y) => x + y, 0) / shipValue(g, c))[0];
      if (weak) {
        if (weak.mode !== 'hand') setMode(g, weak, 'hand');
        if (weak.state === 'wait') weak.state = 'idle';
        if (weak.state === 'idle' && !weak.lots.length) sellShip(g, weak, false);
      }
    }
  }
  const reserve = 8000 + mine(g).reduce((a, s) => a + s.spec.tdw * 1.6 + 2500, 0);
  if (me.loan > 0 && me.cash > reserve * 1.6 && interestRate(g, me) > 0.02) repay(g, Math.min(me.loan, me.cash - reserve * 1.5));
  for (const s of mine(g)) {
    if (s.captain < 0) {
      const own = g.captains.find((c) => c.owner === 0 && c.ship < 0 && !c.exam);
      const cand = choose(g, s.spec.cls);
      if (own && s.state !== 'sea') {
        own.ship = s.id;
        s.captain = own.id;
      } else if (cand && me.cash > hireCost(cand, year)) hire(g, 0, cand, s);
    }
    const small = mine(g).length > b.maxShips * 0.7 && shipValue(g, s) < netWorth(g, 0) * 0.006;
    if ((tired(g, s) || small) && mine(g).length > 2) {
      if ((s.state === 'idle' || s.state === 'wait') && !s.lots.length) {
        s.state = 'idle';
        sellShip(g, s, ageOf(g, s) > 27);
      } else if (s.mode === 'tramp' || s.mode === 'linie') setMode(g, s, 'hand');
    }
  }
  if (has(g, 'kontore') && me.offices.length < 6 && me.cash > officeCost(me.home, 1, year) * 6) {
    const busy = PORTS.map((_, i) => i).filter((i) => g.ports[i].visits > 3 && !me.offices.some((o) => o.port === i)).sort((a, c) => g.ports[c].visits - g.ports[a].visits)[0];
    if (busy !== undefined && officeCost(busy, 1, year) * 6 < me.cash) setOffice(g, 0, busy);
  }
  if (b.lines && has(g, 'linien')) lines(g);
  for (const c of openContracts(g)) if (!c.supply && b.skill > 0.8 && mine(g).filter((s) => s.mode === 'tramp').length >= 3) acceptContract(g, c.id);
}

function lines(g: GameState): void {
  const year = yearNow(g);
  for (const cls of ['container', 'stueckgut'] as const) {
    const spare = mine(g).filter((s) => s.spec.cls === cls && s.mode === 'tramp' && ageOf(g, s) < 22);
    if (spare.length < 2) continue;
    const pair = spare.slice(0, 2);
    const own = g.lines.filter((l) => l.owner === 0);
    // Schwache Linien auflösen
    for (const l of own) if (l.months.length > 9 && l.months.slice(-6).reduce((a, x) => a + x, 0) < 0) {
      for (const s of lineShips(g, l)) setMode(g, s, 'tramp');
      g.lines = g.lines.filter((x) => x !== l);
    }
    const ports = PORTS.map((_, i) => i).filter((i) => portSize(i, year) > 2.4 && (cls !== 'container' || hasBox(i, year)) && portDraft(i, year) > 8);
    let best: number[] | null = null;
    let top = 0;
    for (let n = 0; n < 80; n++) {
      const stops: number[] = [];
      while (stops.length < 3 + (n % 3)) {
        const p = ports[Math.floor((Math.sin(n * 91.7 + stops.length * 13.3 + g.t) * 0.5 + 0.5) * ports.length) % ports.length];
        if (stops.includes(p)) {
          const q = ports[(ports.indexOf(p) + 1 + stops.length) % ports.length];
          if (stops.includes(q)) break;
          stops.push(q);
        } else stops.push(p);
      }
      if (stops.length < 3) continue;
      const f = forecast(g, 0, stops, pair, 1);
      if (!f.problems.length && f.profit > top) {
        top = f.profit;
        best = stops;
      }
    }
    if (!best) continue;
    const line = { id: g.nextId++, owner: 0, name: lineName(best, year), stops: best, speed: 1 as const, pool: {}, since: today(g), earned: 0, months: [] };
    g.lines.push(line);
    for (const s of pair) {
      if (s.lots.length) continue;
      setMode(g, s, 'linie', line.id);
    }
  }
}

/** Kluge Eröffnung: die Hälfte der Flotte auf dem Gipfel des Marktes verkaufen und tilgen. */
export function sellHigh(g: GameState, names: readonly string[]): void {
  for (const n of names) {
    const s = mine(g).find((x) => x.name === n);
    if (s) sellShip(g, s, false);
  }
  repay(g, Math.max(0, g.companies[0].cash * 0.8));
}

export function play(o: Partial<NewGame> & { seed: number }, b: BotStyle, until: number, sample: (g: GameState) => void, open: (g: GameState) => void = () => {}): GameState {
  const g = newGame({ mode: 'kampagne', level: 'normal', name: 'Testreederei', livery: { pattern: 1, a: '#000', b: '#fff', c: '#000', symbol: 1, hull: '#000' }, home: 'emden', ...o });
  let day = -1;
  open(g);
  while (yearNow(g) < until && (g.over === 0 || g.over === 3)) {
    step(g);
    if (g.pending.length) {
      for (const e of [...g.pending]) {
        const v = viewEvent(g, e);
        const n = v ? v.options.findIndex((x) => x.can) : 0;
        resolveEvent(g, e.id, Math.max(0, n));
      }
    }
    for (const s of waiting(g)) order(g, s, b);
    const d = Math.floor(g.t / TICKS_PER_DAY);
    if (d !== day) {
      day = d;
      if (d % 5 === 0) shop(g, b);
      if (d % 10 === 0) manage(g, b);
      if (dateOf(d).d === 1) sample(g);
    }
  }
  return g;
}

export const snapshot = (g: GameState): Sample => {
  const s = mine(g);
  return { year: yearNow(g), worth: netWorth(g, 0), cash: g.companies[0].cash, loan: g.companies[0].loan, ships: s.length, tdw: s.reduce((a, x) => a + x.spec.tdw, 0), rep: g.companies[0].rep, rivals: g.companies.slice(1).map((c) => (c.alive ? netWorth(g, c.id) : 0)) };
};
export { dispatch };
