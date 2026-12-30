<script lang="ts">
  import Fenster from '../bits/Fenster.svelte';
  import Wahl from '../bits/Wahl.svelte';
  import { game } from '../spiel.svelte.ts';
  import Einstellungen from './Einstellungen.svelte';
  import Impressum from './Impressum.svelte';
  import Staende from './Staende.svelte';

  let { close, page = 'staende' }: { close: () => void; page?: 'staende' | 'regeln' | 'ueber' } = $props();
  // svelte-ignore state_referenced_locally
  let tab = $state(page);
</script>

<Fenster title={game.on ? 'Pause' : tab === 'staende' ? 'Spielstände' : 'Einstellungen'} width={620} {close}>
  <div class="wahl"><Wahl label="Bereich" value={tab} options={[{ id: 'staende', name: 'Spielstände' }, { id: 'regeln', name: 'Einstellungen' }, { id: 'ueber', name: 'Über das Spiel' }]} pick={(x) => (tab = x)} /></div>
  <div class="seite">
    {#if tab === 'staende'}<Staende {close} />{:else if tab === 'regeln'}<Einstellungen />{:else}<Impressum />{/if}
  </div>
  {#snippet foot()}
    {#if game.on}
      <button class="knopf links" onclick={() => { close(); game.leave(); }}>Zum Titelbild</button>
      <button class="knopf haupt" onclick={close}>Weiterspielen</button>
    {:else}<button class="knopf haupt" onclick={close}>Fertig</button>{/if}
  {/snippet}
</Fenster>

<style>
  .wahl {
    padding: 14px 20px 0;
  }
  .seite {
    min-height: 300px;
  }
  .links {
    margin-right: auto;
  }
  @media (max-width: 560px) {
    .wahl {
      padding-inline: 14px;
    }
  }
</style>
