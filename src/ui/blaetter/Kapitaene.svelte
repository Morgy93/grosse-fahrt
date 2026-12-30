<script lang="ts">
  import { ZONE_AREA, ZONE_NAME } from '../../sim/data/ports.ts';
  import { TRAITS } from '../../sim/data/traits.ts';
  import { assignCaptain, canExam, dismiss, examCost, examMiles, farewell, hire, hireCost, startExam } from '../../sim/fleet.ts';
  import { yearNow } from '../../sim/market.ts';
  import type { Captain } from '../../sim/types.ts';
  import { captainWage } from '../../sim/voyage.ts';
  import Balken from '../bits/Balken.svelte';
  import Kopf from '../bits/Kopf.svelte';
  import Frage from '../dialoge/Frage.svelte';
  import { datumKurz, geld, geldKurz, meilen, zahl } from '../format.ts';
  import { game } from '../spiel.svelte.ts';

  let leaving = $state.raw<Captain | null>(null);

  const v = $derived.by(() => {
    const g = game.s;
    const year = yearNow(g);
    const open = g.ships.filter((s) => s.owner === 0 && s.captain < 0 && s.state !== 'sea').map((s) => ({ id: s.id, name: s.name }));
    const view = (c: Captain) => {
      const ship = g.ships.find((s) => s.id === c.ship);
      return {
        c, id: c.id, name: c.name, zone: c.zone, zoneName: ZONE_NAME[c.zone], trait: TRAITS[c.trait], nav: c.nav, trade: c.trade, age: Math.floor(year - c.born), nm: c.nm, wage: captainWage(c, year), cost: hireCost(c, year),
        ship: ship?.name ?? '', at: ship?.id ?? -1, sea: ship?.state === 'sea', free: !ship || ship.state === 'idle', exam: c.exam, can: canExam(c), need: c.zone < 3 ? examMiles(c.zone) : 0, fee: c.zone < 3 ? examCost(c.zone, year) : 0,
      };
    };
    return {
      year, open,
      own: g.captains.filter((c) => c.owner === 0).map(view).sort((a, b) => b.zone - a.zone || b.nm - a.nm),
      pool: g.captains.filter((c) => c.owner < 0).map(view).sort((a, b) => b.zone - a.zone || a.cost - b.cost),
      cash: g.companies[0].cash,
    };
  });
  const byId = (id: number): Captain => game.g.captains.find((c) => c.id === id)!;
</script>

{#snippet skill(name: string, value: number)}
  <div class="koennen"><span>{name}</span><Balken part={value / 100} height={5} /><b>{zahl(value)}</b></div>
{/snippet}

<section>
  <h2>An Bord und im Haus</h2>
  <ul>
    {#each v.own as c (c.id)}
      <li>
        <Kopf captain={c.c} year={v.year} size={84} />
        <div class="mitte">
          <h3>{c.name}</h3>
          <p class="klein leise">{c.age} Jahre, {geldKurz(c.wage)} am Tag</p>
          <p class="klein" title={c.trait.text}><b>{c.trait.name}</b>: {c.trait.text}</p>
          {@render skill('Seemannschaft', c.nav)}
          {@render skill('Verhandeln', c.trade)}
        </div>
        <div class="fuss">
          <p class="wo klein">
            <span class="marke">{c.zoneName}</span>
            {#if c.ship}<button class="verweis" onclick={() => game.select({ kind: 'ship', id: c.at }, { show: true })}>{c.ship}</button>{:else}ohne Schiff{/if}
          </p>
          {#if v.own.length > 1 && !c.exam}<button class="verweis klein ab" disabled={!c.free} title={c.free ? '' : 'Erst muss das Schiff im Hafen liegen'} onclick={() => (leaving = byId(c.id))}>Abmustern</button>{:else}<i></i>{/if}
          {#if c.exam}
            <p class="klein leise">Sitzt bis {datumKurz(c.exam)} in der Prüfung</p>
          {:else if c.need}
            {#if c.can}
              <button class="knopf schmal haupt" disabled={!c.free || v.cash < c.fee} title={c.free ? '' : 'Erst muss das Schiff im Hafen liegen'} onclick={() => game.act(() => startExam(game.g, byId(c.id)))}>Zur Prüfung, {geldKurz(c.fee)}</button>
            {:else}
              <div class="meilen"><Balken part={c.nm / c.need} height={5} tone="wahl" /><span class="klein leise">{meilen(c.nm)} von {zahl(c.need)} bis zur Prüfung</span></div>
            {/if}
          {:else}<p class="klein leise">{meilen(c.nm)} gefahren</p>{/if}
          {#if !c.ship && v.open.length && !c.exam}
            <select class="eingabe" aria-label="Schiff für {c.name}" value="" onchange={(e) => game.act(() => assignCaptain(game.g, byId(c.id), game.g.ships.find((s) => s.id === Number(e.currentTarget.value))!))}>
              <option value="" disabled>Schiff geben</option>
              {#each v.open as s (s.id)}<option value={s.id}>{s.name}</option>{/each}
            </select>
          {/if}
        </div>
      </li>
    {/each}
  </ul>
</section>

<section>
  <h2>Im Heuerbüro</h2>
  <p class="leise">Das Patent entscheidet, wie weit ein Schiff fahren darf: {ZONE_NAME[1]} heißt {ZONE_AREA[1]}, {ZONE_NAME[2]} {ZONE_AREA[2]}, {ZONE_NAME[3]} {ZONE_AREA[3]}.</p>
  <ul>
    {#each v.pool as c (c.id)}
      <li>
        <Kopf captain={c.c} year={v.year} size={84} />
        <div class="mitte">
          <h3>{c.name}</h3>
          <p class="klein leise">{c.age} Jahre, {geldKurz(c.wage)} am Tag</p>
          <p class="klein"><b>{c.trait.name}</b>: {c.trait.text}</p>
          {@render skill('Seemannschaft', c.nav)}
          {@render skill('Verhandeln', c.trade)}
        </div>
        <div class="fuss">
          <p class="klein"><span class="marke">{c.zoneName}</span></p>
          <button class="knopf schmal" disabled={v.cash < c.cost} onclick={() => game.act(() => hire(game.g, 0, byId(c.id), game.g.ships.find((s) => s.id === v.open[0]?.id)))}>
            Anheuern{v.open.length ? ` für die ${v.open[0].name}` : ''}, {geldKurz(c.cost)}
          </button>
        </div>
      </li>
    {:else}<li class="leer">Heute sitzt niemand auf der Bank. In ein paar Tagen sieht das anders aus.</li>{/each}
  </ul>
</section>

{#if leaving}
  <Frage title="{leaving.name} abmustern?" yes="Für {geld(farewell(leaving, v.year))} verabschieden" no="Behalten" close={() => (leaving = null)} act={() => { const c = leaving!; leaving = null; game.act(() => dismiss(game.g, c)); }}>
    <p>Zwei Monatsheuern zum Abschied gehören sich so.{leaving.ship >= 0 ? ' Das Schiff liegt danach ohne Kapitän im Hafen.' : ''}</p>
  </Frage>
{/if}

<style>
  section {
    padding: 18px 24px 22px;
  }
  section + section {
    border-top: 1px solid var(--strich);
  }
  h2 + .leise {
    margin-top: 3px;
  }
  ul {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(350px, 1fr));
    gap: 14px;
    margin-top: 13px;
  }
  li {
    display: grid;
    grid-template-columns: auto 1fr;
    border: 1px solid var(--strich);
    border-radius: 3px;
  }
  li > :global(svg) {
    margin: 12px 0 10px 12px;
  }
  .mitte {
    min-width: 0;
    padding: 9px 13px 10px;
  }
  .koennen {
    display: grid;
    grid-template-columns: 94px 1fr 24px;
    align-items: center;
    gap: 8px;
    font-size: 14px;
    color: var(--ink-2);
  }
  .mitte > p + .koennen {
    margin-top: 5px;
  }
  .koennen b {
    color: var(--ink);
    text-align: right;
  }
  .fuss {
    grid-column: 1 / -1;
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: center;
    gap: 5px 12px;
    min-height: 46px;
    padding: 7px 12px 8px;
    border-top: 1px solid var(--strich);
    background: var(--blatt-2);
  }
  .fuss .marke {
    margin-right: 5px;
  }
  .wo {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .fuss .knopf {
    justify-self: start;
  }
  .meilen {
    display: grid;
    gap: 4px;
    max-width: 230px;
  }
  .fuss .eingabe {
    width: 122px;
    min-height: 32px;
    padding: 2px 6px;
    font-size: 15px;
  }
  .ab {
    color: var(--ink-3);
    font-weight: 480;
  }
  .leer {
    display: block;
    padding: 14px;
  }
  @media (max-width: 760px) {
    section {
      padding-inline: 14px;
    }
    ul {
      grid-template-columns: 1fr;
    }
  }
</style>
