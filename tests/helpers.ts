import { expect } from 'vitest';
import { DEFAULT_LIVERY, newGame, step, type NewGame } from '../src/sim/game.ts';
import { resolveEvent, viewEvent } from '../src/sim/events.ts';
import { usedSpace } from '../src/sim/market.ts';
import type { GameState } from '../src/sim/types.ts';
import { play as playBot, type BotStyle } from '../tools/bot.ts';

export const start = (o: Partial<NewGame> = {}): GameState => newGame({ seed: 7, mode: 'kampagne', level: 'normal', name: 'Probe', livery: DEFAULT_LIVERY, home: 'emden', ...o });

/** Beantwortet offene Fragen immer mit der ersten möglichen Antwort. */
export function answer(g: GameState): void {
  for (const e of [...g.pending]) {
    const v = viewEvent(g, e);
    if (v) resolveEvent(g, e.id, Math.max(0, v.options.findIndex((o) => o.can)));
    else g.pending = g.pending.filter((x) => x !== e);
  }
}

export function days(g: GameState, n: number): void {
  const end = g.t + n * 8;
  while (g.t < end) {
    step(g);
    answer(g);
  }
}

/** Sucht nach Zahlen, die keine sind. Gibt den Pfad der ersten Fundstelle zurück. */
export function findBad(v: unknown, path = 'g'): string {
  if (typeof v === 'number') return Number.isFinite(v) ? '' : path;
  if (v === undefined) return '';
  if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i++) {
      const b = findBad(v[i], `${path}[${i}]`);
      if (b) return b;
    }
    return '';
  }
  if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) {
      const b = findBad(x, `${path}.${k}`);
      if (b) return b;
    }
  }
  return '';
}

export const base = { mode: 'kampagne', level: 'normal', name: 'Probe', livery: DEFAULT_LIVERY, home: 'emden' } as const;

export const play = (o: NewGame, style: BotStyle, until: number): GameState => playBot(o, style, until, () => {});

/** Regeln, die in jedem Spielstand gelten müssen. `heavy` lässt Schiffen aus alten Ständen ihre zu schwere Ladung. */
export function invariants(g: GameState, heavy = 1): void {
  expect(findBad(g)).toBe('');
  const ids = new Set<number>();
  for (const s of g.ships) {
    expect(ids.has(s.id)).toBe(false);
    ids.add(s.id);
    expect(usedSpace(s), `${s.name} überladen`).toBeLessThanOrEqual(s.spec.tdw * 1.002 * heavy + 1);
    expect(s.cond).toBeGreaterThan(0);
    expect(s.cond).toBeLessThanOrEqual(100);
    expect(s.months.length).toBeLessThanOrEqual(12);
    for (const l of s.lots) expect(l.tons).toBeGreaterThan(0);
    if (s.mode === 'linie') expect(g.lines.some((l) => l.id === s.line), `${s.name} ohne Linie`).toBe(true);
  }
  const busy = g.captains.filter((c) => c.ship >= 0);
  for (const c of busy) expect(g.ships.find((s) => s.id === c.ship)?.captain, c.name).toBe(c.id);
  for (const c of g.companies) {
    expect(c.rep).toBeGreaterThanOrEqual(0);
    expect(c.rep).toBeLessThanOrEqual(100);
    expect(c.loan).toBeGreaterThanOrEqual(0);
  }
  for (const p of g.ports) for (const o of p.offers) expect(o.tons).toBeGreaterThan(0);
  expect(g.news.length).toBeLessThan(400);
}
