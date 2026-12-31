/**
 * Lässt Testreedereien ganze Partien spielen und zeigt, wie sich Vermögen und
 * Flotte entwickeln:
 * `npm run balance -- [Endjahr] [Partien je Spielweise] [Modus] [Schwierigkeit] [Spielweisen, mit Komma] [Startjahr]`.
 */
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { MILESTONES } from '../src/sim/goals.ts';
import { play, snapshot, STYLES, type Sample } from './bot.ts';

interface Job {
  style: string;
  seed: number;
  until: number;
  mode: string;
  home: string;
  level: 'leicht' | 'normal' | 'schwer';
  startYear?: number;
}
interface Result {
  job: Job;
  samples: Sample[];
  over: number;
  end: number;
  ms: number;
  size: number;
  second: number;
  marks: Record<string, number>;
}

if (!isMainThread) {
  parentPort!.on('message', (job: Job) => {
    const t0 = performance.now();
    const samples: Sample[] = [];
    let second = -1;
    const g = play({ seed: job.seed, mode: job.mode, home: job.home, level: job.level, startYear: job.startYear }, STYLES[job.style], job.until, (s) => {
      const x = snapshot(s);
      if (second < 0 && x.ships > 1) second = x.year;
      samples.push(x);
    });
    parentPort!.postMessage({ job, samples, over: g.over, end: 1955 + g.t / 8 / 365.25, ms: performance.now() - t0, size: JSON.stringify(g).length, second, marks: g.milestones } satisfies Result);
  });
} else {
  const until = Number(process.argv[2] ?? 2036);
  const runs = Number(process.argv[3] ?? 6);
  const mode = process.argv[4] ?? 'kampagne';
  const level = (process.argv[5] ?? 'normal') as Job['level'];
  const styles = process.argv[6]?.split(',') ?? Object.keys(STYLES);
  const startYear = process.argv[7] ? Number(process.argv[7]) : undefined;
  const homes = ['emden', 'luebeck', 'bremerhaven'];
  const jobs: Job[] = styles.flatMap((style) => Array.from({ length: runs }, (_, i) => ({ style, seed: 100 + i * 17, until, mode, home: homes[i % 3], level, startYear })));
  const total = jobs.length;
  const results: Result[] = [];
  const t0 = performance.now();
  await new Promise<void>((resolve) => {
    const n = Math.min(jobs.length, Math.max(2, availableParallelism() - 4));
    let open = 0;
    for (let i = 0; i < n; i++) {
      const w = new Worker(new URL(import.meta.url), { workerData });
      open++;
      const next = (): void => {
        const j = jobs.shift();
        if (j) w.postMessage(j);
        else void w.terminate().then(() => --open === 0 && resolve());
      };
      w.on('message', (r: Result) => {
        results.push(r);
        next();
      });
      // Nach einem Fehler ist der Arbeiter tot. Die übrigen spielen den Rest.
      w.on('error', (e) => {
        console.error('Fehler im Lauf:', e);
        process.exitCode = 1;
        if (--open === 0) resolve();
      });
      next();
    }
  });
  const f = (v: number): string => (Math.abs(v) >= 1e9 ? `${(v / 1e9).toFixed(2)}G` : Math.abs(v) >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : `${Math.round(v / 1e3)}k`);
  const mid = (a: number[]): number => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] ?? NaN;
  const start = Math.min(...results.map((r) => r.samples[0]?.year ?? until));
  const marks = [0.5, 1, 1.5, 2, 3, 5, 8, 12, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80].map((d) => Math.floor(start) + d).filter((y) => y < until);
  for (const style of styles) {
    const rs = results.filter((r) => r.job.style === style);
    console.log(`\n${style}: zweites Schiff nach ${mid(rs.map((r) => (r.second < 0 ? 99 : (r.second - start) * 12))).toFixed(0)} Monaten, pleite ${rs.filter((r) => r.over === 2).length} von ${rs.length}`);
    console.log('  Jahr      Wert (min / mitte / max)      Schiffe     tdw   Ruf  Kredit  Mitbewerber');
    for (const y of marks) {
      const xs = rs.map((r) => r.samples.find((s) => s.year >= y)).filter((x): x is Sample => !!x);
      if (!xs.length) continue;
      const w = xs.map((x) => x.worth);
      console.log(`  ${y.toFixed(1)}  ${f(Math.min(...w)).padStart(8)} ${f(mid(w)).padStart(8)} ${f(Math.max(...w)).padStart(8)}  ${String(mid(xs.map((x) => x.ships))).padStart(6)} ${f(mid(xs.map((x) => x.tdw))).padStart(8)} ${mid(xs.map((x) => x.rep)).toFixed(0).padStart(5)} ${f(mid(xs.map((x) => x.loan))).padStart(7)}  ${[0, 1, 2].map((i) => f(mid(xs.map((x) => x.rivals[i] ?? 0)))).join(' / ')}`);
    }
  }
  if (mode === 'kampagne') {
    console.log('\nEtappenziele, Jahr in der Mitte aller Partien (in Klammern: wie viele es geschafft haben)');
    const names = styles;
    console.log(`  ${'Ziel'.padEnd(24)}${names.map((n) => n.padStart(16)).join('')}`);
    for (const m of MILESTONES) {
      const cells = names.map((n) => {
        const got = results.filter((r) => r.job.style === n && r.marks[m.id] !== undefined).map((r) => 1955 + r.marks[m.id] / 365.25);
        return (got.length ? `${mid(got).toFixed(1)} (${got.length})` : '–').padStart(16);
      });
      console.log(`  ${`${m.chapter + 1} ${m.name}`.padEnd(24)}${cells.join('')}`);
    }
  }
  console.log(`\n${total} Partien in ${((performance.now() - t0) / 1000).toFixed(1)} s, längste ${(Math.max(...results.map((r) => r.ms)) / 1000).toFixed(1)} s, größter Spielstand ${Math.round(Math.max(...results.map((r) => r.size)) / 1024)} kB`);
}
