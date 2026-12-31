<script lang="ts">
  import { ZONE_NAME } from '../../sim/data/ports.ts';
  import { TRAITS } from '../../sim/data/traits.ts';
  import { assignCaptain, hire, hireCost } from '../../sim/fleet.ts';
  import { yearNow } from '../../sim/market.ts';
  import { captainWage, shipById } from '../../sim/voyage.ts';
  import Fenster from '../bits/Fenster.svelte';
  import Kopf from '../bits/Kopf.svelte';
  import { geldKurz, zahl } from '../format.ts';
  import { game } from '../spiel.svelte.ts';

  let { ship, close }: { ship: number; close: () => void } = $props();
  const v = $derived.by(() => {
    const g = game.s;
    const year = yearNow(g);
    const s = shipById(g, ship)!;
    return {
      year, s,
      list: g.captains
        .filter((c) => (c.owner === 0 ? c.ship !== ship && !c.exam : c.owner < 0))
        .map((c) => ({ c, own: c.owner === 0, at: g.ships.find((x) => x.id === c.ship), cost: c.owner === 0 ? 0 : hireCost(c, year), wage: captainWage(c, year) }))
        .sort((a, b) => Number(b.own) - Number(a.own) || Number(!!a.at) - Number(!!b.at) || b.c.zone - a.c.zone || a.cost - b.cost),
    };
  });
  function take(i: number): void {
    const x = v.list[i];
    const ok = game.act(() => (x.own ? assignCaptain(game.g, x.c, v.s) : hire(game.g, 0, x.c, v.s)));
    if (ok) {
      close();
      game.draft = null;
      game.tab = game.lead;
    }
  }
</script>

<Fenster title="Wer fährt die {v.s.name}?" {close} width={620}>
  <ul>
    {#each v.list as x, i (x.c.id)}
      <li>
        <Kopf captain={x.c} year={v.year} size={62} />
        <div>
          <h3>{x.c.name}</h3>
          <p class="klein">{ZONE_NAME[x.c.zone]}, {zahl(v.year - x.c.born)} Jahre, Heuer {geldKurz(x.wage)} am Tag</p>
          <p class="klein leise">{TRAITS[x.c.trait].name}: {TRAITS[x.c.trait].text}</p>
          <p class="klein leise">Seemannschaft {zahl(x.c.nav)}, Verhandeln {zahl(x.c.trade)}</p>
        </div>
        <button class={['knopf schmal', { haupt: !x.at }]} disabled={x.at?.state === 'sea'} onclick={() => take(i)}>
          {#if !x.own}Anheuern<br />{geldKurz(x.cost)}{:else if x.at}{x.at.state === 'sea' ? 'Auf See' : `Tauschen mit ${x.at.name}`}{:else}Einsetzen{/if}
        </button>
      </li>
    {:else}
      <li><p>Im Heuerbüro sitzt zurzeit niemand. In ein paar Tagen sieht das anders aus.</p></li>
    {/each}
  </ul>
</Fenster>

<style>
  li {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 11px 20px;
    border-bottom: 1px solid var(--strich);
  }
  li:last-child {
    border-bottom: 0;
  }
  div {
    flex: 1;
  }
  .knopf {
    min-width: 104px;
  }
</style>
