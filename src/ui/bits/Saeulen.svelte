<script lang="ts">
  import { runde, striche } from './skala.ts';

  /** Säulen über der Zeit: schwarze Zahlen nach oben, rote nach unten. */
  let {
    values, titles, marks, format, height = 200, label,
  }: { values: readonly number[]; titles: readonly string[]; marks: readonly { i: number; text: string }[]; format: (v: number) => string; height?: number; label: string } = $props();

  let w = $state(600);
  let at = $state(-1);
  const LEFT = 78;
  const TOP = 10;
  const BOTTOM = 24;
  const v = $derived.by(() => {
    const ticks = striche(Math.min(0, ...values), Math.max(1, ...values));
    const [a, b] = [ticks[0], ticks[ticks.length - 1]];
    const Y = (x: number): number => TOP + (1 - (x - a) / (b - a)) * (height - TOP - BOTTOM);
    const slot = (w - LEFT) / Math.max(1, values.length);
    const bar = Math.max(1, Math.min(24, slot - 2));
    const zero = Y(0);
    const bars = values.map((x, i) => {
      const x0 = LEFT + slot * i + (slot - bar) / 2;
      const y = Y(x);
      const r = Math.min(4, bar / 2, Math.abs(y - zero));
      // Runde Ecken nur am Ende der Säule, an der Nulllinie steht sie glatt auf.
      const d = x >= 0
        ? `M${x0} ${zero}V${y + r}q0 ${-r} ${r} ${-r}h${bar - 2 * r}q${r} 0 ${r} ${r}V${zero}z`
        : `M${x0} ${zero}V${y - r}q0 ${r} ${r} ${r}h${bar - 2 * r}q${r} 0 ${r} ${-r}V${zero}z`;
      return { d, x: x0 + bar / 2, bad: x < 0 };
    });
    return { ticks, Y, bars, slot };
  });
  const move = (e: PointerEvent): void => {
    const x = e.clientX - (e.currentTarget as Element).getBoundingClientRect().left;
    const i = Math.floor((x - LEFT) / v.slot);
    at = i >= 0 && i < values.length ? i : -1;
  };
  const key = (e: KeyboardEvent): void => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    at = Math.min(values.length - 1, Math.max(0, (at < 0 ? values.length - 1 : at) + (e.key === 'ArrowLeft' ? -1 : 1)));
    e.preventDefault();
    e.stopPropagation();
  };
</script>

<div class="saeulen" bind:clientWidth={w}>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <svg width={w} {height} role="img" aria-label={label} tabindex="0" onpointermove={move} onpointerleave={() => (at = -1)} onkeydown={key} onblur={() => (at = -1)}>
    {#each v.ticks as t (t)}
      <line class={{ null: t === 0 }} x1={LEFT} x2={w} y1={v.Y(t)} y2={v.Y(t)} />
      <text x={LEFT - 9} y={v.Y(t) + 4.5} text-anchor="end">{runde(format(t))}</text>
    {/each}
    {#each marks as m (m.i)}<text x={v.bars[m.i]?.x ?? 0} y={height - 5} text-anchor="middle">{m.text}</text>{/each}
    {#each v.bars as b, i (i)}<path d={b.d} class={{ rot: b.bad, blass: at >= 0 && at !== i }} />{/each}
  </svg>
  {#if at >= 0 && v.bars[at]}
    <div class="tipp" style:left="{Math.min(w - 156, Math.max(0, v.bars[at].x - 78))}px"><b>{format(values[at])}</b> {titles[at]}</div>
  {/if}
</div>

<style>
  .saeulen {
    position: relative;
  }
  svg {
    display: block;
    overflow: visible;
    touch-action: pan-y;
  }
  svg:focus-visible {
    outline-offset: 6px;
  }
  line {
    stroke: var(--strich);
  }
  line.null {
    stroke: var(--ink-3);
  }
  text {
    fill: var(--ink-2);
    font-size: 14px;
  }
  path {
    fill: var(--ink);
  }
  path.rot {
    fill: var(--rot);
  }
  path.blass {
    opacity: 0.45;
  }
  .tipp {
    position: absolute;
    top: -8px;
    width: 156px;
    padding: 5px 9px 6px;
    border: 1px solid var(--rahmen);
    border-radius: 3px;
    background: var(--blatt);
    box-shadow: var(--schatten);
    font-size: 14px;
    line-height: 1.3;
    text-align: center;
    pointer-events: none;
  }
  .tipp b {
    display: block;
    font-size: 15.5px;
    font-weight: 680;
  }
</style>
