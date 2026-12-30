<script lang="ts">
  import { has } from '../../sim/goals.ts';
  import { yearNow } from '../../sim/market.ts';
  import { captainOf, shipById } from '../../sim/voyage.ts';
  import Icon from '../bits/Icon.svelte';
  import Schiffsbild from '../bits/Schiffsbild.svelte';
  import { knoten, zahl } from '../format.ts';
  import { game, type ShipTab } from '../spiel.svelte.ts';
  import { aussehen, fuellung, lage, typ } from '../worte.ts';
  import Handel from './Handel.svelte';
  import Order from './Order.svelte';
  import Schiff from './Schiff.svelte';

  let { id, compact = false }: { id: number; compact?: boolean } = $props();

  const v = $derived.by(() => {
    const g = game.s;
    const s = shipById(g, id);
    if (!s) return null;
    const free = s.state === 'idle' && s.mode === 'hand' && !!captainOf(g, s) && !captainOf(g, s)?.exam;
    const tabs: { id: ShipTab; name: string }[] = [];
    if (free) tabs.push({ id: 'order', name: 'Order' });
    if (free && has(g, 'handel') && s.spec.cls !== 'auto' && s.spec.cls !== 'gas') tabs.push({ id: 'handel', name: 'Eigene Ware' });
    tabs.push({ id: 'schiff', name: 'Schiff' });
    return { s, tabs, free, lage: lage(g, s), look: aussehen(s, g.companies[s.owner].livery, Math.round(fuellung(s) * 4) / 4), year: yearNow(g) };
  });
  const tab = $derived(v?.tabs.some((t) => t.id === game.tab) ? game.tab : (v?.tabs[0].id ?? 'schiff'));
  // Kommt das Schiff frei, während seine Tafel offen ist, gehört die Order dazu.
  $effect(() => {
    if (v?.free && !game.draft) game.draft = game.blank(v.s);
  });
</script>

{#if v}
  <div class="tafel">
    <div class="oben">
      {#if !compact}<Schiffsbild look={v.look} height={104} />{/if}
      <button class="symbolknopf zu" onclick={() => game.select(null)} aria-label="Tafel schließen"><Icon name="zu" /></button>
      <div class="titel">
        <h2>{v.s.name}</h2>
        <p class="klein leise">{typ(v.s)}, {zahl(v.s.spec.tdw)} t, {knoten(v.s.spec.speed)}, Baujahr {Math.floor(v.s.built)}</p>
      </div>
    </div>
    {#if v.tabs.length > 1}
      <div class="reiter" role="tablist">
        {#each v.tabs as t (t.id)}
          <button role="tab" aria-selected={tab === t.id} onclick={() => (game.tab = t.id)}>{t.name}</button>
        {/each}
      </div>
    {/if}
    {#if tab === 'order' && game.order && game.order.ship.id === id}
      <Order o={game.order} />
    {:else if tab === 'handel'}
      <Handel {id} />
    {:else}
      <Schiff {id} />
    {/if}
  </div>
{/if}

<style>
  .tafel {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
  }
  .oben {
    position: relative;
    flex: none;
    border-bottom: 1px solid var(--rahmen);
  }
  .zu {
    position: absolute;
    right: 5px;
    top: 5px;
    z-index: 1;
    background: color-mix(in srgb, var(--blatt) 72%, transparent);
  }
  .titel {
    padding: 8px 14px 9px;
  }
  .reiter {
    display: flex;
    flex: none;
    border-bottom: 1px solid var(--rahmen);
    background: var(--blatt-2);
  }
  .reiter button {
    flex: 1;
    min-height: 38px;
    border: 0;
    border-left: 1px solid var(--strich);
    background: none;
    color: var(--ink-2);
    font-weight: 620;
  }
  .reiter button:first-child {
    border-left: 0;
  }
  .reiter button[aria-selected='true'] {
    margin-bottom: -1px;
    background: var(--blatt);
    color: var(--ink);
    box-shadow: inset 0 3px var(--magenta);
  }
  .reiter button:focus-visible {
    outline-offset: -3px;
  }
</style>
