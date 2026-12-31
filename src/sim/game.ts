import { tradeCapital } from './data/aims.ts';
import { GOOD_INDEX, GOODS } from './data/goods.ts';
import { HISTORY } from './data/history.ts';
import { difficultyOf, type Level } from './data/levels.ts';
import { PORT_INDEX, PORTS, portName, type Zone } from './data/ports.ts';
import { SCENARIOS, type Scenario, type StartShip } from './data/scenarios.ts';
import { ENGINE, SHIP_CLASS, type ShipSpec } from './data/ships.ts';
import { dailyContracts, creditContract } from './contracts.ts';
import { dailyEvents, money } from './events.ts';
import { bailiff, bailiffPick, emptyLedger, monthlyFinance, mortgage, netWorth, operating, recordMonth } from './finance.ts';
import { ageOf, assignCaptain, dailyCaptains, dailyUsed, deliverOrders, makeCaptain, makeShip, makeUsed, wear } from './fleet.ts';
import { award, checkFeatures, checkMilestones, FEATURES, MILESTONES, progressOf, scoreOf } from './goals.ts';
import { dailyLines, lineShips } from './lines.ts';
import { dailyMarket, iced, lookAtPort, maxTdw, portSize, RATE_HISTORY, seedMarket, today, TRADES, yearNow } from './market.ts';
import { COMMISSION, dispatch, LAID_COST } from './modes.ts';
import { monthlyRival, rivalGossip, rivalsArrive, foundRival, RIVALS } from './rivals.ts';
import { emit } from './signals.ts';
import { bestCargo } from './trade.ts';
import type { Difficulty, GameState, Goal, Livery, Ship } from './types.ts';
import { chance, clamp, curve, dateOf, dayOf, pick, randInt, randRange, TICKS_PER_DAY, yearOf } from './util.ts';
import { addRep, book, captainOf, captainWage, dailyCost, hooks, news, reroute, shipLog, spend, tickShips } from './voyage.ts';
import { dailyWeather, weatherOnShips } from './weather.ts';

/** 2: Preise richten sich nach der Entfernung. 3: acht weitere Waren. 4: freie Spielregeln. */
export const SAVE_VERSION = 4;

// ---------------------------------------------------------------- Neues Spiel

export interface NewGame {
  seed: number;
  /** `kampagne`, `handel`, `frei` oder die Kennung eines Szenarios. */
  mode: string;
  level: Level;
  /** Selbst gewählte Werte, nur bei der Stufe `eigen`. */
  difficulty?: Partial<Difficulty>;
  name: string;
  livery: Livery;
  /** Hafenkennung, bei Szenarien vorgegeben. */
  home?: string;
  shipName?: string;
  /** Freies Spiel und eigene Rechnung. */
  startYear?: number;
  goals?: readonly Goal[];
  /** Dauer in Jahren, 0 ohne Ende. Ohne Angabe läuft die Partie bis `lastYear`. */
  years?: number;
  /** Nur im freien Spiel. */
  capital?: 0 | 1 | 2;
}

export const DEFAULT_LIVERY: Livery = { pattern: 1, a: '#b01116', b: '#f6f1e4', c: '#1f2a33', symbol: 1, hull: '#1f2a33' };

/** Starthäfen der Kampagne mit ihrem Charakter. */
export const HOMES: readonly { port: string; text: string }[] = [
  { port: 'emden', text: 'Erz und Kohle, breite Emsmündung, viel Himmel. Später stehen hier Autos bis zum Horizont.' },
  { port: 'luebeck', text: 'Tor zur Ostsee. Kurze Wege zu Holz, Papier und Erz, im Winter mit Eis im Kalender.' },
  { port: 'bremerhaven', text: 'Fisch, Früchte und ein sehr langer Kai. Eines Tages wird er voller Kisten stehen.' },
];

/** Ende einer Partie ohne Ende. Der Tag steht im Spielstand, und dort gibt es kein Unendlich. */
const NEVER = 4_000_000;
export const hasEnd = (g: GameState): boolean => g.endDay < NEVER;
/** Bis hierher reicht die Zeitgeschichte. Wer spät beginnt, bekommt trotzdem 25 Jahre. */
export const lastYear = (start: number): number => Math.max(2035, start + 25);
const endOf = (start: number, years?: number): number => (years === undefined ? dayOf(lastYear(start), 11, 31) : years > 0 ? dayOf(start + years, 0, 3) : NEVER);

function blank(o: NewGame, startDay: number, endDay: number, mode: string): GameState {
  const { seed, level } = o;
  const year = yearOf(startDay);
  const zero = { S: 0, K: 0, B: 0, T: 0, G: 0, A: 0 };
  return {
    v: SAVE_VERSION, rng: seed | 0, seed, t: Math.round(startDay * TICKS_PER_DAY), startDay, endDay, mode, difficulty: difficultyOf(level, o.difficulty), level, nextId: 1,
    companies: [], ships: [], captains: [],
    ports: PORTS.map((_, i) => ({ offers: [], noise: TRADES[i].map(() => 0), press: TRADES[i].map(() => 0), seen: [], seenDay: -1, bond: 0, visits: 0, shutUntil: 0, shutWhy: '', queue: 1 })),
    lines: [], contracts: [], storms: [], used: [], orders: [], news: [], pending: [], effects: [],
    drift: { ...zero },
    lagged: Object.fromEntries(Object.entries(RATE_HISTORY).map(([k, c]) => [k, (curve(c, year) + curve(c, year - 0.7)) / 2])) as GameState['lagged'],
    shut: { suez: false, panama: false }, seenHistory: [], cooldown: {}, unlocked: [], milestones: {}, goals: [], over: 0, overText: '', stats: [], ledger: emptyLedger(),
    totals: { deliveries: 0, late: 0, tons: 0, nm: 0, lost: 0, portsSeen: 0, earned: 0, events: 0, sold: 0 },
    tutorial: -1, lesson: -1, opts: { autoPause: true, captainsDecide: true, autoDock: true },
  };
}

function addPlayer(g: GameState, o: NewGame, home: number, cash: number, loan: number, rep: number): void {
  g.companies.push({ id: 0, name: o.name.trim() || 'Reederei ohne Namen', livery: { ...o.livery }, style: '', home, cash, loan, rep, eco: 50, offices: [], insurance: 0, flag: 0, shares: [0], alive: true, founded: g.startDay, red: 0 });
}

function startShip(g: GameState, s: StartShip): Ship {
  const spec: ShipSpec = { cls: s.cls, tdw: s.tdw, speed: s.speed, engine: s.engine, extras: [...(s.extras ?? [])], quality: 1 };
  const ship = makeShip(g, 0, s.name, spec, s.built + 0.4, s.cond, PORT_INDEX[s.at], 0);
  const c = makeCaptain(g, SHIP_CLASS[s.cls].maxZone as Zone);
  c.owner = 0;
  c.joined = g.startDay;
  g.captains.push(c);
  assignCaptain(g, c, ship);
  return ship;
}

export function newGame(o: NewGame): GameState {
  const scenario = SCENARIOS.find((s) => s.id === o.mode);
  const g = scenario ? scenarioGame(o, scenario) : o.mode === 'frei' ? freeGame(o) : o.mode === 'handel' ? tradeGame(o) : campaign(o);
  for (let i = 0; i < 6; i++) g.captains.push(makeCaptain(g));
  g.captains.push(makeCaptain(g, 1));
  replayHistory(g);
  for (const r of RIVALS) if (r.from <= yearNow(g) && g.mode !== 'kueste') foundRival(g, r);
  if (g.mode === 'handel' || g.mode === 'frei') outgrow(g);
  for (let i = 0; i < 10; i++) {
    const u = makeUsed(g);
    if (u) g.used.push(u);
  }
  for (let i = 0; i < 2; i++) {
    const u = makeUsed(g, 'kuemo', true);
    if (u) g.used.push(u);
  }
  seedMarket(g);
  if (g.mode === 'kampagne') firstCargo(g);
  if (g.mode === 'handel') firstBargain(g);
  for (const s of g.ships) {
    if (s.owner === 0) {
      g.ports[s.port].visits++;
      lookAtPort(g, s.port);
    } else dispatch(g, s);
  }
  // Was der Start schon mitbringt, ist keine Leistung.
  if (g.mode !== 'kampagne') for (const m of MILESTONES) if (m.test(g)) g.milestones[m.id] = g.startDay;
  return g;
}

/** So viel größer als der Spieler sind die Mitbewerber mindestens, wenn er sich sein Startgeld aussucht. */
const LEAD = [5, 4, 3, 2.5, 2];
/** Wer mit viel Geld beginnt, soll nicht schon am ersten Tag die größte Reederei der Welt sein. */
function outgrow(g: GameState): void {
  const me = netWorth(g, 0);
  g.companies.slice(1).forEach((c, i) => (c.cash += Math.max(0, me * (LEAD[i] ?? 2) - netWorth(g, c.id))));
}

function campaign(o: NewGame): GameState {
  const g = blank(o, dayOf(1955, 0, 3), dayOf(2035, 11, 31), 'kampagne');
  const home = PORT_INDEX[o.home ?? 'emden'] ?? PORT_INDEX.emden;
  addPlayer(g, o, home, 9_000, 24_000, 34);
  g.tutorial = 0;
  const spec: ShipSpec = { cls: 'kuemo', tdw: 480, speed: 9, engine: 'diesel', extras: [], quality: 1 };
  const ship = makeShip(g, 0, o.shipName?.trim() || 'Trude', spec, 1938.3, 64, home, 0);
  shipLog(g, ship, 'Beim Skat gewonnen. Grand mit vieren.');
  const c = makeCaptain(g, 1);
  Object.assign(c, { name: 'Onno Behrends', female: false, nm: 3400, nav: 46, trade: 40, trait: 'mechaniker', born: 1912, owner: 0, joined: g.startDay, face: 4711 });
  g.captains.push(c);
  assignCaptain(g, c, ship);
  return g;
}

/** Zum Einstieg liegt im Heimathafen sicher eine passende Ladung. */
function firstCargo(g: GameState): void {
  const home = g.ships[0].port;
  const target: Record<string, [string, string, number]> = { emden: ['kohle', 'goeteborg', 420], luebeck: ['maschinen', 'stockholm', 210], bremerhaven: ['stahl', 'kopenhagen', 400] };
  const [good, to, tons] = target[PORTS[home].id] ?? target.emden;
  const day = today(g);
  g.ports[home].offers.unshift({ id: g.nextId++, good: GOOD_INDEX[good as keyof typeof GOOD_INDEX], tons, from: home, to: PORT_INDEX[to], pay: 3400, due: Math.round(day + 24), until: Math.round(day + 40), tag: '', split: false, ref: 0 });
}

const CAPITAL = [0.35, 1, 3.2];
/** Startgeld im freien Spiel, passend zum Preisniveau der Zeit. */
export const freeCapital = (year: number, size: 0 | 1 | 2): number => Math.round((curve([1955, 1.6e6, 1970, 3.2e6, 1985, 1.1e7, 2005, 3.4e7, 2030, 4.4e7], year) * CAPITAL[size]) / 1e5) * 1e5;

function freeGame(o: NewGame): GameState {
  const y = clamp(Math.round(o.startYear ?? 1960), 1955, 2030);
  const g = blank(o, dayOf(y, 0, 3), endOf(y, o.years), 'frei');
  addPlayer(g, o, PORT_INDEX[o.home ?? 'hamburg'] ?? PORT_INDEX.hamburg, freeCapital(y, o.capital ?? 1), 0, 45);
  for (const zone of [1, 2, 3] as const) {
    const c = makeCaptain(g, zone);
    c.owner = 0;
    c.joined = g.startDay;
    g.captains.push(c);
  }
  g.goals = (o.goals ?? []).map((x) => ({ ...x }));
  g.unlocked = FEATURES.map((f) => f.id);
  return g;
}

/** Der Frachter für den Anfang: acht Jahre alt und so groß, wie es die Zeit und der Heimathafen hergeben. */
export function tradeShip(year: number, home: number): { spec: ShipSpec; built: number } {
  const built = year - 8;
  const tdw = Math.min(curve([1955, 10_000, 1965, 12_000, 1975, 14_000, 1995, 15_000, 2025, 17_000], year), maxTdw(home, year) * 0.97);
  const speed = Math.round(curve(SHIP_CLASS.stueckgut.speed[1], built) * 2) / 2;
  return { built, spec: { cls: 'stueckgut', tdw: Math.floor(tdw / 100) * 100, speed, engine: built < 1955 ? 'dampf' : 'diesel', extras: PORTS[home].ice ? ['eis'] : [], quality: 1 } };
}

/** Auf eigene Rechnung: ein großer Frachter, Geld für die erste Ladung und alles offen. */
function tradeGame(o: NewGame): GameState {
  const y = clamp(Math.round(o.startYear ?? 1995), 1955, 2030);
  const home = PORT_INDEX[o.home ?? 'hamburg'] ?? PORT_INDEX.hamburg;
  const g = blank(o, dayOf(y, 0, 3), endOf(y, o.years), 'handel');
  addPlayer(g, o, home, tradeCapital(y), 0, 45);
  g.lesson = 0;
  const { spec, built } = tradeShip(y, home);
  startShip(g, { cls: spec.cls, tdw: spec.tdw, speed: spec.speed, engine: spec.engine, extras: spec.extras, name: o.shipName?.trim() || TRADE_SHIP, built, cond: 90, at: PORTS[home].id });
  g.goals = (o.goals ?? []).map((x) => ({ ...x }));
  g.unlocked = FEATURES.map((f) => f.id);
  return g;
}
export const TRADE_SHIP = 'Krämerseele';

/** Zum Einstieg ist im Heimathafen die Ware billig, mit der sich am meisten verdienen lässt. */
function firstBargain(g: GameState): void {
  const ship = g.ships.find((s) => s.owner === 0)!;
  const good = bestCargo(g, ship)?.items[0]?.good;
  const i = TRADES[ship.port].findIndex((t) => t.good === good);
  if (i >= 0) g.ports[ship.port].noise[i] = -2.5 * GOODS[TRADES[ship.port][i].good].noise;
}

function scenarioGame(o: NewGame, s: Scenario): GameState {
  const g = blank(o, dayOf(s.start[0], s.start[1] - 1, s.start[2]), dayOf(s.end[0], s.end[1] - 1, s.end[2]), s.id);
  addPlayer(g, o, PORT_INDEX[s.home], s.cash, s.loan, s.rep);
  for (const x of s.ships) startShip(g, x);
  for (const [port, level] of s.offices ?? []) g.companies[0].offices.push({ port: PORT_INDEX[port], level, since: g.startDay, store: {} });
  g.goals = s.goals.map((x) => ({ ...x }));
  g.unlocked = FEATURES.filter((f) => s.id !== 'kueste' || f.id !== 'boerse').map((f) => f.id);
  return g;
}

/** Holt die Zeitgeschichte bis zum Startdatum nach, ohne sie noch einmal zu melden. */
function replayHistory(g: GameState): void {
  for (const h of HISTORY) {
    const at = dayOf(h.at[0], h.at[1] - 1, h.at[2]);
    if (at >= g.startDay) continue;
    g.seenHistory.push(h.id);
    if (h.set?.suez !== undefined) g.shut.suez = h.set.suez;
    if (h.set?.panama !== undefined) g.shut.panama = h.set.panama;
    for (const [kind, key, factor, days] of h.fx ?? []) if (at + days > g.startDay) g.effects.push({ kind, key, factor, from: at, until: at + days });
    if (h.shut && at + h.shut[1] > g.startDay) {
      const p = g.ports[PORT_INDEX[h.shut[0]]];
      p.shutUntil = at + h.shut[1];
      p.shutWhy = h.shut[2];
    }
  }
}

// ---------------------------------------------------------------- Rückmeldungen aus der Fahrt

hooks.idle = (g, ship) => {
  if (ship.owner === 0) {
    lookAtPort(g, ship.port);
    if (ship.mode === 'hand') {
      emit({ kind: 'order', ship: ship.id, port: ship.port, value: 0 });
      return;
    }
  }
  dispatch(g, ship);
};

hooks.arrived = (g, ship) => {
  if (ship.owner !== 0) return;
  const p = g.ports[ship.port];
  if (!p.visits) g.totals.portsSeen++;
  p.visits++;
  p.bond = Math.min(100, p.bond + 0.6);
  lookAtPort(g, ship.port);
  shipLog(g, ship, `Angekommen in ${portName(PORTS[ship.port], yearNow(g))}.`);
  emit({ kind: 'arrive', ship: ship.id, port: ship.port, value: 0 });
};

hooks.delivered = (g, ship, lot, late, pay) => {
  if (ship.owner !== 0) return;
  const cap = captainOf(g, ship);
  g.totals.tons += lot.tons;
  g.totals.earned += pay;
  if (lot.tag === 'linie') {
    const line = g.lines.find((l) => l.id === lot.ref);
    if (line) line.earned += pay;
    addRep(g, 0, 0.05);
    return;
  }
  g.totals.deliveries++;
  if (ship.mode === 'tramp') spend(g, ship, 'betrieb', pay * COMMISSION);
  if (cap && g.totals.deliveries % 2 === 0) cap.trade = Math.min(100, cap.trade + 0.35);
  if (lot.tag === 'rahmen') creditContract(g, lot.ref, lot.tons);
  const bonus = cap?.trait === 'beliebt' ? 1.5 : 1;
  const weight = clamp(0.35 + Math.log10(Math.max(1, pay / 2500)) * 0.28, 0.25, 1.6);
  if (late < 0.5) {
    addRep(g, 0, (lot.tag === 'eilig' ? 1.1 : 0.55) * weight * bonus);
    for (const port of [lot.from, lot.to]) g.ports[port].bond = Math.min(100, g.ports[port].bond + 2.2 * weight * bonus);
    if (lot.note?.includes('Gudrun')) award(g, 'elefant');
  } else {
    g.totals.late++;
    addRep(g, 0, -Math.min(6, 0.8 + late * 0.35) * (lot.tag === 'eilig' ? 1.6 : 1));
    g.ports[lot.to].bond = Math.max(0, g.ports[lot.to].bond - 5);
    shipLog(g, ship, `${GOODS[lot.good].name} mit ${Math.ceil(late)} ${late > 1 ? 'Tagen' : 'Tag'} Verspätung geliefert.`);
  }
};

// ---------------------------------------------------------------- Zeitablauf

/** Ein Schritt von drei Stunden. */
export function step(g: GameState): void {
  g.t++;
  tickShips(g);
  if (g.t % 2 === 0) weatherOnShips(g, 0.25);
  if (g.t % TICKS_PER_DAY === 0) daily(g);
}

export function runDays(g: GameState, days: number): void {
  const end = g.t + Math.round(days * TICKS_PER_DAY);
  while (g.t < end && (g.over === 0 || g.over === 3)) step(g);
}

function daily(g: GameState): void {
  const now = today(g);
  history(g);
  dailyMarket(g);
  dailyUsed(g);
  dailyWeather(g);
  dailyLines(g);
  dailyContracts(g);
  portLife(g);
  for (const s of g.ships) {
    wear(g, s);
    spend(g, s, 'betrieb', dailyCost(g, s) * (s.state === 'laid' ? LAID_COST : 1));
    if (s.mode === 'charter' && now < s.charterUntil + 30 && s.charterRate) {
      book(g, s.owner, 'charter', s.charterRate);
      s.earned += s.charterRate;
      s.months[s.months.length - 1] += s.charterRate;
    }
    // Liegengebliebene Schiffe der Automatik bekommen jeden Tag eine neue Chance.
    if (s.state === 'idle' && s.mode !== 'hand' && captainOf(g, s)) dispatch(g, s);
  }
  for (const c of g.captains) if (c.owner === 0 && c.ship < 0) book(g, 0, 'betrieb', -captainWage(c, yearNow(g)) * 0.6);
  dailyCaptains(
    g,
    (c) => news(g, 'firma', 1, `${c.name} hat bestanden`, `Das Patent für die ${c.zone === 3 ? 'Große' : 'Mittlere'} Fahrt hängt jetzt gerahmt in der Kajüte.`, { ship: c.ship }),
    (c) => news(g, 'firma', 0, `${c.name} geht von Bord`, 'Ein Leben auf See, und zum Abschied einen Liegestuhl. Das Schiff braucht jemand Neues auf der Brücke.'),
  );
  deliverOrders(g, mortgage, (s) => {
    if (s.owner !== 0) {
      const cap = makeCaptain(g, 3);
      cap.owner = s.owner;
      g.captains.push(cap);
      assignCaptain(g, cap, s);
      dispatch(g, s);
      return;
    }
    award(g, 'neubau');
    news(g, 'schiff', 1, `Stapellauf: ${s.name}`, `Die Flasche zerbricht beim ersten Wurf. ${SHIP_CLASS[s.spec.cls].name}, ${s.spec.tdw.toLocaleString('de-DE')} Tonnen, abgeliefert in ${portName(PORTS[s.port], yearNow(g))}.`, { ship: s.id, port: s.port, topic: 'stapellauf' });
    emit({ kind: 'launch', ship: s.id, port: s.port, value: 0 });
  });
  dailyEvents(g);
  if (g.t % (TICKS_PER_DAY * 3) === 0) {
    checkFeatures(g);
    checkMilestones(g);
  }
  if (dateOf(now).d === 1) monthly(g);
  if (now >= g.endDay && g.over === 0) finish(g);
}

function history(g: GameState): void {
  const now = today(g);
  for (const h of HISTORY) {
    if (g.seenHistory.includes(h.id) || dayOf(h.at[0], h.at[1] - 1, h.at[2]) > now) continue;
    g.seenHistory.push(h.id);
    const before = g.shut.suez || g.shut.panama;
    if (h.set?.suez !== undefined) g.shut.suez = h.set.suez;
    if (h.set?.panama !== undefined) g.shut.panama = h.set.panama;
    for (const [kind, key, factor, days] of h.fx ?? []) g.effects.push({ kind, key, factor, from: now, until: now + days });
    if (h.shut) {
      const p = g.ports[PORT_INDEX[h.shut[0]]];
      p.shutUntil = now + h.shut[1];
      p.shutWhy = h.shut[2];
    }
    news(g, 'welt', h.tone ?? 0, h.title, h.hint ? `${h.text} ${h.hint}` : h.text, { big: h.big ?? false });
    if (!before && (g.shut.suez || g.shut.panama)) reroute(g);
  }
  if (g.effects.some((e) => e.until <= now)) g.effects = g.effects.filter((e) => e.until > now);
}

/** Stau und Streik in den Häfen. */
function portLife(g: GameState): void {
  const year = yearNow(g);
  if (chance(g, 0.012)) {
    const p = pick(g, PORTS.map((_, i) => i).filter((i) => portSize(i, year) > 3));
    g.ports[p].queue = randRange(g, 1.5, 2.3);
    if (concerns(g, p)) news(g, 'hafen', -1, `Stau vor ${portName(PORTS[p], year)}`, 'Auf der Reede liegt Schiff an Schiff. Laden und Löschen dauert zurzeit deutlich länger.', { port: p });
  }
  if (chance(g, curve([1955, 0.012, 1978, 0.016, 2000, 0.007], year) * g.difficulty.risk)) {
    const p = pick(g, PORTS.map((_, i) => i).filter((i) => portSize(i, year) > 1.5));
    if (g.ports[p].shutUntil < today(g)) {
      const days = randInt(g, 3, 9);
      g.ports[p].shutUntil = today(g) + days;
      g.ports[p].shutWhy = 'Streik';
      if (concerns(g, p)) news(g, 'hafen', -1, `Streik in ${portName(PORTS[p], year)}`, `Die Hafenarbeiter legen die Arbeit nieder. Vermutlich steht ${days > 6 ? 'über eine Woche' : 'einige Tage'} alles still.`, { port: p });
    }
  }
  // Bekanntheit verblasst langsam, wenn man sich nicht blicken lässt.
  if (g.t % (TICKS_PER_DAY * 10) === 0) for (const p of g.ports) if (p.bond > 0) p.bond = Math.max(0, p.bond - 0.35);
}

/** Geht dieser Hafen den Spieler gerade etwas an? */
const concerns = (g: GameState, p: number): boolean =>
  g.companies[0].offices.some((o) => o.port === p) || g.ships.some((s) => s.owner === 0 && (s.port === p || s.dest === p || s.lots.some((l) => l.to === p))) || g.lines.some((l) => l.owner === 0 && l.stops.includes(p));

function monthly(g: GameState): void {
  const me = g.companies[0];
  for (const l of g.lines) {
    l.months.push(lineShips(g, l).reduce((a, s) => a + (s.months[s.months.length - 1] ?? 0), 0));
    if (l.months.length > 24) l.months.shift();
  }
  monthlyFinance(g);
  for (const c of g.companies) {
    c.rep += (46 - c.rep) * 0.006;
    ecoDrift(g, c.id);
    if (c.id > 0) monthlyRival(g, c);
  }
  rivalsArrive(g);
  rivalGossip(g);
  recordMonth(g);
  if (me.red >= 4) {
    // Wer mehr schuldet, als er hat, ist zahlungsunfähig. Wer nur klamm ist, verliert ein Schiff.
    if (netWorth(g, 0) < 0 ? me.red >= 5 : !bailiff(g) && me.red >= 6) lose(g);
  } else if (me.red === 3) {
    const s = bailiffPick(g);
    news(g, 'firma', -1, 'Letzte Mahnung der Bank', s ? `Bleibt das Konto noch einen Monat überzogen, versteigert die Bank die ${s.name}. Selbst verkaufen bringt mehr.` : 'Bleibt das Konto überzogen, ist bald Schluss.', { big: true });
  } else if (me.red === 2) news(g, 'firma', -1, 'Das Konto ist überzogen', 'Alma hat die Kaffeekasse zum Haupttresor ernannt. Wenn das so weitergeht, holt sich die Bank ein Schiff.', {});
  if (dateOf(today(g)).m === 0) emit({ kind: 'year', ship: -1, port: -1, value: dateOf(today(g)).y - 1 });
  if (g.goals.length && g.over === 0 && g.goals.every((x) => x.kind !== 'survive' && progressOf(g, x).done)) finish(g);
}

/** Umweltbilanz nähert sich dem an, was die Flotte tatsächlich tut. */
function ecoDrift(g: GameState, id: number): void {
  let w = 0;
  let sum = 0;
  for (const s of g.ships) {
    if (s.owner !== id || s.state === 'laid') continue;
    const dirt = ENGINE[s.spec.engine].co2 * [0.62, 1, 1.4][s.speed] * (1 + ageOf(g, s) / 55) * (s.spec.engine === 'dampf' ? 1.25 : 1);
    w += s.spec.tdw;
    sum += dirt * s.spec.tdw;
  }
  if (!w) return;
  const target = clamp(100 - 47 * (sum / w), 4, 100);
  const c = g.companies[id];
  c.eco += (target - c.eco) * 0.03;
  // Seit Klima ein Thema ist, wirkt die Bilanz auf den Ruf.
  if (yearNow(g) > 2012) c.rep = clamp(c.rep + (c.eco - 50) * 0.006, 0, 100);
}

// ---------------------------------------------------------------- Ende

function finish(g: GameState): void {
  const won = !g.goals.length || g.goals.every((x) => progressOf(g, x).done);
  g.over = won ? 1 : 2;
  const s = scoreOf(g);
  g.overText = g.goals.length ? (won ? 'Alle Ziele erreicht.' : 'Die Zeit ist um, und nicht alles hat geklappt.') : s.rank.text;
  emit({ kind: 'over', ship: -1, port: -1, value: won ? 1 : 0 });
}
function lose(g: GameState): void {
  g.over = 2;
  g.overText = `Die Bank hat den Schlüssel zum Kontor. Zuletzt fehlten ${money(-g.companies[0].cash)}.`;
  g.companies[0].red = 0;
  emit({ kind: 'over', ship: -1, port: -1, value: -1 });
}
/** Nach der Schlusswertung ohne Ziel weiterspielen. */
export function playOn(g: GameState): void {
  g.over = 3;
}

/** Schiffe des Spielers, die auf eine Order warten. */
export const waiting = (g: GameState): Ship[] => g.ships.filter((s) => s.owner === 0 && s.state === 'idle' && s.mode === 'hand' && s.captain >= 0 && !g.captains.find((c) => c.id === s.captain)?.exam);

export { netWorth, operating, iced };
