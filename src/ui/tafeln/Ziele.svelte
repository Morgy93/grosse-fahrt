<script lang="ts">
  import { hasEnd } from '../../sim/game.ts';
  import { CHAPTERS, MILESTONES, progressOf } from '../../sim/goals.ts';
  import { today } from '../../sim/market.ts';
  import Balken from '../bits/Balken.svelte';
  import Icon from '../bits/Icon.svelte';
  import { spanne } from '../format.ts';
  import { game } from '../spiel.svelte.ts';

  let open = $state(true);
  const v = $derived.by(() => {
    const g = game.s;
    if (g.goals.length) return { title: hasEnd(g) ? `Noch ${spanne(Math.max(0, g.endDay - today(g)))}` : 'Dein Ziel', list: g.goals.map((x) => ({ text: x.text, ...progressOf(g, x), ziel: true })) };
    const done = (id: string): boolean => g.milestones[id] !== undefined;
    const n = CHAPTERS.findIndex((_, i) => MILESTONES.some((m) => m.chapter === i && !done(m.id)));
    if (n < 0 || g.mode === 'frei' || g.mode === 'handel') return null;
    return { title: CHAPTERS[n].name, list: MILESTONES.filter((m) => m.chapter === n).map((m) => ({ text: m.task, done: done(m.id), part: 0, ziel: false })) };
  });
</script>

{#if v}
  <section class="blatt">
    <button aria-expanded={open} onclick={() => (open = !open)}>
      <b>{v.title}</b>
      <Icon name={open ? 'runter' : 'hoch'} size={16} />
    </button>
    {#if open}
      <ul>
        {#each v.list as z, i (i)}
          <li class={{ fertig: z.done }}>
            <Icon name={z.done ? 'haken' : 'kreis'} size={17} />
            <span>{z.text}{#if z.ziel && !z.done}<Balken part={z.part} height={3} tone="wahl" />{/if}</span>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
{/if}

<style>
  section {
    flex: none;
  }
  button {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    padding: 7px 10px 7px 12px;
    border: 0;
    background: none;
    text-align: left;
  }
  b {
    font: 640 20px/1.1 var(--stempel);
  }
  ul {
    padding: 0 12px 9px;
  }
  li {
    display: flex;
    gap: 7px;
    padding: 2.5px 0;
    font-size: 14.5px;
    line-height: 1.28;
  }
  li span {
    flex: 1;
  }
  .fertig {
    color: var(--gruen);
  }
</style>
