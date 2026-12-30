import { Color } from 'three';

/** Farben der Tag- und der Nachtkarte. Die Namen entsprechen den Uniforms in shaders.ts. */
export const THEMES = {
  tag: {
    cSea: '#f3f8f7', cShoal1: '#a4cfe0', cShoal2: '#c6e1ea', cShoal3: '#e0eff3', cLand: '#f4e7b8', cLand2: '#ecd99c', cEdge: '#cfb064', cInk: '#2f3a40', cContour: '#5b9cb8',
    cVeil: '#e6e8e2', cDesk: '#33433f', route: '#b5127c', coast: '#3b3a36', name: '#3d7590', rose: '#b5127c', pencil: '#5a6468', ship: 1, storm: '#33424c', cloud: '#ffffff', light: 1,
  },
  nacht: {
    cSea: '#0b1a24', cShoal1: '#1c5266', cShoal2: '#123c4d', cShoal3: '#0e2937', cLand: '#3a331d', cLand2: '#332c18', cEdge: '#5f5029', cInk: '#8fb0b8', cContour: '#2f748f',
    cVeil: '#0a1115', cDesk: '#0a0e10', route: '#ef57ae', coast: '#a08c4b', name: '#4f8ba3', rose: '#8c3a6c', pencil: '#7f979d', ship: 0.72, storm: '#c7d8de', cloud: '#38505c', light: 0.62,
  },
} as const;

export type ThemeId = keyof typeof THEMES;
export const COLOR_KEYS = ['cSea', 'cShoal1', 'cShoal2', 'cShoal3', 'cLand', 'cLand2', 'cEdge', 'cInk', 'cContour', 'cVeil', 'cDesk'] as const;

export const colorsOf = (id: ThemeId): Record<string, Color> => Object.fromEntries(Object.entries(THEMES[id]).filter(([, v]) => typeof v === 'string').map(([k, v]) => [k, new Color(v as string)]));
