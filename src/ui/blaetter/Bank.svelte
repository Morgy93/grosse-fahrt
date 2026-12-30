<script lang="ts">
  import { borrow, cargoValue, creditLimit, creditText, fleetValue, interestRate, LEDGER_KEYS, LEDGER_NAME, netWorth, officeValue, operating, repay, shareValue } from '../../sim/finance.ts';
  import type { LedgerKey } from '../../sim/types.ts';
  import { clamp, nice } from '../../sim/util.ts';
  import Kopf from '../bits/Kopf.svelte';
  import { farbe, geld, geldKurz, komma, plusminus } from '../format.ts';
  import { game } from '../spiel.svelte.ts';

  /** Gewünschter Kreditstand, solange der Regler nicht losgelassen und bestätigt ist. */
  let goal = $state<number | null>(null);

  const v = $derived.by(() => {
    const g = game.s;
    const c = g.companies[0];
    const past = g.stats.slice(-12);
    const sum = (k: LedgerKey): number => past.reduce((a, m) => a + m.ledger[k], 0) + g.ledger[k];
    const last = g.stats[g.stats.length - 1]?.ledger;
    const rows = LEDGER_KEYS.map((k) => ({ k, name: LEDGER_NAME[k], now: g.ledger[k], last: last?.[k] ?? 0, year: sum(k) })).filter((r) => Math.abs(r.now) + Math.abs(r.last) + Math.abs(r.year) > 0.5);
    const total = (f: (r: (typeof rows)[number]) => number): number => rows.reduce((a, r) => a + f(r), 0);
    const parts = [
      { name: 'Schiffe', v: fleetValue(g, 0) },
      { name: 'Kontore und Lager', v: c.offices.reduce((a, o) => a + officeValue(g, o), 0) },
      { name: 'Eigene Ware an Bord', v: cargoValue(g, 0) },
      { name: 'Beteiligungen', v: shareValue(g, c) },
      { name: 'Kasse', v: c.cash },
      { name: 'Kredit', v: -c.loan },
    ].filter((p) => Math.abs(p.v) > 0.5);
    const limit = creditLimit(g, 0);
    return { cash: c.cash, loan: c.loan, limit, lo: Math.max(0, c.loan - Math.max(0, c.cash)), hi: Math.max(limit, c.loan), rate: interestRate(g, c), rep: c.rep, rows, sums: { now: total((r) => r.now), last: total((r) => r.last), year: total((r) => r.year) }, work: { now: operating(g.ledger), last: last ? operating(last) : 0, year: past.reduce((a, m) => a + operating(m.ledger), 0) + operating(g.ledger) }, parts, worth: netWorth(g, 0), red: c.red };
  });
  const want = $derived.by(() => {
    if (goal === null) return v.loan;
    // An den Enden zählt der genaue Betrag, dazwischen genügen runde Summen.
    const x = clamp(goal, v.lo, v.hi);
    return x <= v.lo + (v.hi - v.lo) * 0.006 ? v.lo : x >= v.hi - (v.hi - v.lo) * 0.006 ? v.hi : clamp(nice(x), v.lo, v.hi);
  });
  const diff = $derived(want - v.loan);
  function sign(): void {
    const d = diff;
    goal = null;
    game.act(() => (d > 0 ? borrow(game.g, d) : repay(game.g, -d)), 'kasse');
  }
</script>

<div class="bank">
  <section class="kredit">
    <div class="mann">
      <Kopf who="overbeck" size={72} />
      <div><h2>Kredit</h2><p>{creditText(v.rep)}</p><p class="klein leise">Dr. Overbeck, Bankhaus am Markt</p></div>
    </div>
    <dl class="felder">
      <div><dt>Kredit</dt><dd>{geld(v.loan)}</dd></div>
      <div><dt>Rahmen</dt><dd>{geld(v.limit)}</dd></div>
      <div><dt>Zinsen im Jahr</dt><dd>{komma(v.rate * 100)} %</dd></div>
    </dl>
    <label class="regler">
      <span><b>Kredit nachher</b><output>{geld(want)}</output></span>
      <input type="range" min={v.lo} max={v.hi} step="any" value={want} disabled={v.hi <= v.lo} oninput={(e) => (goal = Number(e.currentTarget.value))} />
    </label>
    <p class="leise klein">Kasse danach {geld(v.cash + diff)}, Zinsen im Monat {geld((want * v.rate) / 12)}</p>
    <div class="tun">
      <button class="knopf haupt" disabled={Math.abs(diff) < 1} onclick={sign}>{diff > 0.5 ? `${geld(diff)} aufnehmen` : diff < -0.5 ? `${geld(-diff)} tilgen` : 'Regler ziehen'}</button>
      {#if v.loan > 0 && v.cash >= v.loan && want > 0}<button class="knopf" onclick={() => (goal = 0)}>Alles tilgen</button>{/if}
    </div>
    {#if v.red}<p class="hinweis">Das Konto ist überzogen. Nach drei Monaten im Minus holt die Bank ein Schiff.</p>{/if}
  </section>

  <section>
    <h2>Vermögen</h2>
    <table class="werte">
      <tbody>
        {#each v.parts as p (p.name)}<tr><th>{p.name}</th><td class={{ minus: p.v < 0 }}>{geld(p.v)}</td></tr>{/each}
        <tr class="summe"><th>Zusammen</th><td>{geld(v.worth)}</td></tr>
      </tbody>
    </table>
  </section>

  <section class="breit">
    <h2>Einnahmen und Ausgaben</h2>
    <table class="tabelle">
      <thead><tr><th></th><th class="zahl">Dieser Monat</th><th class="zahl vor">Letzter Monat</th><th class="zahl">Zwölf Monate</th></tr></thead>
      <tbody>
        {#each v.rows as r (r.k)}
          <tr><td>{r.name}</td><td class="zahl">{plusminus(r.now, true)}</td><td class="zahl vor">{plusminus(r.last, true)}</td><td class="zahl">{plusminus(r.year, true)}</td></tr>
        {:else}<tr><td colspan="4" class="leise">Noch ist nichts gebucht.</td></tr>{/each}
      </tbody>
      {#if v.rows.length}
        <tfoot>
          <tr><td>Betriebsergebnis</td>{#each [v.work.now, v.work.last, v.work.year] as x, i (i)}<td class={['zahl', farbe(x), { vor: i === 1 }]}>{plusminus(x, true)}</td>{/each}</tr>
          <tr><td>Veränderung der Kasse</td>{#each [v.sums.now, v.sums.last, v.sums.year] as x, i (i)}<td class={['zahl', farbe(x), { vor: i === 1 }]}>{plusminus(x, true)}</td>{/each}</tr>
        </tfoot>
      {/if}
    </table>
    <p class="klein leise">Kredite zählen nicht als Einnahme. {v.loan > 0 ? `Im Rahmen sind noch ${geldKurz(Math.max(0, v.limit - v.loan))} frei.` : ''}</p>
  </section>
</div>

<style>
  .bank {
    display: grid;
    grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
  }
  section {
    min-width: 0;
    padding: 20px 24px 24px;
  }
  section + section {
    border-left: 1px solid var(--strich);
  }
  .breit {
    grid-column: 1 / -1;
    border-top: 1px solid var(--strich);
    border-left: 0 !important;
  }
  .mann {
    display: flex;
    align-items: center;
    gap: 16px;
  }
  .felder {
    margin: 16px 0 14px;
    border: 1px solid var(--strich);
  }
  .regler span {
    display: flex;
    justify-content: space-between;
    font-weight: 640;
  }
  .regler b {
    font-weight: 640;
  }
  .tun {
    display: flex;
    gap: 9px;
    margin-top: 13px;
  }
  .hinweis {
    margin-top: 14px;
    padding: 8px 12px;
    background: var(--rot-3);
    font-weight: 600;
  }
  .werte {
    width: 100%;
    margin-top: 10px;
    border-collapse: collapse;
  }
  .werte th {
    padding: 7px 0;
    border-bottom: 1px solid var(--strich);
    font-weight: 420;
    text-align: left;
  }
  .werte td {
    border-bottom: 1px solid var(--strich);
    font-weight: 600;
    text-align: right;
    white-space: nowrap;
  }
  .summe th,
  .summe td {
    border-top: 1px solid var(--rahmen);
    border-bottom: 0;
    font-size: 19px;
    font-weight: 700;
  }
  .tabelle {
    max-width: 780px;
    margin-block: 8px 10px;
  }
  .tabelle td {
    padding-block: 6px;
  }
  .tabelle td:first-child,
  .tabelle th:first-child {
    padding-left: 0;
  }
  tfoot td {
    font-weight: 660;
  }
  tfoot tr:first-child td {
    border-top: 1px solid var(--rahmen);
  }
  @media (max-width: 860px) {
    .bank {
      grid-template-columns: minmax(0, 1fr);
    }
    section {
      padding-inline: 14px;
    }
    section + section {
      border-top: 1px solid var(--strich);
      border-left: 0;
    }
    .tabelle th,
    .tabelle td {
      padding-inline: 5px;
    }
  }
  @media (max-width: 480px) {
    .vor {
      display: none;
    }
  }
</style>
