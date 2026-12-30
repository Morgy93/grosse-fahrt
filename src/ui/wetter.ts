import type { Mood } from '../scene/sky.ts';
import { today } from '../sim/market.ts';
import type { GameState, Ship } from '../sim/types.ts';
import { clamp } from '../sim/util.ts';
import { shipPosition } from '../sim/voyage.ts';
import { stormAt } from '../sim/weather.ts';

export interface Weather {
  mood: Omit<Mood, 'hour'>;
  text: string;
  /** Name des Sturms, in dem das Schiff steckt. */
  storm: string;
  lat: number;
  lon: number;
}

/**
 * Wetter am Ort eines Schiffes. Stürme kommen aus dem Spiel, alles darunter
 * ergibt sich ruhig fließend aus Ort und Datum.
 */
export function weatherOf(g: GameState, s: Ship, extra = 0): Weather {
  const { lat, lon } = { ...shipPosition(s, undefined, extra) };
  const t = today(g);
  const hit = s.state === 'sea' ? stormAt(g, lat, lon) : null;
  const a = 0.5 + 0.5 * Math.sin(t * 0.37 + lat * 0.21 + lon * 0.06) * Math.cos(t * 0.11 + lon * 0.04);
  const b = 0.5 + 0.5 * Math.sin(t * 0.23 - lat * 0.13 + lon * 0.09 + 2);
  const north = clamp((Math.abs(lat) - 20) / 40, 0, 1);
  if (hit) {
    const f = clamp(hit.force / 2.6, 0, 1);
    return { mood: { cloud: 0.97, wind: 0.74 + f * 0.26, rain: 0.55 + f * 0.4 }, text: `Sturm, Windstärke ${Math.round(9 + f * 3)}`, storm: hit.storm.name, lat, lon };
  }
  const cloud = clamp(0.12 + a * (0.42 + north * 0.34), 0.08, 0.86);
  const wind = clamp(0.12 + b * (0.22 + north * 0.2), 0.1, 0.55);
  const rain = cloud > 0.74 ? (cloud - 0.74) * 4 : 0;
  const sky = rain > 0.1 ? 'Regen' : cloud > 0.62 ? 'bedeckt' : cloud > 0.36 ? 'wolkig' : 'heiter';
  return { mood: { cloud, wind, rain }, text: `${sky[0].toUpperCase()}${sky.slice(1)}, Windstärke ${Math.round(1 + wind * 11)}`, storm: '', lat, lon };
}

const grad = (v: number): string => {
  const a = Math.abs(v);
  const m = Math.floor((a % 1) * 60);
  return `${Math.floor(a)}° ${String(m).padStart(2, '0')}′`;
};
export const position = (lat: number, lon: number): string => `${grad(lat)} ${lat < 0 ? 'S' : 'N'}, ${grad(lon)} ${lon < 0 ? 'W' : 'O'}`;
