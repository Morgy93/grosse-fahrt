<script lang="ts">
  import Icon from '../bits/Icon.svelte';
  import Kopf from '../bits/Kopf.svelte';
  import { game } from '../spiel.svelte.ts';

  /** Almas Zettel für die ersten Tage. Jeder Schritt hakt sich von selbst ab. */
  let { left, bottom, compact = false, height = $bindable(0) }: { left: number; bottom: number; compact?: boolean; height?: number } = $props();

  let size = $state(0);
  $effect(() => {
    height = step ? size : 0;
    return () => (height = 0);
  });

  const touch = matchMedia('(pointer: coarse)').matches;
  interface Step {
    title: string;
    text: string;
    /** Fassung für kleine Bildschirme. */
    short: string;
    /** Knopf zum Weiterblättern, wenn es nichts zu tun gibt. */
    next?: string;
    done?: () => boolean;
    /** Erst zeigen, wenn es so weit ist. */
    when?: () => boolean;
  }
  const mine = $derived(game.s.ships.filter((s) => s.owner === 0));
  const sent = $derived(mine.some((s) => s.state === 'sea' || (s.state === 'work' && s.next >= 0)));
  const paid = $derived(game.s.totals.deliveries);
  const cond = $derived(Math.min(...mine.map((s) => s.cond), 100));

  const steps: Step[] = [
    {
      title: 'Such dir eine Ladung aus',
      short: 'Tippe auf ein Angebot oder auf einen Zielhafen in der Karte.',
      text: `Die ${game.g.ships.find((s) => s.owner === 0)?.name ?? 'Trude'} liegt am Kai und wartet. ${touch ? 'Tippe' : 'Klick'} auf ein Angebot in der Tafel oder gleich auf einen Zielhafen in der Karte. Die Zahlen dort sagen, was die Reise am Tag einbringt.`,
      done: () => sent || !!game.order?.r.stops.length,
    },
    {
      title: 'Leg ab',
      short: 'Alle Kosten sind schon abgezogen. Was übrig bleibt, steht unten.',
      text: 'Treibstoff, Heuer und Hafengeld sind schon abgezogen. Was unten in der Rechnung steht, bleibt wirklich übrig. Meistens.',
      done: () => sent,
    },
    {
      title: 'Jetzt läuft die Zeit',
      short: 'Oben hältst du sie an. Der letzte Knopf spult vor, bis jemand etwas von dir will.',
      text: touch ? 'Oben rechts hältst du sie an oder wechselst das Tempo. Der letzte Knopf spult vor, bis jemand etwas von dir will.' : 'Die Leertaste hält sie an, die Tasten 1 bis 3 wechseln das Tempo. Mit N spulst du vor, bis jemand etwas von dir will.',
      done: () => paid >= 1,
    },
    {
      title: 'Die erste Fracht ist bezahlt',
      short: 'Grüne Häfen bringen Gewinn, gelbe kosten etwas, rote lässt du bleiben.',
      text: 'Achte auf die Farben an den Häfen. Grün bringt Gewinn. Gelb verliert etwas, aber weniger als das Liegen am Kai. Rot lässt du bleiben.',
      next: 'Verstanden',
      done: () => paid >= 3,
    },
    {
      title: 'Alte Schiffe wollen Pflege',
      short: 'Unter halbem Zustand häufen sich die Pannen. Ein Dock findest du im Reiter „Schiff“, wenn der Hafen eins hat.',
      text: 'Der Zustand sinkt mit jeder Meile. Unter der Hälfte häufen sich die Pannen. In Häfen mit Dock schickst du das Schiff im Reiter „Schiff“ in die Werft, am besten in einer flauen Woche.',
      next: 'Mache ich',
      when: () => paid >= 3 || cond < 58,
    },
    {
      title: 'Und dann ist da noch die Bank',
      short: 'Den Kredit tilgst du im Kontor. Lass genug für Treibstoff in der Kasse. Alles Weitere steht im Handbuch unter Chronik.',
      text: 'Der Kredit liegt im Kontor. Tilge, was übrig ist, aber lass genug für Treibstoff in der Kasse. Was sonst noch neu ist, erkläre ich, wenn es so weit ist. Den Rest findest du im Handbuch unter Chronik.',
      next: 'Danke, Alma',
      when: () => paid >= 4,
    },
  ];

  const n = $derived(game.s.tutorial);
  const step = $derived(n >= 0 && n < steps.length && (steps[n].when?.() ?? true) ? steps[n] : null);

  function go(to: number): void {
    game.g.tutorial = to >= steps.length ? -1 : to;
    game.bump();
  }
  $effect(() => {
    if (n >= 0 && steps[n]?.done?.()) go(n + 1);
  });
</script>

{#if step}
  {#key n}
    <aside bind:offsetHeight={size} class={['blatt', { compact }]} style:left="{left}px" style:bottom="{bottom}px">
      {#if !compact}<Kopf who="alma" size={54} />{/if}
      <div>
        <h3>{step.title}</h3>
        <p>{compact ? step.short : step.text}</p>
        <footer>
          {#if step.next}<button class="knopf schmal" onclick={() => go(n + 1)}>{step.next}</button>{/if}
          <span class="punkte" role="img" aria-label="Schritt {n + 1} von {steps.length}">{#each steps as _, i (i)}<i class={{ da: i <= n }}></i>{/each}</span>
        </footer>
      </div>
      <button class="weg" onclick={() => go(-1)} aria-label="Einweisung beenden" title="Einweisung beenden"><Icon name="zu" size={16} /></button>
    </aside>
  {/key}
{/if}

<style>
  aside {
    position: absolute;
    z-index: 12;
    display: flex;
    align-items: flex-start;
    gap: 12px;
    width: min(430px, calc(100vw - 24px));
    padding: 13px 34px 12px 13px;
    border-color: var(--magenta);
    box-shadow: var(--schatten), inset 4px 0 var(--magenta);
    animation: rein 0.35s cubic-bezier(0.2, 0.9, 0.3, 1);
  }
  @keyframes rein {
    from {
      transform: translateY(24px);
      opacity: 0;
    }
  }
  aside > div {
    flex: 1;
  }
  p {
    margin-top: 3px;
    line-height: 1.34;
  }
  footer {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-top: 9px;
  }
  .punkte {
    display: flex;
    gap: 5px;
  }
  .punkte i {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--strich);
  }
  .punkte .da {
    background: var(--magenta);
  }
  .weg {
    position: absolute;
    right: 4px;
    top: 4px;
    padding: 7px;
    border: 0;
    background: none;
    color: var(--ink-3);
  }
  .weg:hover {
    color: var(--ink);
  }
  .compact {
    width: auto;
    right: 12px;
    padding: 8px 36px 9px 14px;
    font-size: 15px;
  }
  .compact h3 {
    font-size: 16px;
  }
  .compact p {
    margin-top: 1px;
    line-height: 1.28;
  }
  .compact footer {
    margin-top: 6px;
  }
</style>
