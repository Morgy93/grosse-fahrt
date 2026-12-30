<script lang="ts">
  import { ageBurden, ENGINE, EXTRA } from '../../sim/data/ships.ts';
  import { TRAITS } from '../../sim/data/traits.ts';
  import { ZONE_NAME } from '../../sim/data/ports.ts';
  import { HULL_COLORS } from '../../lib/flag.ts';
  import { ageOf, canExam, canRepair, examCost, examMiles, maxCond, repair, repairCost, repairDays, scrapValue, sellShip, shipValue, startExam } from '../../sim/fleet.ts';
  import { has } from '../../sim/goals.ts';
  import { today, yearNow } from '../../sim/market.ts';
  import { charterRate, layUp, setMode, startCharter, wakeUp } from '../../sim/modes.ts';
  import type { ShipMode } from '../../sim/types.ts';
  import { captainOf, dailyCost, shipById, SPEED_NAME } from '../../sim/voyage.ts';
  import Balken from '../bits/Balken.svelte';
  import Icon from '../bits/Icon.svelte';
  import Kopf from '../bits/Kopf.svelte';
  import Wahl from '../bits/Wahl.svelte';
  import Kapitaenswahl from '../dialoge/Kapitaenswahl.svelte';
  import Frage from '../dialoge/Frage.svelte';
  import { datumKurz, farbe, geld, geldKurz, meilen, plusminus, tage, tagen, zahl } from '../format.ts';
  import { game } from '../spiel.svelte.ts';
  import { hafen, lage, ware } from '../worte.ts';

  let { id }: { id: number } = $props();
  let dialog = $state<'' | 'kapitaen' | 'verkauf' | 'schrott' | 'name'>('');
  let charter = $state(false);
  let name = $state('');

  const v = $derived.by(() => {
    const g = game.s;
    const s = shipById(g, id)!;
    const cap = captainOf(g, s);
    const year = yearNow(g);
    const top = maxCond(ageOf(g, s));
    const cost = repairCost(g, s, top);
    const line = g.lines.find((l) => l.id === s.line);
    return {
      s, cap, year, top, cost, line, lage: lage(g, s), now: today(g),
      free: s.state === 'idle',
      dock: canRepair(g, s.port, s.spec.tdw),
      value: shipValue(g, s) * 0.94, scrap: scrapValue(g, s.spec),
      profit: s.months.reduce((a, b) => a + b, 0),
      daily: dailyCost(g, s), age: Math.floor(ageOf(g, s)), worn: ageBurden(year - s.built) - 1,
      auto: has(g, 'kapitaene'), lines: g.lines.filter((l) => l.owner === 0), canLine: has(g, 'linien'),
      lots: s.lots.map((l) => ({ text: `${zahl(l.tons)} t ${ware(g, l)}`, to: l.to < 0 ? 'eigene Ware' : `nach ${hafen(g, l.to)}`, pay: l.pay, late: l.tag !== 'linie' && l.to >= 0 && l.due < today(g), left: l.tag === 'linie' ? 0 : Math.ceil(l.due - today(g)) })),
      log: [...s.log].reverse().slice(0, 12),
    };
  });
  const modes = $derived([
    { id: 'hand' as ShipMode, name: 'Order', hint: 'Du entscheidest jede Fahrt selbst' },
    { id: 'tramp' as ShipMode, name: 'Tramp', hint: `${v.cap?.female ? 'Die Kapitänin' : 'Der Kapitän'} sucht sich Ladung und behält acht Prozent der Fracht` },
    ...(v.canLine ? [{ id: 'linie' as ShipMode, name: 'Linie', hint: 'Feste Häfen nach Fahrplan' }] : []),
    { id: 'charter' as ShipMode, name: 'Charter', hint: 'Schiff gegen feste Tagesrate verleihen' },
  ]);
  const TEXT: Record<ShipMode, string> = {
    hand: 'Das Schiff fährt nur, wenn du es schickst.',
    tramp: 'Das Schiff sucht sich selbst Ladung. Acht Prozent der Fracht gehen als Provision an die Brücke.',
    linie: 'Das Schiff fährt nach Fahrplan und nimmt mit, was in den Häfen wartet.',
    charter: 'Ein Charterer zahlt eine feste Rate am Tag und trägt Treibstoff und Hafengeld.',
  };
  function mode(m: ShipMode): void {
    charter = m === 'charter' && v.s.mode !== 'charter';
    if (m === 'charter') return;
    if (m === 'linie') {
      if (v.lines.length) game.act(() => setMode(game.g, v.s, 'linie', v.lines[0].id));
      else game.planLine(-1, v.s.id);
      return;
    }
    game.act(() => setMode(game.g, v.s, m));
    if (m === 'hand') game.draft = null;
  }
  function gone(): void {
    dialog = '';
    game.select(null);
  }
</script>

<div class="rollt">
  <section class="lage">
    <p><b>{v.lage.text}</b></p>
    {#if v.lage.art === 'fahrt'}
      <Balken part={v.lage.part} tone="wahl" />
      <p class="klein leise">{meilen(v.s.total - v.s.done)} von {meilen(v.s.total)} liegen noch vor dem Bug, {SPEED_NAME[v.s.speed]}</p>
      <button class="knopf schmal ansehen" onclick={() => (game.view = id)}><Icon name="see" size={18} />Auf See ansehen</button>
    {:else if v.s.mode === 'charter' && v.now < v.s.charterUntil}
      <p class="klein leise">Verchartert bis {datumKurz(v.s.charterUntil)} für {geld(v.s.charterRate)} am Tag</p>
    {/if}
    {#each v.lots as l, i (i)}
      <p class="klein ladung"><span>{l.text} {l.to}{#if l.left}, <span class={{ minus: l.late }}>{l.late ? 'überfällig' : `fällig in ${tagen(l.left)}`}</span>{/if}</span>{#if l.pay}<b>{geldKurz(l.pay)}</b>{/if}</p>
    {/each}
  </section>

  <section class="mann">
    {#if v.cap}
      <Kopf captain={v.cap} year={v.year} size={58} />
      <div>
        <b>{v.cap.name}</b>
        <p class="klein leise">{ZONE_NAME[v.cap.zone]}, {TRAITS[v.cap.trait].name.toLowerCase()}, {meilen(v.cap.nm)}</p>
        {#if v.cap.zone < 3 && !v.cap.exam}
          {#if canExam(v.cap)}
            <button class="verweis klein" disabled={!v.free} onclick={() => game.act(() => startExam(game.g, v.cap!))}>Zur Prüfung für {v.cap.zone === 1 ? 'Mittlere' : 'Große'} Fahrt, {geldKurz(examCost(v.cap.zone, v.year))}</button>
          {:else}<p class="klein leise">Noch {meilen(examMiles(v.cap.zone) - v.cap.nm)} bis zur nächsten Prüfung</p>{/if}
        {/if}
      </div>
    {:else}
      <div><b>Niemand auf der Brücke</b><p class="klein leise">Ohne Kapitän fährt das Schiff nicht.</p></div>
    {/if}
    <button class="knopf schmal" onclick={() => (dialog = 'kapitaen')} disabled={v.s.state === 'sea'}>{v.cap ? 'Wechseln' : 'Anheuern'}</button>
  </section>

  <section>
    <div class="zustand"><b>Zustand</b><Balken part={v.s.cond / 100} second={0} tone={v.s.cond < 45 ? 'schlecht' : v.s.cond < 62 ? 'mau' : 'gut'} /><span>{zahl(v.s.cond)} %</span></div>
    {#if v.s.cond < v.top - 3}
      <div class="dock">
        <p class="klein leise">{v.dock ? `Dock hier: ${geldKurz(v.cost)}, ${tage(repairDays(v.s, v.top))}, danach ${zahl(v.top)} %` : 'Hier gibt es kein Dock, das groß genug ist.'}</p>
        {#if v.dock}<button class="knopf schmal" disabled={!v.free} onclick={() => { if (game.act(() => repair(game.g, v.s))) game.select(null); }}><Icon name="schraube" size={17} />Ins Dock</button>{/if}
      </div>
    {/if}
  </section>

  {#if v.auto}
    <section>
      <Wahl label="Betriebsart" value={charter ? 'charter' : v.s.mode} options={modes} pick={mode} />
      <p class="klein leise erkl">{TEXT[charter ? 'charter' : v.s.mode]}{#if v.s.spec.cls === 'container' && v.s.mode === 'tramp' && !charter && v.canLine}{' '}Containerschiffe verdienen auf einer festen Linie deutlich mehr.{/if}</p>
      {#if charter}
        <div class="charter">
          {#each [90, 180, 365, 730] as d (d)}
            <button class="knopf schmal" disabled={!v.free} onclick={() => { if (game.act(() => startCharter(game.g, v.s, d))) { charter = false; game.draft = null; } }}><b>{geldKurz(charterRate(game.g, v.s, d))}</b> {d < 365 ? `${Math.round(d / 30)} Monate` : d === 365 ? 'ein Jahr' : 'zwei Jahre'}</button>
          {/each}
        </div>
        <p class="klein leise">Je Tag. Das Schiff kostet dich am Tag {geldKurz(v.daily)}.</p>
      {:else if v.s.mode === 'linie'}
        <select class="eingabe" aria-label="Linie" value={v.s.line} onchange={(e) => game.act(() => setMode(game.g, v.s, 'linie', Number(e.currentTarget.value)))}>
          {#each v.lines as l (l.id)}<option value={l.id}>{l.name}</option>{/each}
        </select>
      {/if}
    </section>
  {/if}

  <dl class="felder">
    <div><dt>Gewinn in zwölf Monaten</dt><dd class={farbe(v.profit)}>{plusminus(v.profit, true)}</dd></div>
    <div><dt>Kosten am Tag</dt><dd>{geldKurz(v.daily)}</dd></div>
    <div><dt>Verkaufswert</dt><dd>{geldKurz(v.value)}</dd></div>
    <div><dt>Antrieb</dt><dd>{ENGINE[v.s.spec.engine].name}</dd></div>
    <div><dt>Gefahren</dt><dd>{meilen(v.s.nm)}</dd></div>
    <div><dt>Reisen</dt><dd>{zahl(v.s.trips)}</dd></div>
  </dl>
  {#if v.worn > 0.12}<p class="alt klein leise">Mit {v.age} Jahren kostet der Betrieb rund {zahl(Math.round(v.worn * 20) * 5)} % mehr als bei einem jungen Schiff.</p>{/if}
  {#if v.s.spec.extras.length}<p class="extras klein">{v.s.spec.extras.map((e) => EXTRA[e].name).join(', ')}</p>{/if}

  <section class="tun">
    {#if v.s.state === 'laid'}
      <button class="knopf schmal" onclick={() => game.act(() => wakeUp(game.g, v.s))}>Wieder in Fahrt setzen</button>
    {:else}
      <button class="knopf schmal" disabled={!v.free || v.s.lots.length > 0} title="Kostet nur ein Fünftel, bis du es wieder brauchst" onclick={() => { if (game.act(() => layUp(game.g, v.s))) game.select(null); }}>Auflegen</button>
    {/if}
    <button class="knopf schmal" onclick={() => { name = v.s.name; dialog = 'name'; }}><Icon name="stift" size={16} />Name und Farbe</button>
    <button class="knopf schmal gefahr" disabled={(!v.free && v.s.state !== 'laid') || v.s.lots.length > 0} onclick={() => (dialog = v.value > v.scrap * 1.05 ? 'verkauf' : 'schrott')}>Verkaufen</button>
  </section>

  {#if v.log.length}
    <section>
      <h3>Logbuch</h3>
      {#each v.log as l, i (i)}<p class="klein log"><time>{datumKurz(l.day)}</time><span>{l.text}</span></p>{/each}
    </section>
  {/if}
</div>

{#if dialog === 'kapitaen'}
  <Kapitaenswahl ship={id} close={() => (dialog = '')} />
{:else if dialog === 'verkauf'}
  <Frage title="{v.s.name} verkaufen?" yes="Für {geld(v.value)} verkaufen" no="Behalten" close={() => (dialog = '')} act={() => { if (game.act(() => sellShip(game.g, v.s, false), 'kasse')) gone(); }}>
    <p>Fiete hätte einen Käufer. {v.cap ? `${v.cap.name} bleibt bei dir und wartet auf ein neues Schiff.` : ''}</p>
  </Frage>
{:else if dialog === 'schrott'}
  <Frage title="Letzte Fahrt der {v.s.name}?" yes="Für {geld(v.scrap)} abwracken" no="Behalten" close={() => (dialog = '')} act={() => { if (game.act(() => sellShip(game.g, v.s, true), 'kasse')) gone(); }}>
    <p>Mehr als den Schrottwert zahlt dafür niemand.</p>
  </Frage>
{:else if dialog === 'name'}
  <Frage title="Name und Farbe" yes="Übernehmen" no="Abbrechen" close={() => (dialog = '')} act={() => { game.act(() => { if (name.trim()) v.s.name = name.trim().slice(0, 24); }); dialog = ''; }}>
    <input class="eingabe" bind:value={name} maxlength="24" aria-label="Schiffsname" />
    <div class="farben">
      <button class={['hausfarbe', { an: !v.s.hull }]} onclick={() => game.act(() => { v.s.hull = ''; }, 'klick')}>Reedereifarbe</button>
      {#each HULL_COLORS as c (c)}<button class={['farbe', { an: v.s.hull === c }]} style:background={c} aria-label="Rumpffarbe" onclick={() => game.act(() => { v.s.hull = c; }, 'klick')}></button>{/each}
    </div>
  </Frage>
{/if}

<style>
  .rollt {
    flex: 1;
    min-height: 0;
  }
  section {
    padding: 11px 14px 12px;
    border-bottom: 1px solid var(--strich);
  }
  .lage {
    display: grid;
    gap: 6px;
  }
  .ansehen {
    justify-self: start;
    margin-bottom: 4px;
  }
  .ladung {
    display: flex;
    justify-content: space-between;
    gap: 10px;
  }
  .mann {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .mann > div {
    flex: 1;
    min-width: 0;
  }
  .zustand {
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 11px;
  }
  .dock {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-top: 8px;
  }
  .erkl {
    margin: 8px 0 0;
  }
  .charter {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 7px;
    margin: 9px 0 6px;
  }
  .charter .knopf {
    flex-direction: column;
    gap: 0;
    padding-block: 6px;
    font-weight: 480;
  }
  select {
    margin-top: 9px;
  }
  .felder {
    grid-template-columns: 1fr 1fr;
    border-top: 0;
  }
  .extras,
  .alt {
    padding: 8px 14px;
    border-bottom: 1px solid var(--strich);
    color: var(--ink-2);
  }
  .tun {
    display: flex;
    flex-wrap: wrap;
    gap: 7px;
  }
  .log {
    display: grid;
    grid-template-columns: 92px 1fr;
    gap: 8px;
    margin-top: 5px;
  }
  .log time {
    color: var(--ink-3);
  }
  .farben {
    display: flex;
    flex-wrap: wrap;
    gap: 7px;
    margin-top: 12px;
  }
  .farbe {
    width: 36px;
    height: 36px;
    border: 1px solid var(--rahmen);
    border-radius: 3px;
  }
  .hausfarbe {
    height: 36px;
    padding: 0 12px;
    border: 1px solid var(--rahmen);
    border-radius: 3px;
    background: var(--blatt);
  }
  .an {
    outline: 3px solid var(--magenta);
    outline-offset: 1px;
  }
</style>
