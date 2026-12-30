<script lang="ts">
  import { runde, striche } from './skala.ts';

  export interface Kurve {
    name: string;
    values: readonly (number | null)[];
    /** Hervorgehoben, alle übrigen bleiben grau. */
    own?: boolean;
  }
  /** Linien über der Zeit mit Fadenkreuz. `titles` benennt jeden Messpunkt, `marks` beschriftet die Achse. */
  let {
    lines, titles, marks, format, height = 220, label,
  }: { lines: readonly Kurve[]; titles: readonly string[]; marks: readonly { i: number; text: string }[]; format: (v: number) => string; height?: number; label: string } = $props();

  let w = $state(600);
  let at = $state(-1);
  const n = $derived(titles.length);
  const LEFT = 78;
  const TOP = 10;
  const BOTTOM = 24;

  const v = $derived.by(() => {
    let lo = 0;
    let hi = 1;
    for (const l of lines) for (const x of l.values) if (x !== null) {
      lo = Math.min(lo, x);
      hi = Math.max(hi, x);
    }
    const ticks = striche(lo, hi);
    const [a, b] = [ticks[0], ticks[ticks.length - 1]];
    const right = w > 520 ? 138 : 12;
    const X = (i: number): number => LEFT + (n < 2 ? 0 : (i / (n - 1)) * (w - LEFT - right));
    const Y = (x: number): number => TOP + (1 - (x - a) / (b - a)) * (height - TOP - BOTTOM);
    const paths = lines.map((l) => {
      let d = '';
      let pen = false;
      l.values.forEach((x, i) => {
        if (x === null) pen = false;
        else {
          d += `${pen ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(x).toFixed(1)}`;
          pen = true;
        }
      });
      const last = l.values.findLastIndex((x) => x !== null);
      return { ...l, d, last, end: last >= 0 ? Y(l.values[last]!) : 0 };
    });
    // Namen am Linienende auseinanderrücken, bis sie sich nicht mehr überdecken.
    const names = paths.filter((p) => p.last === n - 1).sort((p, q) => p.end - q.end).map((p) => ({ name: p.name, own: p.own, from: p.end, y: p.end }));
    for (let pass = 0; pass < 12; pass++) {
      for (let i = 1; i < names.length; i++) {
        const gap = 17 - (names[i].y - names[i - 1].y);
        if (gap > 0) {
          names[i].y += gap / 2;
          names[i - 1].y -= gap / 2;
        }
      }
      for (const m of names) m.y = Math.min(height - BOTTOM, Math.max(TOP + 4, m.y));
    }
    return { ticks, X, Y, paths, names: right > 100 ? names : [], right };
  });
  const move = (e: PointerEvent): void => {
    const x = e.clientX - (e.currentTarget as Element).getBoundingClientRect().left;
    at = Math.min(n - 1, Math.max(0, Math.round(((x - LEFT) / (w - LEFT - v.right)) * (n - 1))));
  };
  const key = (e: KeyboardEvent): void => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    at = Math.min(n - 1, Math.max(0, (at < 0 ? n - 1 : at) + (e.key === 'ArrowLeft' ? -1 : 1)));
    e.preventDefault();
    e.stopPropagation();
  };
</script>

<div class="verlauf" bind:clientWidth={w}>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <svg width={w} {height} role="img" aria-label={label} tabindex="0" onpointermove={move} onpointerleave={() => (at = -1)} onkeydown={key} onblur={() => (at = -1)}>
    {#each v.ticks as t (t)}
      <line class={['raster', { null: t === 0 }]} x1={LEFT} x2={w - v.right} y1={v.Y(t)} y2={v.Y(t)} />
      <text x={LEFT - 9} y={v.Y(t) + 4.5} text-anchor="end">{runde(format(t))}</text>
    {/each}
    {#each marks as m (m.i)}<text x={v.X(m.i)} y={height - 5} text-anchor="middle">{m.text}</text>{/each}
    {#each v.paths as p (p.name)}{#if !p.own}<path d={p.d} />{/if}{/each}
    {#each v.paths as p (p.name)}
      {#if p.own}
        <path class="eigen" d={p.d} />
        {#if p.last >= 0}<circle class="eigen" cx={v.X(p.last)} cy={p.end} r="4.500" />{/if}
      {/if}
    {/each}
    {#each v.names as m (m.name)}
      <line class="faden" x1={w - v.right + 4} x2={w - v.right + 13} y1={m.from} y2={m.y} />
      <text class={['name', { eigen: m.own }]} x={w - v.right + 17} y={m.y + 4.5}>{m.name}</text>
    {/each}
    {#if at >= 0}
      <line class="kreuz" x1={v.X(at)} x2={v.X(at)} y1={TOP} y2={height - BOTTOM} />
      {#each v.paths as p (p.name)}{#if p.values[at] !== null && p.values[at] !== undefined}<circle class={{ eigen: p.own }} cx={v.X(at)} cy={v.Y(p.values[at]!)} r="4.500" />{/if}{/each}
    {/if}
  </svg>
  {#if at >= 0}
    <div class="tipp" style:left="{Math.min(w - 190, Math.max(0, v.X(at) + (v.X(at) > w * 0.55 ? -200 : 14)))}px">
      <p>{titles[at]}</p>
      {#each v.paths as p (p.name)}{#if p.values[at] !== null && p.values[at] !== undefined}<div class={{ eigen: p.own }}><b>{format(p.values[at]!)}</b><span>{p.name}</span></div>{/if}{/each}
    </div>
  {/if}
</div>

<style>
  .verlauf {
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
  .raster {
    stroke: var(--strich);
  }
  .raster.null {
    stroke: var(--ink-3);
  }
  text {
    fill: var(--ink-2);
    font-size: 14px;
  }
  .name.eigen {
    fill: var(--ink);
    font-weight: 700;
  }
  path {
    fill: none;
    stroke: var(--ink-3);
    stroke-width: 1.6;
    stroke-linejoin: round;
    stroke-linecap: round;
    opacity: 0.75;
  }
  path.eigen {
    stroke: var(--magenta);
    stroke-width: 2.4;
    opacity: 1;
  }
  circle {
    fill: var(--ink-3);
    stroke: var(--blatt);
    stroke-width: 2;
  }
  circle.eigen {
    fill: var(--magenta);
  }
  .faden {
    stroke: var(--ink-3);
    opacity: 0.6;
  }
  .kreuz {
    stroke: var(--ink-2);
  }
  .tipp {
    position: absolute;
    top: 6px;
    width: 190px;
    padding: 7px 11px 8px;
    border: 1px solid var(--rahmen);
    border-radius: 3px;
    background: var(--blatt);
    box-shadow: var(--schatten);
    font-size: 14px;
    line-height: 1.3;
    pointer-events: none;
  }
  .tipp p {
    color: var(--ink-2);
  }
  .tipp div {
    display: grid;
    margin-top: 3px;
    padding-left: 9px;
    border-left: 3px solid var(--ink-3);
  }
  .tipp .eigen {
    border-color: var(--magenta);
  }
  .tipp b {
    font-size: 15.5px;
    font-weight: 680;
  }
  .tipp span {
    color: var(--ink-2);
  }
</style>
