import { GOOD_INDEX, type GoodId } from './data/goods.ts';
import { difficultyOf } from './data/levels.ts';
import { PORT_INDEX } from './data/ports.ts';
import { SAVE_VERSION } from './game.ts';
import { NODES, nodeOf, track } from './routes.ts';
import type { GameState } from './types.ts';
import { today, TRADES, usualPrice } from './market.ts';
import { netWorth } from './finance.ts';

/** Kopfdaten eines Spielstands für die Übersicht, ohne den ganzen Stand zu laden. */
export interface SaveHead {
  v: number;
  name: string;
  mode: string;
  level: GameState['level'];
  day: number;
  worth: number;
  ships: number;
  over: GameState['over'];
  livery: GameState['companies'][number]['livery'];
}

export const headOf = (g: GameState): SaveHead => ({
  v: g.v, name: g.companies[0].name, mode: g.mode, level: g.level, day: today(g), worth: Math.round(netWorth(g, 0)), ships: g.ships.filter((s) => s.owner === 0).length, over: g.over, livery: { ...g.companies[0].livery },
});

/** Wegpunkte stehen mit Namen im Spielstand. So übersteht er es, wenn später Seewege dazukommen. */
const named = (k: string, v: unknown): unknown => (k === 'nodes' && Array.isArray(v) ? v.map((n: number) => NODES[n].id).join(' ') : v);
/** Gekürzte Kommazahlen: Fünf Nachkommastellen reichen überall, sparen aber ein Drittel des Platzes. */
const short = (k: string, v: unknown): unknown => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1e5) / 1e5 : named(k, v));

/** Der ganze Spielstand als Text. Mit `exact` bleibt jede Nachkommastelle erhalten. */
export const serialize = (g: GameState, exact = false): string => JSON.stringify(g, exact ? named : short);

const LISTS = ['companies', 'ships', 'captains', 'ports', 'lines', 'contracts', 'storms', 'used', 'orders', 'news', 'pending', 'effects', 'stats', 'goals', 'unlocked', 'seenHistory'] as const;

/** Liest einen Spielstand und prüft, ob er zu dieser Fassung des Spiels passt. */
export function deserialize(text: string): GameState {
  let g: GameState;
  try {
    g = JSON.parse(text) as GameState;
  } catch {
    throw new Error('Das ist kein Spielstand der Großen Fahrt.');
  }
  if (typeof g !== 'object' || g === null || typeof g.v !== 'number' || typeof g.t !== 'number') throw new Error('Das ist kein Spielstand der Großen Fahrt.');
  if (g.v > SAVE_VERSION) throw new Error('Dieser Spielstand stammt aus einer neueren Fassung des Spiels.');
  for (const k of LISTS) if (!Array.isArray(g[k])) throw new Error('Der Spielstand ist beschädigt.');
  if (!g.companies.length) throw new Error('Der Spielstand ist beschädigt.');
  return migrate(g);
}

/** So viele Waren gab es bis Fassung 2. */
const GOODS_BEFORE_3 = 27;
/** Einträge, die seit Fassung 3 fehlen, mit ihrem alten Platz. Was dort als Stahl und Getreide lief, heißt jetzt Aluminium und Reis. */
const GONE_SINCE_3: readonly (readonly [port: string, at: number, good: GoodId])[] = [['reykjavik', 1, 'stahl'], ['dubai', 1, 'stahl'], ['saigon', 0, 'getreide']];

/** Schwankung, Druck und gesehene Preise stehen in der Reihenfolge der Handelsliste. Hier bekommt jede Ware ihren neuen Platz. */
function relist(g: GameState): void {
  g.ports.forEach((p, port) => {
    const old = TRADES[port].map((t) => t.good).filter((good) => good < GOODS_BEFORE_3);
    for (const [id, at, good] of GONE_SINCE_3) if (PORT_INDEX[id] === port) old.splice(at, 0, GOOD_INDEX[good]);
    const move = (list: number[], none: (good: number) => number): number[] => TRADES[port].map((t) => list[old.indexOf(t.good)] ?? none(t.good));
    p.noise = move(p.noise, () => 0);
    p.press = move(p.press, () => 0);
    if (p.seenDay >= 0) p.seen = move(p.seen, (good) => usualPrice(g, port, good));
  });
}

/** Hebt ältere Stände auf die heutige Fassung. */
function migrate(g: GameState): GameState {
  if (g.v < 4) {
    // Ohne diese Werte ließe sich kein Preis berechnen, deshalb zuerst.
    g.difficulty = { ...difficultyOf(g.level), ...g.difficulty };
    g.totals.sold = 0;
    g.lesson = -1;
  }
  if (g.v < 3) relist(g);
  if (g.v < 2) {
    // Früher maß sich der Druck auf die Preise am Warenwert, und gesehene Preise lagen auf anderer Höhe.
    g.ports.forEach((p, port) => {
      p.press = p.press.map(() => 0);
      if (p.seenDay >= 0) p.seen = TRADES[port].map((t) => usualPrice(g, port, t.good));
    });
  }
  g.opts = { ...{ autoPause: true, captainsDecide: true, autoDock: true }, ...g.opts };
  for (const s of g.ships) {
    s.nodes = String(s.nodes).split(' ').map(nodeOf).filter((n) => n !== undefined);
    if (s.state !== 'sea') continue;
    // Hat sich der Weg seither geändert, bleibt das Schiff anteilig dort, wo es war.
    const { total } = track(s.nodes);
    if (Math.abs(total - s.total) < 0.01) continue;
    s.done *= total / s.total;
    s.total = total;
  }
  g.v = SAVE_VERSION;
  return g;
}
