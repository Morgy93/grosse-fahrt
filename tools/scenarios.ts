/**
 * Spielt jedes Szenario mit mehreren Spielweisen und zeigt, wie weit die Ziele kommen.
 * `node tools/scenarios.ts [Partien] [Level]`
 */
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { SCENARIOS } from '../src/sim/data/scenarios.ts';
import { netWorth } from '../src/sim/finance.ts';
import { progressOf } from '../src/sim/goals.ts';
import { yearNow } from '../src/sim/market.ts';
import type { NewGame } from '../src/sim/game.ts';
import { play, STYLES } from './bot.ts';

interface Job { id: string; style: string; seed: number; level: NewGame['level'] }
interface Out extends Job { won: boolean; end: number; worth: number; ships: number; goals: string[] }

if (!isMainThread) {
  parentPort!.on('message', (j: Job) => {
    const g = play({ seed: j.seed, mode: j.id, level: j.level }, STYLES[j.style], 2100, () => {});
    const goals = g.goals.map((x) => {
      const p = progressOf(g, x);
      return `${x.kind} ${Math.round(Math.min(9.99, p.part) * 100)}%${p.done ? '✓' : ''}`;
    });
    parentPort!.postMessage({ ...j, won: g.over === 1, end: yearNow(g), worth: netWorth(g, 0), ships: g.ships.filter((s) => s.owner === 0).length, goals } satisfies Out);
  });
} else {
  const runs = Number(process.argv[2] ?? 4);
  const level = (process.argv[3] ?? 'normal') as NewGame['level'];
  const jobs: Job[] = SCENARIOS.flatMap((s) => Object.keys(STYLES).flatMap((style) => Array.from({ length: runs }, (_, i) => ({ id: s.id, style, seed: 500 + i * 31, level }))));
  const out: Out[] = [];
  await new Promise<void>((resolve) => {
    let open = 0;
    const next = (w: Worker): void => {
      const j = jobs.shift();
      if (j) w.postMessage(j);
      else void w.terminate().then(() => --open === 0 && resolve());
    };
    for (let i = 0; i < Math.max(2, availableParallelism() - 4); i++) {
      const w = new Worker(new URL(import.meta.url));
      open++;
      w.on('message', (r: Out) => { out.push(r); next(w); });
      w.on('error', (e) => { console.error(e); next(w); });
      next(w);
    }
  });
  for (const s of SCENARIOS) {
    console.log(`\n${s.name} (${s.id}) ${s.start[0]} bis ${s.end[0]}`);
    for (const style of Object.keys(STYLES)) {
      const r = out.filter((o) => o.id === s.id && o.style === style);
      console.log(`  ${style.padEnd(11)} gewonnen ${r.filter((o) => o.won).length}/${r.length}  ` + r.map((o) => `[bis ${o.end.toFixed(1)} ${(o.worth / 1e6).toFixed(1)}M ${o.ships} Schiffe: ${o.goals.join(', ')}]`).slice(0, 3).join(' '));
    }
  }
}
