import { PORT_INDEX, PORTS, portName, type Zone } from './data/ports.ts';
import { basePrice, SHIP_CLASS, type ShipClassId, type ShipSpec } from './data/ships.ts';
import { SHIP_NAMES, FOREIGN_NAMES } from './data/names.ts';
import { ageOf, assignCaptain, buyUsed, makeCaptain, makeShip, newbuildPrice, orderShip, sellShip, shipValue, yardMax, yardsNow } from './fleet.ts';
import { creditLimit, setOffice } from './finance.ts';
import { closeLine, forecast, lineName, lineShips } from './lines.ts';
import { dispatch } from './modes.ts';
import { hasBox, portDraft, portSize, today, yearNow } from './market.ts';
import type { Company, GameState, Livery, Ship } from './types.ts';
import { chance, curve, pick, randRange } from './util.ts';
import { captainOf, news } from './voyage.ts';

export interface RivalPlan {
  name: string;
  style: Company['style'];
  home: string;
  from: number;
  livery: Livery;
  /** Kurze Vorstellung im Kontor. */
  text: string;
  boss: string;
  /** Schiffstypen, auf die sich das Haus festgelegt hat. */
  wish?: (year: number) => ShipClassId[];
  /** Anteil an der üblichen Flottengröße, sonst 1. */
  scale?: number;
  /** Bestellt nur Schiffe mit sauberem Antrieb, sobald es sie gibt. */
  green?: boolean;
}

/** Mitbewerber. Namen und Personen sind erfunden. */
export const RIVALS: readonly RivalPlan[] = [
  { name: 'Ahrendt & Petersen', style: 'linie', home: 'hamburg', from: 1955, boss: 'Konsul Ahrendt', text: 'Hamburger Traditionshaus mit Mahagoni bis unter die Decke. Fährt am liebsten nach Fahrplan und grüßt nur ab zehntausend Tonnen.', livery: { pattern: 2, a: '#1d3f72', b: '#f4efe2', c: '#c9a227', symbol: 12, hull: '#22303c' } },
  { name: 'Kalliopi Maritime', style: 'tramp', home: 'piraeus', from: 1955, boss: 'Eleni Vardakas', text: 'Familienbetrieb aus Piräus. Kauft, wenn alle verkaufen, und verkauft, wenn alle kaufen. Schickt zu Weihnachten Olivenöl.', livery: { pattern: 4, a: '#0f7f8c', b: '#ffffff', c: '#0b4a55', symbol: 6, hull: '#3b2f2a' } },
  { name: 'Sunda Star Line', style: 'box', home: 'singapur', from: 1969, boss: 'Vincent Teo', text: 'Junge Reederei aus Singapur. Glaubt an Kisten, Pünktlichkeit und daran, dass Schlaf überschätzt wird.', livery: { pattern: 9, a: '#e2571e', b: '#fbf3df', c: '#222222', symbol: 2, hull: '#7a2a16' } },
  { name: 'Halvorsen Tank', style: 'tramp', home: 'bergen', from: 1963, boss: 'Reidun Halvorsen', text: 'Tankerfamilie aus Bergen. Redet wenig, rechnet viel und weiß meistens als Erste, wohin der Ölpreis will.', livery: { pattern: 5, a: '#262b30', b: '#f0c02e', c: '#f4efe2', symbol: 9, hull: '#2a2f33' }, wish: (y) => (y < 1988 ? ['tanker'] : ['tanker', 'tanker', 'gas']), scale: 0.6 },
  { name: 'Prado & Filhos', style: 'tramp', home: 'santos', from: 1977, boss: 'Joaquim Prado', text: 'Kühlschiffe aus Santos. Das Kontor riecht nach Kaffee, und jeder Hafenmeister wird mit Vornamen gegrüßt.', livery: { pattern: 8, a: '#1f7a4d', b: '#fbf6e6', c: '#d9a21b', symbol: 7, hull: '#f1efe6' }, wish: () => ['kuehl', 'kuehl', 'massengut'], scale: 0.7 },
  { name: 'Blåhav Shipping', style: 'box', home: 'kopenhagen', from: 2011, boss: 'Freja Lund', text: 'Junges Haus aus Kopenhagen. Zwei Schiffe, vierzig Leute und eine Sendung über Methanol zum Nachhören.', livery: { pattern: 11, a: '#2f8fd0', b: '#ffffff', c: '#b9e04a', symbol: 5, hull: '#1f5f8f' }, wish: () => ['container', 'container', 'auto'], scale: 0.7, green: true },
];

export const rivalPlan = (c: Company): RivalPlan | undefined => RIVALS.find((r) => r.name === c.name);

/** Bis zu so viele Schiffe betreibt ein Mitbewerber. */
const fleetCap = (g: GameState): number => Math.round(curve([1955, 4, 1965, 8, 1980, 13, 2005, 18], yearNow(g)) * (0.7 + 0.3 * g.difficulty.rivals));

/** Was eine Reederei zum Anfangen braucht, gemessen an 1955. */
const wealth = (year: number): number => curve([1955, 1, 1970, 6, 1990, 22, 2010, 70, 2030, 110], year);

export function foundRival(g: GameState, plan: RivalPlan): Company {
  const year = yearNow(g);
  const boost = wealth(year) * (0.75 + 0.25 * g.difficulty.rivals);
  const c: Company = {
    id: g.companies.length, name: plan.name, livery: plan.livery, style: plan.style, home: PORT_INDEX[plan.home], cash: 500_000 * boost, loan: 0, rep: 55, eco: 50, offices: [], insurance: 1, flag: 0, shares: [], alive: true, founded: today(g), red: 0,
  };
  g.companies.push(c);
  for (const x of g.companies) while (x.shares.length < g.companies.length) x.shares.push(0);
  c.offices.push({ port: c.home, level: year > 1980 ? 3 : 2, since: today(g), store: {} });
  const classes: ShipClassId[] = plan.wish ? plan.wish(year) : plan.style === 'box' ? ['container', 'container', 'stueckgut'] : plan.style === 'linie' ? (year < 1970 ? ['stueckgut', 'stueckgut', 'kuehl'] : ['container', 'container', 'auto']) : year < 1962 ? ['stueckgut', 'massengut', 'tanker'] : ['massengut', 'massengut', 'tanker'];
  const n = Math.min(classes.length, Math.round(1.5 + boost / 6));
  for (let i = 0; i < Math.max(2, n); i++) rivalShip(g, c, classes[i % classes.length], randRange(g, 0.25, 0.6), randRange(g, 3, 14));
  return c;
}

/** Ein übliches Schiff dieser Zeit. */
function commonSpec(g: GameState, cls: ShipClassId, size: number, built: number, green = false): ShipSpec {
  const k = SHIP_CLASS[cls];
  const lo = curve(k.min, built);
  const hi = curve(k.max, built);
  const clean = built > 2026 && (green || chance(g, 0.5)) ? 'methanol' : built > 2013 && (green || chance(g, 0.25)) ? 'lng' : '';
  const engine = clean || (built < 1966 ? (cls === 'tanker' && chance(g, 0.5) ? 'dampf' : 'diesel') : built < 1984 ? 'diesel' : 'diesel2');
  return { cls, tdw: Math.round((lo * (hi / lo) ** size) / 100) * 100, speed: Math.round(curve(k.speed[1], built) * 2) / 2, engine, extras: cls === 'tanker' && built > 1993 ? ['doppel'] : [], quality: 1 };
}

function freshName(g: GameState, c: Company): string {
  const used = new Set(g.ships.map((s) => s.name));
  const pool = (c.style === 'linie' ? SHIP_NAMES : FOREIGN_NAMES).filter((n) => !used.has(n));
  return pool.length ? pick(g, pool) : `${c.name.split(' ')[0]} ${g.nextId % 100}`;
}

function rivalShip(g: GameState, c: Company, cls: ShipClassId, size: number, age: number): Ship {
  const built = Math.max(yearNow(g) - age, SHIP_CLASS[cls].from + 0.2);
  const spec = commonSpec(g, cls, size, built, rivalPlan(c)?.green);
  const ports = PORTS.map((_, i) => i).filter((i) => portDraft(i, yearNow(g)) > 9 && portSize(i, yearNow(g)) > 2 && (cls !== 'container' || hasBox(i, yearNow(g))));
  const s = makeShip(g, c.id, freshName(g, c), spec, built, 84, chance(g, 0.4) ? c.home : pick(g, ports), basePrice(spec, yearNow(g)) * 0.7);
  crew(g, s);
  return s;
}

function crew(g: GameState, s: Ship): void {
  if (captainOf(g, s)) return;
  const k = makeCaptain(g, SHIP_CLASS[s.spec.cls].maxZone as Zone);
  k.owner = s.owner;
  k.joined = today(g);
  k.nav = Math.max(45, k.nav);
  g.captains.push(k);
  assignCaptain(g, k, s);
}

const wants = (c: Company, year: number): ShipClassId[] => {
  const wish = rivalPlan(c)?.wish;
  if (wish) return wish(year);
  if (c.style === 'box') return ['container'];
  if (c.style === 'linie') return year < 1968 ? ['stueckgut', 'kuehl'] : year < 1978 ? ['stueckgut', 'container', 'container', 'auto'] : ['container', 'container', 'auto', 'kuehl'];
  return year < 1965 ? ['stueckgut', 'massengut', 'tanker'] : ['massengut', 'tanker', 'massengut', ...(year > 1988 ? (['gas'] as const) : [])];
};

/** Im Hafen lässt sich ein Schiff abgeben, auch wenn es sonst nach Plan fährt. */
function letGo(g: GameState, s: Ship, scrap: boolean): void {
  s.lots = [];
  s.line = -1;
  s.mode = 'tramp';
  s.state = 'idle';
  sellShip(g, s, scrap);
}
const yearly = (s: Ship): number => s.months.reduce((a, x) => a + x, 0);

/** Monatliche Entscheidungen eines Mitbewerbers. */
export function monthlyRival(g: GameState, c: Company): void {
  if (!c.alive || c.id === 0) return;
  const year = yearNow(g);
  const ships = g.ships.filter((s) => s.owner === c.id);
  for (const s of ships) crew(g, s);
  // Alte und unrentable Schiffe gehen zuerst.
  const free = ships.filter((s) => s.state === 'idle' || s.state === 'wait' || s.state === 'work');
  const purse = c.cash + Math.max(0, creditLimit(g, c.id) * 0.7 - c.loan);
  const limit = c.style === 'tramp' ? 26 : 23;
  const old = free.filter((s) => ageOf(g, s) > limit || (ageOf(g, s) > limit - 6 && yearly(s) < 0)).sort((a, b) => a.built - b.built)[0];
  if (old && (ships.length > 2 || purse > shipValue(g, old) * 3)) letGo(g, old, true);
  if (c.cash < 0) {
    const room = creditLimit(g, c.id) - c.loan;
    if (room > -c.cash * 1.3) {
      const take = Math.min(room, -c.cash * 1.5);
      c.loan += take;
      c.cash += take;
    } else if (free.some((s) => s !== old) && ships.length > 2) letGo(g, free.filter((s) => s !== old).sort((a, b) => yearly(a) / a.spec.tdw - yearly(b) / b.spec.tdw)[0], false);
    else if (c.cash < -creditLimit(g, c.id) * 0.8) collapse(g, c);
    return;
  }
  if (c.loan > 0 && c.cash > c.loan * 0.4) {
    const pay = Math.min(c.loan, c.cash * 0.5);
    c.loan -= pay;
    c.cash -= pay;
  }
  // Mitbewerber verteilen einen Teil ihres Geldes an ihre Familien, sonst wüchsen sie ohne Ende.
  if (c.cash > 0) c.cash -= c.cash * 0.011;
  const orders = g.orders.filter((o) => o.owner === c.id).length;
  if (ships.length + orders < fleetCap(g) * (rivalPlan(c)?.scale ?? 1) && chance(g, 0.35 * g.difficulty.rivals)) invest(g, c, year, purse);
  if ((c.style === 'linie' || c.style === 'box') && chance(g, 0.25)) arrangeLines(g, c);
  if (c.offices.length < 6 && c.cash > 1_500_000 * curve([1955, 1, 2000, 9], year) && chance(g, 0.08)) {
    const ports = PORTS.map((_, i) => i).filter((i) => portSize(i, year) > 4 && !c.offices.some((o) => o.port === i));
    if (ports.length) setOffice(g, c.id, pick(g, ports));
  }
  for (const s of g.ships) if (s.owner === c.id && s.state === 'idle') dispatch(g, s);
}

function invest(g: GameState, c: Company, year: number, purse: number): void {
  // Ist der Wunschtyp zu teuer, tut es auch ein bewährter.
  const list = [pick(g, wants(c, year)), pick(g, wants(c, year)), ...(c.style === 'linie' ? (['stueckgut'] as const) : [])];
  for (const cls of new Set(list)) if (acquire(g, c, cls, year, purse)) return;
}
function acquire(g: GameState, c: Company, cls: ShipClassId, year: number, purse: number): boolean {
  const k = SHIP_CLASS[cls];
  if (year < k.from + 0.5) return false;
  const lead = k.holds[0];
  // Wer antizyklisch kauft, lässt in Boomjahren die Finger davon. In der Flaute kauft niemand auf Pump.
  const mood = g.lagged[lead];
  if (c.style === 'tramp' && mood > 1.35 && chance(g, 0.7)) return false;
  const money = mood < 0.75 ? c.cash : purse;
  const second = g.used.filter((u) => u.spec.cls === cls && u.price < money * 0.62 && year - u.built < 15 && u.cond > 52).sort((a, b) => b.spec.tdw - a.spec.tdw)[0];
  if (second && (c.style === 'tramp' || chance(g, 0.35))) {
    const s = buyUsed(g, c.id, second, freshName(g, c), Math.max(0, money - c.cash));
    if (typeof s === 'string') return false;
    s.mode = 'tramp';
    crew(g, s);
    dispatch(g, s);
    return true;
  }
  const yards = yardsNow(year);
  if (!yards.length) return false;
  const yard = pick(g, yards);
  const spec = commonSpec(g, cls, randRange(g, 0.35, 0.95), year, rivalPlan(c)?.green);
  spec.tdw = Math.floor(Math.min(spec.tdw, yardMax(yard, cls, year)) / 100) * 100;
  if (spec.tdw < curve(k.min, year)) return false;
  const price = newbuildPrice(g, spec, yard);
  if (price * 0.72 > money || price * 0.32 > c.cash) return false;
  const o = orderShip(g, c.id, freshName(g, c), spec, yard);
  if (typeof o === 'string') return false;
  if (spec.tdw > 60_000 && chance(g, 0.3)) news(g, 'rivale', 0, `${c.name} bestellt groß`, `Ein ${k.name} mit ${spec.tdw.toLocaleString('de-DE')} Tonnen soll in zwei Jahren fahren.`);
  return true;
}

/** Wenn das Geld alle ist. Meistens findet sich noch einmal jemand, der einspringt. */
function collapse(g: GameState, c: Company): void {
  const year = yearNow(g);
  if (year - (c.saved ?? 0) < 14 || !chance(g, 0.8)) {
    bankrupt(g, c);
    return;
  }
  c.saved = year;
  c.loan *= 0.3;
  c.cash = 400_000 * wealth(year);
  const [title, text] = pick(g, [
    [`${c.name} bekommt frisches Geld`, 'Ein stiller Teilhaber hat die Schulden übernommen. Er ist so still, dass niemand seinen Namen kennt.'],
    [`Vergleich bei ${c.name}`, 'Die Gläubiger verzichten auf zwei Drittel, die Familie auf den Zweitwagen.'],
    [`Der Staat hilft ${c.name}`, 'Es gehe um Arbeitsplätze, heißt es. Alma fragt, ob das auch für unsere gilt.'],
  ] as const);
  news(g, 'rivale', 0, title, text, { port: c.home });
}

/** Richtet Linien ein und teilt ihnen Schiffe zu. */
function arrangeLines(g: GameState, c: Company): void {
  const year = yearNow(g);
  const cls: ShipClassId = year > 1970 && g.ships.some((s) => s.owner === c.id && s.spec.cls === 'container') ? 'container' : 'stueckgut';
  const spare = g.ships.filter((s) => s.owner === c.id && s.spec.cls === cls && s.mode === 'tramp');
  for (const l of g.lines.filter((x) => x.owner === c.id)) {
    const on = lineShips(g, l);
    // Was ein Jahr lang nichts einbringt, wird eingestellt.
    if (!on.length || (today(g) - l.since > 400 && on.reduce((a, s) => a + yearly(s), 0) < 0)) {
      closeLine(g, l.id);
      for (const s of on) s.mode = 'tramp';
    } else if (on.length === 1 && spare.length) {
      const s = spare.pop()!;
      s.mode = 'linie';
      s.line = l.id;
      s.leg = 0;
    }
  }
  // Schiffe ohne passende Linie finden sich zu Paaren zusammen.
  if (spare.length < 2 || g.lines.filter((l) => l.owner === c.id).length >= 5) return;
  const ships = spare.slice(0, 2);
  const big = PORTS.map((_, i) => i).filter((i) => portSize(i, year) > 3 && (cls !== 'container' || hasBox(i, year)) && portDraft(i, year) > 0.5 + ships[0].spec.tdw ** 0.3 * 0.503);
  let best: number[] | null = null;
  let top = 0;
  for (let n = 0; n < 14; n++) {
    const stops = [c.home];
    while (stops.length < 3 + Math.floor(n / 5) && big.length > 4) {
      const p = pick(g, big);
      if (!stops.includes(p)) stops.push(p);
    }
    const f = forecast(g, c.id, stops, ships, 1);
    if (!f.problems.length && f.profit > top) {
      top = f.profit;
      best = stops;
    }
  }
  if (!best) return;
  const line = { id: g.nextId++, owner: c.id, name: lineName(best, year), stops: best, speed: 1 as const, pool: {}, since: today(g), earned: 0, months: [0] };
  g.lines.push(line);
  for (const s of ships) {
    s.mode = 'linie';
    s.line = line.id;
    s.leg = 0;
  }
  if (chance(g, 0.5)) news(g, 'rivale', 0, `${c.name} fährt nach Plan`, `Neue Linie ${line.name}, zwei Schiffe, ${best.length} Häfen.`);
}

function bankrupt(g: GameState, c: Company): void {
  for (const s of g.ships.filter((x) => x.owner === c.id)) {
    const k = captainOf(g, s);
    if (k) {
      k.owner = -1;
      k.ship = -1;
    }
  }
  const ships = g.ships.filter((s) => s.owner === c.id);
  // Die Flotte kommt unter den Hammer.
  for (const s of ships.slice(0, 5)) {
    g.used.push({ id: g.nextId++, name: s.name, spec: s.spec, built: s.built, cond: Math.round(s.cond), port: s.port, price: Math.round(shipValue(g, s) * 0.72), until: today(g) + 120, seller: `Konkursmasse ${c.name}` });
  }
  g.ships = g.ships.filter((s) => s.owner !== c.id);
  g.captains = g.captains.filter((k) => k.owner !== c.id);
  g.lines = g.lines.filter((l) => l.owner !== c.id);
  g.orders = g.orders.filter((o) => o.owner !== c.id);
  c.alive = false;
  c.offices = [];
  for (const x of g.companies) x.shares[c.id] = 0;
  news(g, 'rivale', 0, `${c.name} ist zahlungsunfähig`, `${ships.length} Schiffe werden versteigert, das Mahagoni auch. Auf dem Gebrauchtmarkt gibt es in den nächsten Wochen Gelegenheiten.`, { big: true });
}

/** Neue Mitbewerber treten auf, sobald ihre Zeit gekommen ist. */
export function rivalsArrive(g: GameState): void {
  const year = yearNow(g);
  if (g.mode === 'kueste') return;
  for (const plan of RIVALS) {
    if (plan.from > year || g.companies.some((c) => c.name === plan.name)) continue;
    const c = foundRival(g, plan);
    news(g, 'rivale', 0, `Neu im Geschäft: ${c.name}`, plan.text, { port: c.home });
  }
}

/** Gelegentliche Meldung aus der Welt der anderen. */
export function rivalGossip(g: GameState): void {
  const alive = g.companies.filter((c) => c.id > 0 && c.alive);
  if (!alive.length || !chance(g, 0.12)) return;
  const c = pick(g, alive);
  const plan = rivalPlan(c);
  if (!plan) return;
  const n = g.ships.filter((s) => s.owner === c.id).length;
  const [title, text] = pick(g, [
    [`${plan.boss} gibt sich die Ehre`, `${c.name} feiert in ${portName(PORTS[c.home], yearNow(g))} und lässt ${n} Schiffe über die Toppen flaggen.`],
    [`${c.name} bestellt neue Teppiche`, 'Im Kontor der Konkurrenz soll man jetzt bis zu den Knöcheln einsinken. Alma findet das unpraktisch.'],
    [`${plan.boss} zitiert dich`, '„Wir nehmen die Kleinen durchaus zur Kenntnis.“ Alma hat den Artikel an die Tür zum Klo gehängt.'],
    [`Kapitän verlässt ${c.name}`, 'Angeblich ging es um die Qualität des Kaffees.'],
  ] as const);
  news(g, 'rivale', 0, title, text);
}
