<script lang="ts">
  import { shipById } from '../../sim/voyage.ts';
  import Icon from '../bits/Icon.svelte';
  import Schiffsbild from '../bits/Schiffsbild.svelte';
  import { knoten, zahl } from '../format.ts';
  import { game, type ShipTab } from '../spiel.svelte.ts';
  import { aussehen, fuellung, typ } from '../worte.ts';
  import Handel from './Handel.svelte';
  import Order from './Order.svelte';
  import Schiff from './Schiff.svelte';

  let { id, compact = false }: { id: number; compact?: boolean } = $props();

  const NAMES: Record<ShipTab, string> = { order: 'Fracht', handel: 'Eigene Ware', schiff: 'Schiff' };
  const v = $derived.by(() => {
    const g = game.s;
    const s = shipById(g, id);
    return s ? { s, free: game.ready(s), look: aussehen(s, g.companies[s.owner].livery, Math.round(fuellung(s) * 4) / 4) } : null;
  });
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
    {#if game.tabs.length > 1}
      <div class="reiter" role="tablist">
        {#each game.tabs as t (t)}
          <button role="tab" aria-selected={game.tabNow === t} onclick={() => game.turn(t)}>{NAMES[t]}</button>
        {/each}
      </div>
    {/if}
    {#if game.tabNow === 'order' && game.order && game.order.ship.id === id}
      <Order o={game.order} {compact} />
    {:else if game.tabNow === 'handel' && game.order && game.trade && game.order.ship.id === id}
      <Handel o={game.order} t={game.trade} {compact} />
    {:else}
      <Schiff {id} />
    {/if}
  </div>
{/if}

<style>
  /* Reicht der Platz einmal gar nicht, rollt die ganze Tafel. Der Knopf zum Ablegen muss immer erreichbar sein. */
  .tafel {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    overflow-y: auto;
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
  @media (max-height: 460px) {
    .titel {
      padding: 4px 48px 5px 14px;
    }
    .titel p {
      display: none;
    }
    .zu {
      top: -5px;
      background: none;
    }
    .reiter button {
      min-height: 32px;
    }
  }
</style>
