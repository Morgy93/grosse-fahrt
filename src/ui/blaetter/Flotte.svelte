<script lang="ts">
  import { has } from '../../sim/goals.ts';
  import { shipValue } from '../../sim/fleet.ts';
  import { yearNow } from '../../sim/market.ts';
  import { captainOf } from '../../sim/voyage.ts';
  import Balken from '../bits/Balken.svelte';
  import Bogen from '../bits/Bogen.svelte';
  import Icon from '../bits/Icon.svelte';
  import Schiffsbild from '../bits/Schiffsbild.svelte';
  import { farbe, geldKurz, komma, plusminus, zahl } from '../format.ts';
  import { game } from '../spiel.svelte.ts';
  import { aussehen, lage, MODE_NAME, typ } from '../worte.ts';
  import Kapitaene from './Kapitaene.svelte';

  type Key = 'name' | 'cond' | 'profit' | 'value' | 'tdw';
  let by = $state<Key>('name');
  let down = $state(false);

  const v = $derived.by(() => {
    const g = game.s;
    const year = yearNow(g);
    const rows = g.ships
      .filter((s) => s.owner === 0)
      .map((s) => ({
        id: s.id, name: s.name, tdw: s.spec.tdw, cond: s.cond, typ: typ(s), age: year - s.built, look: aussehen(s, g.companies[0].livery),
        mode: s.mode === 'linie' ? (g.lines.find((l) => l.id === s.line)?.name ?? 'Linie') : MODE_NAME[s.mode], cap: captainOf(g, s)?.name ?? '', lage: lage(g, s), profit: s.months.reduce((a, b) => a + b, 0), value: shipValue(g, s) * 0.94,
      }));
    const tdw = rows.reduce((a, r) => a + r.tdw, 0);
    return {
      rows, tdw, market: has(g, 'markt'), captains: g.captains.filter((c) => c.owner === 0).length,
      age: rows.length ? rows.reduce((a, r) => a + r.age, 0) / rows.length : 0,
      profit: rows.reduce((a, r) => a + r.profit, 0), value: rows.reduce((a, r) => a + r.value, 0),
    };
  });
  const rows = $derived([...v.rows].sort((a, b) => (by === 'name' ? a.name.localeCompare(b.name, 'de') : a[by] - b[by]) * (down ? -1 : 1)));
  function sort(k: Key): void {
    if (by === k) down = !down;
    else {
      by = k;
      down = k !== 'name';
    }
  }
</script>

{#snippet head(k: Key, name: string, cls = '')}
  <th class={cls} aria-sort={by === k ? (down ? 'descending' : 'ascending') : undefined}><button onclick={() => sort(k)}>{name}{#if by === k}<Icon name={down ? 'runter' : 'hoch'} size={13} />{/if}</button></th>
{/snippet}

<Bogen title="Flotte" tabs={[{ id: 'schiffe', name: 'Schiffe', n: v.rows.length }, { id: 'kapitaene', name: 'Kapitäne', n: v.captains }]}>
  {#snippet children(tab)}
    {#if tab === 'kapitaene'}
      <Kapitaene />
    {:else}
      <dl class="felder">
        <div><dt>Tragfähigkeit</dt><dd>{zahl(v.tdw)} t</dd></div>
        <div><dt>Alter im Schnitt</dt><dd>{komma(v.age)} Jahre</dd></div>
        <div><dt>Gewinn in zwölf Monaten</dt><dd class={farbe(v.profit)}>{plusminus(v.profit, true)}</dd></div>
        <div><dt>Verkaufswert</dt><dd>{geldKurz(v.value)}</dd></div>
      </dl>
      <table class="tabelle">
        <thead>
          <tr>
            <th class="bild"><span class="nurleser">Bild</span></th>
            {@render head('name', 'Schiff')}
            {@render head('tdw', 'Größe', 'zahl breit')}
            {@render head('cond', 'Zustand')}
            <th class="breit">Einsatz</th>
            <th class="mittel">Gerade</th>
            {@render head('profit', '12 Monate', 'zahl')}
            {@render head('value', 'Wert', 'zahl breit')}
          </tr>
        </thead>
        <tbody>
          {#each rows as r (r.id)}
            <tr role="button" tabindex="0" onclick={() => game.select({ kind: 'ship', id: r.id }, { show: true })} onkeydown={(e) => e.key === 'Enter' && game.select({ kind: 'ship', id: r.id }, { show: true })}>
              <td class="bild"><Schiffsbild look={r.look} height={50} frame /></td>
              <td><b>{r.name}</b><small class="typ">{r.typ}</small><small class={['ort', { wartet: r.lage.art === 'warten' || r.lage.art === 'leer' }]}>{r.lage.text}</small></td>
              <td class="zahl breit">{zahl(r.tdw)} t<small>{Math.floor(r.age)} Jahre alt</small></td>
              <td class="zustand"><span>{zahl(r.cond)} %</span><Balken part={r.cond / 100} height={5} tone={r.cond < 45 ? 'schlecht' : r.cond < 62 ? 'mau' : 'gut'} /></td>
              <td class="breit">{r.mode}<small class={{ minus: !r.cap }}>{r.cap || 'niemand an Bord'}</small></td>
              <td class="mittel"><small class={{ wartet: r.lage.art === 'warten' || r.lage.art === 'leer' }}>{r.lage.text}</small></td>
              <td class="zahl"><b class={farbe(r.profit)}>{plusminus(r.profit, true)}</b></td>
              <td class="zahl breit">{geldKurz(r.value)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
      {#if v.market}<p class="mehr"><button class="knopf" onclick={() => game.go('markt')}><Icon name="markt" size={19} />Weitere Schiffe kaufen</button></p>{/if}
    {/if}
  {/snippet}
</Bogen>

<style>
  th button {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 0;
    border: 0;
    background: none;
    font-weight: inherit;
  }
  th button:hover {
    color: var(--ink);
  }
  td b {
    font-weight: 680;
  }
  small {
    display: block;
    color: var(--ink-2);
    font-size: 14px;
    line-height: 1.25;
  }
  .bild {
    width: 158px;
    padding-left: 24px;
  }
  .zustand {
    width: 96px;
  }
  .wartet {
    display: inline-block;
    padding: 0 6px;
    border-radius: 2px;
    background: var(--gelb);
    color: #1c2a33;
  }
  td:last-child,
  th:last-child {
    padding-right: 24px;
  }
  .ort {
    display: none;
  }
  .mehr {
    padding: 16px 24px 22px;
  }
  .felder {
    border-top: 0;
  }
  .felder > div:first-child {
    padding-left: 24px;
  }
  @media (max-width: 1010px) {
    .breit {
      display: none;
    }
    .bild {
      width: 120px;
      padding-left: 14px;
    }
    td:last-child,
    th:last-child {
      padding-right: 14px;
    }
    .zahl:not(.breit) {
      padding-right: 14px;
    }
    .felder > div:first-child {
      padding-left: 14px;
    }
  }
  @media (max-width: 680px) {
    .mittel,
    .typ,
    .bild {
      display: none;
    }
    .ort {
      display: block;
    }
    .ort.wartet {
      display: inline-block;
    }
    .felder {
      grid-template-columns: 1fr 1fr;
    }
    .felder > div {
      padding-left: 14px;
    }
    td:nth-child(2),
    th:nth-child(2) {
      padding-left: 14px;
    }
  }
</style>
