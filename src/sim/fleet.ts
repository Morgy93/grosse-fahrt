import { FIRST_F, FIRST_M, FOREIGN_NAMES, LAST_N, LAST_W, SELLERS, SHIP_NAMES } from './data/names.ts';
import { PORTS, portName, type Zone } from './data/ports.ts';
import { WAGES } from './data/prices.ts';
import { ageValue, basePrice, buildDays, ENGINES, EXTRAS, SHIP_CLASS, SHIP_CLASSES, YARDS, type EngineId, type ExtraId, type ShipClassId, type ShipSpec, type Yard } from './data/ships.ts';
import { TRAIT_IDS } from './data/traits.ts';
import { maxTdw, portSize, today, yearNow } from './market.ts';
import type { Captain, GameState, Order, Ship, UsedShip } from './types.ts';
import { chance, clamp, curve, nice, pick, pickWeighted, rand, randInt, randRange, type Curve } from './util.ts';
import { addRep, book, captainOf, captainWage, news, ruleOf, shipLog, spend } from './voyage.ts';

// ---------------------------------------------------------------- Wert und Zustand

/** Erlös je Tonne Schrott. */
const SCRAP: Curve = [1955, 48, 1974, 110, 1980, 95, 1990, 130, 2001, 110, 2008.4, 520, 2009, 250, 2012, 430, 2016, 250, 2022, 560, 2030, 420];
export const scrapValue = (g: GameState, s: ShipSpec): number => 0.27 * s.tdw * curve(SCRAP, yearNow(g));

const leadCargo = (cls: ShipClassId) => SHIP_CLASS[cls].holds[0];

/** Marktlage für Neubauten und gebrauchte Schiffe dieses Typs. */
export const newbuildFactor = (g: GameState, cls: ShipClassId): number => clamp(0.76 + 0.26 * g.lagged[leadCargo(cls)], 0.72, 1.6);
export const usedFactor = (g: GameState, cls: ShipClassId): number => clamp(0.36 + 0.66 * g.lagged[leadCargo(cls)], 0.42, 2.5);

export const ageOf = (g: GameState, s: { built: number }): number => Math.max(0, yearNow(g) - s.built);
/** Mehr als diesen Zustand gibt ein altes Schiff nicht mehr her. */
export const maxCond = (age: number): number => clamp(100 - Math.max(0, age - 10) * 1.3, 55, 100);

export function usedValue(g: GameState, s: { spec: ShipSpec; built: number; cond: number }): number {
  const age = ageOf(g, s);
  const y = yearNow(g);
  let v = basePrice(s.spec, y) * ageValue(age) * (0.42 + 0.58 * (s.cond / 100)) * usedFactor(g, s.spec.cls) * s.spec.quality;
  // Überholte Technik drückt den Preis.
  if (s.spec.cls === 'stueckgut') v *= curve([1970, 1, 1985, 0.72, 2000, 0.6], y);
  if (s.spec.engine === 'dampf') v *= curve([1974, 1, 1982, 0.45], y);
  if (s.spec.cls === 'tanker' && !s.spec.extras.includes('doppel')) v *= curve([1990, 1, 1996, 0.75, 2005, 0.35], y);
  return Math.max(scrapValue(g, s.spec), v);
}
export const shipValue = (g: GameState, s: Ship): number => usedValue(g, s);

/** Werftkosten für einen Punkt Zustand. */
const pointCost = (g: GameState, s: Ship): number => basePrice(s.spec, yearNow(g)) * 0.00105 * (1 + ageOf(g, s) / 30) * ruleOf(g, s.owner, 'upkeep');
export const repairCost = (g: GameState, s: Ship, to: number): number => Math.max(0, to - s.cond) * pointCost(g, s);
export const repairDays = (s: Ship, to: number): number => 1.5 + Math.max(0, to - s.cond) * (0.09 + s.spec.tdw ** 0.3 * 0.008);
/** Hat der Hafen ein Dock, das groß genug ist? */
export const canRepair = (g: GameState, port: number, tdw: number): boolean => portSize(port, yearNow(g)) >= 1.5 && tdw < 20000 * portSize(port, yearNow(g)) ** 1.9;

export function repair(g: GameState, ship: Ship): string {
  if (ship.state !== 'idle') return 'Das Schiff ist beschäftigt.';
  if (!canRepair(g, ship.port, ship.spec.tdw)) return 'Hier gibt es kein passendes Dock.';
  const to = maxCond(ageOf(g, ship));
  if (ship.cond >= to - 1) return 'Hier gibt es nichts zu tun.';
  const cost = repairCost(g, ship, to);
  if (ship.owner === 0 && g.companies[0].cash < cost) return 'Dafür reicht das Geld nicht.';
  spend(g, ship, 'werft', cost);
  ship.state = 'repair';
  ship.until = today(g) + repairDays(ship, to);
  ship.cond = to;
  shipLog(g, ship, `Dockzeit in ${portName(PORTS[ship.port], yearNow(g))}.`);
  return '';
}

/** Rücklage für die nächste Dockzeit je Tag in Fahrt. */
export const upkeepPerDay = (g: GameState, s: Ship): number => 0.027 * (1 + ageOf(g, s) / 22) * (2.05 - s.spec.quality) * pointCost(g, s);

/** Täglicher Verschleiß. */
export function wear(g: GameState, s: Ship): void {
  if (s.state === 'laid' || s.state === 'repair') return;
  const cap = captainOf(g, s);
  const age = ageOf(g, s);
  let w = (s.state === 'sea' ? 0.032 : 0.013) * (1 + age / 22) * (2.05 - s.spec.quality);
  if (s.speed === 2) w *= 1.45;
  if (cap?.trait === 'mechaniker') w *= 0.67;
  if (cap?.trait === 'raser') w *= 1.2;
  if (g.companies[s.owner].flag === 2) w *= 1.12;
  s.cond = Math.max(4, s.cond - w);
}

// ---------------------------------------------------------------- Schiffe anlegen, kaufen, verkaufen

export function makeShip(g: GameState, owner: number, name: string, spec: ShipSpec, built: number, cond: number, port: number, price: number): Ship {
  const s: Ship = {
    id: g.nextId++, owner, name, spec, built, cond, state: 'idle', mode: owner === 0 ? 'hand' : 'tramp', port, dest: -1, nodes: [], total: 0, done: 0, work: 0, workTotal: 0, next: -1, until: 0,
    lots: [], speed: 1, captain: -1, line: -1, leg: 0, charterRate: 0, charterUntil: 0, nm: 0, trips: 0, earned: 0, spent: 0, months: new Array<number>(12).fill(0), log: [], storm: -9, bought: today(g), price, hull: '',
  };
  g.ships.push(s);
  return s;
}

export function removeShip(g: GameState, ship: Ship): void {
  g.ships = g.ships.filter((s) => s !== ship);
  const c = captainOf(g, ship);
  if (c) c.ship = -1;
}

export function sellShip(g: GameState, ship: Ship, scrap: boolean): string {
  if (ship.state !== 'idle' && ship.state !== 'laid') return 'Nur ein freies Schiff im Hafen lässt sich verkaufen.';
  if (ship.lots.length) return 'An Bord ist noch Ladung.';
  const v = scrap ? scrapValue(g, ship.spec) : shipValue(g, ship) * 0.94;
  book(g, ship.owner, 'schiffe', v);
  removeShip(g, ship);
  return '';
}

/** Kauft ein gebrauchtes Schiff. Was in der Kasse fehlt, darf bis zur Höhe von `credit` die Bank dazulegen. */
export function buyUsed(g: GameState, company: number, offer: UsedShip, name?: string, credit = 0): Ship | string {
  const c = g.companies[company];
  if (!g.used.includes(offer)) return 'Das Schiff ist schon verkauft.';
  const gap = Math.max(0, Math.ceil(offer.price - Math.max(0, c.cash)));
  if (gap > credit) return 'Dafür reicht das Geld nicht.';
  if (gap) {
    c.loan += gap;
    c.cash += gap;
  }
  g.used = g.used.filter((u) => u !== offer);
  book(g, company, 'schiffe', -offer.price);
  const s = makeShip(g, company, name?.trim() || offer.name, offer.spec, offer.built, offer.cond, offer.port, offer.price);
  shipLog(g, s, `Gekauft in ${portName(PORTS[offer.port], yearNow(g))}, Baujahr ${Math.floor(offer.built)}.`);
  assignSpare(g, s);
  return s;
}

/** Setzt einen freien eigenen Kapitän ein, falls einer passt. */
export function assignSpare(g: GameState, s: Ship): void {
  const spare = g.captains.filter((c) => c.owner === s.owner && c.ship < 0 && !c.exam).sort((a, b) => b.zone - a.zone)[0];
  if (spare) assignCaptain(g, spare, s);
}

// ---------------------------------------------------------------- Neubau

/** Größte Tragfähigkeit, die eine Werft heute für diesen Typ baut. */
export const yardMax = (y: Yard, cls: ShipClassId, year: number): number => Math.min(curve(y.max, year), curve(SHIP_CLASS[cls].max, year));
export const yardsNow = (year: number): Yard[] => YARDS.filter((y) => year >= y.from && year < y.until);

export function newbuildPrice(g: GameState, spec: ShipSpec, yard: Yard): number {
  return nice(basePrice(spec, yearNow(g)) * curve(yard.price, yearNow(g)) * newbuildFactor(g, spec.cls));
}

/** Wartezeit bis zum Baubeginn. In Boomjahren sind die Docks voll. */
export const yardQueue = (g: GameState, cls: ShipClassId): number => Math.round(clamp((g.lagged[leadCargo(cls)] - 0.75) * 190, 15, 420));

export function orderShip(g: GameState, company: number, name: string, spec: ShipSpec, yard: Yard): Order | string {
  const price = newbuildPrice(g, spec, yard);
  const c = g.companies[company];
  const down = price * 0.3;
  if (c.cash < down) return 'Die Anzahlung von 30 Prozent ist nicht gedeckt.';
  book(g, company, 'schiffe', -down);
  const o: Order = { id: g.nextId++, owner: company, name: name.trim() || pick(g, SHIP_NAMES), spec: { ...spec, quality: yard.quality }, yard: yard.id, started: today(g), ready: today(g) + yardQueue(g, spec.cls) + buildDays(spec, yard), price, paid: down };
  g.orders.push(o);
  return o;
}

/** Häfen, in denen Neubauten übergeben werden. */
const YARD_PORT: Record<string, string> = { deichwerft: 'bremerhaven', firth: 'liverpool', setouchi: 'yokohama', haeyang: 'busan', jangtse: 'shanghai' };

/** Fertige Neubauten übergeben. Meldet jedes abgelieferte Schiff. */
export function deliverOrders(g: GameState, credit: (g: GameState, value: number) => number, done: (s: Ship, o: Order) => void): void {
  const now = today(g);
  for (const o of g.orders.filter((x) => x.ready <= now)) {
    const c = g.companies[o.owner];
    const rest = o.price - o.paid;
    if (o.owner === 0 && c.cash < rest) {
      // Der fertige Neubau ist selbst die beste Sicherheit.
      const gap = Math.ceil(rest - Math.max(0, c.cash));
      if (gap <= credit(g, o.price - o.paid)) {
        c.loan += gap;
        c.cash += gap;
      }
    }
    if (o.owner === 0 && c.cash < rest && now < o.ready + 90) {
      if (Math.floor(now) === Math.floor(o.ready)) news(g, 'schiff', -1, `Schlussrate offen: ${o.name}`, 'Die Werft gibt das Schiff erst heraus, wenn die restlichen 70 Prozent bezahlt sind. Drei Monate wartet sie, dann verkauft sie es weiter.');
      continue;
    }
    g.orders = g.orders.filter((x) => x !== o);
    if (o.owner === 0 && c.cash < rest) {
      book(g, 0, 'schiffe', o.paid * 0.5);
      addRep(g, 0, -6);
      news(g, 'schiff', -1, `${o.name} fährt für andere`, 'Die Werft hat den Neubau weiterverkauft und nur die halbe Anzahlung erstattet.');
      continue;
    }
    book(g, o.owner, 'schiffe', -rest);
    const at = PORTS.findIndex((p) => p.id === (o.spec.cls === 'kuemo' ? PORTS[c.home].id : YARD_PORT[o.yard]));
    const s = makeShip(g, o.owner, o.name, o.spec, yearNow(g), 100, at, o.price);
    shipLog(g, s, `Stapellauf ${YARDS.find((y) => y.id === o.yard)!.place}.`);
    assignSpare(g, s);
    done(s, o);
  }
}

// ---------------------------------------------------------------- Gebrauchtmarkt

/** Ein Name, den gerade kein anderes Schiff trägt, solange der Vorrat reicht. */
export function freeName(g: GameState, names: readonly string[] = SHIP_NAMES): string {
  const taken = new Set([...g.ships.map((s) => s.name), ...g.used.map((u) => u.name), ...g.orders.map((o) => o.name)]);
  const left = names.filter((n) => !taken.has(n));
  return pick(g, left.length ? left : names);
}

/** Gibt es diesen Typ in der gewünschten Größe zu dieser Zeit schon gebraucht? */
const usedWeight = (id: ShipClassId, y: number): number => {
  switch (id) {
    case 'kuemo': return 3;
    case 'stueckgut': return curve([1955, 3.4, 1970, 3, 1985, 2, 2000, 1.2], y);
    case 'kuehl': return curve([1955, 1, 2005, 0.8], y);
    case 'massengut': return curve([1955, 0.8, 1970, 2, 1985, 2.8], y);
    case 'tanker': return curve([1955, 1.6, 1970, 2.2], y);
    case 'container': return curve([1970, 0, 1974, 0.6, 1985, 1.6, 2000, 2.6], y);
    case 'auto': return curve([1970, 0, 1978, 0.5, 1995, 0.8], y);
    case 'gas': return curve([1975, 0, 1985, 0.25, 2010, 0.5], y);
  }
};

export function makeUsed(g: GameState, only?: ShipClassId, near = false): UsedShip | null {
  const y = yearNow(g);
  const c = only ? SHIP_CLASS[only] : pickWeighted(g, SHIP_CLASSES, (k) => usedWeight(k.id, y));
  if (!c) return null;
  const age = 2 + 24 * rand(g) ** 0.85;
  const built = Math.max(y - age, c.from > 1900 ? c.from + 0.5 : y - age);
  // Während des Krieges und kurz danach wurden hier kaum Frachter gebaut, ältere sind Vorkriegsware.
  const lo = curve(c.min, built);
  const hi = curve(c.max, built);
  const tdw = Math.round((lo * (hi / lo) ** (0.12 + 0.82 * rand(g))) / 50) * 50;
  const engine = (pickWeighted(g, ENGINES.filter((e) => built >= e.from && built < e.until), (e) => (e.id === 'dampf' ? (tdw > 9000 && built < 1980 ? 1 : 0.12) : e.id === 'diesel' ? 2 : e.id === 'diesel2' ? 2.4 : 0.25)) ?? ENGINES[1]).id as EngineId;
  const extras: ExtraId[] = [];
  for (const e of EXTRAS) {
    if (built < e.from || (e.only && !e.only.includes(c.id))) continue;
    if (e.id === 'doppel' ? built >= 1993 || chance(g, 0.1) : chance(g, e.id === 'eis' ? 0.12 : e.id === 'wulst' ? 0.6 : 0.3)) extras.push(e.id);
  }
  const speed = Math.round(curve(c.speed[1], built) * randRange(g, 0.88, 1.08) * 2) / 2;
  const spec: ShipSpec = { cls: c.id, tdw, speed, engine, extras, quality: Math.round(randRange(g, 0.9, 1.08) * 100) / 100 };
  const cond = Math.round(clamp(maxCond(y - built) - randRange(g, 2, 34), 32, 98));
  const cap = PORTS.map((_, i) => i).filter((i) => maxTdw(i, y) > tdw * 0.98 && portSize(i, y) > 1.3 && (!near || PORTS[i].zone === 1) && (c.id !== 'kuemo' || PORTS[i].zone <= 2));
  if (!cap.length) return null;
  const port = pick(g, cap);
  const value = usedValue(g, { spec, built, cond });
  const price = nice(value * randRange(g, 0.88, 1.2));
  const names = PORTS[port].zone === 1 && rand(g) < 0.6 ? SHIP_NAMES : FOREIGN_NAMES;
  return { id: g.nextId++, name: freeName(g, names), spec, built, cond, port, price, until: today(g) + randRange(g, 40, 170), seller: pick(g, SELLERS) };
}

export function dailyUsed(g: GameState): void {
  const now = today(g);
  g.used = g.used.filter((u) => u.until > now);
  if (g.used.length < 13 && chance(g, 0.13)) {
    const u = makeUsed(g);
    if (u) g.used.push(u);
  }
  // Ein Kümo in der Nähe soll es fast immer geben, sonst steht der Anfang still.
  if (!g.used.some((u) => u.spec.cls === 'kuemo' && PORTS[u.port].zone === 1) && chance(g, 0.12)) {
    const u = makeUsed(g, 'kuemo', true);
    if (u) g.used.push(u);
  }
}

// ---------------------------------------------------------------- Kapitäne

export const HIRE_MAX = 7;

export function makeCaptain(g: GameState, zone?: Zone): Captain {
  const y = yearNow(g);
  const female = chance(g, curve([1955, 0.08, 1975, 0.14, 2000, 0.3, 2030, 0.45], y));
  const world = chance(g, curve([1955, 0.2, 1985, 0.5, 2010, 0.65], y));
  const z = zone ?? (pickWeighted(g, [1, 2, 3] as const, (k) => [0, 3, 2.2, curve([1955, 1.2, 1965, 2.4, 1990, 4], y)][k]) as Zone);
  const age = randRange(g, 27 + z * 4, 60);
  return {
    id: g.nextId++, name: `${pick(g, female ? FIRST_F : FIRST_M)} ${pick(g, world ? LAST_W : LAST_N)}`, female, zone: z,
    nm: Math.round(randRange(g, 2000, 9000) * z * z), nav: randInt(g, 18, 58 + z * 9), trade: randInt(g, 12, 60 + z * 8),
    trait: pick(g, TRAIT_IDS), born: y - age, face: randInt(g, 0, 1_000_000), owner: -1, ship: -1, joined: 0, exam: 0,
  };
}

/** Handgeld beim Anheuern. */
export const hireCost = (c: Captain, year: number): number => nice([0, 700, 2400, 9000][c.zone] * (0.6 + (c.nav + c.trade) / 130) * (c.trait === 'pechvogel' ? 0.45 : 1) * curve(WAGES, year));

export function hire(g: GameState, company: number, c: Captain, ship?: Ship): string {
  const cost = hireCost(c, yearNow(g));
  if (c.owner >= 0) return 'Schon vergeben.';
  if (company === 0 && g.companies[0].cash < cost) return 'Das Handgeld ist nicht gedeckt.';
  book(g, company, 'betrieb', -cost);
  c.owner = company;
  c.joined = today(g);
  if (ship) assignCaptain(g, c, ship);
  return '';
}

export function assignCaptain(g: GameState, c: Captain, ship: Ship): string {
  if (c.exam) return `${c.name} sitzt noch in der Prüfung.`;
  if (ship.state === 'sea') return 'Auf See wird nicht gewechselt.';
  const old = captainOf(g, ship);
  const from = g.ships.find((s) => s.id === c.ship);
  if (from && from.state === 'sea') return `${c.name} ist gerade auf See.`;
  if (from) from.captain = old && old !== c ? old.id : -1;
  if (old && old !== c) old.ship = from ? from.id : -1;
  ship.captain = c.id;
  c.ship = ship.id;
  return '';
}

/** Abfindung beim Abmustern: zwei Monatsheuern. */
export const farewell = (c: Captain, year: number): number => captainWage(c, year) * 60;

export function dismiss(g: GameState, c: Captain): string {
  const ship = g.ships.find((s) => s.id === c.ship);
  if (ship && ship.state !== 'idle' && ship.state !== 'laid') return 'Erst muss das Schiff im Hafen liegen.';
  if (c.exam) return `${c.name} sitzt noch in der Prüfung.`;
  book(g, c.owner, 'betrieb', -farewell(c, yearNow(g)));
  if (ship) ship.captain = -1;
  c.ship = -1;
  c.owner = -1;
  c.joined = 0;
  return '';
}

/** Seemeilen, die für das nächste Patent nötig sind. */
export const examMiles = (zone: Zone): number => (zone === 1 ? 9000 : 42000);
export const examCost = (zone: Zone, year: number): number => nice((zone === 1 ? 3500 : 18000) * curve(WAGES, year));
export const EXAM_DAYS = 21;
export const canExam = (c: Captain): boolean => c.zone < 3 && !c.exam && c.nm >= examMiles(c.zone);

export function startExam(g: GameState, c: Captain): string {
  if (c.zone >= 3) return 'Mehr als Große Fahrt gibt es nicht.';
  if (c.nm < examMiles(c.zone)) return 'Dafür fehlen noch Seemeilen.';
  const ship = g.ships.find((s) => s.id === c.ship);
  if (ship && ship.state !== 'idle') return 'Erst muss das Schiff im Hafen liegen.';
  const cost = examCost(c.zone, yearNow(g));
  if (c.owner === 0 && g.companies[0].cash < cost) return 'Die Prüfungsgebühr ist nicht gedeckt.';
  book(g, c.owner, 'betrieb', -cost);
  c.exam = today(g) + EXAM_DAYS;
  return '';
}

export function dailyCaptains(g: GameState, passed: (c: Captain) => void, retired: (c: Captain) => void): void {
  const now = today(g);
  const y = yearNow(g);
  for (const c of g.captains) {
    if (c.exam && now >= c.exam) {
      c.exam = 0;
      c.zone = (c.zone + 1) as Zone;
      c.nav = Math.min(100, c.nav + 6);
      if (c.owner === 0) passed(c);
    }
    if (c.owner >= 0 && y - c.born > 66 && c.ship >= 0) {
      const s = g.ships.find((x) => x.id === c.ship);
      if (s && s.state === 'idle') {
        s.captain = -1;
        c.ship = -1;
        c.born = -9999;
        if (c.owner === 0) retired(c);
      }
    }
  }
  if (g.captains.some((c) => c.born < 0)) g.captains = g.captains.filter((c) => c.born > 0);
  const free = g.captains.filter((c) => c.owner < 0);
  if (free.length < HIRE_MAX && chance(g, 0.1)) g.captains.push(makeCaptain(g));
  else if (free.length && chance(g, 0.022)) {
    const gone = pick(g, free);
    g.captains = g.captains.filter((c) => c !== gone);
  }
}

