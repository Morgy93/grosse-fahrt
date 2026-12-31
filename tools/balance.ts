/**
 * Lässt Testreedereien ganze Partien spielen und zeigt, wie sich Vermögen und
 * Flotte entwickeln:
 * `npm run balance -- [Endjahr] [Partien je Spielweise] [Modus] [Schwierigkeit] [Spielweisen, mit Komma] [Startjahr]`.
 */
import { MILESTONES } from '../src/sim/goals.ts';
import { STYLES, type Sample } from './bot.ts';
import { playAll, type Job } from './partien.ts';

const until = Number(process.argv[2] ?? 2036);
const runs = Number(process.argv[3] ?? 6);
const mode = process.argv[4] ?? 'kampagne';
const level = (process.argv[5] ?? 'normal') as Job['level'];
const styles = process.argv[6]?.split(',') ?? Object.keys(STYLES);
const startYear = process.argv[7] ? Number(process.argv[7]) : undefined;
const homes = ['emden', 'luebeck', 'bremerhaven'];
const t0 = performance.now();
const results = await playAll(styles.flatMap((style) => Array.from({ length: runs }, (_, i) => ({ style, seed: 100 + i * 17, until, mode, home: homes[i % 3], level, startYear }))));
const f = (v: number): string => (Math.abs(v) >= 1e9 ? `${(v / 1e9).toFixed(2)}G` : Math.abs(v) >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : `${Math.round(v / 1e3)}k`);
const mid = (a: number[]): number => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] ?? NaN;
const start = Math.min(...results.map((r) => r.samples[0]?.year ?? until));
const marks = [0.5, 1, 1.5, 2, 3, 5, 8, 12, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80].map((d) => Math.floor(start) + d).filter((y) => y < until);
for (const style of styles) {
  const rs = results.filter((r) => r.job.style === style);
  console.log(`\n${style}: zweites Schiff nach ${mid(rs.map((r) => ((r.samples.find((x) => x.ships > 1)?.year ?? Infinity) - start) * 12).map((m) => Math.min(99, m))).toFixed(0)} Monaten, pleite ${rs.filter((r) => r.g.over === 2).length} von ${rs.length}`);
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
      const got = results.filter((r) => r.job.style === n && r.g.milestones[m.id] !== undefined).map((r) => 1955 + r.g.milestones[m.id] / 365.25);
      return (got.length ? `${mid(got).toFixed(1)} (${got.length})` : '–').padStart(16);
    });
    console.log(`  ${`${m.chapter + 1} ${m.name}`.padEnd(24)}${cells.join('')}`);
  }
}
console.log(`\n${results.length} Partien in ${((performance.now() - t0) / 1000).toFixed(1)} s, längste ${(Math.max(...results.map((r) => r.ms)) / 1000).toFixed(1)} s, größter Spielstand ${Math.round(Math.max(...results.map((r) => JSON.stringify(r.g).length)) / 1024)} kB`);
