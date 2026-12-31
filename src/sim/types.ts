import type { CargoClass } from './data/goods.ts';
import type { Zone } from './data/ports.ts';
import type { ShipSpec } from './data/ships.ts';

export type SpeedMode = 0 | 1 | 2;
export type ShipState = 'idle' | 'work' | 'sea' | 'repair' | 'laid' | 'wait';
export type ShipMode = 'hand' | 'tramp' | 'linie' | 'charter';

/** Ladungsposten an Bord. Eigene Ware hat `to` −1. */
export interface Lot {
  good: number;
  tons: number;
  from: number;
  to: number;
  pay: number;
  due: number;
  /** Einkaufswert eigener Ware. */
  cost: number;
  tag: OfferTag;
  /** Rahmenvertrag oder Linie, zu denen der Posten gehört. */
  ref: number;
  /** Tag der Übernahme, wichtig für verderbliche Ware. */
  day: number;
  /** Eigener Name für Sonderladung. */
  note?: string;
}

export type OfferTag = '' | 'eilig' | 'heiss' | 'rahmen' | 'linie';

export interface Offer {
  id: number;
  good: number;
  tons: number;
  from: number;
  to: number;
  pay: number;
  /** Spätester Liefertag. */
  due: number;
  /** Tag, an dem das Angebot verfällt. */
  until: number;
  tag: OfferTag;
  /** Teilmengen erlaubt, wie bei Schütt- und Tankladung üblich. */
  split: boolean;
  /** Nummer des Rahmenvertrags. */
  ref: number;
  /** Eigener Name für Sonderladung. */
  note?: string;
}

export interface ShipLog {
  day: number;
  text: string;
}

export interface Ship {
  id: number;
  owner: number;
  name: string;
  spec: ShipSpec;
  /** Baujahr als Kommazahl. */
  built: number;
  cond: number;
  state: ShipState;
  mode: ShipMode;
  /** Aktueller oder zuletzt verlassener Hafen. */
  port: number;
  /** Zielhafen auf See, sonst −1. */
  dest: number;
  /** Knoten der laufenden Reise. */
  nodes: number[];
  total: number;
  done: number;
  /** Verbleibende Arbeit im Hafen in Tagen und der gesamte Umfang. */
  work: number;
  workTotal: number;
  /** Wohin nach der Hafenarbeit, −1 heißt auf Order warten. */
  next: number;
  /** Tag, an dem Reparatur oder Wartezeit endet. */
  until: number;
  lots: Lot[];
  speed: SpeedMode;
  captain: number;
  line: number;
  leg: number;
  /** Zeitcharter: Tagesrate und letzter Tag. */
  charterRate: number;
  charterUntil: number;
  nm: number;
  trips: number;
  earned: number;
  spent: number;
  /** Gewinn der letzten zwölf Monate, jüngster zuletzt. */
  months: number[];
  log: ShipLog[];
  /** Tag der letzten Verspätung durch Wetter, zum Anzeigen. */
  storm: number;
  bought: number;
  price: number;
  /** Eigene Farben statt der Reedereifarben, leer heißt Standard. */
  hull: string;
}

export type TraitId =
  | 'sturm' | 'sparsam' | 'puenktlich' | 'eis' | 'haendler' | 'schlitzohr' | 'beliebt' | 'mechaniker' | 'raser' | 'pechvogel' | 'glueck' | 'nachteule';

export interface Captain {
  id: number;
  name: string;
  female: boolean;
  /** Patent: höchstes erlaubtes Fahrtgebiet. */
  zone: Zone;
  /** Gefahrene Seemeilen. */
  nm: number;
  nav: number;
  trade: number;
  trait: TraitId;
  born: number;
  /** Zufallszahl für das Porträt. */
  face: number;
  /** Reederei oder −1 auf Heuersuche. */
  owner: number;
  ship: number;
  joined: number;
  /** Prüfung läuft bis zu diesem Tag, sonst 0. */
  exam: number;
}

export interface Office {
  port: number;
  level: 1 | 2 | 3;
  since: number;
  /** Eigene Ware im Lager: Tonnen und Einkaufswert je Warennummer. */
  store: Record<number, { tons: number; cost: number }>;
}

/** Hausflagge und Schornsteinmarke. */
export interface Livery {
  pattern: number;
  a: string;
  b: string;
  c: string;
  symbol: number;
  /** Rumpffarbe. */
  hull: string;
}

export interface Company {
  id: number;
  name: string;
  livery: Livery;
  /** Verhalten der Mitbewerber, leer beim Spieler. */
  style: '' | 'linie' | 'tramp' | 'box';
  /** Jahr, in dem die Konkurrenz zuletzt vor der Pleite gerettet wurde. */
  saved?: number;
  home: number;
  cash: number;
  loan: number;
  /** Ruf und Umweltbilanz, 0 bis 100. */
  rep: number;
  eco: number;
  offices: Office[];
  insurance: 0 | 1 | 2;
  /** Billigflagge: 0 deutsche Flagge, 1 Zweitregister, 2 ausgeflaggt. */
  flag: 0 | 1 | 2;
  /** Aktien der Mitbewerber: Anteil in Prozent je Reederei. */
  shares: number[];
  alive: boolean;
  founded: number;
  /** Tage in Folge mit überzogenem Konto. */
  red: number;
}

export interface PortState {
  offers: Offer[];
  /** Zufällige Preisabweichung und Druck durch Käufe je Ware der Hafenliste. */
  noise: number[];
  press: number[];
  /** Zuletzt bekannte Preise des Spielers und der Tag dazu. */
  seen: number[];
  seenDay: number;
  /** Ansehen des Spielers in diesem Hafen, 0 bis 100. */
  bond: number;
  visits: number;
  /** Streik, Quarantäne oder Sperre bis zu diesem Tag. */
  shutUntil: number;
  shutWhy: string;
  /** Ansturm: Faktor auf Liegezeiten. */
  queue: number;
}

export interface Line {
  id: number;
  owner: number;
  name: string;
  stops: number[];
  speed: SpeedMode;
  /** Wartende Ladung je Strecke „von-nach-Ladungsart“ in Tonnen. */
  pool: Record<string, number>;
  since: number;
  earned: number;
  months: number[];
}

export interface Contract {
  id: number;
  good: number;
  from: number;
  to: number;
  tons: number;
  done: number;
  /** Fracht je Tonne, bei Lieferverträgen der Warenpreis. */
  rate: number;
  bonus: number;
  penalty: number;
  until: number;
  /** Bis zu diesem Tag kann man noch zusagen. */
  open: number;
  accepted: boolean;
  /** Eigene Ware liefern statt nur befördern. */
  supply: boolean;
}

export interface Storm {
  id: number;
  lat: number;
  lon: number;
  radius: number;
  power: number;
  dLat: number;
  dLon: number;
  until: number;
  name: string;
}

export interface UsedShip {
  id: number;
  name: string;
  spec: ShipSpec;
  built: number;
  cond: number;
  port: number;
  price: number;
  until: number;
  seller: string;
}

export interface Order {
  id: number;
  owner: number;
  name: string;
  spec: ShipSpec;
  yard: string;
  ready: number;
  started: number;
  price: number;
  paid: number;
}

export type NewsKind = 'welt' | 'schiff' | 'markt' | 'firma' | 'rivale' | 'hafen';

export interface News {
  id: number;
  day: number;
  kind: NewsKind;
  tone: -1 | 0 | 1;
  title: string;
  text: string;
  ship: number;
  port: number;
  /** Große Meldung, die als Zeitung aufgeschlagen wird. */
  big: boolean;
  /** Anlass, für den die Oberfläche ein eigenes Blatt hat, etwa `kapitel:2`. */
  topic?: string;
}

export interface PendingEvent {
  id: number;
  def: string;
  day: number;
  ship: number;
  port: number;
  value: number;
}

export type LedgerKey = 'fracht' | 'handel' | 'charter' | 'treibstoff' | 'betrieb' | 'hafen' | 'werft' | 'kontor' | 'zinsen' | 'schiffe' | 'sonstiges';

export interface MonthStat {
  /** Fortlaufende Monatsnummer seit Januar 1955. */
  m: number;
  worth: number[];
  cash: number;
  ledger: Record<LedgerKey, number>;
  tons: number;
}

export interface Effect {
  kind: 'fuel' | 'rate' | 'price' | 'closed' | 'demand';
  /** Betroffene Ladungsart, Ware oder Hafen, je nach Art. */
  key: string;
  factor: number;
  until: number;
  from: number;
}

export type GoalKind = 'worth' | 'ships' | 'debt' | 'tons' | 'zone' | 'teu' | 'green' | 'survive' | 'rank' | 'profit' | 'sold';

export interface Goal {
  kind: GoalKind;
  value: number;
  text: string;
}

export interface Difficulty {
  /** Frachtraten des Spielers. */
  pay: number;
  /** Havarien und Unglücke. */
  risk: number;
  /** Fristen: höher ist großzügiger. */
  time: number;
  /** Stärke der Mitbewerber. */
  rivals: number;
  /** Fracht und Ware, die in den Häfen bereitliegt. */
  supply: number;
  /** Menge, die ein Hafen abnimmt, ehe der Preis fällt. */
  demand: number;
  /** Aufschlag des Verbrauchers bei eigener Ware. */
  margin: number;
  /** Tageskosten und Werft des Spielers. */
  upkeep: number;
  /** Hafengeld und Kanalgebühren des Spielers. */
  fees: number;
}

export interface GameState {
  v: number;
  rng: number;
  seed: number;
  /** Schritte seit dem 1. Januar 1955. */
  t: number;
  startDay: number;
  endDay: number;
  mode: string;
  difficulty: Difficulty;
  level: 'leicht' | 'normal' | 'schwer' | 'eigen';
  nextId: number;
  companies: Company[];
  ships: Ship[];
  captains: Captain[];
  ports: PortState[];
  lines: Line[];
  contracts: Contract[];
  storms: Storm[];
  used: UsedShip[];
  orders: Order[];
  news: News[];
  pending: PendingEvent[];
  effects: Effect[];
  /** Abweichung der Frachtraten vom historischen Verlauf je Ladungsart. */
  drift: Record<CargoClass, number>;
  /** Geglättete Rate, an der die Schiffspreise hängen. */
  lagged: Record<CargoClass, number>;
  /** Gesperrte Durchfahrten. */
  shut: { suez: boolean; panama: boolean };
  /** Schon gemeldete Ereignisse der Zeitgeschichte und Sperrfristen. */
  seenHistory: string[];
  cooldown: Record<string, number>;
  unlocked: string[];
  milestones: Record<string, number>;
  goals: Goal[];
  /** 0 läuft, 1 gewonnen, 2 verloren, 3 ausgewertet und weitergespielt. */
  over: 0 | 1 | 2 | 3;
  overText: string;
  stats: MonthStat[];
  ledger: Record<LedgerKey, number>;
  totals: { deliveries: number; late: number; tons: number; nm: number; lost: number; portsSeen: number; earned: number; events: number; /** Erlös aus eigener Ware. */ sold: number };
  /** Stand der Einführung, −1 abgeschlossen. */
  tutorial: number;
  /** Stand der Einführung in den Handel, −1 abgeschlossen oder noch nicht dran. */
  lesson: number;
  /** Einstellungen, die zum Spielstand gehören. */
  opts: { autoPause: boolean; captainsDecide: boolean; autoDock: boolean };
}
