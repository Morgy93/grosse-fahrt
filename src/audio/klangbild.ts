import { GOODS, type GoodId } from '../sim/data/goods.ts';
import { PORTS } from '../sim/data/ports.ts';
import { hasBox, portSize, tradesNow } from '../sim/market.ts';
import { clamp, curve } from '../sim/util.ts';

/**
 * Was in einem Hafen zu hören ist, jeweils von 0 bis 1. Es ergibt sich aus dem, was dort ohnehin geschieht:
 * Größe, Waren, Breitengrad, Jahr und Eis. Kein Hafen braucht dafür eigene Angaben.
 */
export interface Klangbild {
  /** Eigene Tonlage, damit auch ähnliche Häfen nicht gleich klingen. */
  eigen: number;
  /** Betrieb insgesamt. */
  groesse: number;
  moewen: number;
  /** Insekten in den Tropen. */
  grillen: number;
  /** Winden und Haken beim Stückgut. */
  kran: number;
  /** Container, die auf andere Container fallen. */
  kisten: number;
  /** Kohle, Erz und Getreide auf dem Förderband. */
  schutt: number;
  /** Öl, Chemie und Gas. */
  pumpen: number;
  saege: number;
  /** Stahlwerke, Werften, Fabriken. */
  werk: number;
  eis: number;
  /** Pfeifen und Zischen, verschwindet mit den Dampfkesseln. */
  dampf: number;
  /** Stapler im Rückwärtsgang. */
  piepen: number;
}

const SCHUTT: readonly GoodId[] = ['kohle', 'erz', 'bauxit', 'getreide', 'duenger', 'zucker', 'oelsaat'];
const OEL: readonly GoodId[] = ['rohoel', 'kraftstoff', 'chemie', 'gas', 'ammoniak'];
const HOLZ: readonly GoodId[] = ['holz', 'papier'];
const WERK: readonly GoodId[] = ['stahl', 'maschinen', 'autos', 'aluminium', 'kupfer', 'bleizink', 'wind'];

const stufe = (a: number, b: number, x: number): number => clamp((x - a) / (b - a), 0, 1);
/** Viel hilft irgendwann nicht mehr viel. */
const satt = (x: number, half: number): number => 1 - 2 ** (-x / half);

export function klangbild(port: number, year: number, frost = false): Klangbild {
  const p = PORTS[port];
  const trades = tradesNow(port, year).map((t) => ({ id: GOODS[t.good].id, cls: GOODS[t.good].cls, out: t.dir > 0, w: curve(t.weight, year) }));
  const sum = (hit: (t: (typeof trades)[number]) => boolean): number => trades.reduce((a, t) => a + (hit(t) ? t.w : 0), 0);
  const groesse = clamp(portSize(port, year) / 5, 0.1, 1);
  const kisten = hasBox(port, year) ? stufe(p.box - 2, p.box + 12, year) * (0.35 + groesse * 0.65) : 0;
  const werk = satt(sum((t) => t.out && WERK.includes(t.id)), 4);
  const breite = Math.abs(p.lat);
  const seed = Math.sin((port + 1) * 12.9898) * 43758.5453;
  return {
    eigen: seed - Math.floor(seed),
    groesse,
    moewen: clamp(0.2 + 0.7 * stufe(22, 50, breite) + 0.35 * satt(sum((t) => t.id === 'fisch'), 1.5), 0, 1) * (frost ? 0.35 : 1),
    // Am Golf ist es selbst den Insekten zu heiß.
    grillen: p.region === 'arabien' ? 0 : 1 - stufe(8, 27, breite),
    kran: satt(sum((t) => t.cls === 'S' || t.cls === 'K'), 7) * (1 - kisten * 0.75),
    kisten,
    schutt: satt(sum((t) => SCHUTT.includes(t.id)), 5),
    pumpen: satt(sum((t) => OEL.includes(t.id)), 5),
    saege: satt(sum((t) => HOLZ.includes(t.id)), 5),
    werk,
    eis: frost ? 1 : 0,
    dampf: (1 - stufe(1957, 1972, year)) * (0.4 + 0.6 * Math.max(werk, groesse)),
    piepen: stufe(1978, 1994, year) * (0.25 + 0.75 * Math.max(kisten, groesse)),
  };
}
