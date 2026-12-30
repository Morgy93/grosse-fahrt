<script lang="ts">
  import { CHAPTERS, MILESTONES } from '../../sim/goals.ts';
  import Fenster from '../bits/Fenster.svelte';
  import Icon from '../bits/Icon.svelte';
  import Kopf from '../bits/Kopf.svelte';
  import { monatJahr } from '../format.ts';
  import { game } from '../spiel.svelte.ts';

  let { n }: { n: number } = $props();
  const v = $derived.by(() => {
    const g = game.s;
    const list = (i: number): { id: string; name: string; task: string; day: number | undefined }[] => MILESTONES.filter((m) => m.chapter === i).map((m) => ({ id: m.id, name: m.name, task: m.task, day: g.milestones[m.id] }));
    const next = CHAPTERS.findIndex((_, i) => i !== n && list(i).some((m) => m.day === undefined));
    return { c: CHAPTERS[n], done: list(n), next: next < 0 ? null : { name: CHAPTERS[next].name, list: list(next).filter((m) => m.day === undefined) } };
  });
</script>

<Fenster width={600} close={() => game.close()}>
  <header>
    <span class="nummer">{n + 1}</span>
    <div>
      <p class="klein">Etappe geschafft</p>
      <h1>{v.c.name}</h1>
    </div>
  </header>
  <ul class="fertig">
    {#each v.done as m, i (m.id)}<li style:animation-delay="{0.15 + i * 0.13}s"><Icon name="haken" size={19} /><b>{m.name}</b>{#if m.day !== undefined}<span class="klein leise">{monatJahr(m.day)}</span>{/if}</li>{/each}
  </ul>
  <div class="alma"><Kopf who="alma" size={58} /><p>{v.c.done}</p></div>
  {#if v.next}
    <section>
      <p class="klein leise">Als Nächstes</p>
      <h2>{v.next.name}</h2>
      <ul>{#each v.next.list as m (m.id)}<li><Icon name="kreis" size={17} />{m.task}</li>{/each}</ul>
    </section>
  {/if}
  {#snippet foot()}<button class="knopf haupt" onclick={() => game.close()}>Weiter</button>{/snippet}
</Fenster>

<style>
  header {
    display: flex;
    align-items: center;
    gap: 20px;
    padding: 18px 24px 16px;
    background: var(--magenta);
    color: var(--auf-farbe);
  }
  .nummer {
    font: 700 88px/0.8 var(--stempel);
    animation: stempeln 0.4s cubic-bezier(0.3, 1.5, 0.5, 1);
  }
  h1 {
    font-size: 42px;
  }
  @keyframes stempeln {
    from {
      transform: scale(2.2) rotate(-14deg);
      opacity: 0;
    }
  }
  .fertig {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 4px 20px;
    padding: 16px 24px;
  }
  .fertig li {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--ink);
    animation: rein 0.3s backwards;
  }
  .fertig li > :global(svg) {
    color: var(--gruen);
  }
  @keyframes rein {
    from {
      transform: translateY(6px);
      opacity: 0;
    }
  }
  .alma {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 14px 24px;
    border-block: 1px solid var(--strich);
    background: var(--blatt-2);
    font-size: 17px;
    line-height: 1.4;
  }
  section {
    padding: 14px 24px 18px;
  }
  section li {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    margin-top: 4px;
  }
  section li > :global(svg) {
    margin-top: 3px;
    color: var(--ink-3);
  }
  @media (max-width: 520px) {
    .fertig {
      grid-template-columns: 1fr;
    }
    .nummer {
      font-size: 64px;
    }
    h1 {
      font-size: 34px;
    }
  }
</style>
