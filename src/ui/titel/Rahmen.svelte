<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icon from '../bits/Icon.svelte';

  /** Kopf, rollende Mitte und Knopf unten: Grundgerüst der Startseiten. */
  let { title, back, children, foot }: { title: string; back: () => void; children: Snippet; foot: Snippet } = $props();
</script>

<header>
  <button class="symbolknopf" onclick={back} aria-label="Zurück"><Icon name="links" /></button>
  <h2>{title}</h2>
</header>
<div class="mitte rollt">{@render children()}</div>
<footer>{@render foot()}</footer>

<style>
  header {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 7px 16px 7px 7px;
    border-bottom: 1px solid var(--rahmen);
  }
  h2 {
    font: 700 27px/1 var(--stempel);
  }
  .mitte {
    display: grid;
    gap: 20px;
    flex: 1;
    min-height: 0;
    padding: 16px 18px 20px;
  }
  footer {
    display: grid;
    padding: 12px 18px;
    border-top: 1px solid var(--strich);
  }
  footer > :global(.knopf) {
    min-height: 46px;
    font-size: 18px;
  }
</style>
