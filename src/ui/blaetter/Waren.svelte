<script module lang="ts">
  import type { ShipClassId } from '../../sim/data/ships.ts';

  // Wer aus der Karte zurückkommt, will dort weiterlesen, wo er war.
  const view = $state<{ by: 'waren' | 'haefen' | 'schiffe'; cls: ShipClassId | '' }>({ by: 'waren', cls: '' });
</script>

<script lang="ts">
  import { CARGO_CLASS_NAME } from '../../sim/data/goods.ts';
  import { ZONE_NAME, type Zone } from '../../sim/data/ports.ts';
  import { SHIP_CLASSES } from '../../sim/data/ships.ts';
  import { hasBox, portDraft, yearNow } from '../../sim/market.ts';
  import { curve } from '../../sim/util.ts';
  import Schiffsbild from '../bits/Schiffsbild.svelte';
  import Wahl from '../bits/Wahl.svelte';
  import { komma, preis, tage, zahl } from '../format.ts';
  import { game } from '../spiel.svelte.ts';
  import { haefen, schiffe, waren, type Ort, type Sorte } from '../verzeichnis.ts';
  import { aussehen } from '../worte.ts';

  const hundert = (t: number): string => zahl(Math.round(t / 100) * 100);
  const VIEWS = [{ id: 'waren', name: 'Waren' }, { id: 'haefen', name: 'Häfen' }, { id: 'schiffe', name: 'Schiffe' }] as const;
  const g = $derived(game.s);
  const year = $derived(yearNow(g));
  const goods = $derived(view.by === 'waren' ? waren(g, view.cls) : []);
  const ports = $derived(view.by === 'haefen' ? haefen(g, view.cls).filter((p) => p.sells.length || p.seeks.length) : []);
  const ships = $derived(
    view.by !== 'schiffe' ? [] : schiffe(g).map((x) => {
      const y = Math.max(year, x.cls.from);
      const tdw = Math.sqrt(x.size[0] * x.size[1]);
      const spec = { cls: x.cls.id, tdw, speed: curve(x.cls.speed[1], y), engine: y < 1960 ? 'dampf' as const : 'diesel' as const, extras: [], quality: 1 };
      return { ...x, later: x.cls.from > year, look: aussehen({ spec, built: y - 3, hull: '', id: 11 }, g.companies[0].livery, 0.7) };
    }),
  );
</script>

{#snippet orte(list: Ort[])}
  {#each list as p, i (p.port)}{i ? ' ' : ''}<span class="wort"><button class={{ fern: p.zone > game.zone }} title={p.zone > game.zone ? `Dafür braucht es das Patent für die ${ZONE_NAME[p.zone as Zone]}` : undefined} onclick={() => game.select({ kind: 'port', index: p.port }, { show: true })}>{p.name}</button>{i < list.length - 1 ? ',' : ''}</span>{:else}<span class="leise">zurzeit niemand</span>{/each}
{/snippet}
{#snippet sorte(list: Sorte[])}
  {#each list as x, i (x.good)}{i ? ' ' : ''}<span class="wort"><button onclick={() => game.showGood(x.good)}>{x.name}</button>{i < list.length - 1 ? ',' : ''}</span>{:else}<span class="leise">nichts</span>{/each}
{/snippet}

<div class="filter">
  <div class="sicht"><Wahl label="Ansicht" value={view.by} options={VIEWS} pick={(id) => (view.by = id)} /></div>
  {#if view.by !== 'schiffe'}
    <label>Passt in
      <select class="eingabe" bind:value={view.cls}>
        <option value="">jedes Schiff</option>
        {#each SHIP_CLASSES.filter((c) => c.from <= year) as c (c.id)}<option value={c.id}>{c.plural}</option>{/each}
      </select>
    </label>
  {/if}
  <p class="leise">
    {#if view.by === 'schiffe'}Welche Ladung in welches Schiff passt.
    {:else}Stand {Math.floor(year)}. Wählst du eine Ware, zeigt die Karte, wer sie verkauft und wer sie sucht.{/if}
  </p>
</div>

{#if view.by === 'waren'}
  <table class="tabelle">
    <thead><tr><th>Ware</th><th>Zu kaufen in</th><th>Gesucht in</th><th class="passt">Passt in</th></tr></thead>
    <tbody>
      {#each goods as x (x.good)}
        <tr>
          <td class="was"><button class="verweis" onclick={() => game.showGood(x.good)}>{x.name}</button><small>{CARGO_CLASS_NAME[x.cls]}, etwa {preis(x.price)} je t{x.fresh ? `, hält ${tage(x.fresh)}` : ''}</small></td>
          <td class="ein">{@render orte(x.from)}</td>
          <td class="aus">{@render orte(x.to)}</td>
          <td class="passt">{x.ships.map((c) => c.name).join(', ')}</td>
        </tr>
      {/each}
    </tbody>
  </table>
{:else if view.by === 'haefen'}
  <table class="tabelle nachhafen">
    <thead><tr><th>Hafen</th><th>Verkauft</th><th>Sucht</th></tr></thead>
    <tbody>
      {#each ports as p (p.port)}
        <tr>
          <td class="was"><button class="verweis" onclick={() => game.select({ kind: 'port', index: p.port }, { show: true })}>{p.name}</button><small>{ZONE_NAME[p.zone as Zone]}, {komma(portDraft(p.port, year))} m tief{hasBox(p.port, year) ? ', Containerterminal' : ''}</small></td>
          <td class="ein">{@render sorte(p.sells)}</td>
          <td class="aus">{@render sorte(p.seeks)}</td>
        </tr>
      {/each}
    </tbody>
  </table>
{:else}
  <ul class="schiffe">
    {#each ships as x (x.cls.id)}
      <li class={{ spaeter: x.later }}>
        <Schiffsbild look={x.look} height={104} frame />
        <div>
          <h3>{x.cls.name}{#if x.later}<small> ab {x.cls.from}</small>{/if}</h3>
          <p class="klein leise">{ZONE_NAME[x.cls.maxZone]}, {hundert(x.size[0])} bis {hundert(x.size[1])} t</p>
          <p>{@render sorte(x.goods)}</p>
          {#if x.extra.length}<p class="klein">Mit Kühlanschlüssen auch {@render sorte(x.extra)}</p>{/if}
        </div>
      </li>
    {/each}
  </ul>
{/if}

<style>
  .filter {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px 22px;
    padding: 12px 24px;
    border-bottom: 1px solid var(--strich);
  }
  .sicht {
    width: 260px;
  }
  .filter p {
    flex: 1 1 300px;
  }
  label {
    display: flex;
    align-items: center;
    gap: 9px;
    color: var(--ink-2);
  }
  select.eingabe {
    width: auto;
    min-height: 34px;
    padding: 2px 8px;
    color: var(--ink);
  }
  .tabelle td {
    vertical-align: top;
    line-height: 1.38;
  }
  th:first-child,
  td:first-child {
    width: 23%;
    padding-left: 24px;
  }
  th:last-child,
  td:last-child {
    padding-right: 24px;
  }
  @media (min-width: 761px) {
    .ein,
    .aus {
      width: 30%;
    }
    .nachhafen .ein,
    .nachhafen .aus {
      width: 38%;
    }
  }
  td.passt {
    color: var(--ink-2);
  }
  small {
    display: block;
    color: var(--ink-2);
    font-size: 14px;
    font-weight: 460;
    line-height: 1.25;
  }
  td button:not(.verweis),
  li button {
    padding: 0;
    border: 0;
    background: none;
    text-align: left;
    text-decoration: underline;
    text-decoration-color: var(--strich);
    text-underline-offset: 3px;
  }
  td button:not(.verweis):hover,
  li button:hover {
    color: var(--magenta);
    text-decoration-color: currentColor;
  }
  /* Das Komma bleibt beim Wort. */
  .wort {
    white-space: nowrap;
  }
  td button.fern {
    color: var(--ink-3);
  }
  .schiffe {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 480px), 1fr));
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: grid;
    grid-template-columns: 210px 1fr;
    gap: 16px;
    padding: 14px 24px;
    border-bottom: 1px solid var(--strich);
  }
  li p {
    margin-top: 5px;
    line-height: 1.38;
  }
  h3 small {
    display: inline;
  }
  .spaeter {
    opacity: 0.72;
  }
  @media (max-width: 760px) {
    .filter {
      padding-inline: 14px;
    }
    .sicht {
      width: 100%;
    }
    thead,
    td.passt {
      display: none;
    }
    tr {
      display: grid;
      gap: 6px;
      padding: 10px 14px 12px;
      border-bottom: 1px solid var(--strich);
    }
    .tabelle td {
      width: auto;
      padding: 0;
      border: 0;
    }
    .ein::before,
    .aus::before {
      display: block;
      color: var(--ink-3);
      font-size: 13px;
      line-height: 1.2;
    }
    .ein::before {
      content: 'Zu kaufen in';
    }
    .aus::before {
      content: 'Gesucht in';
    }
    .nachhafen .ein::before {
      content: 'Verkauft';
    }
    .nachhafen .aus::before {
      content: 'Sucht';
    }
    li {
      grid-template-columns: 1fr;
      gap: 8px;
      padding-inline: 14px;
    }
  }
</style>
