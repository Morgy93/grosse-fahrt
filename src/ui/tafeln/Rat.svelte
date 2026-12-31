<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Captain } from '../../sim/types.ts';
  import Kopf from '../bits/Kopf.svelte';

  /** Was der Kapitän dazu meint. */
  let { cap, year, children }: { cap: Captain; year: number; children: Snippet } = $props();
</script>

<div class="rat">
  <Kopf captain={cap} {year} size={44} />
  <div>{@render children()}</div>
</div>

<style>
  .rat {
    display: flex;
    gap: 11px;
    align-items: flex-start;
    padding: 10px 14px;
    border-bottom: 1px solid var(--strich);
    background: var(--blatt-2);
    font-size: 15px;
    line-height: 1.32;
  }
  .rat :global(p + p) {
    margin-top: 5px;
  }
  .rat :global(.verweis) {
    white-space: nowrap;
  }
</style>
