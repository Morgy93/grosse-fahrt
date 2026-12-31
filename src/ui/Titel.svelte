<script lang="ts">
  import { onMount } from 'svelte';
  import { klang } from '../audio/klang.ts';
  import { prepareLand } from '../map/land.ts';
  import type { Subject } from '../scene/sea.ts';
  import { SCENARIOS } from '../sim/data/scenarios.ts';
  import type { ShipSpec } from '../sim/data/ships.ts';
  import { PORT_INDEX } from '../sim/data/ports.ts';
  import { DEFAULT_LIVERY, HOMES, TRADE_SHIP, tradeShip, type NewGame } from '../sim/game.ts';
  import type { Livery } from '../sim/types.ts';
  import Icon from './bits/Icon.svelte';
  import See from './bits/See.svelte';
  import Menue from './dialoge/Menue.svelte';
  import { prefs } from './einstellungen.svelte.ts';
  import { monatJahr } from './format.ts';
  import { game } from './spiel.svelte.ts';
  import { listSaves, readSave } from './staende.ts';
  import Eigenhandel from './titel/Eigenhandel.svelte';
  import Freispiel from './titel/Freispiel.svelte';
  import Gruendung from './titel/Gruendung.svelte';
  import Szenarien from './titel/Szenarien.svelte';
  import { freeShip, type Firm } from './titel/firma.ts';

  let page = $state<'start' | 'neu' | 'handel' | 'plan' | 'frei'>('start');
  let menu = $state<'' | 'staende' | 'regeln' | 'ueber'>('');
  let saves = $state.raw(listSaves());
  let error = $state('');
  let w = $state(innerWidth);
  let h = $state(innerHeight);
  const tall = $derived(w <= 760 || h > w * 1.05);
  const night = $derived(prefs.theme === 'nacht');

  // Was der Spieler einträgt, gilt über alle Seiten hinweg und fürs nächste Mal.
  const old = prefs.all.firma;
  let firm = $state.raw<Firm>({ name: old?.name ?? 'Reederei Nordlicht', livery: { ...(old?.livery ?? DEFAULT_LIVERY) } as Livery });
  let trude = $state('Trude');
  let plan = $state(SCENARIOS[0].id);
  let year = $state(1965);
  let since = $state(1995);
  let trader = $state(TRADE_SHIP);

  const TRUDE: ShipSpec = { cls: 'kuemo', tdw: 480, speed: 9, engine: 'diesel', extras: [], quality: 1 };
  const subject = $derived.by((): Subject => {
    const l = firm.livery;
    const show = (spec: ShipSpec, built: number, name: string, load = 0.85): Subject => ({ look: { spec, built, a: l.a, b: l.b, c: l.c, hull: l.hull, load, seed: 3 }, livery: { ...l }, name });
    if (page === 'plan') {
      const s = SCENARIOS.find((x) => x.id === plan)!.ships[0];
      return show({ cls: s.cls, tdw: s.tdw, speed: s.speed, engine: s.engine, extras: [...(s.extras ?? [])], quality: 1 }, s.built, s.name);
    }
    if (page === 'handel') {
      const s = tradeShip(since, PORT_INDEX.hamburg);
      return show(s.spec, s.built, trader.trim() || TRADE_SHIP);
    }
    if (page === 'frei') {
      const s = freeShip(year);
      return show(s.spec, year - 2, s.name);
    }
    return show(TRUDE, 1938, trude.trim() || 'Trude');
  });

  onMount(() => {
    klang.zeit(1955, false);
    klang.an('titel');
    klang.hafen(-1);
    // Schlägt das Laden hier fehl, versucht es die Karte selbst noch einmal.
    prepareLand(prefs.klein).catch(() => {});
  });

  function begin(o: Pick<NewGame, 'mode' | 'level'> & Partial<NewGame>): void {
    const name = firm.name.trim() || 'Reederei Nordlicht';
    prefs.all.firma = { name, livery: { ...firm.livery } };
    if (o.difficulty) prefs.all.regeln = { ...o.difficulty };
    prefs.save();
    game.start({ seed: Math.floor(Math.random() * 2 ** 31), name, livery: { ...firm.livery }, home: HOMES[0].port, ...o });
  }
  async function resume(id: string): Promise<void> {
    try {
      game.open(await readSave(id));
    } catch (e) {
      error = (e as Error).message;
    }
  }
  const back = (): void => void (page = 'start');
</script>

<svelte:window
  bind:innerWidth={w}
  bind:innerHeight={h}
  onkeydown={(e) => {
    if (e.key === 'Escape' && page !== 'start' && !menu) back();
  }}
/>

<main class={['titel', { tall, night, offen: page !== 'start' }]}>
  <See stage="titel" mood={{ hour: night ? 22.4 : 6.45, cloud: night ? 0.24 : 0.36, wind: 0.24, rain: 0 }} turn={night ? 2.5 : 5} {subject} shift={tall ? [0, page === 'start' ? 0.13 : 0.27] : [0.17, 0.02]} zoom={tall ? 0.96 : 1.1} />

  <div class="spalte">
    {#if page === 'start'}
      <header>
        <h1>Große Fahrt</h1>
        <p>Eine Reederei von 1955 bis 2035</p>
      </header>
      <nav class="blatt" aria-label="Hauptmenü">
        {#if saves.length}
          <button class="erste" onclick={() => resume(saves[0].id)}><b>Weiterfahren</b><span>{saves[0].name}, {monatJahr(saves[0].day)}</span></button>
        {/if}
        <button class={{ erste: !saves.length }} onclick={() => (page = 'neu')}><b>Neue Reederei</b><span>Mit einem gewonnenen Kümo und fremden Schulden</span></button>
        <button onclick={() => (page = 'handel')}><b>Auf eigene Rechnung</b><span>Ware kaufen, verschiffen, verkaufen, ab 1995</span></button>
        <button onclick={() => (page = 'plan')}><b>Szenarien</b><span>Sechs Partien mit klarem Ziel</span></button>
        <button onclick={() => (page = 'frei')}><b>Freies Spiel</b><span>Startjahr, Hafen und Kapital nach Wahl</span></button>
        <div class="klein">
          <button onclick={() => (menu = 'staende')}>Spielstände</button>
          <button onclick={() => (menu = 'regeln')}>Einstellungen</button>
          <button onclick={() => (menu = 'ueber')}>Über</button>
        </div>
      </nav>
      {#if error}<p class="blatt fehler"><Icon name="achtung" size={18} />{error}</p>{/if}
    {:else}
      <section class="blatt bogen">
        {#if page === 'neu'}<Gruendung {firm} set={(f) => (firm = f)} ship={trude} rename={(n) => (trude = n)} {back} start={(o) => begin({ mode: 'kampagne', shipName: trude.trim() || 'Trude', ...o })} />
        {:else if page === 'handel'}<Eigenhandel {firm} set={(f) => (firm = f)} year={since} pick={(y) => (since = y)} ship={trader} rename={(n) => (trader = n)} {back} start={(o) => begin({ mode: 'handel', startYear: since, shipName: trader.trim() || TRADE_SHIP, ...o })} />
        {:else if page === 'plan'}<Szenarien {firm} set={(f) => (firm = f)} {plan} pick={(p) => (plan = p)} {back} start={(level) => begin({ mode: plan, level })} />
        {:else}<Freispiel {firm} set={(f) => (firm = f)} {year} pick={(y) => (year = y)} {back} start={(o) => begin({ mode: 'frei', startYear: year, ...o })} />{/if}
      </section>
    {/if}
  </div>
</main>

{#if menu}<Menue page={menu} close={() => { menu = ''; saves = listSaves(); }} />{/if}

<style>
  .titel {
    position: relative;
    height: 100%;
    overflow: hidden;
    --tinte: #1c2a33;
  }
  .night {
    --tinte: #e6f0f2;
  }
  .spalte {
    position: absolute;
    inset: 0 auto 0 0;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: clamp(18px, 4vh, 40px);
    width: min(500px, 46vw);
    padding: 24px 0 24px clamp(20px, 5vw, 76px);
    pointer-events: none;
  }
  .spalte > :global(*) {
    pointer-events: auto;
  }
  header {
    color: var(--tinte);
    pointer-events: none;
  }
  h1 {
    margin-left: -0.04em;
    font: 800 clamp(66px, 9.6vw, 146px) / 0.82 var(--stempel);
    letter-spacing: -0.012em;
  }
  header p {
    margin-top: 14px;
    font-size: clamp(17px, 1.5vw, 21px);
    font-weight: 560;
  }
  nav {
    width: min(400px, 100%);
  }
  nav > button {
    display: grid;
    gap: 1px;
    width: 100%;
    padding: 11px 18px 12px;
    border: 0;
    border-bottom: 1px solid var(--strich);
    background: none;
    text-align: left;
    transition: background-color 0.12s, padding-left 0.16s;
  }
  nav > button b {
    font-size: 21px;
    font-weight: 690;
    line-height: 1.15;
  }
  nav > button span {
    color: var(--ink-2);
    font-size: 15px;
    line-height: 1.25;
  }
  nav > button:hover {
    padding-left: 24px;
    background: var(--blatt-3);
  }
  nav > .erste {
    background: var(--magenta);
    color: var(--auf-farbe);
  }
  nav > .erste span {
    color: inherit;
  }
  nav > .erste:hover {
    background: var(--magenta-2);
  }
  nav > button:focus-visible {
    outline-offset: -4px;
  }
  nav > .erste:focus-visible {
    outline-color: var(--auf-farbe);
  }
  .klein {
    display: flex;
  }
  .klein button {
    flex: 1;
    padding: 10px 6px 11px;
    border: 0;
    border-left: 1px solid var(--strich);
    background: none;
    color: var(--ink-2);
    font-size: 15px;
    font-weight: 600;
  }
  .klein button:first-child {
    border-left: 0;
  }
  .klein button:hover {
    background: var(--blatt-3);
    color: var(--ink);
  }
  .fehler {
    display: flex;
    gap: 8px;
    width: min(400px, 100%);
    padding: 10px 14px;
    color: var(--rot);
  }
  .bogen {
    display: flex;
    flex-direction: column;
    max-height: 100%;
    min-height: 0;
    overflow: hidden;
    animation: auf 0.28s cubic-bezier(0.2, 0.9, 0.3, 1);
  }
  @keyframes auf {
    from {
      transform: translateX(-18px);
      opacity: 0;
    }
  }

  .tall .spalte {
    inset: 0;
    justify-content: space-between;
    width: auto;
    padding: clamp(14px, 3vh, 34px) 14px 14px;
  }
  .tall h1 {
    font-size: clamp(56px, 17.5vw, 130px);
  }
  .tall header p {
    margin-top: 8px;
  }
  .tall nav {
    width: min(460px, 100%);
    margin-inline: auto;
  }
  .tall.offen .spalte {
    justify-content: flex-end;
    padding: 0;
  }
  .tall .bogen {
    width: 100%;
    max-height: 64%;
    border-width: 1px 0 0;
    border-radius: 0;
  }
  @media (max-height: 620px) and (min-width: 761px) {
    h1 {
      font-size: clamp(56px, 15vh, 90px);
    }
    header p {
      display: none;
    }
    nav > button {
      padding-block: 7px 8px;
    }
  }
  /* Quer gehaltenes Handy: Mit gespeichertem Spiel passt das Menü nur ohne die Zusätze ins Bild. */
  @media (max-height: 460px) and (min-width: 521px) {
    .spalte,
    .tall .spalte {
      gap: 12px;
      padding-block: 10px;
    }
    h1,
    .tall h1 {
      font-size: 44px;
    }
    header p,
    nav > button:not(.erste) span {
      display: none;
    }
    nav > button {
      padding-block: 6px 7px;
    }
    nav > button b {
      font-size: 19px;
    }
    .klein button {
      padding-block: 7px 8px;
    }
  }
</style>
