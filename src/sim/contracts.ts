import { GOODS } from './data/goods.ts';
import { PORTS, portName, type Zone } from './data/ports.ts';
import { draftOf, SHIP_CLASS } from './data/ships.ts';
import { carries, embargo, freeSpace, hasBox, makeOffer, marketFreight, passMask, portDraft, portPrice, spaceFor, today, TRADES, usualMarkup, yearNow } from './market.ts';
import { portDistance } from './routes.ts';
import { award } from './goals.ts';
import { emit } from './signals.ts';
import type { Contract, GameState, Ship } from './types.ts';
import { chance, clamp, curve, nice, pick, pickWeighted, randInt, randRange } from './util.ts';
import { addRep, book, captainOf, handleDays, news, shipLog } from './voyage.ts';

export const openContracts = (g: GameState): Contract[] => g.contracts.filter((c) => !c.accepted);
export const runningContracts = (g: GameState): Contract[] => g.contracts.filter((c) => c.accepted);

/** Sucht einen Vertrag, der zur Flotte des Spielers passt. */
export function draftContract(g: GameState): Contract | null {
  const year = yearNow(g);
  const now = today(g);
  const fleet = g.ships.filter((s) => s.owner === 0 && s.captain >= 0 && s.spec.cls !== 'auto' && s.spec.cls !== 'gas');
  if (!fleet.length) return null;
  const ship = pick(g, fleet);
  const zone = Math.min(captainOf(g, ship)?.zone ?? 1, SHIP_CLASS[ship.spec.cls].maxZone) as Zone;
  const deep = draftOf(ship.spec.tdw) - 0.25;
  const box = ship.spec.cls === 'container';
  const fits = (p: number): boolean => PORTS[p].zone <= zone && portDraft(p, year) >= deep && !PORTS[p].ice && (!box || hasBox(p, year));
  const ports = PORTS.map((_, i) => i).filter(fits);
  // Ein tiefes Schiff mit kleinem Patent findet womöglich gar keinen Hafen.
  if (ports.length < 2) return null;
  const supply = g.unlocked.includes('handel') && chance(g, 0.3);
  const tries: Contract[] = [];
  for (let n = 0; n < 24 && tries.length < 3; n++) {
    const from = pick(g, ports);
    const t = pickWeighted(g, TRADES[from].filter((x) => x.dir > 0 && carries(ship.spec, x.good)), (x) => curve(x.weight, year));
    if (!t) continue;
    const tos = ports.filter((i) => i !== from && embargo(from, i, year) === 1 && TRADES[i].some((x) => x.good === t.good && x.dir < 0 && curve(x.weight, year) > 0.2));
    if (!tos.length) continue;
    const to = pick(g, tos);
    const nm = portDistance(from, to, passMask(g, ship.spec.tdw));
    if (nm < 180 || nm > (zone === 1 ? 1900 : 9500)) continue;
    const load = ship.spec.tdw / spaceFor(ship.spec, t.good, 1);
    if (supply) {
      const gd = GOODS[t.good];
      if (gd.cls === 'T' || gd.cls === 'G') continue;
      const { extra, room } = usualMarkup(g, to, t.good);
      const tons = Math.max(40, Math.round(Math.min(load * randRange(g, 1, 3), room * 4) / 10) * 10);
      // Der Großhändler legt auf den üblichen Aufschlag drauf und nimmt die ganze Menge zum selben Preis.
      const rate = portPrice(g, to, t.good) + extra * randRange(g, 0.15, 0.6);
      tries.push({ id: g.nextId++, good: t.good, from: -1, to, tons, done: 0, rate: Math.round(rate * 100) / 100, bonus: nice(tons * extra * 0.25), penalty: nice(tons * extra * 0.7), until: Math.round(now + 70 + (nm / 250) * 2.4 + randInt(g, 20, 120)), open: Math.round(now + randInt(g, 25, 50)), accepted: false, supply: true });
      continue;
    }
    const trips = randInt(g, 3, 9);
    const tons = Math.round((load * trips * 0.92) / 50) * 50;
    if (tons < 200) continue;
    const rate = (marketFreight(g, t.good, load, from, to) / load) * randRange(g, 1.0, 1.2) * (1 + g.companies[0].rep / 900);
    const turn = (nm / (ship.spec.speed * 24)) * 2 + 7 + 2 * handleDays(g, ship, t.good, load, from);
    const total = rate * tons;
    tries.push({ id: g.nextId++, good: t.good, from, to, tons, done: 0, rate: Math.round(rate * 100) / 100, bonus: nice(total * 0.09), penalty: nice(total * 0.11), until: Math.round(now + 25 + turn * trips * randRange(g, 1.15, 1.7) * g.difficulty.time), open: Math.round(now + randInt(g, 25, 50)), accepted: false, supply: false });
  }
  return tries[0] ?? null;
}

export function acceptContract(g: GameState, id: number): string {
  const c = g.contracts.find((x) => x.id === id);
  if (!c || c.accepted) return 'Dieser Vertrag ist nicht mehr zu haben.';
  c.accepted = true;
  syncContract(g, c);
  return '';
}
export function declineContract(g: GameState, id: number): void {
  g.contracts = g.contracts.filter((c) => c.id !== id || c.accepted);
}

/** Tonnen, die gerade für diesen Vertrag unterwegs sind. */
export const afloat = (g: GameState, c: Contract): number => g.ships.reduce((a, s) => a + s.lots.reduce((b, l) => b + (l.tag === 'rahmen' && l.ref === c.id ? l.tons : 0), 0), 0);

/** Hält die Restmenge als ladbaren Posten im Ausgangshafen bereit. */
function syncContract(g: GameState, c: Contract): void {
  if (c.supply) return;
  const port = g.ports[c.from];
  const rest = c.tons - c.done - afloat(g, c);
  const old = port.offers.find((o) => o.tag === 'rahmen' && o.ref === c.id);
  if (rest < 5) {
    if (old) port.offers = port.offers.filter((o) => o !== old);
    return;
  }
  if (old && Math.abs(old.tons - rest) < 1) return;
  if (old) {
    old.tons = rest;
    old.pay = rest * c.rate;
    return;
  }
  const o = makeOffer(g, c.good, rest, c.from, c.to, 'rahmen');
  port.offers.unshift({ ...o, pay: rest * c.rate, due: c.until, until: c.until, split: true, ref: c.id });
}

/** Geliefert: Menge gutschreiben und Vertrag bei Erfüllung abrechnen. */
export function creditContract(g: GameState, id: number, tons: number): void {
  const c = g.contracts.find((x) => x.id === id);
  if (!c) return;
  c.done += tons;
  if (c.done < c.tons * 0.985) return;
  book(g, 0, c.supply ? 'handel' : 'fracht', c.bonus);
  addRep(g, 0, 4);
  award(g, 'vertrag');
  g.contracts = g.contracts.filter((x) => x !== c);
  if (!c.supply) g.ports[c.from].offers = g.ports[c.from].offers.filter((o) => o.ref !== c.id);
  news(g, 'firma', 1, 'Vertrag erfüllt', `${Math.round(c.tons).toLocaleString('de-DE')} Tonnen ${GOODS[c.good].name} sind vollständig in ${portName(PORTS[c.to], yearNow(g))}. Der Bonus von ${c.bonus.toLocaleString('de-DE')} Dollar ist gebucht.`, { port: c.to });
  emit({ kind: 'good', ship: -1, port: c.to, value: c.bonus });
}

/** Liefert eigene Ware auf einen Liefervertrag. */
export function deliverSupply(g: GameState, ship: Ship, id: number): string {
  const c = g.contracts.find((x) => x.id === id);
  if (!c?.supply || !c.accepted || ship.port !== c.to) return 'Hier wartet kein solcher Vertrag.';
  if (ship.state !== 'idle') return 'Das Schiff ist beschäftigt.';
  const lot = ship.lots.find((l) => l.to < 0 && l.good === c.good);
  if (!lot) return 'Die vereinbarte Ware ist nicht an Bord.';
  const t = Math.min(lot.tons, c.tons - c.done);
  const cost = lot.cost * (t / lot.tons);
  lot.tons -= t;
  lot.cost -= cost;
  if (lot.tons < 0.5) ship.lots = ship.lots.filter((l) => l !== lot);
  ship.work += handleDays(g, ship, c.good, t, ship.port);
  book(g, 0, 'handel', t * c.rate);
  ship.months[ship.months.length - 1] += t * c.rate - cost;
  ship.earned += t * c.rate - cost;
  shipLog(g, ship, `${Math.round(t)} t ${GOODS[c.good].name} auf Vertrag geliefert.`);
  emit({ kind: 'pay', ship: ship.id, port: ship.port, value: t * c.rate });
  creditContract(g, c.id, t);
  return '';
}

export function dailyContracts(g: GameState): void {
  const now = today(g);
  for (const c of [...g.contracts]) {
    if (!c.accepted) {
      if (c.open <= now) g.contracts = g.contracts.filter((x) => x !== c);
      continue;
    }
    if (c.until <= now) {
      const missing = clamp(1 - (c.done + afloat(g, c) * 0.7) / c.tons, 0, 1);
      g.contracts = g.contracts.filter((x) => x !== c);
      if (!c.supply) g.ports[c.from].offers = g.ports[c.from].offers.filter((o) => o.ref !== c.id);
      if (missing > 0.02) {
        const fine = nice(c.penalty * missing);
        book(g, 0, c.supply ? 'handel' : 'fracht', -fine);
        addRep(g, 0, -7 * missing - 1);
        news(g, 'firma', -1, 'Vertrag geplatzt', `Von ${Math.round(c.tons).toLocaleString('de-DE')} Tonnen ${GOODS[c.good].name} fehlen ${Math.round(missing * 100)} Prozent. Vertragsstrafe: ${fine.toLocaleString('de-DE')} Dollar.`);
        emit({ kind: 'bad', ship: -1, port: c.to, value: -fine });
      } else addRep(g, 0, 1);
      continue;
    }
    syncContract(g, c);
  }
  if (!g.unlocked.includes('vertraege') || openContracts(g).length >= 3 || runningContracts(g).length >= 6) return;
  if (chance(g, 0.012 + g.companies[0].rep * 0.00028)) {
    const c = draftContract(g);
    if (c) {
      g.contracts.push(c);
      news(g, 'markt', 1, c.supply ? `Liefervertrag für ${GOODS[c.good].name}` : `Rahmenvertrag ab ${portName(PORTS[c.from], yearNow(g))}`, `${c.supply ? 'Ein Großhändler' : 'Ein Verlader'} sucht eine verlässliche Reederei. Das Angebot steht noch ${Math.max(2, Math.round((c.open - now) / 7))} Wochen.`, { port: c.to });
    }
  }
}

/** Freier Raum in Tonnen einer Ware, nützlich für Anzeigen. */
export const roomFor = (ship: Ship, good: number): number => (carries(ship.spec, good) ? Math.floor(freeSpace(ship) / spaceFor(ship.spec, good, 1)) : 0);
