<script lang="ts">
  import { onMount } from 'svelte';
  import { klang } from '../audio/klang.ts';
  import { iced, yearNow } from '../sim/market.ts';
  import { shipById } from '../sim/voyage.ts';
  import AufSee from './AufSee.svelte';
  import Icon from './bits/Icon.svelte';
  import Menue from './dialoge/Menue.svelte';
  import Stapel from './dialoge/Stapel.svelte';
  import Karte from './Karte.svelte';
  import Kopfleiste from './Kopfleiste.svelte';
  import Meldungen from './Meldungen.svelte';
  import { BLAETTER } from './navigation.ts';
  import { game, type Speed } from './spiel.svelte.ts';
  import Einweisung from './tafeln/Einweisung.svelte';
  import Flottenliste from './tafeln/Flottenliste.svelte';
  import Hafentafel from './tafeln/Hafentafel.svelte';
  import Linienplaner from './tafeln/Linienplaner.svelte';
  import Schiffstafel from './tafeln/Schiffstafel.svelte';
  import Ziele from './tafeln/Ziele.svelte';
  import Chronik from './blaetter/Chronik.svelte';
  import Flotte from './blaetter/Flotte.svelte';
  import Fracht from './blaetter/Fracht.svelte';
  import Kontor from './blaetter/Kontor.svelte';
  import Markt from './blaetter/Markt.svelte';

  let karte: Karte;
  let w = $state(innerWidth);
  let h = $state(innerHeight);
  let menu = $state(false);
  /** Höhe von Almas Zettel. Auf kleinen Bildschirmen braucht die Karte den Platz. */
  let note = $state(0);
  /** Quer gehaltenes Handy: wenig Höhe, aber Platz für eine Tafel neben der Karte. */
  const flat = $derived(h < 460);
  const narrow = $derived(w <= 760 && !(flat && w >= 640));
  const rail = $derived(w > 1010);
  const own = $derived(game.sel?.kind === 'ship' && shipById(game.s, game.sel.id)?.owner === 0);
  const panel = $derived(!!game.line || own || game.sel?.kind === 'port');
  /** Unten steht die Order. Dann melden sich Neuigkeiten auf dem Handy oben. */
  const crowded = $derived(narrow && panel && game.screen === 'karte');
  const BAR = 54;
  /** Breite der rechten Tafel samt Rand, wie unten in der Gestaltung. */
  const side = $derived(panel ? Math.min(412, Math.round(w * 0.56)) + 12 : 0);
  /** Auf kleinen Handys passt zwischen Kopfleiste und Almas Zettel keine Meldung mehr. */
  const tight = $derived(crowded && game.view < 0 && note > 0 && h - Math.round(h * 0.56) - BAR - 68 - note < 95);
  const insets = $derived(
    narrow
      ? { left: 0, right: 0, top: BAR, bottom: 58 + (panel ? Math.round(h * 0.56) : 0) + (note ? note + 8 : 0) }
      : { left: rail ? 288 : 0, right: side, top: BAR, bottom: w <= 1010 ? 58 : 0 },
  );

  const jahr = $derived(yearNow(game.s) | 0);
  const klamm = $derived(game.s.companies[0].cash < 0);
  $effect(() => klang.zeit(jahr, klamm));
  // An Bord meldet sich die See selbst, siehe AufSee.
  $effect(() => {
    if (game.view < 0) klang.an(game.sheets[0]?.kind === 'stapellauf' ? 'werft' : game.screen === 'karte' ? 'karte' : 'kontor');
  });

  // Zu hören ist der gewählte Hafen oder der, in dem das gewählte Schiff liegt. Im Kontor kommt der Heimathafen durchs Fenster.
  const kai = $derived.by(() => {
    const g = game.s;
    if (game.sheets[0]?.kind === 'stapellauf') return { port: -1, near: 0 };
    if (game.view < 0 && game.screen !== 'karte') return { port: g.companies[0].home, near: 0 };
    if (game.view < 0 && game.sel?.kind === 'port') return { port: game.sel.index, near: 0.6 };
    const s = shipById(g, game.view >= 0 ? game.view : game.sel?.kind === 'ship' ? game.sel.id : -1);
    return { port: s && s.state !== 'sea' ? s.port : -1, near: game.view >= 0 ? 1 : 0.6 };
  });
  $effect(() => klang.hafen(kai.port, jahr, kai.port >= 0 && iced(game.s, kai.port), kai.near));

  onMount(() => {
    let id = 0;
    const loop = (now: number): void => {
      game.frame(now);
      if (!game.covered) karte?.frame(now);
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    const hide = (): void => {
      if (document.hidden) game.quit();
    };
    document.addEventListener('visibilitychange', hide);
    addEventListener('pagehide', hide);
    return () => {
      cancelAnimationFrame(id);
      document.removeEventListener('visibilitychange', hide);
      removeEventListener('pagehide', hide);
    };
  });

  function key(e: KeyboardEvent): void {
    const t = e.target as HTMLElement;
    if (e.ctrlKey || e.metaKey || e.altKey || game.blocked || t.matches('input:not([type=range],[type=checkbox]), select, textarea')) return;
    const c = game.chart;
    const map = game.screen === 'karte' && game.view < 0;
    if (e.key === ' ') game.toggle();
    else if ('123'.includes(e.key)) game.setSpeed(Number(e.key) as Speed);
    else if (e.key === 'n' || e.key === 'N') game.skip();
    else if (e.key === 'Escape') {
      if (game.view >= 0) game.view = -1;
      else if (game.screen !== 'karte') game.go('karte');
      else if (game.line) game.closePlan();
      else if (game.sel) game.select(null);
      else if (game.ware >= 0) game.ware = -1;
      else menu = true;
    } else if (e.key === 'Tab' && map && t === document.body) {
      const list = game.due;
      if (!list.length) return;
      const i = list.findIndex((s) => game.sel?.kind === 'ship' && s.id === game.sel.id);
      game.select({ kind: 'ship', id: list[(i + 1) % list.length].id }, { show: true });
    } else if (e.key === 'Enter' && map && game.order && !t.closest('button, a, input')) game.depart();
    else if ((e.key === 'v' || e.key === 'V') && map && game.order) game.advise(game.order.ship);
    else if (map && c && e.key.startsWith('Arrow')) c.nudge(e.key === 'ArrowLeft' ? 1 : e.key === 'ArrowRight' ? -1 : 0, e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0);
    else if (map && c && (e.key === '+' || e.key === '=')) c.zoomBy(0.62);
    else if (map && c && e.key === '-') c.zoomBy(1.6);
    else if (map && c && e.key === '0') c.overview();
    else return;
    e.preventDefault();
  }
</script>

<svelte:window bind:innerWidth={w} bind:innerHeight={h} onkeydown={key} />

<div class="spiel">
  <Kopfleiste menu={() => (menu = true)} />
  <Karte bind:this={karte} {insets} />

  {#if game.screen === 'karte'}
    {#if rail}
      <aside class="links">
        <div class="blatt flotte"><Flottenliste /></div>
        <Ziele />
      </aside>
    {/if}
    {#if panel}
      <aside class={['rechts blatt', { unten: narrow, fussnah: w <= 1010, flach: flat }]}>
        {#if game.line}
          <Linienplaner />
        {:else if game.sel?.kind === 'ship'}
          <!-- In niedrigen Fenstern weichen Bild und Einzelheiten, damit der Knopf zum Ablegen sichtbar bleibt. -->
          {#key game.sel.id}<Schiffstafel id={game.sel.id} compact={narrow || h < 760} />{/key}
        {:else if game.sel?.kind === 'port'}
          <Hafentafel index={game.sel.index} />
        {/if}
      </aside>
    {/if}
  {/if}

  {#if game.screen !== 'karte'}
    <div class="schleier" role="presentation" onclick={() => game.go('karte')}></div>
    {#if game.screen === 'flotte'}<Flotte />{:else if game.screen === 'markt'}<Markt />{:else if game.screen === 'geschaeft'}<Fracht />{:else if game.screen === 'kontor'}<Kontor />{:else if game.screen === 'chronik'}<Chronik />{/if}
  {/if}

  {#if game.view >= 0}
    <AufSee id={game.view} />
  {:else if game.screen === 'karte' && !menu && !game.sheets.length}
    <Einweisung left={narrow ? 12 : rail ? 352 : 64} bottom={(w <= 1010 ? 68 : 14) + (narrow && panel ? Math.round(h * 0.56) : 0)} right={narrow ? 12 : side + 12} compact={narrow || flat} bind:height={note} />
  {/if}

  <Meldungen left={game.view >= 0 ? 12 : rail && game.screen === 'karte' ? 350 : 12} bottom={game.view >= 0 || crowded ? -1 : (w <= 1010 ? 70 : 14) + (note ? note + 8 : 0)} max={crowded || flat ? 1 : narrow ? 2 : 3} {tight} />

  {#if narrow || w <= 1010}
    <nav class="fuss" aria-label="Bereiche">
      {#each BLAETTER as b (b.id)}
        <button aria-current={game.screen === b.id ? 'page' : undefined} onclick={() => game.go(b.id)}>
          <Icon name={b.icon} size={23} />{b.name === 'Schiffsmarkt' ? 'Markt' : b.name}
        </button>
      {/each}
    </nav>
  {/if}
</div>

<Stapel />
{#if menu}<Menue close={() => (menu = false)} />{/if}

<style>
  .spiel {
    position: relative;
    height: 100%;
    overflow: hidden;
  }
  .schleier {
    position: absolute;
    z-index: 11;
    inset: var(--leiste) 0 0;
    border: 0;
    background: var(--schleier);
    animation: dunkel 0.2s;
  }
  @keyframes dunkel {
    from {
      opacity: 0;
    }
  }
  .links {
    position: absolute;
    z-index: 10;
    left: 12px;
    top: calc(var(--leiste) + 12px);
    bottom: 12px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 12px;
    width: 276px;
    pointer-events: none;
  }
  .links > :global(*) {
    pointer-events: auto;
  }
  .flotte {
    display: flex;
    flex-direction: column;
    min-height: 0;
    overflow: hidden;
  }
  .rechts {
    --rand: 12px;
    --fuss: 0px;
    position: absolute;
    z-index: 10;
    right: 12px;
    top: calc(var(--leiste) + var(--rand));
    max-height: calc(100% - var(--leiste) - var(--fuss) - 2 * var(--rand));
    display: flex;
    flex-direction: column;
    width: min(412px, 56vw);
    overflow: hidden;
    animation: herein 0.24s cubic-bezier(0.2, 0.9, 0.3, 1);
  }
  .rechts > :global(*) {
    max-height: calc(100dvh - var(--leiste) - var(--fuss) - 2 * var(--rand) - 2px);
  }
  .fussnah {
    --fuss: 58px;
  }
  .flach {
    --rand: 5px;
  }
  @keyframes herein {
    from {
      transform: translateX(28px);
      opacity: 0;
    }
  }
  .unten {
    inset: auto 0 58px;
    width: auto;
    height: 56%;
    max-height: none;
    border-inline: 0;
    border-radius: 0;
  }
  .unten > :global(*) {
    max-height: none;
  }
  .fuss {
    position: absolute;
    z-index: 30;
    inset: auto 0 0;
    display: flex;
    height: 58px;
    border-top: 1px solid var(--rahmen);
    background: var(--blatt);
  }
  .fuss button {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 1px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ink-2);
    font-size: 13px;
    font-weight: 600;
  }
  .fuss button[aria-current] {
    color: var(--magenta);
  }
</style>
