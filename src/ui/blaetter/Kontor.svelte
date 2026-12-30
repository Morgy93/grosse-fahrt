<script lang="ts">
  import { has } from '../../sim/goals.ts';
  import Bogen from '../bits/Bogen.svelte';
  import Spaeter from '../bits/Spaeter.svelte';
  import { game } from '../spiel.svelte.ts';
  import Bank from './Bank.svelte';
  import Boerse from './Boerse.svelte';
  import Haus from './Haus.svelte';
  import Kontore from './Kontore.svelte';
  import Papiere from './Papiere.svelte';

  const v = $derived.by(() => {
    const g = game.s;
    return { offices: has(g, 'kontore'), market: has(g, 'boerse'), n: g.companies[0].offices.length };
  });
</script>

<Bogen title="Kontor" tabs={[{ id: 'bank', name: 'Bank' }, { id: 'kontore', name: 'Kontore', n: v.n }, { id: 'papiere', name: 'Versicherung und Flagge' }, { id: 'boerse', name: 'Börse' }, { id: 'haus', name: 'Reederei' }]}>
  {#snippet children(tab)}
    {#if tab === 'kontore'}
      {#if v.offices}<Kontore />{:else}<Spaeter feature="kontore" />{/if}
    {:else if tab === 'papiere'}<Papiere />
    {:else if tab === 'boerse'}
      {#if v.market}<Boerse />{:else}<Spaeter feature="boerse" />{/if}
    {:else if tab === 'haus'}<Haus />
    {:else}<Bank />{/if}
  {/snippet}
</Bogen>
