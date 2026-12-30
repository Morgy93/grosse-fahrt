<script lang="ts">
  import { geldKurz } from '../format.ts';

  /** Winzige Säulenreihe ohne Achsen: schwarze Zahlen nach oben, rote nach unten. */
  let { values, height = 34, label = 'Verlauf' }: { values: readonly number[]; height?: number; label?: string } = $props();
  const v = $derived.by(() => {
    const top = Math.max(1, ...values);
    const low = Math.min(0, ...values);
    const k = (height - 2) / (top - low);
    const zero = 1 + top * k;
    return { zero, bars: values.map((x) => ({ y: x >= 0 ? zero - x * k : zero, h: Math.max(1, Math.abs(x) * k), bad: x < 0 })) };
  });
  const step = $derived(100 / Math.max(12, values.length));
</script>

<svg viewBox="0 0 100 {height}" preserveAspectRatio="none" style:height="{height}px" role="img" aria-label="{label}, zuletzt {geldKurz(values[values.length - 1] ?? 0)}">
  <line x1="0" x2="100" y1={v.zero} y2={v.zero} />
  {#each v.bars as b, i (i)}<rect class={{ rot: b.bad }} x={i * step + step * 0.14} y={b.y} width={step * 0.72} height={b.h} />{/each}
</svg>

<style>
  svg {
    display: block;
    width: 100%;
  }
  rect {
    fill: var(--ink);
  }
  .rot {
    fill: var(--rot);
  }
  line {
    stroke: var(--strich);
    vector-effect: non-scaling-stroke;
  }
</style>
