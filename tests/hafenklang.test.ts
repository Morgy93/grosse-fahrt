import { describe, expect, it } from 'vitest';
import { klangbild, type Klangbild } from '../src/audio/klangbild.ts';
import { PORTS } from '../src/sim/data/ports.ts';

const at = (id: string, year: number, frost = false): Klangbild => klangbild(PORTS.findIndex((p) => p.id === id), year, frost);
const JAHRE = [1955, 1968, 1980, 1995, 2010, 2030, 2060];

describe('Hafenklang', () => {
  it('bleibt in jedem Hafen und jedem Jahr im Rahmen', () => {
    for (const year of JAHRE) for (let p = 0; p < PORTS.length; p++) for (const frost of [false, true])
      for (const [name, v] of Object.entries(klangbild(p, year, frost))) {
        expect(v, `${PORTS[p].id} ${year} ${name}`).toBeGreaterThanOrEqual(0);
        expect(v, `${PORTS[p].id} ${year} ${name}`).toBeLessThanOrEqual(1);
      }
  });

  it('geht mit der Zeit', () => {
    PORTS.forEach((p, i) => {
      for (const year of JAHRE) {
        const b = klangbild(i, year);
        expect(b.kisten > 0, `${p.id} ${year} Container`).toBe(p.box > 0 && year >= p.box);
        expect(b.dampf > 0, `${p.id} ${year} Dampf`).toBe(year < 1972);
        expect(b.piepen > 0, `${p.id} ${year} Stapler`).toBe(year > 1978);
      }
    });
    expect(at('hamburg', 1995).kran).toBeLessThan(at('hamburg', 1955).kran / 2);
  });

  it('richtet sich nach Ort und Ware', () => {
    expect(at('singapur', 1995).grillen).toBeGreaterThan(0.9);
    expect(at('hamburg', 1995).grillen + at('kuwait', 1995).grillen).toBe(0);
    expect(at('bergen', 1955).moewen).toBeGreaterThan(at('singapur', 1955).moewen * 3);
    expect(at('kuwait', 1995).pumpen).toBeGreaterThan(at('luebeck', 1995).pumpen * 3);
    expect(at('leningrad', 1975, true).eis).toBe(1);
    expect(at('leningrad', 1975, true).moewen).toBeLessThan(at('leningrad', 1975).moewen / 2);
  });

  it('gibt keinen zwei Häfen denselben Klang', () => {
    for (const year of [1955, 1995]) {
      const all = PORTS.map((_, i) => Object.values(klangbild(i, year)));
      all.forEach((a, i) => all.slice(i + 1).forEach((b, k) => {
        const apart = a.reduce((sum, x, n) => sum + Math.abs(x - b[n]), 0);
        expect(apart, `${PORTS[i].id} und ${PORTS[i + 1 + k].id} ${year}`).toBeGreaterThan(0.1);
      }));
    }
  });
});
