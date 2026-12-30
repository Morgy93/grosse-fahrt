import { describe, expect, it } from 'vitest';
import { STYLES } from '../tools/bot.ts';
import { netWorth } from '../src/sim/finance.ts';
import { step } from '../src/sim/game.ts';
import { today } from '../src/sim/market.ts';
import { NODES } from '../src/sim/routes.ts';
import { deserialize, headOf, serialize } from '../src/sim/save.ts';
import { answer, base, days, invariants, play, start } from './helpers.ts';

describe('Spielablauf', () => {
  it('verläuft bei gleichem Startwert gleich', () => {
    const a = play({ ...base, seed: 11 }, STYLES.geschickt, 1959);
    const b = play({ ...base, seed: 11 }, STYLES.geschickt, 1959);
    const c = play({ ...base, seed: 12 }, STYLES.geschickt, 1959);
    expect(serialize(a, true)).toBe(serialize(b, true));
    expect(serialize(a, true)).not.toBe(serialize(c, true));
  });

  it('läuft nach dem Laden genauso weiter wie ohne Unterbrechung', () => {
    const a = play({ ...base, seed: 3 }, STYLES.tramp, 1958);
    const b = deserialize(serialize(a, true));
    days(a, 200);
    days(b, 200);
    expect(serialize(b, true)).toBe(serialize(a, true));
  });

  it('verliert durch gekürzte Zahlen im Speicherstand nichts Spürbares', () => {
    const a = play({ ...base, seed: 5 }, STYLES.geschickt, 1960);
    const text = serialize(a);
    expect(text.length).toBeLessThan(serialize(a, true).length);
    const b = deserialize(text);
    expect(Math.abs(netWorth(b, 0) / netWorth(a, 0) - 1)).toBeLessThan(1e-4);
    expect({ ...headOf(b), worth: 0 }).toEqual({ ...headOf(a), worth: 0 });
    days(b, 60);
    invariants(b);
  });

  it('öffnet alte Spielstände auch dann, wenn sich Seewege geändert haben', () => {
    const a = play({ ...base, seed: 7 }, STYLES.tramp, 1957);
    const far = () => a.ships.find((s) => s.owner === 0 && s.state === 'sea' && s.nodes.length > 4 && s.done > 0);
    for (let i = 0; i < 300 && !far(); i++) days(a, 1);
    const s = far()!;
    const gone = NODES[s.nodes[2]].id;
    const b = deserialize(serialize(a).replaceAll(` ${gone} `, ' gibtsnicht '));
    const t = b.ships.find((x) => x.id === s.id)!;
    expect(t.nodes).toEqual(s.nodes.filter((_, i) => i !== 2));
    expect(t.done / t.total).toBeCloseTo(s.done / s.total, 4);
    days(b, 120);
    invariants(b);
  });

  it('lehnt fremde und beschädigte Dateien ab', () => {
    expect(() => deserialize('Moin')).toThrow(/kein Spielstand/);
    expect(() => deserialize('{"a":1}')).toThrow(/kein Spielstand/);
    expect(() => deserialize('{"v":1,"t":5}')).toThrow(/beschädigt/);
    expect(() => deserialize(serialize(start()).replace('"v":1', '"v":99'))).toThrow(/neueren/);
  });

  it('endet, wenn das Konto dauerhaft überzogen bleibt', () => {
    const g = start();
    g.companies[0].cash = -200_000;
    for (let i = 0; i < 8 * 400 && g.over === 0; i++) {
      step(g);
      answer(g);
    }
    expect(g.over).toBe(2);
    expect(g.overText).toContain('Bank');
  });

  it('versteigert lieber ein Schiff, als eine gesunde Reederei zu schließen', () => {
    const g = play({ ...base, seed: 8, mode: 'frei', startYear: 1965, capital: 2, home: 'hamburg' }, STYLES.tramp, 1967);
    const before = g.ships.filter((s) => s.owner === 0).length;
    g.companies[0].cash = -20_000;
    g.companies[0].loan = 0;
    const from = today(g);
    while (g.ships.filter((s) => s.owner === 0).length === before && today(g) < from + 400) {
      g.companies[0].cash = Math.min(g.companies[0].cash, -20_000);
      step(g);
      answer(g);
    }
    expect(g.over).toBe(0);
    expect(g.ships.filter((s) => s.owner === 0).length).toBeLessThan(before);
  });
});
