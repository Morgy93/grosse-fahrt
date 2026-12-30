import { shipValue } from './fleet.ts';
import { portPrice, portSize, today, yearNow } from './market.ts';
import type { Company, GameState, LedgerKey, MonthStat, Office, Ship } from './types.ts';
import { curve, dateOf, EPOCH_YEAR, nice, type Curve } from './util.ts';
import { award } from './goals.ts';
import { addRep, book, news } from './voyage.ts';

/** Leitzins über die Jahrzehnte. */
const INTEREST: Curve = [1955, 0.045, 1965, 0.055, 1973, 0.09, 1978, 0.065, 1981, 0.125, 1987, 0.065, 1991, 0.095, 1996, 0.06, 2003, 0.045, 2007, 0.06, 2010, 0.035, 2016, 0.025, 2021, 0.025, 2023, 0.06, 2027, 0.05, 2035, 0.045];

export const interestRate = (g: GameState, c: Company): number => curve(INTEREST, yearNow(g)) + 0.045 * (1 - c.rep / 100) + 0.012;

export const fleetValue = (g: GameState, id: number): number => {
  let v = 0;
  for (const s of g.ships) if (s.owner === id) v += shipValue(g, s);
  for (const o of g.orders) if (o.owner === id) v += o.paid;
  return v;
};

// ---------------------------------------------------------------- Kontore

export const officeCost = (port: number, level: 1 | 2 | 3, year: number): number => nice(9000 * (0.6 + portSize(port, year)) ** 1.35 * [0, 1, 4.2, 17][level] * curve([1955, 1, 1975, 1.8, 2000, 4, 2035, 7], year));
/** Laufende Kosten je Monat. */
export const officeUpkeep = (o: Office, year: number): number => Math.round((officeCost(o.port, 1, year) * 0.014 + 90) * [0, 1, 2.6, 7][o.level]);
export const storeCapacity = (o: Office, year: number): number => Math.round([0, 1500, 8000, 45000][o.level] * curve([1955, 1, 1980, 1.6, 2010, 3], year));
export const storeUsed = (o: Office): number => Object.values(o.store).reduce((a, s) => a + s.tons, 0);
export const OFFICE_NAME = ['', 'Kontor', 'Niederlassung', 'Terminal'] as const;

export function officeValue(g: GameState, o: Office): number {
  let v = officeCost(o.port, 1, yearNow(g)) * [0, 0.4, 2, 9][o.level];
  for (const [k, s] of Object.entries(o.store)) v += s.tons * portPrice(g, o.port, Number(k)) * 0.95;
  return v;
}

export function setOffice(g: GameState, company: number, port: number): string {
  const c = g.companies[company];
  const o = c.offices.find((x) => x.port === port);
  const level = ((o?.level ?? 0) + 1) as 1 | 2 | 3;
  if (level > 3) return 'Größer geht es hier nicht.';
  const cost = officeCost(port, level, yearNow(g));
  if (company === 0 && c.cash < cost) return 'Dafür reicht das Geld nicht.';
  book(g, company, 'kontor', -cost);
  if (o) o.level = level;
  else c.offices.push({ port, level: 1, since: today(g), store: {} });
  return '';
}
export function closeOffice(g: GameState, company: number, port: number): void {
  const c = g.companies[company];
  const o = c.offices.find((x) => x.port === port);
  if (!o) return;
  book(g, company, 'kontor', officeValue(g, o) * 0.6);
  c.offices = c.offices.filter((x) => x !== o);
}

// ---------------------------------------------------------------- Vermögen und Kredit

export function cargoValue(g: GameState, id: number): number {
  let v = 0;
  for (const s of g.ships) if (s.owner === id) for (const l of s.lots) if (l.to < 0) v += l.cost * 0.95;
  return v;
}
export function assets(g: GameState, id: number): number {
  const c = g.companies[id];
  return fleetValue(g, id) + c.offices.reduce((a, o) => a + officeValue(g, o), 0) + cargoValue(g, id);
}
/** Unternehmenswert ohne Beteiligungen. */
export const ownWorth = (g: GameState, id: number): number => g.companies[id].cash - g.companies[id].loan + assets(g, id);

/** Börsenwert eines Mitbewerbers. */
export const marketCap = (g: GameState, id: number): number => Math.max(20_000, ownWorth(g, id) * 1.12);
export const shareValue = (g: GameState, c: Company): number => c.shares.reduce((a, s, i) => a + (s > 0 && g.companies[i]?.alive ? (marketCap(g, i) * s) / 100 : 0), 0);
export const netWorth = (g: GameState, id: number): number => ownWorth(g, id) + shareValue(g, g.companies[id]);

/** Kreditrahmen. `extra` ist der Wert eines Schiffes, das gerade gekauft werden soll und selbst als Sicherheit dient. */
export function creditLimit(g: GameState, id: number, extra = 0): number {
  const c = g.companies[id];
  const base = (fleetValue(g, id) + extra) * (0.42 + c.rep * 0.0028) + c.offices.reduce((a, o) => a + officeValue(g, o) * 0.4, 0) + shareValue(g, c) * 0.4;
  return nice(Math.max(15_000, base) * (g.level === 'schwer' && id === 0 ? 0.8 : g.level === 'leicht' && id === 0 ? 1.15 : 1));
}

/** So viel legt die Bank beim Kauf eines Schiffes dieses Wertes höchstens dazu. */
export const mortgage = (g: GameState, value: number): number => Math.max(0, creditLimit(g, 0, value) - g.companies[0].loan);

export function borrow(g: GameState, amount: number): string {
  const c = g.companies[0];
  const room = creditLimit(g, 0) - c.loan;
  if (amount > room + 1) return 'So viel gibt die Bank nicht.';
  c.loan += amount;
  c.cash += amount;
  return '';
}
export function repay(g: GameState, amount: number): string {
  const c = g.companies[0];
  const a = Math.min(amount, c.loan, Math.max(0, c.cash));
  if (a <= 0) return 'Dafür ist gerade kein Geld da.';
  c.loan -= a;
  c.cash -= a;
  return '';
}

// ---------------------------------------------------------------- Flagge

export const FLAGS = [
  { name: 'Deutsche Flagge', text: 'Volle Tarife, gute Leute, kurze Wege zur Behörde.', cost: 1, from: 1900, rep: 0 },
  { name: 'Zweitregister', text: 'Deutsche Flagge am Heck, internationale Heuern an Bord. 14 Prozent weniger Betriebskosten.', cost: 0.86, from: 1989, rep: -3 },
  { name: 'Ausgeflaggt', text: 'Heimathafen auf dem Papier, irgendwo mit Palmen. 28 Prozent weniger Betriebskosten, aber mehr Verschleiß und ein Kratzer am Ruf.', cost: 0.72, from: 1950, rep: -8 },
] as const;

/** Flaggenwechsel für die ganze Flotte, höchstens einmal im Jahr. */
export function reflag(g: GameState, flag: 0 | 1 | 2): string {
  const c = g.companies[0];
  if (flag === c.flag) return '';
  if (yearNow(g) < FLAGS[flag].from) return `Das gibt es erst ab ${FLAGS[flag].from}.`;
  if ((g.cooldown.flagge ?? 0) > today(g)) return 'Die Papiere vom letzten Wechsel sind noch feucht. Einmal im Jahr genügt.';
  addRep(g, 0, flag > c.flag ? FLAGS[flag].rep - FLAGS[c.flag].rep : 1.5);
  c.flag = flag;
  g.cooldown.flagge = today(g) + 365;
  return '';
}

// ---------------------------------------------------------------- Börse

export function tradeShares(g: GameState, rival: number, percent: number): string {
  const me = g.companies[0];
  const r = g.companies[rival];
  if (!r?.alive) return 'Diese Reederei gibt es nicht mehr.';
  const have = me.shares[rival] ?? 0;
  const p = percent > 0 ? Math.min(percent, 100 - have) : -Math.min(-percent, have);
  if (p === 0) return '';
  // Je mehr Anteile man schon hält, desto teurer wird das nächste Paket.
  const premium = p > 0 ? 1.02 + (have + p / 2) * 0.006 : 0.98 + have * 0.002;
  const cost = (marketCap(g, rival) * p * premium) / 100;
  if (p > 0 && me.cash < cost) return 'Dafür reicht das Geld nicht.';
  book(g, 0, 'sonstiges', -cost);
  me.shares[rival] = have + p;
  return '';
}
export const sharePrice = (g: GameState, rival: number, percent: number): number => {
  const have = g.companies[0].shares[rival] ?? 0;
  return (marketCap(g, rival) * percent * (percent > 0 ? 1.02 + (have + percent / 2) * 0.006 : 0.98 + have * 0.002)) / 100;
};

/** Übernahme, sobald der Spieler die Mehrheit hält. */
export function takeOver(g: GameState, rival: number): string {
  const me = g.companies[0];
  const r = g.companies[rival];
  if ((me.shares[rival] ?? 0) <= 50) return 'Dafür fehlt die Mehrheit.';
  const rest = (marketCap(g, rival) * (100 - me.shares[rival]) * 1.15) / 100;
  if (me.cash < rest) return 'Die Abfindung der übrigen Aktionäre ist nicht gedeckt.';
  book(g, 0, 'sonstiges', -rest);
  const ships = g.ships.filter((s) => s.owner === rival);
  for (const s of ships) {
    s.owner = 0;
    s.mode = 'tramp';
    s.line = -1;
    s.leg = 0;
    s.months = new Array<number>(12).fill(0);
  }
  g.lines = g.lines.filter((l) => l.owner !== rival);
  for (const c of g.captains) if (c.owner === rival) c.owner = 0;
  for (const o of g.orders) if (o.owner === rival) o.owner = 0;
  for (const o of r.offices) {
    const mine = me.offices.find((x) => x.port === o.port);
    if (!mine) me.offices.push(o);
    else mine.level = Math.max(mine.level, o.level) as 1 | 2 | 3;
  }
  r.offices = [];
  me.cash += Math.max(0, r.cash);
  me.loan += r.loan;
  r.cash = 0;
  r.loan = 0;
  r.alive = false;
  me.shares[rival] = 0;
  award(g, 'uebernahme');
  news(g, 'firma', 1, `${r.name} gehört jetzt dir`, `Mit der Übernahme wechseln ${ships.length} Schiffe die Schornsteinfarbe.`, { big: true });
  return '';
}

// ---------------------------------------------------------------- Monatsabschluss

export const INSURANCE = [
  { name: 'Keine', text: 'Jeder Schaden geht auf eigene Rechnung.', cover: 0, rate: 0 },
  { name: 'Teilkasko', text: 'Ersetzt die Hälfte bei Havarien und Verlust.', cover: 0.5, rate: 0.0011 },
  { name: 'Vollkasko', text: 'Ersetzt neun Zehntel bei Havarien und Verlust.', cover: 0.9, rate: 0.0024 },
] as const;

export const insuranceCost = (g: GameState, c: Company, level = c.insurance): number => fleetValue(g, c.id) * INSURANCE[level].rate * (1.35 - c.rep / 200);

export const LEDGER_KEYS: readonly LedgerKey[] = ['fracht', 'handel', 'charter', 'treibstoff', 'betrieb', 'hafen', 'werft', 'kontor', 'zinsen', 'schiffe', 'sonstiges'];
export const LEDGER_NAME: Record<LedgerKey, string> = {
  fracht: 'Fracht', handel: 'Eigenhandel', charter: 'Charter', treibstoff: 'Treibstoff', betrieb: 'Heuern und Betrieb', hafen: 'Häfen und Kanäle', werft: 'Werft und Reparatur', kontor: 'Kontore', zinsen: 'Bank und Versicherung', schiffe: 'Kauf und Verkauf', sonstiges: 'Sonstiges',
};
export const emptyLedger = (): Record<LedgerKey, number> => Object.fromEntries(LEDGER_KEYS.map((k) => [k, 0])) as Record<LedgerKey, number>;

/** Betriebsergebnis eines Monats ohne Schiffskäufe und Beteiligungen. */
export const operating = (l: Record<LedgerKey, number>): number => LEDGER_KEYS.reduce((a, k) => (k === 'schiffe' || k === 'sonstiges' ? a : a + l[k]), 0);

export const monthNumber = (day: number): number => {
  const d = dateOf(day);
  return (d.y - EPOCH_YEAR) * 12 + d.m;
};

export function monthlyFinance(g: GameState): void {
  const year = yearNow(g);
  for (const c of g.companies) {
    if (!c.alive) continue;
    if (c.loan > 0) book(g, c.id, 'zinsen', (-c.loan * interestRate(g, c)) / 12);
    if (c.cash < 0) book(g, c.id, 'zinsen', (c.cash * (interestRate(g, c) + 0.06)) / 12);
    if (c.insurance) book(g, c.id, 'zinsen', -insuranceCost(g, c));
    for (const o of c.offices) {
      book(g, c.id, 'kontor', -officeUpkeep(o, year));
      // Freier Lagerraum wird vermietet.
      const free = Math.max(0, storeCapacity(o, year) - storeUsed(o));
      book(g, c.id, 'kontor', free * 0.11 * curve([1955, 1, 2000, 1.8], year) * (0.5 + portSize(o.port, year) * 0.13));
    }
    if (c.cash < -2000) c.red++;
    else c.red = 0;
  }
  // Dividenden je Quartal
  if (dateOf(today(g)).m % 3 === 0) {
    const me = g.companies[0];
    let sum = 0;
    me.shares.forEach((s, i) => {
      const r = g.companies[i];
      if (s > 0 && r?.alive && r.cash > 0) {
        const d = Math.max(0, r.cash * 0.05);
        book(g, i, 'sonstiges', -d);
        sum += (d * s) / 100;
      }
    });
    if (sum > 1) book(g, 0, 'sonstiges', sum);
  }
}

export function recordMonth(g: GameState): MonthStat {
  const m: MonthStat = { m: monthNumber(today(g) - 1), worth: g.companies.map((c) => (c.alive ? Math.round(netWorth(g, c.id)) : 0)), cash: Math.round(g.companies[0].cash), ledger: { ...g.ledger }, tons: g.totals.tons };
  for (const k of LEDGER_KEYS) m.ledger[k] = Math.round(m.ledger[k]);
  g.stats.push(m);
  if (g.stats.length > 1300) g.stats.splice(0, g.stats.length - 1300);
  g.ledger = emptyLedger();
  for (const s of g.ships) {
    s.months.push(0);
    if (s.months.length > 12) s.months.shift();
  }
  return m;
}

/** Welches Schiff die Bank als nächstes holt: das günstigste, das die Lücke deckt, am liebsten eines ohne Ladung. */
export function bailiffPick(g: GameState): Ship | undefined {
  const mine = g.ships.filter((s) => s.owner === 0);
  if (mine.length < 2) return undefined;
  const gap = -g.companies[0].cash;
  const rank = (s: Ship): number => (s.lots.length ? 2 : 0) + (s.state === 'sea' ? 1 : 0);
  const free = Math.min(...mine.map(rank));
  const list = mine.filter((s) => rank(s) === free).sort((a, b) => shipValue(g, a) - shipValue(g, b));
  return list.find((s) => shipValue(g, s) * AUCTION > gap) ?? list[list.length - 1];
}
const AUCTION = 0.75;

/** Letzter Ausweg der Bank: Schiffe versteigern. */
export function bailiff(g: GameState): boolean {
  const s = bailiffPick(g);
  if (!s) return false;
  const c = g.companies[0];
  const v = shipValue(g, s) * AUCTION;
  book(g, 0, 'schiffe', v);
  g.ships = g.ships.filter((x) => x !== s);
  const cap = g.captains.find((x) => x.ship === s.id);
  if (cap) cap.ship = -1;
  addRep(g, 0, s.lots.length ? -8 : -5);
  c.red = 1;
  news(g, 'firma', -1, `Bank versteigert ${s.name}`, `Das Konto war zu lange überzogen. Das Schiff ging unter Wert an den Meistbietenden${s.lots.length ? ', die Kunden an Bord ebenfalls' : ''}.`, { big: true });
  return true;
}

export const creditText = (rep: number): string => (rep > 75 ? 'Der Filialleiter holt den guten Kaffee.' : rep > 45 ? 'Man kennt sich, man grüßt sich.' : 'Man bittet um Sicherheiten.');
