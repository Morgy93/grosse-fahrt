import { curve, type Curve } from '../util.ts';
import type { CargoClass } from './goods.ts';
import type { Zone } from './ports.ts';
import { BUILD, WAGES } from './prices.ts';

export type ShipClassId = 'kuemo' | 'stueckgut' | 'kuehl' | 'massengut' | 'tanker' | 'container' | 'auto' | 'gas';

export interface ShipClass {
  id: ShipClassId;
  name: string;
  plural: string;
  /** Ein Satz für Werft und Schiffsmakler. */
  text: string;
  from: number;
  holds: readonly CargoClass[];
  /** Kleinste und größte Tragfähigkeit in Tonnen je Jahr. */
  min: Curve;
  max: Curve;
  /** Langsamste, übliche und schnellste Reisegeschwindigkeit in Knoten. */
  speed: readonly [number, Curve, Curve];
  maxZone: Zone;
  /** Neubaupreis bei Bezugsgröße, Exponent der Größe. */
  price: number;
  ref: number;
  exp: number;
  /** Aufwand bei Bau und Besatzung. */
  effort: number;
  /** Faktor auf die Betriebskosten. */
  run: number;
  /** Länge je dritter Wurzel der Tragfähigkeit und Verhältnis Länge zu Breite. */
  len: number;
  slim: number;
}

export const SHIP_CLASSES: readonly ShipClass[] = [
  { id: 'kuemo', name: 'Kümo', plural: 'Kümos', text: 'Küstenmotorschiff. Klein, genügsam und in jedem Hafen willkommen, für die großen Meere aber nicht zugelassen.', from: 1900, holds: ['S', 'B'], min: 350, max: [1955, 1400, 1975, 3200, 2000, 6500], speed: [8, [1955, 10, 1985, 12, 2010, 12.5], [1955, 11.5, 1985, 14, 2010, 15]], maxZone: 2, price: 330_000, ref: 1000, exp: 0.82, effort: 1, run: 0.55, len: 7, slim: 6 },
  { id: 'stueckgut', name: 'Stückgutfrachter', plural: 'Stückgutfrachter', text: 'Eigene Ladebäume, viele Luken, nimmt fast alles. Das Be- und Entladen dauert.', from: 1900, holds: ['S', 'B'], min: 2400, max: [1955, 12500, 1970, 18000, 1990, 26000], speed: [11, [1955, 14, 1968, 17, 1990, 15.5], [1955, 17, 1968, 21, 1990, 18]], maxZone: 3, price: 2_400_000, ref: 10_000, exp: 0.8, effort: 1.4, run: 0.95, len: 7, slim: 7.3 },
  { id: 'kuehl', name: 'Kühlschiff', plural: 'Kühlschiffe', text: 'Schnell, weiß und kalt. Für Bananen, Fleisch und Fisch, notfalls auch für Stückgut.', from: 1920, holds: ['K', 'S'], min: 1800, max: [1955, 7500, 1975, 14000], speed: [14, [1955, 17, 1970, 20], [1955, 19, 1970, 23]], maxZone: 3, price: 3_900_000, ref: 8000, exp: 0.82, effort: 1.7, run: 1.15, len: 7.3, slim: 7.4 },
  { id: 'massengut', name: 'Massengutfrachter', plural: 'Massengutfrachter', text: 'Ein schwimmender Schuhkarton für Erz, Kohle und Getreide. Billig je Tonne, aber nur in tiefen Häfen zu Hause.', from: 1950, holds: ['B'], min: [1955, 8000, 1975, 14000, 2000, 24000], max: [1955, 24000, 1965, 65000, 1975, 150000, 1990, 250000, 2012, 400000], speed: [10, [1955, 13, 1975, 14.5], [1955, 15, 1975, 16]], maxZone: 3, price: 4_600_000, ref: 25_000, exp: 0.7, effort: 1.1, run: 0.8, len: 5.9, slim: 6.6 },
  { id: 'tanker', name: 'Tanker', plural: 'Tanker', text: 'Öl, Treibstoff, Chemie. Verdient in Krisen ein Vermögen und zwischen den Krisen wenig.', from: 1910, holds: ['T'], min: [1955, 9000, 1975, 15000, 2000, 24000], max: [1955, 45000, 1962, 110000, 1968, 250000, 1976, 440000, 1990, 320000], speed: [11, [1955, 14.5, 1975, 15], [1955, 16.5, 1975, 16.5]], maxZone: 3, price: 5_000_000, ref: 30_000, exp: 0.68, effort: 1.3, run: 0.9, len: 5.55, slim: 6.3 },
  { id: 'container', name: 'Containerschiff', plural: 'Containerschiffe', text: 'Lädt in Stunden statt in Wochen, braucht dafür Häfen mit Containerterminal. Verdient sein Geld auf festen Linien.', from: 1966, holds: ['S', 'K'], min: 4000, max: [1966, 14000, 1972, 35000, 1988, 55000, 1997, 96000, 2006, 156000, 2013, 220000, 2020, 288000], speed: [14, [1966, 20, 1973, 24, 1980, 20, 2005, 24, 2012, 19], [1966, 22, 1972, 29, 1980, 24, 2005, 26, 2012, 23]], maxZone: 3, price: 5_800_000, ref: 12_000, exp: 0.79, effort: 1.5, run: 1, len: 6.35, slim: 7 },
  { id: 'auto', name: 'Autotransporter', plural: 'Autotransporter', text: 'Ein Parkhaus mit Bug. Die Ladung fährt selbst an Bord.', from: 1964, holds: ['A'], min: 3000, max: [1964, 8000, 1980, 16000, 2000, 24000, 2024, 32000], speed: [14, [1964, 17, 1980, 19], [1964, 19, 1980, 21.5]], maxZone: 3, price: 9_500_000, ref: 12_000, exp: 0.78, effort: 1.6, run: 1.1, len: 8, slim: 6.4 },
  { id: 'gas', name: 'Gastanker', plural: 'Gastanker', text: 'Trägt minus 162 Grad kalte Ladung und den Preis eines Stadtviertels.', from: 1964, holds: ['G'], min: 15000, max: [1964, 30000, 1975, 62000, 1995, 78000, 2008, 130000], speed: [14, [1964, 17, 1975, 19.5], [1964, 18.5, 1975, 21]], maxZone: 3, price: 56_000_000, ref: 60_000, exp: 0.74, effort: 2.6, run: 1.7, len: 6.8, slim: 6.3 },
];

export const SHIP_CLASS: Record<ShipClassId, ShipClass> = Object.fromEntries(SHIP_CLASSES.map((c) => [c.id, c])) as Record<ShipClassId, ShipClass>;

/** Antrieb eines Schiffes. Treibstoffart, Verbrauch und Ausstoß hängen daran. */
export type EngineId = 'dampf' | 'diesel' | 'diesel2' | 'lng' | 'methanol' | 'ammoniak';

export interface Engine {
  id: EngineId;
  name: string;
  text: string;
  from: number;
  until: number;
  /** Aufschlag auf den Neubaupreis. */
  cost: number;
  /** Verbrauch relativ zum Diesel seiner Zeit. */
  burn: number;
  /** Preis des Treibstoffs relativ zu Schweröl. */
  fuel: Curve;
  /** Ausstoß von CO₂ relativ zu Schweröl. */
  co2: number;
}

export const ENGINES: readonly Engine[] = [
  { id: 'dampf', name: 'Dampfturbine', text: 'Läuft ruhig, säuft kräftig.', from: 1900, until: 1984, cost: -0.03, burn: 1.35, fuel: 0.9, co2: 1.25 },
  { id: 'diesel', name: 'Dieselmotor', text: 'Laut, sparsam, unverwüstlich.', from: 1920, until: 2045, cost: 0, burn: 1, fuel: 1, co2: 1 },
  { id: 'diesel2', name: 'Langhubdiesel', text: 'Weniger Umdrehungen, weniger Verbrauch, höherer Maschinenraum.', from: 1984, until: 2045, cost: 0.05, burn: 0.84, fuel: 1, co2: 0.84 },
  { id: 'lng', name: 'Flüssiggasantrieb', text: 'Sauberer als Schweröl. Eine Brücke, sagen die einen. Eine Sackgasse, die anderen.', from: 2012, until: 2060, cost: 0.14, burn: 0.84, fuel: [2012, 0.95, 2022, 1.5, 2027, 1, 2040, 1], co2: 0.66 },
  { id: 'methanol', name: 'Methanolantrieb', text: 'Grün hergestellt fast klimaneutral, aber noch teuer.', from: 2023, until: 2100, cost: 0.13, burn: 0.86, fuel: [2023, 2.4, 2030, 1.75, 2040, 1.2], co2: 0.12 },
  { id: 'ammoniak', name: 'Ammoniakantrieb', text: 'Kein Kohlenstoff, kein CO₂, dafür Respekt vor der Dichtung.', from: 2028, until: 2100, cost: 0.17, burn: 0.87, fuel: [2028, 2.1, 2034, 1.4, 2042, 1], co2: 0.05 },
];
export const ENGINE: Record<EngineId, Engine> = Object.fromEntries(ENGINES.map((e) => [e.id, e])) as Record<EngineId, Engine>;

/** Ausstattung, die sich beim Neubau dazubestellen lässt. */
export type ExtraId = 'eis' | 'kraene' | 'reefer' | 'doppel' | 'wulst' | 'segel' | 'bruecke';

export interface Extra {
  id: ExtraId;
  name: string;
  text: string;
  from: number;
  cost: number;
  only?: readonly ShipClassId[];
}

export const EXTRAS: readonly Extra[] = [
  { id: 'eis', name: 'Eisklasse', text: 'Verstärkter Rumpf. Fährt auch im Winter nach Leningrad, Helsinki und Montreal.', from: 1900, cost: 0.08 },
  { id: 'kraene', name: 'Bordkräne', text: 'Lädt und löscht ein Drittel schneller. Containerschiffe kommen damit auch ohne Terminal aus.', from: 1955, cost: 0.07, only: ['kuemo', 'stueckgut', 'massengut', 'container'] },
  { id: 'reefer', name: 'Kühlanschlüsse', text: 'Steckdosen an Deck: Der Containerfrachter darf auch Kühlgut laden.', from: 1970, cost: 0.06, only: ['container'] },
  { id: 'doppel', name: 'Doppelhülle', text: 'Zwei Wände zwischen Öl und Meer. Ab 1993 für neue Tanker Pflicht.', from: 1973, cost: 0.12, only: ['tanker'] },
  { id: 'wulst', name: 'Wulstbug', text: 'Die Nase unter Wasser spart acht Prozent Treibstoff.', from: 1962, cost: 0.03 },
  { id: 'segel', name: 'Rotorsegel', text: 'Drehende Türme nutzen den Wind und sparen zwölf Prozent Treibstoff.', from: 2014, cost: 0.05, only: ['stueckgut', 'massengut', 'tanker', 'auto', 'kuemo'] },
  { id: 'bruecke', name: 'Moderne Brücke', text: 'Neueste Navigation. Halbiert Sturmschäden und die Gefahr im Nebel.', from: 1960, cost: 0.04 },
];
export const EXTRA: Record<ExtraId, Extra> = Object.fromEntries(EXTRAS.map((e) => [e.id, e])) as Record<ExtraId, Extra>;

/** Werften bauen unterschiedlich teuer, schnell und gut. */
export interface Yard {
  id: string;
  name: string;
  place: string;
  text: string;
  from: number;
  until: number;
  price: Curve;
  /** Faktor auf die Bauzeit. */
  time: number;
  /** Güte: weniger Verschleiß, weniger Verbrauch. */
  quality: number;
  max: Curve;
}

export const YARDS: readonly Yard[] = [
  { id: 'deichwerft', name: 'Deichwerft Hinrichs', place: 'an der Weser', text: 'Baut, als müsste das Schiff den Enkeln gefallen. So lange dauert es auch.', from: 1900, until: 2100, price: [1955, 1, 1975, 1.12, 1995, 1.25, 2020, 1.35], time: 1.1, quality: 1.12, max: [1955, 40000, 1968, 260000, 1985, 120000, 2010, 90000] },
  { id: 'firth', name: 'Mackellar Brothers', place: 'am Clyde', text: 'Alte Schule. Pünktlich, solange niemand Teepause ruft.', from: 1900, until: 1978, price: [1955, 0.97, 1975, 1.08], time: 1.25, quality: 1.02, max: [1955, 40000, 1970, 200000] },
  { id: 'setouchi', name: 'Asagiri Zosen', place: 'in der Seto-Inlandsee', text: 'Fertigt in Sektionen, rechnet in Minuten.', from: 1956, until: 2100, price: [1956, 0.9, 1980, 0.95, 2010, 1.02], time: 0.85, quality: 1.05, max: [1956, 50000, 1968, 450000] },
  { id: 'haeyang', name: 'Haeseong Heavy Works', place: 'an der koreanischen Südküste', text: 'Neun Docks, drei Schichten, kein Verständnis für kleine Aufträge.', from: 1974, until: 2100, price: [1974, 0.82, 1995, 0.88, 2015, 0.95], time: 0.8, quality: 1, max: 450000 },
  { id: 'jangtse', name: 'Werftkombinat Baihe', place: 'am Jangtse', text: 'Unschlagbarer Preis. Nehmt eigene Leute für die Abnahme mit.', from: 1992, until: 2100, price: [1992, 0.72, 2010, 0.78, 2030, 0.86], time: 0.9, quality: 0.88, max: [1992, 80000, 2005, 450000] },
];

/** Frei wählbare Werte eines Schiffes. Alles Übrige ergibt sich daraus. */
export interface ShipSpec {
  cls: ShipClassId;
  /** Tragfähigkeit in Tonnen. */
  tdw: number;
  /** Reisegeschwindigkeit in Knoten bei Marschfahrt. */
  speed: number;
  engine: EngineId;
  extras: readonly ExtraId[];
  /** Güte der Werft, 1 ist Durchschnitt. */
  quality: number;
}

const has = (s: ShipSpec, e: ExtraId): boolean => s.extras.includes(e);

export const draftOf = (tdw: number): number => 4 * (tdw / 1000) ** 0.3;
export const lengthOf = (s: ShipSpec): number => SHIP_CLASS[s.cls].len * s.tdw ** (1 / 3);
export const beamOf = (s: ShipSpec): number => lengthOf(s) / SHIP_CLASS[s.cls].slim;

/** Besatzung samt Kapitän. Mit den Jahrzehnten werden es weniger. */
export function crewOf(s: ShipSpec, year: number): number {
  const era = curve([1955, 1, 1975, 0.8, 1995, 0.58, 2020, 0.5], year);
  return Math.max(5, Math.round((4 + 1.45 * s.tdw ** 0.33 * SHIP_CLASS[s.cls].effort ** 0.5) * era));
}

/** Verbrauch je Tag bei Marschfahrt in Tonnen Schweröläquivalent. */
export function burnPerDay(s: ShipSpec, built: number, knots: number): number {
  const era = curve([1930, 1.35, 1955, 1.12, 1975, 0.95, 1990, 0.78, 2010, 0.66, 2030, 0.58], built);
  const gear = (has(s, 'wulst') ? 0.92 : 1) * (has(s, 'segel') ? 0.88 : 1) * (2 - s.quality);
  return 3.1e-5 * s.tdw ** 0.6 * knots ** 3 * era * ENGINE[s.engine].burn * gear;
}

/** Betriebskosten je Tag ohne Treibstoff: Heuern, Vorräte, Wartung. */
export const opexPerDay = (s: ShipSpec, year: number): number => 10.5 * Math.sqrt(s.tdw) * SHIP_CLASS[s.cls].run * (has(s, 'eis') ? 1.03 : 1) * curve(WAGES, year);

/** Listenpreis eines Neubaus ohne Marktlage und ohne Werftaufschlag. */
export function basePrice(s: ShipSpec, year: number): number {
  const c = SHIP_CLASS[s.cls];
  const ref = curve(c.speed[1], c.from);
  let f = (s.speed / ref) ** 1.3;
  f *= 1 + ENGINE[s.engine].cost;
  for (const e of s.extras) f *= 1 + EXTRA[e].cost;
  return c.price * (s.tdw / c.ref) ** c.exp * f * curve(BUILD, year);
}

/** Restwert nach Alter, wenn sonst alles gleich ist. */
export const ageValue = (age: number): number => 0.95 * Math.exp(-((age / 17) ** 1.25));

/**
 * Mehraufwand im Betrieb durch das Alter: Ersatzteile, Klasse, Versicherung, mehr Hände im Maschinenraum.
 * Bis zwölf Jahre keiner, mit zwanzig gut ein Viertel, mit dreißig fast das Doppelte.
 */
export const ageBurden = (age: number): number => 1 + 0.035 * Math.max(0, age - 12) + 0.0025 * Math.max(0, age - 22) ** 2;

/** Bauzeit in Tagen. */
export const buildDays = (s: ShipSpec, yard: Yard): number => Math.round((90 + 4.6 * s.tdw ** 0.38 * SHIP_CLASS[s.cls].effort) * yard.time);

/** Lade- oder Löschleistung in Tonnen je Tag, ohne Einfluss des Hafens. */
export function handlingRate(s: ShipSpec, cargo: CargoClass, year: number, boxed: boolean): number {
  const root = Math.sqrt(s.tdw);
  const gear = has(s, 'kraene') ? 1.35 : 1;
  if (boxed) return 250 * root;
  switch (cargo) {
    case 'S': return 14.5 * root * gear * curve([1955, 1, 1975, 1.3, 2000, 1.8], year);
    case 'K': return 26 * root * gear * curve([1955, 1, 1975, 1.4, 2000, 1.9], year);
    case 'B': return 60 * root * gear * curve([1955, 0.65, 1970, 1, 2000, 1.5], year);
    case 'T': return 170 * root;
    case 'G': return 150 * root;
    case 'A': return (s.cls === 'auto' ? 170 : 12) * root;
  }
}

/** Fährt das Schiff seine Ladung in Containern? */
export const isBoxShip = (s: ShipSpec): boolean => s.cls === 'container';

/** Darf das Schiff diese Ladungsart tragen? `alt` ist die Ausweichart der Ware. */
export function canCarry(s: ShipSpec, cls: CargoClass, alt?: CargoClass): boolean {
  const holds = SHIP_CLASS[s.cls].holds;
  if (s.cls === 'container') {
    if (cls === 'K') return has(s, 'reefer');
    return cls === 'S';
  }
  return holds.includes(cls) || (alt !== undefined && holds.includes(alt));
}

/** Containerkapazität zum Anzeigen, ein TEU entspricht zwölf Tonnen. */
export const teuOf = (tdw: number): number => Math.round(tdw / 12);
