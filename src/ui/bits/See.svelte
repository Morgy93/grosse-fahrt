<script lang="ts">
  import { onMount } from 'svelte';
  import type { SeaScene, Stage, Subject } from '../../scene/sea.ts';
  import type { Mood } from '../../scene/sky.ts';
  import { prefs } from '../einstellungen.svelte.ts';

  interface Props {
    stage: Stage;
    mood: Mood;
    subject: Subject;
    /** Rückt das Schiff aus der Mitte, als Anteil des Bildes. */
    shift?: readonly [number, number];
    pace?: number;
    turn?: number;
    zoom?: number;
    made?: (s: SeaScene) => void;
    tick?: (s: SeaScene) => void;
    failed?: () => void;
  }
  /** Fenster auf die See. Der Rechner zeichnet nur, solange es offen ist. */
  let { stage, mood, subject, shift = [0, 0], pace = 1, turn, zoom = 1, made, tick, failed }: Props = $props();

  let host: HTMLDivElement;
  let scene = $state.raw<SeaScene | null>(null);
  let there = $state(false);
  // Nur eine echte Änderung baut das Schiff neu.
  const key = $derived(JSON.stringify(subject));

  $effect(() => {
    scene?.setShip(JSON.parse(key) as Subject);
  });
  $effect(() => {
    if (scene) scene.goal = { hour: mood.hour, cloud: mood.cloud, wind: mood.wind, rain: mood.rain };
  });
  $effect(() => {
    if (!scene) return;
    [scene.shift.x, scene.shift.y] = shift;
    scene.pace = pace;
    scene.orbit.zoom = zoom;
  });

  onMount(() => {
    let id = 0;
    let gone = false;
    let mine: SeaScene | null = null;
    const begin = async (): Promise<void> => {
      const { SeaScene } = await import('../../scene/sea.ts');
      await document.fonts.load('750 40px "Sofia Sans Semi Condensed Variable"').catch(() => undefined);
      if (gone) return;
      const s = new SeaScene(host, { stage, mood: { ...mood }, calm: prefs.ruhig, small: prefs.all.sparsam });
      if (turn !== undefined) s.turn = turn;
      mine = s;
      scene = s;
      made?.(s);
      const loop = (now: number): void => {
        id = requestAnimationFrame(loop);
        s.frame(now);
        tick?.(s);
        there = true;
      };
      id = requestAnimationFrame(loop);
    };
    begin().catch(() => failed?.());
    return () => {
      gone = true;
      cancelAnimationFrame(id);
      scene = null;
      mine?.dispose();
    };
  });
</script>

<div class={['see', { there, nacht: mood.hour > 20 || mood.hour < 5 }]} bind:this={host}></div>

<style>
  .see {
    position: absolute;
    inset: 0;
    background: linear-gradient(#a9c3cb, #f3dcc0 37%, #8fb0b5 37.2%, #2f5a69);
    cursor: grab;
  }
  .see:active {
    cursor: grabbing;
  }
  .nacht {
    background: linear-gradient(#0f1d2c, #1c3145 37%, #14293a 37.2%, #0a1820);
  }
  .see > :global(canvas) {
    opacity: 0;
    transition: opacity 0.5s;
  }
  .there > :global(canvas) {
    opacity: 1;
  }
</style>
