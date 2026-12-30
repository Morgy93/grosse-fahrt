<script lang="ts">
  import Balken from '../bits/Balken.svelte';
  import { game } from '../spiel.svelte.ts';
  import { lage, MODE_NAME, type Lage } from '../worte.ts';

  const RANK: Record<Lage, number> = { warten: 0, leer: 1, dock: 3, hafen: 3, fahrt: 3, ruhe: 4 };
  const rows = $derived.by(() => {
    const g = game.s;
    return g.ships
      .filter((s) => s.owner === 0)
      .map((s) => ({ id: s.id, name: s.name, mode: s.mode, lage: lage(g, s), worn: s.cond < 45, wahl: game.sel?.kind === 'ship' && game.sel.id === s.id }))
      .sort((a, b) => RANK[a.lage.art] - RANK[b.lage.art] || a.id - b.id);
  });
</script>

<ul class="rollt" aria-label="Deine Schiffe">
  {#each rows as r (r.id)}
    <li>
      <button class={{ wahl: r.wahl, dran: r.lage.art === 'warten' || r.lage.art === 'leer' }} onclick={() => game.select({ kind: 'ship', id: r.id }, { show: true })}>
        <span class="oben">
          <b>{r.name}</b>
          {#if r.mode !== 'hand'}<i>{MODE_NAME[r.mode]}</i>{/if}
          {#if r.worn}<i class="warn" title="Schlechter Zustand">Dock nötig</i>{/if}
        </span>
        <span class="unten">{r.lage.text}</span>
        {#if r.lage.art === 'fahrt' || r.lage.art === 'hafen'}<Balken part={r.lage.part} height={3} tone={r.lage.art === 'fahrt' ? 'wahl' : ''} />{/if}
      </button>
    </li>
  {/each}
</ul>

<style>
  ul {
    max-height: 100%;
  }
  li + li {
    border-top: 1px solid var(--strich);
  }
  button {
    display: block;
    width: 100%;
    padding: 7px 12px 9px;
    border: 0;
    background: none;
    text-align: left;
  }
  button:hover {
    background: var(--blatt-2);
  }
  button.wahl {
    background: var(--magenta-3);
  }
  button.dran {
    border-left: 5px solid var(--gelb);
    padding-left: 9px;
  }
  button:focus-visible {
    outline-offset: -3px;
  }
  .oben {
    display: flex;
    align-items: baseline;
    gap: 8px;
  }
  b {
    overflow: hidden;
    font-size: 16.5px;
    font-weight: 680;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  i {
    margin-left: auto;
    color: var(--ink-3);
    font-size: 13.5px;
    font-style: normal;
    white-space: nowrap;
  }
  i.warn {
    color: var(--rot);
  }
  i + i {
    margin-left: 0;
  }
  .unten {
    display: block;
    margin-bottom: 4px;
    overflow: hidden;
    color: var(--ink-2);
    font-size: 14.5px;
    line-height: 1.25;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  li button > :global(.balken) {
    margin-top: 5px;
  }
</style>
