<script lang="ts">
  import { PEOPLE, portrait, type Face } from '../../lib/portrait.ts';
  import type { Captain } from '../../sim/types.ts';

  let { who, captain, year = 1955, size = 56 }: { who?: keyof typeof PEOPLE; captain?: Captain; year?: number; size?: number } = $props();
  // Zehn Jahre genügen als Raster, damit nicht jeden Tag neu gezeichnet wird.
  const age = $derived(captain ? Math.floor((year - captain.born) / 5) * 5 : 0);
  const face = $derived<Face>(who ? PEOPLE[who] : captain?.face === 4711 ? { ...PEOPLE.onno, age, ...(age > 56 ? { tone: 6 } : age > 47 ? { tone: 5 } : {}) } : { seed: captain?.face ?? 1, female: captain?.female ?? false, age });
  const parts = $derived(portrait(face));
</script>

<svg width={size} height={size * 1.1} viewBox="0 0 100 110" aria-hidden="true">
  {#each parts as p, i (i)}
    <path d={p.d} fill={p.fill ?? 'none'} stroke={p.line} stroke-width={p.w} stroke-linecap="round" stroke-linejoin="round" />
  {/each}
</svg>

<style>
  svg {
    display: block;
    flex: none;
    outline: 1px solid rgb(20 30 38 / 0.5);
    outline-offset: -1px;
  }
</style>
