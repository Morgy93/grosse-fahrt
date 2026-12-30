<script lang="ts">
  import { YARDS } from '../../sim/data/ships.ts';
  import { today } from '../../sim/market.ts';
  import Balken from '../bits/Balken.svelte';
  import Schiffsbild from '../bits/Schiffsbild.svelte';
  import { datum, geld, knoten, zahl } from '../format.ts';
  import { game } from '../spiel.svelte.ts';
  import { aussehen, typ } from '../worte.ts';

  const list = $derived.by(() => {
    const g = game.s;
    return g.orders
      .filter((o) => o.owner === 0)
      .sort((a, b) => a.ready - b.ready)
      .map((o) => ({ id: o.id, name: o.name, typ: typ(o), spec: o.spec, yard: YARDS.find((y) => y.id === o.yard)!, ready: o.ready, part: (today(g) - o.started) / (o.ready - o.started), rest: o.price - o.paid, late: today(g) > o.ready, look: aussehen({ spec: o.spec, built: 1955, hull: '', id: o.id }, g.companies[0].livery, 0) }));
  });
</script>

<ul>
  {#each list as o (o.id)}
    <li>
      <Schiffsbild look={o.look} height={86} frame />
      <div>
        <h3>{o.name}</h3>
        <p class="klein leise">{o.typ}, {zahl(o.spec.tdw)} t, {knoten(o.spec.speed)}</p>
        <Balken part={o.part} tone="wahl" />
        <p class="klein">{o.late ? 'Fertig, wartet auf die Schlussrate' : `Übergabe am ${datum(o.ready)}`} bei {o.yard.name} {o.yard.place}</p>
      </div>
      <p class="rest"><span class="klein leise">Schlussrate</span><b>{geld(o.rest)}</b></p>
    </li>
  {/each}
</ul>
<p class="leise hinweis">Bei der Übergabe werden die restlichen 70 Prozent fällig. Reicht die Kasse nicht, legt die Bank dazu, soweit der Kreditrahmen das hergibt.</p>

<style>
  li {
    display: grid;
    grid-template-columns: 230px 1fr auto;
    align-items: center;
    gap: 20px;
    padding: 14px 24px;
    border-bottom: 1px solid var(--strich);
  }
  li p {
    margin: 2px 0 6px;
  }
  .rest {
    text-align: right;
  }
  .rest b {
    display: block;
    font-size: 18px;
    font-weight: 680;
  }
  .hinweis {
    max-width: 640px;
    padding: 14px 24px 22px;
  }
  @media (max-width: 760px) {
    li {
      grid-template-columns: 1fr auto;
      padding-inline: 12px;
    }
    li > :global(.bild) {
      display: none;
    }
  }
</style>
