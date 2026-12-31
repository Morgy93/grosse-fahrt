import { GOOD_INDEX, GOODS, type CargoClass, type GoodId } from './data/goods.ts';
import { PORTS } from './data/ports.ts';
import { WAGES } from './data/prices.ts';
import { ENGINE, burnPerDay, canCarry, handlingRate, opexPerDay, basePrice, type ShipClassId, type ShipSpec } from './data/ships.ts';
import { KIEL, PANAMA, POLAR, portDistance, portVia, SUEZ } from './routes.ts';
import type { Company, GameState, Offer, OfferTag, Ship } from './types.ts';
import { chance, clamp, curve, dateOf, dayOf, gauss, lerp, pickWeighted, rand, randRange, TICKS_PER_DAY, yearOf, type Curve } from './util.ts';

/** Was die Frachtrechnung von der Welt wissen muss. Ein Spielstand erfüllt das, ein gedachtes ruhiges Jahr auch. */
export type Climate = Pick<GameState, 't' | 'effects' | 'shut'>;

export const today = (g: Pick<GameState, 't'>): number => g.t / TICKS_PER_DAY;
export const yearNow = (g: Pick<GameState, 't'>): number => yearOf(g.t / TICKS_PER_DAY);

// ---------------------------------------------------------------- Handelslisten

export interface Trade {
  good: number;
  /** +1 Ausfuhr (günstig zu kaufen), −1 Einfuhr (gut zu verkaufen). */
  dir: 1 | -1;
  weight: Curve;
}

/** Was jeder Hafen handelt, in fester Reihenfolge. */
export const TRADES: readonly (readonly Trade[])[] = PORTS.map((p) => [
  ...Object.entries(p.ex).map(([id, weight]) => ({ good: GOOD_INDEX[id as GoodId], dir: 1 as const, weight: weight as Curve })),
  ...Object.entries(p.im).map(([id, weight]) => ({ good: GOOD_INDEX[id as GoodId], dir: -1 as const, weight: weight as Curve })),
]);

interface Partner {
  port: number;
  weight: Curve;
}
const partners = (dir: 1 | -1): readonly (readonly Partner[])[] => GOODS.map((_, good) => PORTS.flatMap((_p, port) => TRADES[port].filter((t) => t.good === good && t.dir === dir).map((t) => ({ port, weight: t.weight }))));
/** Häfen je Ware, die sie einführen und die sie ausführen. */
export const IMPORTERS = partners(-1);
export const EXPORTERS = partners(1);

/** Was hier zurzeit wirklich gehandelt wird. Manche Waren gibt es erst später oder nicht mehr. */
export const tradesNow = (port: number, year: number): Trade[] => TRADES[port].filter((t) => curve(t.weight, year) > 0.02 && curve(GOODS[t.good].volume, year) > 0.02);

export const tradeIndex = (port: number, good: number): number => TRADES[port].findIndex((t) => t.good === good);

/** Wachstum des Welthandels gegenüber 1955. */
export const WORLD_TRADE: Curve = [1955, 1, 1973, 2.6, 1980, 3, 1990, 3.8, 2000, 5.6, 2008, 8, 2009.5, 7.2, 2020, 10.5, 2035, 12.5];

export const portSize = (port: number, year: number): number => curve(PORTS[port].size, year);
export const portDraft = (port: number, year: number): number => curve(PORTS[port].draft, year);
export const hasBox = (port: number, year: number): boolean => PORTS[port].box > 0 && year >= PORTS[port].box;

/** Größte Tragfähigkeit, die ein Hafen aufnimmt. */
export const maxTdw = (port: number, year: number): number => 1000 * (portDraft(port, year) / 4) ** (1 / 0.3);

// ---------------------------------------------------------------- Welt und Zeit

/** Schwerölpreis je Tonne. */
const FUEL: Curve = [1955, 42, 1970, 38, 1973.7, 44, 1974.2, 150, 1978.8, 140, 1980.3, 300, 1983, 290, 1986.5, 125, 1990.6, 150, 1998.8, 95, 2000.8, 190, 2004, 210, 2008.5, 560, 2009.1, 270, 2012, 600, 2014.5, 560, 2016.1, 190, 2018.8, 400, 2020.3, 230, 2022.4, 720, 2023.5, 520, 2026, 480, 2035, 430];
/** Abgabe je Tonne CO₂. */
export const CO2: Curve = [2023.9, 0, 2024, 18, 2026, 45, 2030, 105, 2035, 185, 2045, 280];

export function effect(g: Climate, kind: string, key: string): number {
  let f = 1;
  const d = today(g);
  for (const e of g.effects) if (e.kind === kind && (e.key === key || e.key === '*') && d >= e.from && d < e.until) f *= e.factor;
  return f;
}

export const fuelPrice = (g: Climate): number => curve(FUEL, yearNow(g)) * effect(g, 'fuel', '*');

/** Kosten je Tonne Schweröläquivalent für diesen Antrieb samt CO₂-Abgabe. */
export function engineFuel(g: Climate, s: ShipSpec, fuel = fuelPrice(g), year = yearNow(g)): number {
  const e = ENGINE[s.engine];
  return fuel * curve(e.fuel, year) + curve(CO2, year) * 3.1 * e.co2;
}

/** Historischer Verlauf der Frachtraten je Ladungsart, 1 ist ein normales Jahr. */
export const RATE_HISTORY: Record<CargoClass, readonly number[]> = {
  S: [1955, 1.08, 1956.9, 1.3, 1957.5, 1.12, 1959, 0.92, 1963, 0.96, 1967.6, 1.12, 1970, 1.05, 1974, 1.28, 1976, 0.95, 1980, 1.1, 1983, 0.8, 1986, 0.72, 1990, 0.96, 1995, 1.06, 1998, 0.86, 2000, 1, 2002, 0.82, 2004.5, 1.35, 2008.3, 1.2, 2009.2, 0.5, 2010.5, 1.06, 2012, 0.84, 2016, 0.7, 2018, 0.9, 2020.3, 0.76, 2021.6, 2.6, 2022.3, 2.3, 2023.3, 0.8, 2024.5, 1.4, 2025.6, 1.05, 2028, 0.95, 2035, 1],
  K: [1955, 1.05, 1973, 1.1, 1980, 1, 1986, 0.85, 1990, 1.15, 1998, 0.85, 2005, 1.05, 2009, 0.75, 2015, 0.95, 2021.6, 1.7, 2023.5, 0.95, 2035, 1],
  B: [1955, 1.22, 1956.9, 1.65, 1958, 0.82, 1962, 0.72, 1966, 0.9, 1970, 1.5, 1971.5, 0.78, 1973.8, 2, 1975.5, 0.72, 1978, 0.66, 1980.5, 1.5, 1982.5, 0.58, 1986.5, 0.52, 1989, 1.05, 1992, 0.82, 1995, 1.25, 1998.7, 0.62, 2000.5, 1, 2001.8, 0.68, 2004, 2.2, 2005.7, 1.4, 2008.4, 3.3, 2008.95, 0.45, 2010, 1.4, 2012, 0.74, 2016, 0.56, 2018, 0.95, 2020.3, 0.62, 2021.8, 2.1, 2023, 0.9, 2026, 1, 2035, 1],
  T: [1955, 1, 1956.95, 2.1, 1957.6, 1, 1959, 0.72, 1965, 0.78, 1967.7, 1.85, 1969, 1.1, 1970.7, 1.85, 1972, 0.82, 1973.7, 2.8, 1974.3, 0.9, 1975.5, 0.48, 1979.5, 0.86, 1982, 0.44, 1986, 0.58, 1990.8, 1.25, 1994, 0.68, 1997.5, 1.05, 1999.5, 0.62, 2000.9, 1.8, 2002, 0.72, 2004.8, 2.1, 2007, 1.3, 2008.5, 1.85, 2009.5, 0.7, 2013, 0.58, 2015.5, 1.4, 2018, 0.54, 2019.8, 1.5, 2020.4, 2.3, 2021, 0.55, 2022.9, 1.95, 2024, 1.5, 2027, 1, 2035, 0.85],
  G: [1964, 1, 1979, 1.25, 1985, 0.72, 2005, 1, 2012, 1.6, 2016, 0.64, 2018.9, 1.55, 2020.5, 0.66, 2022.7, 2.4, 2024.5, 1, 2035, 1.1],
  A: [1955, 1, 1975, 1.15, 1985, 1.25, 1995, 1, 2008, 1.25, 2009.5, 0.64, 2019, 0.82, 2023.5, 2.2, 2025.5, 1.35, 2035, 1],
};

/** Aktuelle Frachtrate einer Ladungsart gegenüber einem normalen Jahr. */
export function rateOf(g: GameState, cls: CargoClass): number {
  return curve(RATE_HISTORY[cls], yearNow(g)) * (1 + g.drift[cls]) * effect(g, 'rate', cls);
}

/** Erlaubte Durchfahrten für ein Schiff dieser Größe. */
export function passMask(g: Climate, tdw: number, ice = false): number {
  const y = yearNow(g);
  let m = 0;
  if (!g.shut.suez && tdw <= curve([1955, 36000, 1964, 60000, 1975, 70000, 1980, 150000, 2001, 200000, 2010, 240000, 2015, 330000], y)) m |= SUEZ;
  if (!g.shut.panama && tdw <= (y < 2016.5 ? 66000 : 128000)) m |= PANAMA;
  if (tdw <= 22000) m |= KIEL;
  if (ice && y >= 2028) {
    const month = dateOf(today(g)).m;
    if (month >= 6 && month <= 9) m |= POLAR;
  }
  return m;
}

/** Kanalgebühren für eine Strecke. */
export function canalFee(via: number, tdw: number, year: number): number {
  if (!via) return 0;
  let f = 0;
  if (via & SUEZ) f += 1500 + 0.3 * tdw;
  if (via & PANAMA) f += 1500 + 0.28 * tdw;
  if (via & KIEL) f += 40 + 0.05 * tdw;
  if (via & POLAR) f += 6000 + 0.1 * tdw;
  return f * curve(WAGES, year);
}

/** Hafengeld je Anlauf. */
export const portFee = (tdw: number, size: number, year: number): number => (60 + 0.5 * tdw ** 0.74 * (0.75 + size * 0.08)) * curve(WAGES, year);

/** Einfluss des Hafens auf die Umschlagleistung. */
export const portSpeed = (size: number): number => 0.78 + size * 0.075;

// ---------------------------------------------------------------- Frachtraten

const typical: Partial<ShipSpec> = { engine: 'diesel', extras: [], quality: 1 };

/** Kosten je Raumtonne, die ein übliches Schiff auf dieser Strecke hätte. */
function unitCost(g: Climate, cls: ShipClassId, cargo: CargoClass, tdw: number, knots: number, from: number, to: number, year: number, fuel: number): number {
  const s = { ...typical, cls, tdw, speed: knots } as ShipSpec;
  const mask = passMask(g, tdw);
  const nm = portDistance(from, to, mask);
  const sea = nm / (24 * knots * 0.96);
  const rate = handlingRate(s, cargo, year, cls === 'container');
  const dock = (tdw * 0.85 * (1 / portSpeed(portSize(from, year)) + 1 / portSpeed(portSize(to, year)))) / rate + 0.9;
  const day = opexPerDay(s, year) + basePrice(s, year) * 0.00028;
  const bunker = burnPerDay(s, year - 4, knots) * (fuel + curve(CO2, year) * 2.2) * sea;
  return ((sea + dock) * day + bunker + 2 * portFee(tdw, 3, year) + canalFee(portVia(from, to, mask), tdw, year)) / (tdw * 0.85);
}

const smooth = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Übliche Fracht für einen Posten ohne Marktlage. */
export function fairFreight(g: Climate, good: number, tons: number, from: number, to: number): number {
  const year = yearNow(g);
  const gd = GOODS[good];
  const near = coastal(from, to);
  const base = curve(FUEL, year);
  const fuel = base + (fuelPrice(g) - base) * 0.7;
  const cap = Math.min(maxTdw(from, year), maxTdw(to, year));
  const own = gd.cls === 'A' && year < 1965;
  const space = tons * (gd.cls === 'A' && !own ? 1 : gd.stow);
  const size = (lo: number, hi: number): number => Math.min(cap, clamp(space * 1.15, lo, Math.max(lo, hi)));
  let c: number;
  switch (own ? 'S' : gd.cls) {
    case 'S':
    case 'K': {
      const cold = gd.cls === 'K';
      const small = near && space < 5500;
      const old = small
        ? unitCost(g, cold ? 'kuehl' : 'kuemo', cold ? 'K' : 'S', size(cold ? 1800 : 500, cold ? 3500 : 4500), cold ? 15 : curve([1955, 10, 1985, 12], year), from, to, year, fuel) * (cold ? 0.8 : 1)
        : unitCost(g, cold ? 'kuehl' : 'stueckgut', cold ? 'K' : 'S', size(cold ? 4500 : 8500, cold ? 9000 : 14000), cold ? 17 : 14.5, from, to, year, fuel);
      const box = year >= 1967 && hasBox(from, year) && hasBox(to, year);
      if (!box) { c = old; break; }
      const big = near ? 9000 : curve([1967, 11000, 1975, 24000, 1990, 42000, 2005, 80000, 2020, 150000], year);
      const boxed = unitCost(g, 'container', 'S', Math.min(cap, Math.max(big, space)), curve([1967, 19, 1973, 21, 1982, 18, 2005, 22, 2012, 17], year), from, to, year, fuel) + 1.6;
      // Die Kiste drückt die Stückgutraten Jahr für Jahr ein Stück weiter.
      const w = smooth(1967, 1988, year) * (cold ? 0.55 : 0.85);
      c = old * (1 - w) + Math.min(old, boxed * 1.12) * w;
      break;
    }
    case 'B':
      c = near && space < 6000
        ? unitCost(g, 'kuemo', 'B', size(500, curve([1955, 1400, 2000, 6000], year)), curve([1955, 10, 1985, 12], year), from, to, year, fuel)
        : unitCost(g, 'massengut', 'B', size(8000, curve([1955, 18000, 1975, 90000, 2005, 180000], year)), 13.5, from, to, year, fuel);
      break;
    case 'T':
      c = unitCost(g, 'tanker', 'T', size(near ? 3500 : 12000, curve([1955, 32000, 1975, 240000], year)), 14.5, from, to, year, fuel);
      break;
    case 'G':
      c = unitCost(g, 'gas', 'G', size(20000, 120000), 17.5, from, to, year, fuel);
      break;
    default:
      c = unitCost(g, 'auto', 'A', size(4500, 16000), 17.5, from, to, year, fuel);
  }
  return c * space;
}

/** Aufschlag auf die Selbstkosten. Er deckt Leerfahrten, Liegetage und den Gewinn. */
const COAST_MARGIN: Curve = [1955, 2, 1957, 1.95, 1960, 1.7, 1963, 1.62, 1971, 1.6, 1976, 1.68, 1983, 1.86, 1990, 1.88, 2000, 1.98, 2010, 2.04, 2035, 2.08];
const MARGIN: Record<CargoClass, Curve> = {
  S: [1955, 1.36, 1959, 1.24, 1963, 1.12, 1967, 1.18, 1971, 1.3, 1976, 1.36, 1983, 1.24, 1990, 1.2, 1997, 1.12, 2003, 1.02, 2008, 1.12, 2010, 1.32, 2018, 1.46, 2024, 1.36, 2035, 1.36],
  K: [1955, 1.85, 1963, 1.8, 1971, 2.2, 1983, 2.6, 1997, 2.8, 2003, 2.6, 2010, 2.9, 2020, 2.6, 2035, 2.8],
  B: [1955, 1.6, 1959, 1.5, 1964, 1.42, 1967, 1.32, 1973, 1.24, 1976, 1.38, 1983, 1.42, 1990, 1.35, 2003, 1.27, 2008, 1.2, 2010, 1.33, 2018, 1.36, 2024, 1.2, 2035, 1.18],
  T: [1955, 2.1, 1959, 1.85, 1963, 1.68, 1967, 1.56, 1971, 1.3, 1976, 1.42, 1983, 1.5, 1990, 1.4, 1997, 1.3, 2008, 1.2, 2010, 1.32, 2018, 1.32, 2024, 1.17, 2035, 1.26],
  G: [1965, 2.2, 1976, 1.8, 1983, 1.6, 1990, 1.6, 1997, 1.38, 2010, 1.48, 2016, 1.38, 2035, 1.46],
  A: [1955, 1.6, 1965, 3.2, 1997, 3.4, 2010, 3.2, 2020, 2.1],
};
/** Zwischen Containerhäfen gelten die Tarife der großen Linien, und die lassen sich die Pünktlichkeit bezahlen. */
const BOX_MARGIN: Curve = [1967, 1.6, 1983, 1.86, 1997, 1.82, 2004, 1.72, 2008, 1.75, 2010, 1.9, 2018, 1.95, 2024, 1.78, 2035, 1.75];
const boxShare = (year: number, from: number, to: number): number => (year >= 1967 && hasBox(from, year) && hasBox(to, year) ? smooth(1967, 1988, year) * 0.85 : 0);
/** Sehr große Partien fahren fast immer nur in eine Richtung, die Rückreise ist leer. */
const oneWay = (cls: CargoClass, tons: number): number => (cls === 'B' || cls === 'T' ? 1 + 0.5 * clamp((tons - 28_000) / 110_000, 0, 1) : 1);

/** Fracht in einem Jahr ohne Hochs und Tiefs. */
export function calmFreight(g: Climate, good: number, tons: number, from: number, to: number): number {
  const cls = GOODS[good].cls;
  const year = yearNow(g);
  if (coastal(from, to)) return fairFreight(g, good, tons, from, to) * curve(COAST_MARGIN, year);
  let m = curve(MARGIN[cls], year);
  if (cls === 'S') m += (curve(BOX_MARGIN, year) - m) * boxShare(year, from, to);
  return fairFreight(g, good, tons, from, to) * m * oneWay(cls, tons);
}

/** Marktübliche Fracht heute. An der Küste schlagen die Launen des Weltmarkts nur gedämpft durch. */
export const marketFreight = (g: GameState, good: number, tons: number, from: number, to: number): number =>
  calmFreight(g, good, tons, from, to) * rateOf(g, GOODS[good].cls) ** (coastal(from, to) ? 0.45 : 0.8);

// ---------------------------------------------------------------- Warenpreise
//
// Beim Erzeuger kostet eine Ware etwas weniger als auf dem Weltmarkt. Beim Verbraucher kommt ein Aufschlag
// dazu. Er deckt, was der Transport von den nächsten Erzeugern üblicherweise kostet, und lässt einen Gewinn.
// Je weiter der Weg, desto größer ist also der Unterschied. Alles, was sich im Hafen bewegt, misst sich an
// diesem Aufschlag und nicht am Warenwert: das Auf und Ab der Tage genauso wie der Druck großer Mengen.
// Sonst wäre bei teuren Waren jede kleine Schwankung mehr wert als eine Reise um die halbe Welt.

/** Weltmarktpreis einer Ware heute. */
export const worldPrice = (g: GameState, good: number): number => curve(GOODS[good].price, yearNow(g)) * effect(g, 'price', GOODS[good].id);

/** Maklergebühr beim Kauf und beim Verkauf. */
const FEE = 0.012;
/**
 * Aufschlag im Verhältnis zu den reinen Transportkosten. Er liegt etwas über dem, was Fracht einbringt, denn wer handelt,
 * riskiert sein eigenes Geld. Seit alle Welt dieselben Preise im Netz sieht, ist weniger zu holen.
 */
const HAUL: Curve = [1955, 1.95, 1965, 1.73, 1995, 1.67, 2003, 1.38, 2035, 1.32];
/** Teure Ware trägt einen höheren Aufschlag, wie in den Tarifen der alten Linien. Dafür bindet sie mehr Geld. */
const worthy = (price: number): number => 1 + 0.3 * Math.sqrt(price / 1000);
/** Aufnahmefähigkeit eines mittleren Hafens in üblichen Partien. */
const ROOM = 2;
/** Übliche Schwankung im Verhältnis zum Aufschlag, beim Erzeuger und beim Verbraucher. */
const SWING = [0.12, 0.18] as const;
/** So weit steigt der Preis beim Erzeuger im Verhältnis zum Aufschlag, wenn jemand die Aufnahmefähigkeit einmal leerkauft. */
const PULL = 0.25;
/** Vorrat beim Erzeuger, gemessen an der Aufnahmefähigkeit. */
const STOCK = 4;
/** So viel ist nach einem Tag noch von einer Laune des Marktes übrig, und so viel vom Druck großer Geschäfte. */
const FADE = 0.955;
const EASE = 0.972;
/** Anteil der drei nächsten Partner am Aufschlag. */
const NEAREST = [0.5, 0.3, 0.2];

interface Markup {
  /** Aufschlag je Tonne. */
  extra: number;
  /** Aufnahmefähigkeit in Tonnen. So viel drückt den Aufschlag auf ein gutes Drittel. */
  room: number;
}
const markups = new Map<number, Markup>();

/**
 * Aufschlag in einem ruhigen Jahr. Er hängt nur am Hafen, an der Ware, am Jahr und an gesperrten Kanälen,
 * nie an Zufall oder Tagesgeschehen. Beim Erzeuger zählt der Weg zu den nächsten Kunden, daran hängt,
 * wie weit seine Preise schwanken.
 */
function yearMarkup(port: number, i: number, year: number, shut: GameState['shut']): Markup {
  const key = (((year * 2 + +shut.suez) * 2 + +shut.panama) * PORTS.length + port) * 64 + i;
  const hit = markups.get(key);
  if (hit) return hit;
  const { good, dir, weight } = TRADES[port][i];
  const calm: Climate = { t: dayOf(year) * TICKS_PER_DAY, effects: [], shut: { ...shut } };
  const others = (dir < 0 ? EXPORTERS : IMPORTERS)[good].filter((x) => x.port !== port && curve(x.weight, year) > 0.15);
  const price = curve(GOODS[good].price, year);
  // Ohne Gegenstück im selben Jahr bleibt ein kleiner Aufschlag auf den Warenwert.
  let m: Markup = { extra: price * 0.05, room: 1000 };
  if (others.length) {
    // Übliche Partie im Mittel aller Partner, kleine Küstenladungen und große aus Übersee zusammen.
    let sum = 0;
    let all = 0;
    for (const x of others) {
      const w = curve(x.weight, year);
      sum += Math.log(usualLot(good, x.port, port, year)) * w;
      all += w;
    }
    const lot = Math.exp(sum / all);
    const freight = others
      .map((x) => {
        const [from, to] = dir < 0 ? [x.port, port] : [port, x.port];
        const tons = Math.min(lot, lotCap(good, from, to, year));
        return fairFreight(calm, good, tons, from, to) / tons;
      })
      .sort((x, y) => x - y)
      .slice(0, NEAREST.length);
    const mean = freight.reduce((x, f, k) => x + f * NEAREST[k], 0) / freight.reduce((x, _, k) => x + NEAREST[k], 0);
    m = { extra: mean * curve(HAUL, year) * worthy(price), room: ROOM * lot * Math.sqrt(Math.max(0.2, curve(weight, year))) * (0.5 + portSize(port, year) * 0.2) };
  }
  markups.set(key, m);
  return m;
}

/** Aufschlag heute, zwischen den Jahren fließend. */
function markup(g: GameState, port: number, i: number): Markup {
  const year = yearNow(g);
  const y = Math.floor(year);
  const a = yearMarkup(port, i, y, g.shut);
  const b = yearMarkup(port, i, y + 1, g.shut);
  const f = year - y;
  const d = g.difficulty;
  return { extra: lerp(a.extra, b.extra, f) * d.margin, room: lerp(a.room, b.room, f) * (TRADES[port][i].dir < 0 ? d.demand : d.supply) };
}

/** Preislage einer Ware in einem Hafen. */
interface Level {
  /** Fester Teil des Preises. */
  base: number;
  /** Aufschlag des Verbrauchers, er schwindet mit der verkauften Menge. */
  extra: number;
  /** Tonnen, nach denen der Aufschlag des Verbrauchers auf ein gutes Drittel gefallen ist. */
  room: number;
  /** Anstieg des festen Teils je Tonne Kauf, beim Verbraucher null. */
  climb: number;
}

function levelOf(g: GameState, port: number, i: number, noise: number, press: number): Level {
  const { good, dir } = TRADES[port][i];
  const gd = GOODS[good];
  const { extra, room } = markup(g, port, i);
  const base = worldPrice(g, good) * (1 - gd.spread);
  const swing = gd.noise ? clamp(noise / gd.noise, -2.5, 2.5) : 0;
  if (dir > 0) {
    const climb = (PULL * extra) / (base * room);
    return { base: Math.max(base * 0.4, base + swing * SWING[0] * extra) * Math.exp(climb * press * room), extra: 0, room, climb };
  }
  // Die Gebühren beider Seiten zahlt am Ende der Verbraucher.
  return { base: (base * (1 + FEE)) / (1 - FEE), extra: extra * (1 + swing * SWING[1]) * Math.exp(press), room, climb: 0 };
}
const levelNow = (g: GameState, port: number, i: number): Level => levelOf(g, port, i, g.ports[port].noise[i], g.ports[port].press[i]);
/** Notpreis für Ware, die in diesem Hafen eigentlich niemand handelt. */
const forced = (g: GameState, good: number): Level => ({ base: worldPrice(g, good) * 0.72, extra: 0, room: 1, climb: 0 });

/** Preis für die erste Tonne. */
export function portPrice(g: GameState, port: number, good: number): number {
  const i = tradeIndex(port, good);
  const l = i < 0 ? forced(g, good) : levelNow(g, port, i);
  return l.base + l.extra;
}
/** Preis ohne Zufall und ohne den Druck früherer Geschäfte. */
export function usualPrice(g: GameState, port: number, good: number): number {
  const i = tradeIndex(port, good);
  const l = i < 0 ? forced(g, good) : levelOf(g, port, i, 0, 0);
  return l.base + l.extra;
}
/** Üblicher Aufschlag je Tonne und Aufnahmefähigkeit in Tonnen. */
export function usualMarkup(g: GameState, port: number, good: number): Markup {
  const i = tradeIndex(port, good);
  return i < 0 ? { extra: 0, room: 0 } : markup(g, port, i);
}

/** Rechnet eine Menge in Geld um. Der Kurs bewegt sich mit der Menge. */
export type Quote = (tons: number) => number;

const rising = (k: number): number => (Math.abs(k) < 1e-6 ? 1 : (Math.exp(k) - 1) / k);
const buying = (l: Level): Quote => (tons) => (l.base * rising(l.climb * tons) + l.extra) * tons * (1 + FEE);
const selling = (l: Level): Quote => (tons) => (l.base * rising(-l.climb * tons) + l.extra * rising(-tons / l.room)) * tons * (1 - FEE);

/** Kosten für den Kauf einer Menge, der Kurs steigt dabei. */
export function buyQuote(g: GameState, port: number, good: number, tons: number): number {
  const i = tradeIndex(port, good);
  return buying(i < 0 ? forced(g, good) : levelNow(g, port, i))(tons);
}
/** Erlös für den Verkauf einer Menge, der Kurs fällt dabei. */
export function sellQuote(g: GameState, port: number, good: number, tons: number): number {
  const i = tradeIndex(port, good);
  return selling(i < 0 ? forced(g, good) : levelNow(g, port, i))(tons);
}
/** Merkt sich ein Geschäft. Käufe treiben den Preis, Verkäufe drücken ihn, gemessen an der Aufnahmefähigkeit. */
export function pressPrice(g: GameState, port: number, good: number, tons: number): void {
  const i = tradeIndex(port, good);
  if (i >= 0) g.ports[port].press[i] = clamp(g.ports[port].press[i] + tons / markup(g, port, i).room, -6, 6);
}
/** Bis zu dieser Menge gibt der Hafen eine Ware her. */
export const stockOf = (g: GameState, port: number, good: number): number => {
  const i = tradeIndex(port, good);
  if (i < 0 || TRADES[port][i].dir < 0) return 0;
  return Math.max(0, Math.round((markup(g, port, i).room * (STOCK - Math.max(0, g.ports[port].press[i]))) / 10) * 10);
};

// ---------------------------------------------------------------- Laderaum

/** Laderaum, den eine Menge in diesem Schiff belegt. */
export const spaceFor = (s: ShipSpec, good: number, tons: number): number => tons * (s.cls === 'auto' ? 1 : GOODS[good].stow);
export const usedSpace = (ship: Ship): number => ship.lots.reduce((a, l) => a + spaceFor(ship.spec, l.good, l.tons), 0);
export const freeSpace = (ship: Ship): number => Math.max(0, ship.spec.tdw - usedSpace(ship));
export const carries = (s: ShipSpec, good: number): boolean => canCarry(s, GOODS[good].cls, GOODS[good].alt);

// ---------------------------------------------------------------- Frachtangebote

const logUniform = (g: GameState, lo: number, hi: number): number => lo * (Math.max(lo * 1.05, hi) / lo) ** rand(g);

/** Größenanteil einer Ware an den größten üblichen Partien. */
const BULKY: Partial<Record<GoodId, number>> = { getreide: 0.45, holz: 0.22, duenger: 0.3, zucker: 0.2, kohle: 0.85, stahl: 0.9, kraftstoff: 0.34, chemie: 0.14, ammoniak: 0.28, kaffee: 0.5, kakao: 0.5, tee: 0.3, wein: 0.4, wind: 0.4, tabak: 0.15, reis: 0.8, kautschuk: 0.25, oelsaat: 0.6, kupfer: 0.7, bauxit: 0.85, aluminium: 0.7, bleizink: 0.7 };

/** Kleinste und größte übliche Partie einer Ware, an der Küste oder in der Ferne. */
function lotRange(good: number, near: boolean, year: number): readonly [number, number] {
  const gd = GOODS[good];
  const f = BULKY[gd.id] ?? 1;
  switch (gd.cls) {
    case 'S': return near ? [70, curve([1955, 620, 1975, 1500, 2000, 4500, 2020, 6500], year)] : [curve([1955, 320, 1975, 600, 2000, 1600, 2020, 2600], year), curve([1955, 6500, 1970, 11000, 1985, 24000, 2000, 50000, 2020, 90000], year) * f];
    case 'K': return near ? [60, curve([1955, 500, 1980, 1600, 2010, 3000], year)] : [500, curve([1955, 4500, 1980, 9000, 2010, 14000], year)];
    case 'B': return near ? [220, curve([1955, 1250, 1975, 2800, 2000, 5800], year)] : [curve([1955, 2600, 1975, 5000, 2000, 9000, 2020, 14000], year) * (gd.id === 'erz' || gd.id === 'kohle' ? 2.4 : 1), curve([1955, 16000, 1965, 45000, 1975, 110000, 1990, 180000, 2012, 320000], year) * f];
    case 'T': return near ? [1800, curve([1955, 12000, 1975, 40000, 2000, 90000], year) * Math.max(0.3, f)] : [curve([1955, 9000, 1965, 16000, 1975, 42000, 2000, 60000], year) * Math.max(0.16, f), curve([1955, 36000, 1962, 90000, 1970, 220000, 1976, 300000], year) * f];
    case 'G': return [curve([1964, 11000, 1975, 22000, 2010, 42000], year), curve([1964, 26000, 1975, 58000, 2010, 118000], year)];
    case 'A': return near ? [50, curve([1955, 260, 1970, 1800, 1995, 7000], year)] : [curve([1955, 150, 1965, 600, 1980, 1600, 2005, 2600], year), curve([1955, 900, 1965, 3500, 1980, 12000, 2005, 20000], year)];
  }
}
/** Mehr passt zwischen diesen Häfen in kein Schiff. */
const lotCap = (good: number, from: number, to: number, year: number): number => (Math.min(maxTdw(from, year), maxTdw(to, year)) * 0.94) / (GOODS[good].cls === 'A' ? 1 : GOODS[good].stow);

function lotSize(g: GameState, good: number, from: number, to: number, year: number): number {
  // Schüttgut fährt auch an der Küste manchmal in großen Schiffen.
  const near = coastal(from, to) && (GOODS[good].cls !== 'B' || rand(g) < 0.75);
  const t = Math.min(lotCap(good, from, to, year), logUniform(g, ...lotRange(good, near, year)));
  const step = t < 400 ? 10 : t < 2000 ? 50 : t < 10000 ? 100 : 500;
  return Math.max(step, Math.round(t / step) * step);
}
/** Mittlere Partie auf einer Strecke. */
function usualLot(good: number, from: number, to: number, year: number): number {
  const [lo, hi] = lotRange(good, coastal(from, to), year);
  return Math.min(lotCap(good, from, to, year), Math.sqrt(lo * hi));
}

/** Kleine Partien zahlen je Tonne mehr, davon leben die Kümos. */
const parcelBonus = (near: boolean, tons: number): number => (near ? 1 + 0.7 * clamp(1 - tons / 1300, 0, 1) : 1 + 0.22 * clamp(1 - tons / 6000, 0, 1));

/** Handel zwischen zwei Häfen verboten oder stark eingeschränkt? */
export function embargo(from: number, to: number, year: number): number {
  const a = PORTS[from].id;
  const b = PORTS[to].id;
  const pair = (x: string, y: readonly string[]): boolean => (a === x && y.includes(b)) || (b === x && y.includes(a));
  if (year >= 1962.1 && pair('havanna', ['newyork', 'norfolk', 'neworleans', 'houston', 'losangeles'])) return 0;
  if (year < 1972.2 && pair('shanghai', ['newyork', 'norfolk', 'neworleans', 'houston', 'losangeles', 'yokohama', 'busan'])) return 0;
  if (year >= 2022.3 && year < 2032 && (a === 'leningrad' || b === 'leningrad') && PORTS[from].zone < 3 && PORTS[to].zone < 3) return 0.08;
  return 1;
}

/** Spezialschiffe finden weniger Häfen, dafür dort umso öfter Ladung. */
const SPOT: Record<CargoClass, number> = { S: 0.95, K: 1.27, B: 1.2, T: 1.65, G: 3.2, A: 2.2 };
/** In der Ferne gibt es so viele Sorten Stückgut, dass jede einzelne etwas seltener an der Reihe ist. */
const SPOT_FAR: Record<CargoClass, number> = { ...SPOT, S: 0.79 };

/** Küstenverkehr: beide Häfen in Europa und höchstens gut eine Woche auseinander. */
export const coastal = (from: number, to: number): boolean => PORTS[from].zone <= 2 && PORTS[to].zone <= 2 && portDistance(from, to, 7) < 1700;

function drawOffer(g: GameState, from: number, year: number, near: boolean): Offer | null {
  const origin = PORTS[from];
  const ex = TRADES[from].filter((t) => t.dir > 0);
  const t = pickWeighted(g, ex, (x) => curve(x.weight, year) ** 0.8 * curve(GOODS[x.good].volume, year) ** 0.4 * (near ? SPOT : SPOT_FAR)[GOODS[x.good].cls] * (GOODS[x.good].id === 'rohoel' ? 1.7 : 1) * effect(g, 'demand', GOODS[x.good].id));
  if (!t) return null;
  const good = t.good;
  // Aus Nord- und Ostsee bleibt die meiste Küstenfracht auch dort, sonst fänden Kümos nichts zu tun.
  const home = near && origin.zone === 1 && rand(g) < 0.78;
  const to = pickWeighted(
    g,
    IMPORTERS[good].filter((q) => q.port !== from && coastal(from, q.port) === near && (!home || PORTS[q.port].zone === 1)),
    (q) => {
      const nm = portDistance(from, q.port, 7);
      return curve(q.weight, year) * portSize(q.port, year) ** (near ? 0.5 : 0.8) * embargo(from, q.port, year) * (nm < 150 ? 0.3 : 1) * (nm > 7000 ? 0.65 : 1);
    },
  )?.port;
  if (to === undefined) return null;
  const tons = lotSize(g, good, from, to, year);
  return makeOffer(g, good, tons, from, to);
}

export function makeOffer(g: GameState, good: number, tons: number, from: number, to: number, tag?: OfferTag): Offer {
  const now = today(g);
  const gd = GOODS[good];
  const nm = portDistance(from, to, passMask(g, tons));
  const days = nm / (24 * (gd.cls === 'K' ? 15 : 11.5)) + 3 + Math.sqrt(tons) / 28;
  const kind: OfferTag = tag ?? (gd.cls !== 'T' && gd.cls !== 'G' && chance(g, 0.09) ? 'eilig' : gd.cls === 'S' && tons < 900 && chance(g, 0.035) ? 'heiss' : '');
  let pay = marketFreight(g, good, tons, from, to) * randRange(g, 0.87, 1.17);
  pay *= parcelBonus(coastal(from, to), tons);
  if (kind === 'eilig') pay *= 1.42;
  if (kind === 'heiss') pay *= 2.6;
  const until = now + (kind === 'eilig' ? randRange(g, 4, 9) : randRange(g, 10, 34));
  const slack = kind === 'eilig' ? 1.12 : randRange(g, 1.35, 1.8);
  const due = (kind === 'eilig' ? now + 3 : until + 4) + days * slack * g.difficulty.time;
  return { id: g.nextId++, good, tons, from, to, pay: Math.round(pay), due: Math.round(due), until: Math.round(until), tag: kind, split: gd.cls === 'B' || gd.cls === 'T' || gd.cls === 'G' || (gd.cls === 'S' && kind === '' && tons > 260 && coastal(from, to)), ref: 0 };
}

/** So viele offene Angebote hat ein Hafen im Mittel, getrennt nach Küste und Ferne. */
export function offerTarget(g: GameState, port: number, year: number, near: boolean): number {
  const size = portSize(port, year);
  const zone = PORTS[port].zone;
  let n: number;
  if (near) n = zone === 1 ? 3 + 1.05 * size : zone === 2 ? 1.3 + 0.75 * size : 0;
  else n = (zone === 3 ? 1.8 + 1.5 * size : 0.7 + 1.2 * size) * curve([1955, 0.9, 1975, 1, 2000, 1.12, 2020, 1.2], year);
  if (!n) return 0;
  const off = g.companies[0].offices.find((o) => o.port === port);
  if (off) n += 0.5 + off.level * 0.5;
  n += g.ports[port].bond / 80;
  return n * effect(g, 'demand', PORTS[port].id) * g.difficulty.supply;
}

export const isShut = (g: GameState, port: number): boolean => g.ports[port].shutUntil > today(g);

/** Friert dieser Hafen in der heutigen Zeit überhaupt noch zu? */
export function icy(g: GameState, port: number, year = yearNow(g)): boolean {
  const p = PORTS[port];
  if (!p.ice || (p.id === 'montreal' && year > 1964.5)) return false;
  return year <= 2022 || p.id === 'leningrad' || p.id === 'helsinki';
}
/** Im Winter kommen nur Schiffe mit Eisklasse durch. */
export function iced(g: GameState, port: number, day = today(g)): boolean {
  const ice = PORTS[port].ice;
  return !!ice && icy(g, port, yearOf(day)) && ice.includes(dateOf(day).m);
}

export function dailyMarket(g: GameState): void {
  const year = yearNow(g);
  const now = today(g);
  for (let p = 0; p < PORTS.length; p++) {
    const st = g.ports[p];
    const tr = TRADES[p];
    for (let i = 0; i < tr.length; i++) {
      st.noise[i] = clamp(st.noise[i] * FADE + gauss(g) * GOODS[tr[i].good].noise * 0.27, -0.42, 0.55);
      st.press[i] = Math.abs(st.press[i]) < 0.002 ? 0 : st.press[i] * EASE;
    }
    if (st.queue > 1) st.queue = Math.max(1, st.queue - 0.02);
    if (st.offers.some((o) => o.until <= now)) st.offers = st.offers.filter((o) => o.until > now);
    if (st.shutUntil > now) continue;
    let close = 0;
    for (const o of st.offers) if (coastal(p, o.to)) close++;
    for (const near of [true, false]) {
      const want = offerTarget(g, p, year, near) - (near ? close : st.offers.length - close);
      if (want <= 0 || !chance(g, Math.min(0.9, want * 0.17))) continue;
      const o = drawOffer(g, p, year, near);
      if (o) st.offers.push(o);
    }
  }
  for (const k of Object.keys(g.drift) as CargoClass[]) {
    g.drift[k] = clamp(g.drift[k] * 0.995 + gauss(g) * 0.0078, -0.32, 0.45);
    g.lagged[k] += (rateOf(g, k) - g.lagged[k]) * 0.0085;
  }
}

/** Füllt beim Spielstart alle Häfen mit Angeboten. */
export function seedMarket(g: GameState): void {
  const year = yearNow(g);
  for (let p = 0; p < PORTS.length; p++) {
    const st = g.ports[p];
    TRADES[p].forEach((t, i) => (st.noise[i] = gauss(g) * GOODS[t.good].noise));
    for (const near of [true, false]) {
      const n = Math.round(offerTarget(g, p, year, near));
      for (let i = 0; i < n; i++) {
        const o = drawOffer(g, p, year, near);
        if (o) st.offers.push(o);
      }
    }
  }
}

// ---------------------------------------------------------------- Kenntnis der Preise

/** Kennt der Spieler die aktuellen Preise dieses Hafens? */
export function livePrices(g: GameState, port: number): boolean {
  if (yearNow(g) >= 1996) return true;
  if (g.companies[0].offices.some((o) => o.port === port)) return true;
  return g.ships.some((s) => s.owner === 0 && s.port === port && s.state !== 'sea');
}
export function lookAtPort(g: GameState, port: number): void {
  const p = g.ports[port];
  p.seen = TRADES[port].map((t) => Math.round(portPrice(g, port, t.good) * 100) / 100);
  p.seenDay = today(g);
}

/**
 * Preislage nach dem Wissen des Spielers und das Alter der Auskunft in Tagen. Unendlich heißt: nie dort gewesen.
 * Wer erst in einigen Tagen ankommt, darf von heutigen Ausschlägen nur noch den Rest erwarten.
 */
function levelKnown(g: GameState, port: number, i: number, ahead = 0): Level & { age: number } {
  const p = g.ports[port];
  if (livePrices(g, port)) return { ...levelOf(g, port, i, p.noise[i] * FADE ** ahead, p.press[i] * EASE ** ahead), age: 0 };
  const l = levelOf(g, port, i, 0, 0);
  if (p.seenDay < 0 || p.seen.length <= i) return { ...l, age: Infinity };
  const age = Math.max(0, today(g) - p.seenDay);
  const rest = (p.seen[i] - l.base - l.extra) * FADE ** (age + ahead);
  return TRADES[port][i].dir > 0 ? { ...l, base: l.base + rest, age } : { ...l, extra: Math.max(0, l.extra + rest), age };
}
/** Preis, mit dem der Spieler rechnen kann, und das Alter der Auskunft. Leer, wenn der Hafen die Ware nicht handelt. */
export function knownPrice(g: GameState, port: number, good: number): { price: number; age: number } | null {
  const i = tradeIndex(port, good);
  if (i < 0) return null;
  const l = levelKnown(g, port, i);
  return { price: l.base + l.extra, age: l.age };
}
/** Einkauf heute und Erlös in einigen Tagen, wie der Spieler sie nach seinem Wissen erwarten kann. */
export function expectCost(g: GameState, port: number, good: number): Quote {
  const i = tradeIndex(port, good);
  return i < 0 ? () => Infinity : buying(levelKnown(g, port, i));
}
export function expectSale(g: GameState, port: number, good: number, ahead = 0): Quote {
  const i = tradeIndex(port, good);
  return i < 0 ? () => 0 : selling(levelKnown(g, port, i, ahead));
}

// ---------------------------------------------------------------- Sonstiges

export const officeAt = (c: Company, port: number): Company['offices'][number] | undefined => c.offices.find((o) => o.port === port);
