/**
 * Spielt ganze Partien, verteilt auf mehrere Kerne. Für `balance.ts` und für
 * Tests, die viele Partien vergleichen.
 */
import { once } from 'node:events';
import { availableParallelism } from 'node:os';
import { parentPort, Worker, workerData } from 'node:worker_threads';
import { netWorth } from '../src/sim/finance.ts';
import type { GameState } from '../src/sim/types.ts';
import { play, snapshot, STYLES, type Sample } from './bot.ts';

export interface Job {
  style: string;
  seed: number;
  until: number;
  mode: string;
  home: string;
  level: 'leicht' | 'normal' | 'schwer';
  startYear?: number;
}
export interface Result {
  job: Job;
  /** Stand am Ende der Partie. */
  g: GameState;
  /** Vermögen am Anfang. */
  from: number;
  samples: Sample[];
  ms: number;
}

const ROLE = 'partien';

if (workerData === ROLE) {
  parentPort!.on('message', (job: Job) => {
    const t0 = performance.now();
    const samples: Sample[] = [];
    let from = 0;
    const { style, until, ...o } = job;
    const g = play(o, STYLES[style], until, (s) => samples.push(snapshot(s)), (s) => (from = netWorth(s, 0)));
    parentPort!.postMessage({ job, g, from, samples, ms: performance.now() - t0 } satisfies Result);
  });
}

/** Ergebnisse in der Reihenfolge der Aufträge. Scheitert eine Partie, scheitert der ganze Lauf. */
export async function playAll(jobs: readonly Job[], threads = availableParallelism() - 4): Promise<Result[]> {
  const out: Result[] = [];
  let next = 0;
  const run = async (): Promise<void> => {
    const w = new Worker(new URL(import.meta.url), { workerData: ROLE });
    try {
      while (next < jobs.length) {
        const i = next++;
        w.postMessage(jobs[i]);
        [out[i]] = (await once(w, 'message')) as [Result];
      }
    } finally {
      await w.terminate();
    }
  };
  await Promise.all(Array.from({ length: Math.min(jobs.length, Math.max(2, threads)) }, run));
  return out;
}
