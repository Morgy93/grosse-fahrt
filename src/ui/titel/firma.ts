import type { ShipSpec } from '../../sim/data/ships.ts';
import type { Livery } from '../../sim/types.ts';

export interface Firm {
  name: string;
  livery: Livery;
}

export const FIRMS = [
  'Reederei Nordlicht', 'Reederei Gegenwind', 'Luv & Lee', 'Kontor & Kiel', 'Nordstern-Linie', 'Ebbe & Söhne', 'Reederei Klabauter', 'Tiefgang KG', 'Reederei Seegang', 'Backbord & Partner', 'Reederei Dreizack', 'Lotse & Tochter',
  'Reederei Priel', 'Handbreit KG', 'Sturmvogel-Reederei', 'Reederei Halbe Kraft', 'Poller & Tampen', 'Reederei Morgenrot',
];

/** Vorzeigeschiff für das Startjahr im freien Spiel. */
export function freeShip(year: number): { spec: ShipSpec; name: string } {
  const s = (cls: ShipSpec['cls'], tdw: number, speed: number, engine: ShipSpec['engine'], name: string, extras: ShipSpec['extras'] = []): { spec: ShipSpec; name: string } => ({ spec: { cls, tdw, speed, engine, extras, quality: 1 }, name });
  if (year < 1962) return s('stueckgut', 8_500, 14, 'dampf', 'Neuwerk');
  if (year < 1970) return s('stueckgut', 11_000, 18, 'diesel', 'Helgoland');
  if (year < 1980) return s('container', 14_000, 20, 'diesel', 'Bremer Schlüssel');
  if (year < 1992) return s('container', 38_000, 22, 'diesel', 'Elbmarsch');
  if (year < 2008) return s('container', 68_000, 24, 'diesel', 'Hanami');
  if (year < 2020) return s('container', 140_000, 22, 'diesel', 'Große Freiheit');
  return s('container', 190_000, 20, 'lng', 'Morgenluft');
}
