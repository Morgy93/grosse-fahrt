<script lang="ts">
  import type { Score } from '../../sim/goals.ts';
  import { zahl } from '../format.ts';

  /** Punkte einer Partie, aufgeschlüsselt. */
  let { score }: { score: Score } = $props();
  const rows = $derived([
    { name: 'Vermögen', v: score.worth },
    { name: 'Etappen', v: score.milestones },
    { name: 'Ansehen', v: score.rep },
    { name: 'Umwelt', v: score.eco },
    { name: 'Angelaufene Häfen', v: score.ports },
  ]);
</script>

<dl>
  {#each rows as r (r.name)}<div><dt>{r.name}</dt><dd>{zahl(r.v)}</dd></div>{/each}
  <div class="summe"><dt>Punkte</dt><dd>{zahl(score.total)}</dd></div>
</dl>

<style>
  div {
    display: flex;
    justify-content: space-between;
    gap: 20px;
    padding: 5px 0;
    border-bottom: 1px solid var(--strich);
  }
  dd {
    font-weight: 620;
  }
  .summe {
    border-top: 1px solid var(--rahmen);
    border-bottom: 0;
    font-size: 19px;
    font-weight: 700;
  }
  .summe dd {
    font-weight: 700;
  }
</style>
