<script lang="ts">
  import { openContracts } from '../../sim/contracts.ts';
  import { has } from '../../sim/goals.ts';
  import Bogen from '../bits/Bogen.svelte';
  import Spaeter from '../bits/Spaeter.svelte';
  import { game } from '../spiel.svelte.ts';
  import Frachtboerse from './Frachtboerse.svelte';
  import Linien from './Linien.svelte';
  import Preise from './Preise.svelte';
  import Vertraege from './Vertraege.svelte';

  const v = $derived.by(() => {
    const g = game.s;
    return { contracts: has(g, 'vertraege'), lines: has(g, 'linien'), trade: has(g, 'handel'), open: openContracts(g).length };
  });
</script>

<Bogen title="Fracht" tabs={[{ id: 'boerse', name: 'Frachtbörse' }, { id: 'vertraege', name: 'Verträge', n: v.open }, { id: 'linien', name: 'Linien' }, { id: 'preise', name: 'Warenpreise' }]}>
  {#snippet children(tab)}
    {#if tab === 'vertraege'}
      {#if v.contracts}<Vertraege />{:else}<Spaeter feature="vertraege" />{/if}
    {:else if tab === 'linien'}
      {#if v.lines}<Linien />{:else}<Spaeter feature="linien" />{/if}
    {:else if tab === 'preise'}
      {#if v.trade}<Preise />{:else}<Spaeter feature="handel" />{/if}
    {:else}<Frachtboerse />{/if}
  {/snippet}
</Bogen>
