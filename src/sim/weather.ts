import { book, captainOf, news, ownerOf, shipLog, shipPosition } from './voyage.ts';
import { removeShip, shipValue } from './fleet.ts';
import { INSURANCE } from './finance.ts';
import { damage, raiseStorm } from './events.ts';
import { today, yearNow } from './market.ts';
import type { GameState, Ship, Storm } from './types.ts';
import { chance, dateOf, lonDelta, pick, randRange, seaMiles } from './util.ts';
import { emit } from './signals.ts';

interface Basin {
  kind: string;
  lat: readonly [number, number];
  lon: readonly [number, number];
  /** Monate mit Sturmgefahr, 0 ist Januar. */
  months: readonly number[];
  perDay: number;
  /** Zugrichtung in Grad je Tag. */
  move: readonly [number, number];
  radius: readonly [number, number];
  power: readonly [number, number];
}

const BASINS: readonly Basin[] = [
  { kind: 'Orkantief', lat: [46, 61], lon: [-46, -6], months: [9, 10, 11, 0, 1, 2], perDay: 0.055, move: [0.5, 5], radius: [230, 400], power: [1, 2.6] },
  { kind: 'Sturmtief', lat: [53, 60], lon: [-4, 18], months: [9, 10, 11, 0, 1, 2], perDay: 0.04, move: [0.1, 3.2], radius: [140, 230], power: [0.8, 2] },
  { kind: 'Sturmtief', lat: [43, 49], lon: [-14, -3], months: [10, 11, 0, 1, 2], perDay: 0.022, move: [0.6, 3], radius: [150, 260], power: [0.9, 2.2] },
  { kind: 'Orkantief', lat: [36, 51], lon: [150, 215], months: [10, 11, 0, 1, 2], perDay: 0.045, move: [0.6, 5], radius: [260, 420], power: [1, 2.6] },
  { kind: 'Taifun', lat: [11, 25], lon: [119, 146], months: [5, 6, 7, 8, 9, 10], perDay: 0.05, move: [1.6, -2.2], radius: [150, 280], power: [1.5, 3] },
  { kind: 'Hurrikan', lat: [12, 28], lon: [-84, -46], months: [6, 7, 8, 9], perDay: 0.042, move: [1.5, -2.6], radius: [150, 280], power: [1.5, 3] },
  { kind: 'Zyklon', lat: [9, 19], lon: [62, 91], months: [3, 4, 5, 9, 10, 11], perDay: 0.022, move: [1.2, -1.2], radius: [140, 240], power: [1.4, 2.8] },
  { kind: 'Zyklon', lat: [-24, -11], lon: [45, 95], months: [0, 1, 2, 3], perDay: 0.02, move: [-1, -1.4], radius: [150, 260], power: [1.4, 2.8] },
  { kind: 'Südsturm', lat: [-54, -39], lon: [-60, 160], months: [3, 4, 5, 6, 7, 8, 9], perDay: 0.04, move: [-0.2, 6], radius: [260, 420], power: [1, 2.4] },
];

const NAMES = ['Adele', 'Boris', 'Clothilde', 'Detlef', 'Edeltraud', 'Friedhelm', 'Gundula', 'Hartmut', 'Irmgard', 'Jobst', 'Kunigunde', 'Lothar', 'Mechthild', 'Norbert', 'Ottilie', 'Poldi', 'Quirin', 'Roswitha', 'Siegbert', 'Thusnelda', 'Ulrich', 'Veronika', 'Wendelin', 'Xaver', 'Yvonne', 'Zacharias'];

function weaken(s: Storm, days: number): void {
  s.lat += s.dLat * days;
  s.lon += s.dLon * days;
  if (s.lon > 180) s.lon -= 360;
  if (s.lon < -180) s.lon += 360;
  // Tropische Stürme drehen auf höheren Breiten nach Osten ab.
  if (Math.abs(s.lat) > 26 && Math.abs(s.lat) < 40 && s.dLon < 0) s.dLon += 0.55 * days;
}

/** Zieht Stürme weiter und lässt neue entstehen. */
export function dailyWeather(g: GameState): void {
  const now = today(g);
  const month = dateOf(now).m;
  for (const s of g.storms) weaken(s, 1);
  if (g.storms.some((s) => s.until <= now)) g.storms = g.storms.filter((s) => s.until > now);
  for (const b of BASINS) {
    if (!b.months.includes(month) || g.storms.length > 6 || !chance(g, b.perDay)) continue;
    const lon = randRange(g, b.lon[0], b.lon[1]);
    g.storms.push({
      id: g.nextId++, lat: randRange(g, b.lat[0], b.lat[1]), lon: lon > 180 ? lon - 360 : lon, radius: Math.round(randRange(g, b.radius[0], b.radius[1])), power: randRange(g, b.power[0], b.power[1]),
      dLat: b.move[0] * randRange(g, 0.3, 1.2), dLon: b.move[1] * randRange(g, 0.7, 1.2), until: now + randRange(g, 3, 8), name: `${b.kind} ${pick(g, NAMES)}`,
    });
  }
}

/** Steht ein Ort im Sturm? Gibt die Stärke am Ort zurück, sonst 0. */
export function stormAt(g: GameState, lat: number, lon: number): { storm: Storm; force: number } | null {
  let best: { storm: Storm; force: number } | null = null;
  for (const s of g.storms) {
    if (Math.abs(s.lat - lat) > 8 || Math.abs(lonDelta(s.lon, lon)) > 16) continue;
    const d = seaMiles(s.lat, s.lon, lat, lon) / s.radius;
    if (d > 1) continue;
    const force = s.power * (1 - d * d * 0.6);
    if (!best || force > best.force) best = { storm: s, force };
  }
  return best;
}

/** Vier Mal am Tag: Welche Schiffe stecken in schwerem Wetter? */
export function weatherOnShips(g: GameState, share: number): void {
  if (!g.storms.length) return;
  const now = today(g);
  for (const s of [...g.ships]) {
    if (s.state !== 'sea' || s.mode === 'charter') continue;
    const p = shipPosition(s);
    const hit = stormAt(g, p.lat, p.lon);
    if (!hit) continue;
    s.storm = now;
    const cap = captainOf(g, s);
    const seaworthy = Math.min(1.25, 0.75 + s.spec.tdw / 60000);
    damage(g, s, (hit.force * share * (1.5 - (cap?.nav ?? 30) / 100)) / seaworthy);
    if (s.cond < 17 && hit.force > 1.6 && chance(g, 0.05 * share)) {
      founder(g, s, hit.storm);
      continue;
    }
    if (s.owner === 0 && hit.force > 0.9 && (g.cooldown[`sturm-${s.id}`] ?? -1) < now) {
      g.cooldown[`sturm-${s.id}`] = now + 45;
      raiseStorm(g, s);
    }
  }
}

/** Untergang. Die Besatzung wird immer gerettet. */
function founder(g: GameState, ship: Ship, storm: Storm): void {
  const c = ownerOf(g, ship);
  const cover = INSURANCE[c.insurance].cover;
  const back = shipValue(g, ship) * cover;
  if (back) book(g, ship.owner, 'zinsen', back);
  const cargo = ship.lots.reduce((a, l) => a + (l.to >= 0 ? l.pay : 0), 0);
  if (cargo) book(g, ship.owner, 'sonstiges', -cargo * 0.4 * (1 - cover));
  g.pending = g.pending.filter((e) => e.ship !== ship.id);
  shipLog(g, ship, `Gesunken im ${storm.name}.`);
  if (ship.owner === 0) {
    g.totals.lost++;
    c.rep = Math.max(0, c.rep - 9);
    news(g, 'schiff', -1, `${ship.name} ist gesunken`, `Das Schiff war ${Math.round(yearNow(g) - ship.built)} Jahre alt und in schlechtem Zustand. ${storm.name} hat den Rest besorgt. Alle Leute sind gerettet, der Schiffshund auch.${back ? ' Die Versicherung zahlt.' : ' Versichert war es nicht.'}`, { big: true });
    emit({ kind: 'bad', ship: ship.id, port: -1, value: 0 });
  }
  removeShip(g, ship);
}
