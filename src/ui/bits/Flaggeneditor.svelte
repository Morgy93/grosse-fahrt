<script lang="ts">
  import { FLAG_COLORS, HULL_COLORS, PATTERNS, SYMBOLS } from '../../lib/flag.ts';
  import type { Livery } from '../../sim/types.ts';
  import Flagge from './Flagge.svelte';
  import Icon from './Icon.svelte';

  let { livery, set, big = true }: { livery: Livery; set: (l: Livery) => void; big?: boolean } = $props();

  const FARBE: Record<string, string> = {
    '#b01116': 'Rot', '#d9481c': 'Zinnober', '#e8a20c': 'Ocker', '#f2d24b': 'Gelb', '#1f7a4d': 'Grün', '#0f7f8c': 'Türkis', '#1d3f72': 'Blau', '#4a2c6b': 'Violett', '#7a2a16': 'Rotbraun', '#1f2a33': 'Schwarz', '#8a9499': 'Grau', '#f6f1e4': 'Weiß',
    '#22303c': 'Schiefer', '#24506b': 'Stahlblau', '#2f5b4a': 'Tannengrün', '#6d2a22': 'Ochsenblut', '#8c3a1f': 'Rostrot', '#7a7466': 'Steingrau', '#e9e5da': 'Hell',
  };
  const pick = <T,>(l: readonly T[]): T => l[Math.floor(Math.random() * l.length)];
  function dice(): void {
    let a = pick(FLAG_COLORS);
    let b = pick(FLAG_COLORS);
    // Hell auf hell oder dunkel auf dunkel erkennt auf See niemand.
    const light = (c: string): number => parseInt(c.slice(1, 3), 16) * 0.3 + parseInt(c.slice(3, 5), 16) * 0.59 + parseInt(c.slice(5, 7), 16) * 0.11;
    for (let n = 0; n < 30 && Math.abs(light(a) - light(b)) < 70; n++) {
      a = pick(FLAG_COLORS);
      b = pick(FLAG_COLORS);
    }
    const pattern = Math.floor(Math.random() * PATTERNS.length);
    const under = pattern === 0 ? a : b;
    const c = pick(FLAG_COLORS.filter((x) => Math.abs(light(x) - light(under)) > 70));
    set({ pattern, a, b, c, symbol: Math.floor(Math.random() * SYMBOLS.length), hull: pick(HULL_COLORS) });
  }
</script>

{#snippet farben(name: string, key: 'a' | 'b' | 'c' | 'hull', list: readonly string[])}
  <fieldset>
    <legend>{name}</legend>
    <div class="farben">
      {#each list as f (f)}
        <button type="button" style:background={f} aria-label="{name}: {FARBE[f] ?? f}" title={FARBE[f]} aria-pressed={livery[key] === f} onclick={() => set({ ...livery, [key]: f })}></button>
      {/each}
    </div>
  </fieldset>
{/snippet}

<div class="editor">
  <div class="oben">
    {#if big}<Flagge {livery} width={180} />{/if}
    <button type="button" class="knopf schmal" onclick={dice}><Icon name="wuerfel" size={18} />Flagge würfeln</button>
  </div>
  <fieldset>
    <legend>Muster</legend>
    <div class="muster">
      {#each PATTERNS as p, i (p.name)}
        <button type="button" aria-label={p.name} title={p.name} aria-pressed={livery.pattern === i} onclick={() => set({ ...livery, pattern: i })}><Flagge livery={{ ...livery, pattern: i, symbol: 0 }} width={45} title={p.name} /></button>
      {/each}
    </div>
  </fieldset>
  <fieldset>
    <legend>Zeichen</legend>
    <div class="muster">
      {#each SYMBOLS as s, i (s.name)}
        <button type="button" aria-label={s.name} title={s.name} aria-pressed={livery.symbol === i} onclick={() => set({ ...livery, symbol: i })}>
          <svg width="30" height="30" viewBox="-54 -54 108 108" aria-hidden="true">{#if s.d}<path d={s.d} fill="currentColor" />{:else}<path d="M-34 -34L34 34M34 -34L-34 34" stroke="currentColor" stroke-width="6" />{/if}</svg>
        </button>
      {/each}
    </div>
  </fieldset>
  {@render farben('Farbe des Grundes', 'a', FLAG_COLORS)}
  {@render farben('Farbe von Muster und Aufbauten', 'b', FLAG_COLORS)}
  {@render farben('Farbe des Zeichens', 'c', FLAG_COLORS)}
  {@render farben('Farbe des Rumpfes', 'hull', HULL_COLORS)}
</div>

<style>
  .editor {
    display: grid;
    gap: 14px;
  }
  .oben {
    display: flex;
    align-items: flex-end;
    gap: 14px;
  }
  fieldset {
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    margin-bottom: 5px;
    padding: 0;
    color: var(--ink-2);
    font-size: 14px;
  }
  .muster,
  .farben {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .muster button {
    display: grid;
    place-items: center;
    min-width: 40px;
    height: 40px;
    padding: 0 5px;
    border: 1px solid transparent;
    border-radius: 3px;
    background: none;
  }
  .muster button:hover {
    background: var(--blatt-3);
  }
  .muster [aria-pressed='true'] {
    border-color: var(--magenta);
    background: var(--magenta-3);
  }
  .farben button {
    width: 30px;
    height: 30px;
    padding: 0;
    border: 1px solid rgb(20 30 38 / 0.35);
    border-radius: 3px;
  }
  .farben [aria-pressed='true'] {
    outline: 2px solid var(--magenta);
    outline-offset: 2px;
  }
</style>
