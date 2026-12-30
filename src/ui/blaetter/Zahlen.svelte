<script lang="ts">
  import { LEDGER_KEYS, LEDGER_NAME, netWorth, operating } from '../../sim/finance.ts';
  import { EPOCH_YEAR } from '../../sim/util.ts';
  import Reihen from '../bits/Reihen.svelte';
  import Saeulen from '../bits/Saeulen.svelte';
  import { jahre } from '../bits/skala.ts';
  import Verlauf, { type Kurve } from '../bits/Verlauf.svelte';
  import Wahl from '../bits/Wahl.svelte';
  import { farbe, geldKurz, MONATE, plusminus, prozent, zahl } from '../format.ts';
  import { game } from '../spiel.svelte.ts';

  let span = $state<24 | 120 | 9999>(24);
  let table = $state(false);

  const v = $derived.by(() => {
    const g = game.s;
    const all = g.stats;
    const list = all.slice(-span);
    const year = (m: number): number => EPOCH_YEAR + Math.floor(m / 12);
    const title = (m: number): string => `${MONATE[m % 12]} ${year(m)}`;
    const lines: Kurve[] = g.companies.map((c) => ({ name: c.name, own: c.id === 0, values: list.map((s) => (s.worth[c.id] ? s.worth[c.id] : c.id === 0 ? s.worth[0] : null)) })).filter((l) => l.values.some((x) => x !== null));
    const marks = list.length < 2 ? [] : span === 24
      ? list.map((s, i) => ({ i, m: s.m })).filter((x) => x.m % 6 === 0).map((x) => ({ i: x.i, text: x.m % 12 ? `Juli ${year(x.m)}` : `${year(x.m)}` }))
      : jahre(year(list[0].m) + (list[0].m % 12 ? 1 : 0), year(list[list.length - 1].m), 9).map((y) => ({ i: list.findIndex((s) => s.m === (y - EPOCH_YEAR) * 12), text: `${y}` })).filter((x) => x.i >= 0);
    // Zwei Jahre monatsweise, alles Längere in Jahren.
    const years = new Map<number, { year: number; work: number; fracht: number; fuel: number; run: number; worth: number; n: number }>();
    for (const s of all) {
      const y = year(s.m);
      const e = years.get(y) ?? { year: y, work: 0, fracht: 0, fuel: 0, run: 0, worth: 0, n: 0 };
      e.work += operating(s.ledger);
      e.fracht += s.ledger.fracht + s.ledger.charter + s.ledger.handel;
      e.fuel += s.ledger.treibstoff;
      e.run += s.ledger.betrieb + s.ledger.hafen + s.ledger.werft + s.ledger.kontor + s.ledger.zinsen;
      e.worth = s.worth[0];
      e.n++;
      years.set(y, e);
    }
    const byYear = [...years.values()];
    const shown = byYear.slice(span === 120 ? -10 : 0);
    const work = span === 24
      ? { values: list.map((s) => operating(s.ledger)), titles: list.map((s) => title(s.m)), marks }
      : { values: shown.map((e) => e.work), titles: shown.map((e) => `${e.year}${e.n < 12 ? ', angefangen' : ''}`), marks: jahre(shown[0]?.year ?? 0, shown[shown.length - 1]?.year ?? 0, 9).map((y) => ({ i: shown.findIndex((e) => e.year === y), text: `${y}` })).filter((x) => x.i >= 0) };
    const past = all.slice(-12);
    const flows = LEDGER_KEYS.filter((k) => k !== 'schiffe' && k !== 'sonstiges').map((k) => ({ name: LEDGER_NAME[k], value: past.reduce((a, m) => a + m.ledger[k], 0) }));
    const c = g.companies[0];
    const t = g.totals;
    return {
      n: list.length, lines, titles: list.map((s) => title(s.m)), marks, work, byYear: byYear.reverse(),
      income: flows.filter((f) => f.value > 0.5).sort((a, b) => b.value - a.value), costs: flows.filter((f) => f.value < -0.5).sort((a, b) => a.value - b.value).map((f) => ({ ...f, bad: true })),
      tiles: [
        { name: 'Vermögen', v: geldKurz(netWorth(g, 0)) },
        { name: 'Ansehen', v: `${zahl(c.rep)} von 100` },
        { name: 'Umweltbilanz', v: `${zahl(c.eco)} von 100` },
        { name: 'Abgelieferte Ladungen', v: zahl(t.deliveries) },
        { name: 'Davon pünktlich', v: t.deliveries ? prozent((1 - t.late / t.deliveries) * 100) : 'noch keine' },
        { name: 'Beförderte Tonnen', v: zahl(t.tons) },
        { name: 'Zurückgelegte Seemeilen', v: zahl(t.nm) },
        { name: 'Angelaufene Häfen', v: `${g.ports.filter((p) => p.visits > 0).length} von ${g.ports.length}` },
      ],
    };
  });
</script>

<dl class="felder">
  {#each v.tiles as t (t.name)}<div><dt>{t.name}</dt><dd>{t.v}</dd></div>{/each}
</dl>
{#if v.n > 1}
  <div class="filter">
    <div class="wahl"><Wahl label="Zeitraum" value={span} options={[{ id: 24, name: 'Zwei Jahre' }, { id: 120, name: 'Zehn Jahre' }, { id: 9999, name: 'Alles' }]} pick={(x) => (span = x as typeof span)} /></div>
    <button class="verweis" aria-pressed={table} onclick={() => (table = !table)}>{table ? 'Als Diagramm' : 'Als Tabelle'}</button>
  </div>
  {#if table}
    <table class="tabelle">
      <thead><tr><th>Jahr</th><th class="zahl">Einnahmen</th><th class="zahl breit">Treibstoff</th><th class="zahl breit">Übrige Kosten</th><th class="zahl">Betriebsergebnis</th><th class="zahl">Vermögen</th></tr></thead>
      <tbody>
        {#each v.byYear as e (e.year)}<tr><td>{e.year}</td><td class="zahl">{geldKurz(e.fracht)}</td><td class="zahl breit">{geldKurz(e.fuel)}</td><td class="zahl breit">{geldKurz(e.run)}</td><td class="zahl {farbe(e.work)}">{plusminus(e.work, true)}</td><td class="zahl">{geldKurz(e.worth)}</td></tr>{/each}
      </tbody>
    </table>
  {:else}
    <section><h2>Vermögen</h2><Verlauf lines={v.lines} titles={v.titles} marks={v.marks} format={geldKurz} height={250} label="Vermögen deiner Reederei und der Mitbewerber über der Zeit" /></section>
    <section><h2>Betriebsergebnis {span === 24 ? 'je Monat' : 'je Jahr'}</h2><Saeulen values={v.work.values} titles={v.work.titles} marks={v.work.marks} format={geldKurz} label="Betriebsergebnis über der Zeit" /></section>
    <div class="zwei">
      <section><h2>Einnahmen in zwölf Monaten</h2>{#if v.income.length}<Reihen rows={v.income} format={geldKurz} />{:else}<p class="leise">Noch keine.</p>{/if}</section>
      <section><h2>Ausgaben in zwölf Monaten</h2><Reihen rows={v.costs} format={geldKurz} /></section>
    </div>
  {/if}
{:else}
  <p class="leer leise">Nach dem zweiten Monatsabschluss zeichnet Alma hier Kurven.</p>
{/if}

<style>
  .felder {
    grid-template-columns: repeat(4, 1fr);
    border-top: 0;
  }
  .felder > div {
    padding: 8px 24px 10px;
  }
  .filter {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 14px 24px;
    border-bottom: 1px solid var(--strich);
  }
  .wahl {
    width: min(360px, 100%);
  }
  section {
    padding: 18px 24px 22px;
    border-bottom: 1px solid var(--strich);
  }
  section h2 {
    margin-bottom: 14px;
  }
  .zwei {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }
  .zwei section + section {
    border-left: 1px solid var(--strich);
  }
  .tabelle th:first-child,
  .tabelle td:first-child {
    padding-left: 24px;
  }
  .tabelle th:last-child,
  .tabelle td:last-child {
    padding-right: 24px;
  }
  .leer {
    padding: 24px;
  }
  @media (max-width: 760px) {
    .felder {
      grid-template-columns: 1fr 1fr;
    }
    .felder > div,
    .filter,
    section {
      padding-inline: 14px;
    }
    .zwei {
      grid-template-columns: 1fr;
    }
    .zwei section + section {
      border-left: 0;
    }
    .breit {
      display: none;
    }
  }
</style>
