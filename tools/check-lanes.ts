/**
 * Prüft das Netz der Seewege: Führt eine Strecke über Land, fehlt irgendwo der Anschluss?
 * Aufruf: node tools/check-lanes.ts [ab wie vielen Seemeilen]
 */
import { readFileSync } from 'node:fs';
import { CHAINS, PASSAGES, WAYPOINTS } from '../src/sim/data/lanes.ts';
import { PORTS } from '../src/sim/data/ports.ts';
import { dryParts, landTest } from './land.ts';

const least = Number(process.argv[2] ?? 1.5);
const onLand = landTest(readFileSync(new URL('../src/map/land.bin', import.meta.url)));
const ports = new Set<string>(PORTS.map((p) => p.id));
const canals = new Set(PASSAGES.map((p) => p.chain));
const used = new Set<string>();
const edges = new Map<string, readonly [string, string]>();
for (const chain of CHAINS) {
  const ids = chain.split(' ');
  for (const id of ids) used.add(id);
  for (let i = 1; i < ids.length; i++) edges.set([ids[i - 1], ids[i]].sort().join(' '), [ids[i - 1], ids[i]]);
}
for (const c of canals) for (const id of c.split(' ')) used.add(id);

let bad = 0;
let rivers = 0;
for (const [a, b] of edges.values()) {
  const nm = dryParts(onLand, a, b).reduce((sum, d) => sum + d.nm, 0);
  if (nm < least) continue;
  // Viele Häfen liegen an Flüssen, die für die Karte zu schmal sind.
  if (ports.has(a) || ports.has(b)) {
    rivers++;
    continue;
  }
  bad++;
  console.log(`${a} – ${b}: ${nm.toFixed(1)} Seemeilen über Land`);
}
for (const id of Object.keys(WAYPOINTS)) if (!used.has(id)) console.log(`Unbenutzt: ${id}`);
for (const id of ports) if (!used.has(id)) console.log(`Hafen ohne Anschluss: ${id}`);
console.log(`${edges.size} Strecken, ${Object.keys(WAYPOINTS).length} Wegpunkte, ${rivers} Flussmündungen, ${bad} auffällig`);
process.exit(bad ? 1 : 0);
