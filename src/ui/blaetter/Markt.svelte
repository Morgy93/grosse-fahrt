<script lang="ts">
  import { outlook } from '../../sim/ai.ts';
  import { SHIP_CLASS, SHIP_CLASSES, type ShipClassId } from '../../sim/data/ships.ts';
  import { has, patent } from '../../sim/goals.ts';
  import { today, yearNow } from '../../sim/market.ts';
  import type { UsedShip } from '../../sim/types.ts';
  import { ZONE_NAME, type Zone } from '../../sim/data/ports.ts';
  import Bogen from '../bits/Bogen.svelte';
  import Kopf from '../bits/Kopf.svelte';
  import Schiffsbild from '../bits/Schiffsbild.svelte';
  import Spaeter from '../bits/Spaeter.svelte';
  import Kauf from '../dialoge/Kauf.svelte';
  import { geld, geldKurz, knoten, plusminus, tage, zahl } from '../format.ts';
  import { game } from '../spiel.svelte.ts';
  import { aussehen, hafen, typ } from '../worte.ts';
  import Bestellt from './Bestellt.svelte';
  import Werft from './Werft.svelte';

  let only = $state<ShipClassId | ''>('');
  let by = $state<'preis' | 'lohn' | 'groesse'>('lohn');
  let buying = $state.raw<UsedShip | null>(null);

  const v = $derived.by(() => {
    const g = game.s;
    const year = yearNow(g);
    const top = patent(g);
    const list = g.used.map((u) => {
      const o = outlook(g, u.spec, u.built, u.cond, u.price);
      return {
        u, id: u.id, name: u.name, typ: typ(u), cls: u.spec.cls, tdw: u.spec.tdw, speed: u.spec.speed, built: Math.floor(u.built), cond: u.cond, port: hafen(g, u.port), price: u.price, seller: u.seller, left: Math.max(1, u.until - today(g)),
        perDay: o.perDay, months: o.months, look: aussehen({ spec: u.spec, built: u.built, hull: '#4b4f52', id: u.id }, { ...g.companies[0].livery, a: '#6d6a62', b: '#e9e5da', c: '#3a3d40' }, 0.3), far: SHIP_CLASS[u.spec.cls].maxZone > 2 && top < 3,
      };
    });
    return { year, list, top: ZONE_NAME[top as Zone], classes: SHIP_CLASSES.filter((c) => list.some((x) => x.cls === c.id)).map((c) => ({ id: c.id, name: c.plural, n: list.filter((x) => x.cls === c.id).length })), open: has(g, 'markt'), yard: has(g, 'werft'), orders: g.orders.filter((o) => o.owner === 0).length };
  });
  const list = $derived(
    v.list.filter((x) => !only || x.cls === only).sort((a, b) => (by === 'preis' ? a.price - b.price : by === 'groesse' ? b.tdw - a.tdw : a.months - b.months)),
  );
  const tabs = $derived([{ id: 'gebraucht', name: 'Gebraucht', n: v.list.length }, ...(v.yard ? [{ id: 'werft', name: 'Neubau' }] : []), ...(v.orders ? [{ id: 'bestellt', name: 'Bestellt', n: v.orders }] : [])]);
</script>

<Bogen title="Schiffsmarkt" tabs={v.open ? tabs : []}>
  {#snippet kopf(tab)}
    {#if v.open && tab === 'gebraucht'}
      <div class="fiete"><Kopf who="fiete" size={46} /><p>{v.list.length ? 'Alles tadellose Schiffe. Bei den anderen schaue ich auch immer weg.' : 'Heute ist nichts da. Morgen vielleicht, übermorgen bestimmt.'}<small>Fiete Brodersen, Schiffsmakler</small></p></div>
    {/if}
  {/snippet}
  {#snippet children(tab)}
    {#if !v.open}
      <Spaeter feature="markt" />
    {:else if tab === 'werft'}
      <Werft />
    {:else if tab === 'bestellt'}
      <Bestellt />
    {:else}
      <div class="filter">
        <button class="wahl" aria-pressed={!only} onclick={() => (only = '')}>Alle</button>
        {#each v.classes as c (c.id)}<button class="wahl" aria-pressed={only === c.id} onclick={() => (only = c.id)}>{c.name} {c.n}</button>{/each}
        <label>Sortiert nach
          <select class="eingabe" bind:value={by}>
            <option value="lohn">Amortisation</option>
            <option value="preis">Preis</option>
            <option value="groesse">Größe</option>
          </select>
        </label>
      </div>
      <ul>
        {#each list as x (x.id)}
          <li>
            <Schiffsbild look={x.look} height={112} />
            <div class="kopfzeile">
              <h3>{x.name}</h3>
              <b>{geldKurz(x.price)}</b>
              <p class="klein leise">{x.typ}, {zahl(x.tdw)} t, {knoten(x.speed)}, Baujahr {x.built}</p>
            </div>
            <dl class="felder">
              <div><dt>Zustand</dt><dd class={{ minus: x.cond < 45 }}>{zahl(x.cond)} %</dd></div>
              <div><dt>Verdient etwa</dt><dd class={x.perDay > 0 ? 'plus' : 'minus'}>{plusminus(x.perDay, true)} am Tag</dd></div>
              <div><dt>Bezahlt nach</dt><dd>{x.months > 240 ? 'nie' : x.months > 24 ? `${zahl(x.months / 12)} Jahren` : `${zahl(Math.max(1, x.months))} Monaten`}</dd></div>
            </dl>
            <p class="klein notiz">Liegt in {x.port}, noch {tage(Math.max(1, Math.round(x.left)))} zu haben. {x.seller}.{#if x.far} <b>Die Rechnung gilt für Große Fahrt, dein bestes Patent ist {v.top}.</b>{/if}</p>
            <button class="knopf schmal" onclick={() => (buying = x.u)}>Kaufen für {geld(x.price)}</button>
          </li>
        {/each}
      </ul>
    {/if}
  {/snippet}
</Bogen>

{#if buying}<Kauf offer={buying} close={() => (buying = null)} />{/if}

<style>
  .fiete {
    display: flex;
    align-items: center;
    gap: 12px;
    line-height: 1.25;
  }
  small {
    display: block;
    color: var(--ink-2);
    font-size: 14px;
  }
  .filter {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 7px;
    padding: 12px 24px;
    border-bottom: 1px solid var(--strich);
  }
  .filter label {
    display: flex;
    align-items: center;
    gap: 9px;
    margin-left: auto;
    color: var(--ink-2);
    font-size: 15px;
    white-space: nowrap;
  }
  .filter select {
    width: auto;
    min-height: 32px;
    padding: 2px 8px;
    color: var(--ink);
  }
  .wahl {
    min-height: 32px;
    padding: 2px 11px;
    border: 1px solid var(--strich);
    border-radius: 16px;
    background: var(--blatt);
    font-size: 15px;
    font-weight: 600;
  }
  .wahl:hover {
    border-color: var(--rahmen);
  }
  .wahl[aria-pressed='true'] {
    border-color: var(--ink);
    background: var(--ink);
    color: var(--blatt);
  }
  ul {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
    gap: 16px;
    padding: 18px 24px 26px;
  }
  li {
    display: flex;
    flex-direction: column;
    border: 1px solid var(--strich);
    border-radius: 3px;
    overflow: hidden;
  }
  .kopfzeile {
    display: grid;
    grid-template-columns: 1fr auto;
    padding: 9px 14px 10px;
    border-top: 1px solid var(--strich);
  }
  .kopfzeile h3,
  .kopfzeile b {
    font-size: 18px;
    font-weight: 700;
  }
  .kopfzeile p {
    grid-column: 1 / -1;
  }
  .felder {
    grid-template-columns: 0.7fr 1.2fr 1fr;
  }
  .felder dd {
    font-size: 15.5px;
    white-space: nowrap;
  }
  .notiz {
    flex: 1;
    padding: 9px 14px 10px;
    color: var(--ink-2);
  }
  li > .knopf {
    align-self: flex-start;
    margin: 0 14px 13px;
  }
  @media (max-width: 760px) {
    .fiete {
      display: none;
    }
    .filter,
    ul {
      padding-inline: 12px;
    }
    .filter label {
      margin-left: 0;
    }
    ul {
      grid-template-columns: 1fr;
    }
  }
</style>
