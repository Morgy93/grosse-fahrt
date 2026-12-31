import { describe, expect, it } from 'vitest';
import { bestPlan } from '../src/sim/ai.ts';
import { acceptContract, creditContract, draftContract } from '../src/sim/contracts.ts';
import { GOODS } from '../src/sim/data/goods.ts';
import { PORT_INDEX } from '../src/sim/data/ports.ts';
import { EVENTS, resolveEvent, viewEvent } from '../src/sim/events.ts';
import { borrow, creditLimit, netWorth, reflag, repay, setOffice, takeOver, tradeShares } from '../src/sim/finance.ts';
import { assignCaptain, buyUsed, dismiss, makeCaptain, makeShip, orderShip, repair, sellShip, yardMax, yardsNow } from '../src/sim/fleet.ts';
import { closeLine, forecast } from '../src/sim/lines.ts';
import { portPrice, today, TRADES, usedSpace } from '../src/sim/market.ts';
import { layUp, runLine, setMode, startCharter, wakeUp } from '../src/sim/modes.ts';
import { buyGoods, buyMax, sellGoods, storeGoods, unstoreGoods } from '../src/sim/trade.ts';
import type { GameState, Ship } from '../src/sim/types.ts';
import { dailyCost, estimate, loadOffer, sail, whyNot } from '../src/sim/voyage.ts';
import { play, STYLES } from '../tools/bot.ts';
import { DEFAULT_LIVERY } from '../src/sim/game.ts';
import { answer, days, findBad, invariants, start } from './helpers.ts';

const rich = (year = 1965, seed = 7): GameState => {
  const g = start({ seed, mode: 'frei', startYear: year, capital: 2, home: 'hamburg' });
  g.companies[0].cash = 1e9;
  return g;
};
function give(g: GameState, over: Partial<Ship['spec']> = {}, port = 'hamburg', built = 1960): Ship {
  const s = makeShip(g, 0, 'Probe', { cls: 'stueckgut', tdw: 8000, speed: 15, engine: 'diesel', extras: [], quality: 1, ...over }, built, 95, PORT_INDEX[port as keyof typeof PORT_INDEX], 1e6);
  const c = makeCaptain(g, 3);
  c.owner = 0;
  g.captains.push(c);
  assignCaptain(g, c, s);
  return s;
}

describe('Fracht', () => {
  it('bietet zum Auftakt eine Ladung, die sich lohnt', () => {
    for (const home of ['emden', 'luebeck', 'bremerhaven']) {
      const g = start({ home });
      const s = g.ships[0];
      const o = g.ports[s.port].offers[0];
      const e = estimate(g, s, [o], [o.to]);
      expect(whyNot(g, s, o.to), home).toBe('');
      expect(e.profit, home).toBeGreaterThan(500);
      expect(e.late, home).toBe(0);
    }
  });

  it('bringt eine Ladung ans Ziel und schreibt die Fracht gut', () => {
    const g = start();
    const s = g.ships[0];
    const o = g.ports[s.port].offers[0];
    const cash = g.companies[0].cash;
    const e = estimate(g, s, [o], [o.to]);
    expect(loadOffer(g, s, o)).toBeCloseTo(o.tons, 5);
    expect(sail(g, s, o.to)).toBe('');
    const day = today(g);
    while (g.totals.deliveries < 1 && today(g) < day + 60) days(g, 1);
    expect(s.port).toBe(o.to);
    expect(g.companies[0].cash).toBeGreaterThan(cash);
    expect(Math.abs(today(g) - day - e.days)).toBeLessThan(Math.max(2.5, e.days * 0.35));
  });

  it('lädt nie mehr, als hineinpasst', () => {
    const g = rich();
    const s = give(g);
    for (const o of [...g.ports[s.port].offers]) loadOffer(g, s, o);
    expect(usedSpace(s)).toBeLessThanOrEqual(s.spec.tdw + 1);
  });

  it('findet für ein leeres Schiff einen Plan', () => {
    const plans = Array.from({ length: 24 }, (_, seed) => {
      const g = rich(1965, seed);
      return bestPlan(g, give(g), 1)?.perDay ?? -1e9;
    });
    expect(plans.reduce((a, x) => a + x, 0) / plans.length).toBeGreaterThan(0);
  });
});

describe('Eigenhandel', () => {
  it('macht aus sofortigem Rückverkauf keinen Gewinn', () => {
    const g = rich();
    const s = give(g);
    for (const t of TRADES[s.port].filter((x) => x.dir > 0)) {
      const n = buyMax(g, s, t.good);
      if (n < 1) continue;
      const cash = g.companies[0].cash;
      expect(buyGoods(g, s, t.good, n)).toBe('');
      expect(sellGoods(g, s, t.good, n).error, GOODS[t.good].id).toBe('');
      expect(g.companies[0].cash, GOODS[t.good].id).toBeLessThan(cash);
    }
  });

  it('drückt mit großen Mengen den Preis', () => {
    const g = rich();
    const s = give(g);
    const t = TRADES[s.port].find((x) => x.dir > 0 && buyMax(g, s, x.good) > 200)!;
    const before = portPrice(g, s.port, t.good);
    buyGoods(g, s, t.good, buyMax(g, s, t.good));
    expect(portPrice(g, s.port, t.good)).toBeGreaterThan(before);
  });

  it('lagert Ware im Kontor ein und wieder aus', () => {
    const g = rich();
    const s = give(g);
    expect(setOffice(g, 0, s.port)).toBe('');
    const t = TRADES[s.port].find((x) => x.dir > 0 && buyMax(g, s, x.good) > 60)!;
    buyGoods(g, s, t.good, 50);
    expect(storeGoods(g, s, t.good, 50)).toBe('');
    expect(s.lots.length).toBe(0);
    expect(unstoreGoods(g, s, t.good, 50)).toBe('');
    expect(s.lots[0].tons).toBeCloseTo(50, 5);
  });
});

describe('Verträge', () => {
  it('rechnet einen erfüllten Vertrag mit Bonus ab', () => {
    const g = rich();
    give(g);
    let c = null;
    for (let i = 0; i < 40 && !(c && !c.supply); i++) c = draftContract(g);
    expect(c).not.toBeNull();
    g.contracts.push(c!);
    expect(acceptContract(g, c!.id)).toBe('');
    expect(g.ports[c!.from].offers.some((o) => o.ref === c!.id)).toBe(true);
    const cash = g.companies[0].cash;
    creditContract(g, c!.id, c!.tons);
    expect(g.contracts.includes(c!)).toBe(false);
    expect(g.companies[0].cash - cash).toBeCloseTo(c!.bonus, 2);
    expect(g.ports[c!.from].offers.some((o) => o.ref === c!.id)).toBe(false);
  });
});

describe('Ereignisse', () => {
  it('lassen sich alle anzeigen und mit jeder Antwort auflösen', () => {
    const probe = play({ seed: 2, mode: 'kampagne', level: 'normal', name: 'P', livery: DEFAULT_LIVERY, home: 'emden' }, STYLES.geschickt, 1966, () => {});
    const text = JSON.stringify(probe);
    let seen = 0;
    for (const def of EVENTS) {
      for (let option = 0; option < def.options.length; option++) {
        const g = JSON.parse(text) as GameState;
        const want = def.scope === 'see' ? 'sea' : 'idle';
        const ship = g.ships.find((s) => s.owner === 0 && s.state === want && s.captain >= 0) ?? g.ships.find((s) => s.owner === 0 && s.captain >= 0)!;
        for (const cls of ['S', 'K']) ship.lots.push({ good: GOODS.findIndex((x) => x.cls === cls), tons: 5, from: ship.port, to: 3, pay: 900, due: today(g) + 9, cost: 0, tag: '', ref: 0, day: today(g) });
        g.pending = [{ id: g.nextId++, def: def.id, day: today(g), ship: def.scope === 'firma' ? -1 : ship.id, port: def.scope === 'hafen' ? ship.port : -1, value: def.id === 'umtaufen' ? ship.id : 3 }];
        const v = viewEvent(g, g.pending[0]);
        expect(v, def.id).not.toBeNull();
        for (const s of [v!.title, v!.text, ...v!.options.flatMap((o) => [o.label, o.hint])]) expect(s, `${def.id}: ${s}`).not.toMatch(/undefined|NaN|\[object/);
        expect(v!.title.length * v!.text.length, def.id).toBeGreaterThan(0);
        if (!v!.options[option].can) continue;
        const out = resolveEvent(g, g.pending[0].id, option);
        expect(out, `${def.id} ${option}`).not.toMatch(/undefined|NaN|\[object/);
        expect(out.length, `${def.id} ${option}`).toBeGreaterThan(0);
        expect(findBad(g), `${def.id} ${option}`).toBe('');
        days(g, 3);
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(80);
  });
});

describe('Flotte und Geld', () => {
  it('hält den Kreditrahmen ein', () => {
    const g = start();
    const me = g.companies[0];
    expect(borrow(g, 1e9)).not.toBe('');
    const room = creditLimit(g, 0) - me.loan;
    if (room > 100) expect(borrow(g, room * 0.5)).toBe('');
    const worth = netWorth(g, 0);
    repay(g, me.cash);
    expect(netWorth(g, 0)).toBeCloseTo(worth, 0);
  });

  it('kauft gebraucht, tauft um und verkauft mit Verlust', () => {
    const g = rich();
    const offer = g.used[0];
    const s = buyUsed(g, 0, offer, 'Neue Zeit');
    expect(typeof s).toBe('object');
    expect((s as Ship).name).toBe('Neue Zeit');
    const cash = g.companies[0].cash;
    expect(sellShip(g, s as Ship, false)).toBe('');
    expect(g.companies[0].cash - cash).toBeLessThan(offer.price);
  });

  it('liefert einen bestellten Neubau aus', () => {
    const g = rich(1970);
    const yard = yardsNow(1970).find((y) => yardMax(y, 'stueckgut', 1970) >= 6000)!;
    const o = orderShip(g, 0, 'Erstling', { cls: 'stueckgut', tdw: 6000, speed: 15, engine: 'diesel', extras: [], quality: 1 }, yard);
    expect(typeof o).toBe('object');
    for (let i = 0; i < 60 && !g.ships.some((s) => s.name === 'Erstling'); i++) days(g, 20);
    expect(g.ships.some((s) => s.name === 'Erstling' && s.owner === 0)).toBe(true);
    expect(g.milestones.neubau).toBeDefined();
  });

  it('repariert, legt auf, reaktiviert und verchartert', () => {
    const g = rich();
    const s = give(g);
    s.cond = 60;
    expect(repair(g, s)).toBe('');
    days(g, 40);
    expect(s.cond).toBeGreaterThan(88);
    expect(layUp(g, s)).toBe('');
    expect(s.state).toBe('laid');
    expect(wakeUp(g, s)).toBe('');
    days(g, 7);
    expect(s.state).toBe('idle');
    expect(startCharter(g, s, 180)).toBe('');
    const earned = s.earned;
    days(g, 60);
    expect(s.earned).toBeGreaterThan(earned);
  });
});

describe('Reederei', () => {
  it('mustert Kapitäne ab, aber nicht auf See', () => {
    const g = rich();
    const s = give(g);
    const c = g.captains.find((x) => x.id === s.captain)!;
    s.state = 'sea';
    expect(dismiss(g, c)).not.toBe('');
    s.state = 'idle';
    const cash = g.companies[0].cash;
    expect(dismiss(g, c)).toBe('');
    expect(s.captain).toBe(-1);
    expect(c.owner).toBe(-1);
    expect(g.companies[0].cash).toBeLessThan(cash);
  });

  it('wechselt die Flagge nur, wenn es sie gibt, und höchstens einmal im Jahr', () => {
    const g = rich(1972);
    const s = give(g);
    const before = dailyCost(g, s);
    const rep = g.companies[0].rep;
    expect(reflag(g, 1)).toContain('1989');
    expect(reflag(g, 2)).toBe('');
    expect(dailyCost(g, s)).toBeLessThan(before);
    expect(g.companies[0].rep).toBeLessThan(rep);
    expect(reflag(g, 0)).not.toBe('');
    days(g, 370);
    expect(reflag(g, 0)).toBe('');
  });
});

describe('Übernahme', () => {
  it('holt Schiffe, Leute und Kontore einer Konkurrentin ins Haus', () => {
    const g = rich(1966);
    days(g, 400);
    g.companies[0].cash = 1e9;
    const rival = g.companies.findIndex((c, i) => i > 0 && c.alive && g.ships.some((s) => s.owner === i) && c.offices.length > 0);
    expect(rival).toBeGreaterThan(0);
    const ships = g.ships.filter((s) => s.owner === rival).length;
    const mine = g.ships.filter((s) => s.owner === 0).length;
    expect(takeOver(g, rival)).not.toBe('');
    expect(tradeShares(g, rival, 51)).toBe('');
    expect(takeOver(g, rival)).toBe('');
    expect(g.companies[rival].alive).toBe(false);
    expect(g.ships.filter((s) => s.owner === rival)).toHaveLength(0);
    expect(g.ships.filter((s) => s.owner === 0)).toHaveLength(mine + ships);
    expect(g.captains.some((c) => c.owner === rival)).toBe(false);
    expect(g.lines.some((l) => l.owner === rival)).toBe(false);
    expect(new Set(g.companies[0].offices.map((o) => o.port)).size).toBe(g.companies[0].offices.length);
    invariants(g);
    days(g, 700);
    invariants(g);
    expect(g.ships.some((s) => s.owner === rival)).toBe(false);
  });
});

describe('Linien', () => {
  it('geben ihre Schiffe beim Einstellen wieder frei', () => {
    const g = rich(1972);
    const s = give(g, { tdw: 11000, speed: 17 }, 'bremerhaven', 1966);
    const line = { id: g.nextId++, owner: 0, name: 'Probe', stops: [PORT_INDEX.bremerhaven, PORT_INDEX.rotterdam, PORT_INDEX.newyork], speed: 1 as const, pool: {}, since: today(g), earned: 0, months: [] };
    g.lines.push(line);
    expect(setMode(g, s, 'linie', line.id)).toBe('');
    days(g, 20);
    closeLine(g, line.id);
    expect(g.lines).toHaveLength(0);
    days(g, 60);
    expect(s.mode).toBe('hand');
    expect(s.state).toBe('idle');
    for (let n = 0; s.lots.length && n < 5; n++) {
      expect(sail(g, s, s.lots[0].to)).toBe('');
      days(g, 40);
    }
    expect(s.lots).toHaveLength(0);
  });

  it('lassen sich anlegen, umbauen und neu besetzen', () => {
    const g = rich(1972);
    const [a, b, c] = [give(g, {}, 'bremerhaven'), give(g, {}, 'rotterdam'), give(g, {}, 'hamburg')];
    const at = (...p: string[]): number[] => p.map((x) => PORT_INDEX[x as keyof typeof PORT_INDEX]);
    const plan = { id: -1, name: '', stops: at('bremerhaven', 'rotterdam', 'rotterdam', 'lissabon', 'bremerhaven'), speed: 1 as const, ships: [a.id, b.id] };
    expect(runLine(g, { ...plan, stops: at('hamburg', 'hamburg') })).toContain('zwei Häfen');
    expect(runLine(g, { ...plan, ships: [] })).toContain('Schiff');
    // Ein Schiff mit eigener Ware verhindert die ganze Linie, ohne die übrigen umzustellen.
    b.lots.push({ good: 0, tons: 10, from: b.port, to: -1, pay: 0, due: 0, cost: 100, tag: '', ref: -1, day: today(g) });
    expect(runLine(g, plan)).toContain('eigene Ware');
    expect(g.lines.filter((l) => l.owner === 0)).toHaveLength(0);
    expect(a.mode).toBe('hand');
    b.lots = [];
    expect(runLine(g, plan)).toBe('');
    const line = g.lines.find((l) => l.owner === 0)!;
    expect(line.stops).toEqual(at('bremerhaven', 'rotterdam', 'lissabon'));
    expect(line.name).toBe('Bremerhaven–Lissabon');
    expect([a.line, b.line, c.line]).toEqual([line.id, line.id, -1]);
    days(g, 40);
    expect(runLine(g, { id: line.id, name: 'Nordsee', stops: at('bremerhaven', 'rotterdam'), speed: 0, ships: [a.id, c.id] })).toBe('');
    expect(g.lines.filter((l) => l.owner === 0)).toHaveLength(1);
    expect(line).toMatchObject({ name: 'Nordsee', speed: 0 });
    expect(Object.keys(line.pool).every((k) => k.split('-').slice(0, 2).every((p) => line.stops.includes(Number(p))))).toBe(true);
    expect([a.mode, b.mode, c.mode]).toEqual(['linie', 'hand', 'linie']);
  });

  it('halten ungefähr, was die Vorschau verspricht', () => {
    const g = rich(1972);
    g.companies[0].rep = 70;
    const stops = ['bremerhaven', 'rotterdam', 'newyork', 'norfolk'].map((p) => PORT_INDEX[p as keyof typeof PORT_INDEX]);
    const ships = [0, 1, 2].map((i) => give(g, { tdw: 11000, speed: 17 }, ['bremerhaven', 'rotterdam', 'newyork'][i], 1966));
    const f = forecast(g, 0, stops, ships, 1);
    expect(f.problems).toEqual([]);
    const line = { id: g.nextId++, owner: 0, name: 'Probe', stops, speed: 1 as const, pool: {}, since: today(g), earned: 0, months: [] };
    g.lines.push(line);
    for (const s of ships) expect(setMode(g, s, 'linie', line.id)).toBe('');
    days(g, 240);
    const before = ships.reduce((a, s) => a + s.earned - s.spent, 0);
    days(g, 730);
    answer(g);
    const real = ((ships.reduce((a, s) => a + s.earned - s.spent, 0) - before) / 730) * 30;
    expect(real / f.profit).toBeGreaterThan(0.55);
    expect(real / f.profit).toBeLessThan(1.5);
  });

  it('warnt vor Häfen, die ein Schiff nicht anlaufen kann', () => {
    const g = rich(1972);
    const s = give(g, { cls: 'container', tdw: 10900, speed: 20 }, 'hamburg', 1970);
    const f = forecast(g, 0, [PORT_INDEX.hamburg, PORT_INDEX.santos], [s], 1);
    expect(f.problems.join()).toContain('Containerterminal');
  });
});
