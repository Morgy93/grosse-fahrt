<script lang="ts">
  import Bogen from '../bits/Bogen.svelte';
  import Handbuch from './Handbuch.svelte';
  import Kapitel from './Kapitel.svelte';
  import Nachrichten from './Nachrichten.svelte';
  import Zahlen from './Zahlen.svelte';
</script>

<Bogen title="Chronik" tabs={[{ id: 'kapitel', name: 'Etappen' }, { id: 'zahlen', name: 'Zahlen' }, { id: 'nachrichten', name: 'Nachrichten' }, { id: 'handbuch', name: 'Handbuch' }]}>
  {#snippet children(tab)}
    {#if tab === 'zahlen'}<Zahlen />{:else if tab === 'nachrichten'}<Nachrichten />{:else if tab === 'handbuch'}<Handbuch />{:else}<Kapitel />{/if}
  {/snippet}
</Bogen>
