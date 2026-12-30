<script lang="ts">
  import { FLAG_H, FLAG_W, flagShapes } from '../../lib/flag.ts';
  import type { Livery } from '../../sim/types.ts';

  let { livery, width = 42, title = '' }: { livery: Livery; width?: number; title?: string } = $props();
  const shapes = $derived(flagShapes(livery));
</script>

<svg {width} height={(width * FLAG_H) / FLAG_W} viewBox="0 0 {FLAG_W} {FLAG_H}" role="img" aria-label={title || 'Hausflagge'}>
  {#each shapes as p, i (i)}
    <path d={p.d} fill={p.fill} transform={p.s ? `translate(${p.x ?? 0} ${p.y ?? 0}) scale(${p.s})` : undefined} />
  {/each}
</svg>

<style>
  svg {
    display: block;
    flex: none;
    outline: 1px solid rgb(20 30 38 / 0.35);
    outline-offset: -1px;
  }
</style>
