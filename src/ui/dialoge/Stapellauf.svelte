<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { klang } from '../../audio/klang.ts';
  import type { SeaScene } from '../../scene/sea.ts';
  import { ENGINE } from '../../sim/data/ships.ts';
  import { yearNow } from '../../sim/market.ts';
  import { shipById } from '../../sim/voyage.ts';
  import Schiffsbild from '../bits/Schiffsbild.svelte';
  import See from '../bits/See.svelte';
  import { knoten, tonnen } from '../format.ts';
  import { game } from '../spiel.svelte.ts';
  import { aussehen, hafen, typ } from '../worte.ts';

  /** Taufe und Stapellauf eines Neubaus. */
  let { id }: { id: number } = $props();

  const PATIN = [
    'Taufpatin ist Fiete Brodersens Mutter, 84 Jahre alt. Sie hat gestern mit leeren Flaschen geübt.',
    'Taufpatin ist die Frau des Werftdirektors. Sie macht das zum neunten Mal und trägt vorsichtshalber Handschuhe.',
    'Taufpatin ist die beste Schweißerin der Werft. Sie sagt, sie kenne die Naht, auf die sie zielt.',
    'Taufpatin ist Almas Schwester Gesine. Alma steht mit Regenschirm daneben, wegen des Sekts.',
    'Taufpatin ist Frau Dr. Overbeck. Ihr Mann hält die Rechnung für den Sekt in der Hand.',
    'Taufpatin ist die Köchin des ersten Schiffes. Sie hat den Sekt gekostet und für brauchbar befunden.',
  ];

  let el = $state<HTMLDialogElement>();
  let phase = $state<'taufe' | 'lauf' | 'fertig'>('taufe');
  let spoken = $state(false);
  let flat = $state(false);
  const tall = innerHeight > innerWidth;
  let scene: SeaScene | null = null;

  const v = $derived.by(() => {
    const g = game.s;
    const s = shipById(g, id);
    if (!s) return null;
    const c = g.companies[0];
    return { s, name: s.name, place: hafen(g, s.port), look: aussehen(s, c.livery, 0), livery: { ...c.livery }, typ: typ(s), engine: ENGINE[s.spec.engine].name, year: yearNow(g), german: c.flag < 2, captain: s.captain >= 0 };
  });
  let name = $state(untrack(() => v?.name ?? ''));
  const patron = untrack(() => PATIN[id % PATIN.length]);

  onMount(() => {
    if (!v) {
      game.close();
      return;
    }
    el?.showModal();
  });

  function christen(): void {
    if (phase !== 'taufe' || !v) return;
    v.s.name = name.trim().slice(0, 24) || v.s.name;
    game.bump();
    phase = 'lauf';
    spoken = true;
    klang.play('glas');
    setTimeout(() => klang.play('jubel'), 900);
    setTimeout(() => (spoken = false), 6200);
    if (scene) scene.launch();
    else finish();
  }
  function finish(): void {
    if (phase === 'fertig') return;
    phase = 'fertig';
    spoken = false;
    klang.play('horn', 0.8);
  }
</script>

{#if v}
  <dialog bind:this={el} aria-label="Stapellauf" oncancel={(e) => { e.preventDefault(); if (phase === 'fertig') game.close(); else if (phase === 'lauf') finish(); }}>
    {#if flat}<div class="ersatz"><Schiffsbild look={v.look} height={360} /></div>
    {:else}
      <See
        stage="helling" mood={{ hour: 10.4, cloud: 0.34, wind: 0.12, rain: 0 }} subject={{ look: v.look, livery: v.livery, name: v.name, german: v.german }} pace={0} shift={tall ? [0, 0.15] : [0, 0.03]} zoom={tall ? 1.14 : 1}
        made={(s) => { scene = s; s.onSplash = () => klang.play('platsch'); }}
        tick={(s) => { if (phase === 'lauf' && s.launched) finish(); }}
        failed={() => (flat = true)}
      />
    {/if}

    {#if spoken}<p class="spruch">Ich taufe dich auf den Namen<b>{v.name}</b>und wünsche dir und deiner Besatzung allzeit gute Fahrt.</p>{/if}

    {#if phase === 'taufe'}
      <form class="blatt" onsubmit={(e) => { e.preventDefault(); christen(); }}>
        <h1>Stapellauf in {v.place}</h1>
        <p>{patron}</p>
        <label>Name des Schiffes<input class="eingabe" bind:value={name} maxlength="24" autocomplete="off" spellcheck="false" /></label>
        <button class="knopf haupt">Schiff taufen</button>
      </form>
    {:else if phase === 'lauf'}
      <button class="knopf eilig" onclick={finish}>Überspringen</button>
    {:else}
      <div class="blatt karte">
        <h1>{v.name}</h1>
        <p>{v.captain ? 'Schwimmt gerade, wie bestellt.' : 'Schwimmt gerade, wie bestellt. Jetzt braucht sie nur noch jemanden auf der Brücke.'}</p>
        <dl class="felder">
          <div><dt>Typ</dt><dd>{v.typ}</dd></div>
          <div><dt>Tragfähigkeit</dt><dd>{tonnen(v.s.spec.tdw)}</dd></div>
          <div><dt>Geschwindigkeit</dt><dd>{knoten(v.s.spec.speed)}</dd></div>
          <div><dt>Antrieb</dt><dd>{v.engine}</dd></div>
        </dl>
        <!-- svelte-ignore a11y_autofocus -->
        <button class="knopf haupt" autofocus onclick={() => game.close()}>In Dienst stellen</button>
      </div>
    {/if}
  </dialog>
{/if}

<style>
  dialog {
    width: 100vw;
    max-width: none;
    height: 100dvh;
    max-height: none;
    padding: 0;
    border: 0;
    overflow: hidden;
    color: var(--ink);
    background: #9db8bf;
  }
  .ersatz {
    display: grid;
    align-items: center;
    height: 100%;
  }
  .blatt {
    position: absolute;
    left: clamp(12px, 4vw, 56px);
    bottom: clamp(12px, 5vh, 56px);
    display: grid;
    gap: 12px;
    width: min(410px, calc(100vw - 24px));
    padding: 18px 20px 20px;
    animation: auf 0.4s cubic-bezier(0.2, 0.9, 0.3, 1);
  }
  @keyframes auf {
    from {
      transform: translateY(20px);
      opacity: 0;
    }
  }
  label {
    display: grid;
    gap: 4px;
    color: var(--ink-2);
    font-size: 14px;
  }
  .eingabe {
    color: var(--ink);
    font-size: 18px;
  }
  .felder {
    grid-template-columns: 1fr 1fr;
    margin-inline: -20px;
  }
  .felder > div {
    padding-inline: 20px;
  }
  .eilig {
    position: absolute;
    right: 18px;
    bottom: 18px;
  }
  .spruch {
    position: absolute;
    left: 50%;
    top: clamp(14px, 5vh, 60px);
    width: max-content;
    max-width: 94vw;
    padding: 14px 32px 16px;
    transform: translateX(-50%);
    border: 1px solid var(--rahmen);
    border-radius: 3px;
    background: var(--blatt);
    box-shadow: var(--schatten);
    font-size: clamp(15px, 1.5vw, 19px);
    font-weight: 560;
    text-align: center;
    animation: spruch 6.2s both;
    pointer-events: none;
  }
  .spruch b {
    display: block;
    margin: 2px 0 6px;
    font: 760 clamp(40px, 6vw, 84px) / 0.95 var(--stempel);
  }
  @keyframes spruch {
    0% {
      opacity: 0;
      transform: translate(-50%, 14px);
    }
    12%,
    82% {
      opacity: 1;
      transform: translate(-50%, 0);
    }
    100% {
      opacity: 0;
    }
  }
</style>
