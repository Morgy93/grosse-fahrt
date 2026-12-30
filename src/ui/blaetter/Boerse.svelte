<script lang="ts">
  import { marketCap, netWorth, sharePrice, takeOver, tradeShares } from '../../sim/finance.ts';
  import { rivalPlan } from '../../sim/rivals.ts';
  import Balken from '../bits/Balken.svelte';
  import Flagge from '../bits/Flagge.svelte';
  import Frage from '../dialoge/Frage.svelte';
  import { geld, geldKurz, mehr, zahl } from '../format.ts';
  import { game } from '../spiel.svelte.ts';
  import { hafen } from '../worte.ts';

  let taking = $state(-1);
  const v = $derived.by(() => {
    const g = game.s;
    const me = g.companies[0];
    return {
      cash: me.cash, mine: netWorth(g, 0),
      list: g.companies.filter((c) => c.id > 0 && c.alive).map((c) => {
        const have = me.shares[c.id] ?? 0;
        const s = g.ships.filter((x) => x.owner === c.id);
        const ten = Math.min(10, 100 - have);
        return {
          id: c.id, name: c.name, livery: c.livery, plan: rivalPlan(c), home: hafen(g, c.home), ships: s.length, tdw: s.reduce((a, x) => a + x.spec.tdw, 0), worth: netWorth(g, c.id), have, ten,
          buy: ten > 0 ? sharePrice(g, c.id, ten) : 0, sell: have > 0 ? sharePrice(g, c.id, Math.min(10, have)) : 0, rest: (marketCap(g, c.id) * (100 - have) * 1.15) / 100,
        };
      }),
    };
  });
  const goal = $derived(v.list.find((x) => x.id === taking));
</script>

<div class="oben"><p>Anteile bringen vier Mal im Jahr eine Dividende, solange die Kasse der anderen voll ist. Ab der Mehrheit kannst du den ganzen Laden übernehmen, samt Schiffen, Kontoren und Schulden.</p></div>
<ul>
  {#each v.list as r (r.id)}
    <li>
      <Flagge livery={r.livery} width={88} title="Flagge von {r.name}" />
      <div>
        <h2>{r.name}</h2>
        <p class="klein leise">{r.plan?.boss}, {r.home}</p>
        <p>{r.plan?.text}</p>
        <p class="klein">{mehr(r.ships, 'Schiff', 'Schiffe')} mit zusammen {zahl(r.tdw)} t, Vermögen {geldKurz(r.worth)}{r.worth > v.mine ? '' : ', weniger als deines'}</p>
      </div>
      <div class="anteil">
        <div class="stand"><b>Dein Anteil {zahl(r.have)} %</b><Balken part={r.have / 100} tone="wahl" height={9} /></div>
        <div class="tun">
          <button class="knopf schmal" disabled={r.ten <= 0 || v.cash < r.buy} onclick={() => game.act(() => tradeShares(game.g, r.id, r.ten), 'kasse')}>{r.ten} % kaufen, {geldKurz(r.buy)}</button>
          {#if r.have > 0}<button class="knopf schmal" onclick={() => game.act(() => tradeShares(game.g, r.id, -10), 'kasse')}>{Math.min(10, r.have)} % verkaufen, {geldKurz(r.sell)}</button>{/if}
        </div>
        {#if r.have > 50}<button class="knopf haupt" disabled={v.cash < r.rest} onclick={() => (taking = r.id)}>Übernehmen für {geldKurz(r.rest)}</button>{/if}
      </div>
    </li>
  {:else}<li class="leer">Es ist niemand mehr da, an dem man sich beteiligen könnte.</li>{/each}
</ul>

{#if goal}
  <Frage title="{goal.name} übernehmen?" yes="Übernehmen" close={() => (taking = -1)} act={() => { const id = taking; taking = -1; game.act(() => takeOver(game.g, id)); }}>
    <p>Die übrigen Aktionäre bekommen {geld(goal.rest)}. Dafür fahren {mehr(goal.ships, 'Schiff', 'Schiffe')} ab sofort unter deiner Flagge, zunächst auf eigene Faust als Trampschiffe.</p>
  </Frage>
{/if}

<style>
  .oben {
    padding: 14px 24px;
    border-bottom: 1px solid var(--strich);
  }
  .oben p {
    max-width: 760px;
  }
  li {
    display: grid;
    grid-template-columns: auto 1fr minmax(260px, auto);
    align-items: center;
    gap: 22px;
    padding: 18px 24px;
    border-bottom: 1px solid var(--strich);
  }
  li p + p {
    margin-top: 5px;
  }
  .leer {
    display: block;
    color: var(--ink-2);
  }
  .anteil {
    display: grid;
    gap: 9px;
  }
  .stand {
    display: grid;
    gap: 5px;
  }
  .tun {
    display: flex;
    flex-wrap: wrap;
    gap: 7px;
  }
  @media (max-width: 860px) {
    li {
      grid-template-columns: auto 1fr;
      padding-inline: 14px;
    }
    .anteil {
      grid-column: 1 / -1;
    }
  }
</style>
