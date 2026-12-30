<script lang="ts">
  import { onMount } from 'svelte';
  import { klang } from '../audio/klang.ts';
  import { captainOf, knotsOf, shipById } from '../sim/voyage.ts';
  import Balken from './bits/Balken.svelte';
  import Icon from './bits/Icon.svelte';
  import See from './bits/See.svelte';
  import { knoten, tonnen } from './format.ts';
  import { game } from './spiel.svelte.ts';
  import { position, weatherOf } from './wetter.ts';
  import { aussehen, fuellung, lage, typ, ware } from './worte.ts';

  let { id }: { id: number } = $props();

  // An Bord vergeht der Tag gemächlicher als im Kontor, sonst flackert die Sonne.
  let hour = $state(9.5);
  onMount(() => {
    const t = setInterval(() => (hour = (hour + 0.1) % 24), 900);
    return () => clearInterval(t);
  });

  const v = $derived.by(() => {
    const g = game.s;
    const s = shipById(g, id);
    if (!s) return null;
    const w = weatherOf(g, s);
    const cap = captainOf(g, s);
    const sea = s.state === 'sea';
    return {
      name: s.name, typ: typ(s), lage: lage(g, s), w, sea,
      cap: cap ? `${cap.female ? 'Kapitänin' : 'Kapitän'} ${cap.name}` : '', speed: sea ? knoten(knotsOf(g, s) * (w.storm ? 0.55 : 1)) : 'liegt fest',
      pos: position(w.lat, w.lon),
      load: s.lots.length ? s.lots.map((l) => `${tonnen(l.tons)} ${ware(g, l)}`).slice(0, 2).join(', ') + (s.lots.length > 2 ? ' und mehr' : '') : 'in Ballast',
      subject: { look: aussehen(s, g.companies[s.owner].livery, Math.round(fuellung(s) * 4) / 4), livery: { ...g.companies[s.owner].livery }, name: s.name, german: g.companies[s.owner].flag < 2 },
    };
  });
  let w = $state(innerWidth);
  const narrow = $derived(w <= 760);
  const others = $derived(game.s.ships.filter((s) => s.owner === 0 && s.state === 'sea').map((s) => s.id));
  function turn(d: number): void {
    const l = others.includes(id) ? others : [id, ...others];
    game.view = l[(l.indexOf(id) + d + l.length) % l.length];
  }
  $effect(() => {
    if (!v) game.view = -1;
    else klang.an('bord', v.w.mood.wind, v.sea);
  });
</script>

<svelte:window bind:innerWidth={w} />

{#if v}
  <section class="bord" aria-label="Blick auf {v.name}">
    <See stage="fahrt" mood={{ hour, ...v.w.mood }} subject={v.subject} pace={v.sea ? 1 : 0} shift={narrow ? [0, 0.17] : [0.04, 0.03]} />
    <div class="blatt tafel">
      <header>
        <div>
          <h2>{v.name}</h2>
          <p class="klein leise">{v.typ}{v.cap ? `, ${v.cap}` : ''}</p>
        </div>
        {#if others.length > 1}
          <button class="symbolknopf" onclick={() => turn(-1)} aria-label="Voriges Schiff"><Icon name="links" /></button>
          <button class="symbolknopf" onclick={() => turn(1)} aria-label="Nächstes Schiff"><Icon name="rechts" /></button>
        {/if}
      </header>
      <div class="weg">
        <p>{v.lage.text}</p>
        {#if v.sea}<Balken part={v.lage.part} tone="wahl" />{/if}
      </div>
      <dl class="felder">
        <div><dt>Position</dt><dd>{v.pos}</dd></div>
        <div><dt>Fahrt</dt><dd>{v.speed}</dd></div>
        <div class="breit"><dt>Wetter</dt><dd class={{ minus: !!v.w.storm }}>{v.w.storm ? `${v.w.storm}. ` : ''}{v.w.text}</dd></div>
        <div class="breit"><dt>Ladung</dt><dd>{v.load}</dd></div>
      </dl>
      <footer><button class="knopf" onclick={() => (game.view = -1)}><Icon name="karte" size={19} />Zurück zur Karte</button></footer>
    </div>
  </section>
{/if}

<style>
  .bord {
    position: absolute;
    z-index: 15;
    inset: var(--leiste) 0 0;
    overflow: hidden;
    animation: auf 0.35s;
  }
  @keyframes auf {
    from {
      opacity: 0;
    }
  }
  .tafel {
    position: absolute;
    left: 14px;
    bottom: 14px;
    width: 340px;
    max-width: calc(100vw - 28px);
  }
  header {
    display: flex;
    align-items: flex-start;
    padding: 9px 6px 8px 14px;
  }
  header div {
    flex: 1;
    min-width: 0;
  }
  .weg {
    display: grid;
    gap: 6px;
    padding: 0 14px 11px;
    font-weight: 620;
  }
  .felder {
    grid-template-columns: 1.6fr 1fr;
  }
  .felder dd {
    font-size: 15.5px;
  }
  .breit {
    grid-column: 1 / -1;
  }
  footer {
    padding: 10px 14px 12px;
  }
  footer .knopf {
    width: 100%;
  }
  @media (max-width: 1010px) {
    .bord {
      bottom: 58px;
    }
  }
  @media (max-width: 760px) {
    .tafel {
      left: 8px;
      right: 8px;
      bottom: 8px;
      width: auto;
      max-width: none;
    }
  }
</style>
