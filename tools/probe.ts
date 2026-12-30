/**
 * Misst, was ein einzelnes Schiff verdient: Typ, Größe, Jahr und Fahrtart.
 * `node tools/probe.ts [Können] [Jahre …]`
 */
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { assignCaptain, makeCaptain, makeShip } from '../src/sim/fleet.ts';
import { newGame, step, waiting } from '../src/sim/game.ts';
import { bestPlan, onwardPlan, outlook } from '../src/sim/ai.ts';
import { dispatch } from '../src/sim/modes.ts';
import { PORTS } from '../src/sim/data/ports.ts';
import { ageValue, basePrice, SHIP_CLASS, type ShipClassId, type ShipSpec } from '../src/sim/data/ships.ts';
import { hasBox, portDraft, portSize, rateOf, today, usedSpace, yearNow } from '../src/sim/market.ts';
import { curve } from '../src/sim/util.ts';
import { loadOffer, sail } from '../src/sim/voyage.ts';

interface Job { cls: ShipClassId; tdw: number; year: number; age: number; mode: 'hand' | 'tramp'; skill: number }
interface Out { job: Job; perDay: number; guess: number; fracht: number; days: number; roiUsed: number; need: number; calm: number; roiNew: number; load: number; sea: number; port: number }

const DAYS = 540;
const SEEDS = [11, 42, 77, 123];
/** Angestrebte Jahresrendite bei gutem Spiel. Kleine Schiffe dürfen mehr abwerfen, sonst dauert der Anfang zu lang. */
const target = (price: number): number => Math.max(0.13, Math.min(0.5, 0.45 - 0.135 * Math.log10(price / 80_000)));
/** Schiffe, die gleichzeitig antreten. Von teuren Spezialschiffen besitzt kaum jemand fünf. */
const fleetOf = (cls: ShipClassId, tdw: number): number => (cls === 'gas' || cls === 'auto' || tdw > 90_000 ? 2 : cls === 'container' || tdw > 40_000 ? 3 : 5);

if (!isMainThread) {
  parentPort!.on('message', (job: Job) => {
    let sum = 0;
    let guess = 0;
    let fill = 0;
    let sea = 0;
    let port = 0;
    let all = 0;
    let earned = 0;
    let price = 0;
    let runs = 0;
    let rate = 0;
    let days = 0;
    for (const seed of SEEDS) {
      const g = newGame({ seed, mode: 'frei', level: 'normal', name: 'Probe', livery: { pattern: 0, a: '', b: '', c: '', symbol: 0, hull: '' }, home: 'hamburg', startYear: job.year, capital: 2 });
      g.companies[0].cash = 1e12;
      g.opts.autoDock = true;
      const y = yearNow(g);
      const spec: ShipSpec = { cls: job.cls, tdw: job.tdw, speed: curve(SHIP_CLASS[job.cls].speed[1], y - job.age), engine: y - job.age > 1984 ? 'diesel2' : 'diesel', extras: job.cls === 'tanker' && y > 1992 ? ['doppel'] : [], quality: 1 };
      const zone = SHIP_CLASS[job.cls].maxZone;
      const at = PORTS.map((_, i) => i).filter((i) => portDraft(i, y) > 1 + job.tdw ** 0.3 * 0.503 && portSize(i, y) > 1.2 && PORTS[i].zone <= zone && (job.cls !== 'container' || hasBox(i, y)));
      const ships = Array.from({ length: fleetOf(job.cls, job.tdw) }, (_, i) => {
        const s = makeShip(g, 0, `P${i}`, { ...spec, extras: [...spec.extras] }, y - job.age, 85, at[(i * 7 + seed) % at.length], 0);
        const c = makeCaptain(g, zone);
        Object.assign(c, { owner: 0, trait: 'glueck', trade: 45, nav: 50 });
        g.captains.push(c);
        assignCaptain(g, c, s);
        s.mode = job.mode;
        return s;
      });
      price = basePrice(spec, y);
      guess += outlook(g, spec, y - job.age, 85, price).perDay / SEEDS.length;
      if (job.mode === 'tramp') for (const s of ships) dispatch(g, s);
      const end = g.t + DAYS * 8;
      while (g.t < end) {
        step(g);
        g.pending = [];
        if (g.t % 8 === 0) {
          rate += rateOf(g, SHIP_CLASS[job.cls].holds[0]);
          days++;
        }
        if (g.t % 8 === 0) for (const s of ships) {
          all++;
          if (s.state === 'sea') {
            sea++;
            fill += usedSpace(s) / s.spec.tdw;
          } else if (s.state === 'work') port++;
        }
        if (job.mode === 'hand') for (const s of waiting(g)) {
          const plan = onwardPlan(g, s) ?? bestPlan(g, s, job.skill);
          if (plan?.at === s.port) for (const o of plan.offers) loadOffer(g, s, o);
          if (!plan || sail(g, s, plan.at === s.port ? plan.stops[0] : plan.at)) {
            s.state = 'wait';
            s.until = today(g) + 1;
          }
        }
      }
      for (const s of ships) {
        sum += s.earned - s.spent;
        earned += s.earned;
        runs++;
      }
    }
    const perDay = sum / runs / DAYS;
    const used = price * ageValue(job.age);
    const need = (earned / runs / DAYS - perDay + (target(used) * used) / 365) / (earned / runs / DAYS);
    parentPort!.postMessage({ job, perDay, guess, fracht: earned / runs / DAYS, days: DAYS, need, calm: need * (rate / days) ** (job.cls === 'kuemo' ? 0.45 : 0.8), roiNew: (perDay * 365) / price, roiUsed: (perDay * 365) / used, load: fill / Math.max(1, sea), sea: sea / all, port: port / all } satisfies Out);
  });
} else {
  const skill = Number(process.argv[2] ?? 1);
  const years = process.argv.slice(3).map(Number);
  const list = years.length ? years : [1955, 1959, 1963, 1967, 1971, 1976, 1983, 1990, 1997, 2003, 2010, 2016, 2024, 2031];
  const jobs: Job[] = [];
  const mode = skill > 0 ? 'hand' : 'tramp';
  for (const year of list) {
    for (const cls of Object.keys(SHIP_CLASS) as ShipClassId[]) {
      const k = SHIP_CLASS[cls];
      if (k.from > year - 3) continue;
      const lo = curve(k.min, year - 6);
      const hi = curve(k.max, year - 6);
      for (const f of [0.25, 0.85]) jobs.push({ cls, tdw: Math.round((lo * (hi / lo) ** f) / 50) * 50, year, age: 8, mode, skill: Math.abs(skill) });
    }
  }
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
  console.log(`Fahrt: ${mode}, Können ${Math.abs(skill)}. Je Feld: Jahresrendite auf den Gebrauchtpreis (8 Jahre alt), Auslastung auf See, Anteil der Tage auf See und beim Umschlag, alles in %. Dahinter der Faktor auf die Raten für die angestrebte Rendite`);
  const classes = Object.keys(SHIP_CLASS) as ShipClassId[];
  console.log('Jahr '.padEnd(6) + classes.map((c) => c.padEnd(64)).join(''));
  for (const y of list) {
    console.log(String(y).padEnd(6) + classes.map((c) => out.filter((o) => o.job.year === y && o.job.cls === c).sort((a, b) => a.job.tdw - b.job.tdw).map((o) => `${o.job.tdw >= 10000 ? `${Math.round(o.job.tdw / 1000)}k` : o.job.tdw}:${Math.round(o.roiUsed * 100)}|${Math.round(o.load * 100)}|${Math.round(o.sea * 100)}|${Math.round(o.port * 100)} x${o.need.toFixed(2)} ${Math.round(o.perDay)}~${Math.round(o.guess)}`).join(' ').padEnd(64)).join(''));
  }
  console.log('\nFaktor auf die Raten je Typ und Jahr, umgerechnet auf ein Jahr ohne Hoch und Tief');
  for (const y of list) console.log(String(y).padEnd(6) + classes.map((c) => {
    const o = out.filter((x) => x.job.year === y && x.job.cls === c);
    return (o.length ? `${o.sort((a, b) => a.job.tdw - b.job.tdw).map((x) => (x.sea + x.port < 0.55 ? `(${x.calm.toFixed(2)})` : x.calm.toFixed(2))).join(' / ')}` : '').padEnd(18);
  }).join(''));
}
