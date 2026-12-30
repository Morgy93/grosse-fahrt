<script lang="ts">
  import type { NewsKind } from '../../sim/types.ts';
  import { shipById } from '../../sim/voyage.ts';
  import { monatJahr, tagMonat } from '../format.ts';
  import { game } from '../spiel.svelte.ts';
  import { hafen } from '../worte.ts';

  let kind = $state<NewsKind | ''>('');
  let max = $state(60);
  const KINDS: readonly { id: NewsKind | ''; name: string }[] = [
    { id: '', name: 'Alle' }, { id: 'firma', name: 'Reederei' }, { id: 'schiff', name: 'Schiffe' }, { id: 'markt', name: 'Märkte' }, { id: 'hafen', name: 'Häfen' }, { id: 'welt', name: 'Welt' }, { id: 'rivale', name: 'Konkurrenz' },
  ];
  const v = $derived.by(() => {
    const g = game.s;
    const list = [...g.news].reverse().filter((n) => !kind || n.kind === kind);
    let month = '';
    return {
      n: list.length,
      rows: list.slice(0, max).map((n) => {
        const m = monatJahr(n.day);
        const head = m === month ? '' : m;
        month = m;
        const s = n.ship >= 0 ? shipById(g, n.ship) : undefined;
        return { ...n, head, at: tagMonat(n.day), shipName: s?.owner === 0 ? s.name : '', portName: n.port >= 0 ? hafen(g, n.port) : '' };
      }),
    };
  });
</script>

<div class="filter" role="radiogroup" aria-label="Art der Nachricht">
  {#each KINDS as k (k.id)}<button role="radio" aria-checked={kind === k.id} onclick={() => { kind = k.id; max = 60; }}>{k.name}</button>{/each}
</div>
<ul>
  {#each v.rows as n (n.id)}
    {#if n.head}<li class="monat">{n.head}</li>{/if}
    <li>
      <span class="klein leise">{n.at}</span>
      <div>
        <h3 class={{ minus: n.tone < 0 }}>{n.title}</h3>
        {#if n.text}<p>{n.text}</p>{/if}
        {#if n.shipName || n.portName}
          <p class="klein">
            {#if n.shipName}<button class="verweis" onclick={() => game.select({ kind: 'ship', id: n.ship }, { show: true })}>{n.shipName}</button>{/if}
            {#if n.portName}<button class="verweis" onclick={() => game.select({ kind: 'port', index: n.port }, { show: true })}>{n.portName}</button>{/if}
          </p>
        {/if}
      </div>
    </li>
  {:else}<li class="leer leise">Dazu steht nichts in der Zeitung.</li>{/each}
</ul>
{#if v.n > max}<p class="mehr"><button class="knopf schmal" onclick={() => (max += 100)}>Ältere zeigen</button></p>{/if}

<style>
  .filter {
    display: flex;
    flex-wrap: wrap;
    gap: 7px;
    padding: 12px 24px;
    border-bottom: 1px solid var(--strich);
  }
  .filter button {
    min-height: 32px;
    padding: 2px 11px;
    border: 1px solid var(--strich);
    border-radius: 16px;
    background: var(--blatt);
    font-size: 15px;
    font-weight: 600;
  }
  .filter button:hover {
    border-color: var(--rahmen);
  }
  .filter [aria-checked='true'] {
    border-color: var(--ink);
    background: var(--ink);
    color: var(--blatt);
  }
  li {
    display: grid;
    grid-template-columns: 110px minmax(0, 660px);
    gap: 14px;
    padding: 10px 24px 11px;
    border-bottom: 1px solid var(--strich);
  }
  li > span {
    padding-top: 1px;
  }
  .monat {
    display: block;
    padding-block: 12px 4px;
    border-bottom: 1px solid var(--rahmen);
    font-weight: 680;
  }
  .leer {
    display: block;
    padding-block: 22px;
    border: 0;
  }
  p .verweis + .verweis {
    margin-left: 12px;
  }
  .mehr {
    padding: 14px 24px 20px;
  }
  @media (max-width: 600px) {
    .filter,
    li,
    .mehr {
      padding-inline: 14px;
    }
    li {
      grid-template-columns: 1fr;
      gap: 0;
    }
  }
</style>
