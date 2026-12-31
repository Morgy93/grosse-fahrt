<script lang="ts">
  import { FEATURES, type FeatureId } from '../../sim/goals.ts';
  import Fenster from '../bits/Fenster.svelte';
  import Kopf from '../bits/Kopf.svelte';
  import { game, type Screen } from '../spiel.svelte.ts';

  /** Alma stellt vor, was jetzt neu dazukommt. */
  let { id }: { id: FeatureId } = $props();
  const f = $derived(FEATURES.find((x) => x.id === id)!);
  const WHERE: Record<FeatureId, [Screen, string]> = {
    handel: ['geschaeft', 'preise'], markt: ['markt', 'gebraucht'], kapitaene: ['flotte', ''], vertraege: ['geschaeft', 'vertraege'], kontore: ['kontor', 'kontore'], linien: ['geschaeft', 'linien'], werft: ['markt', 'werft'], boerse: ['kontor', 'boerse'],
  };
  function show(): void {
    // Erst nachsehen, dann schließen: Mit dem Fenster verschwindet auch `id`.
    const where = WHERE[id];
    const trade = id === 'handel';
    game.close();
    if (trade) game.learn();
    else game.go(...where);
  }
</script>

<Fenster width={500} close={() => game.close()}>
  <div class="neu">
    <Kopf who="alma" size={84} />
    <div>
      <p class="klein leise">Neu im Kontor</p>
      <h1>{f.name}</h1>
      <p>{f.text}</p>
    </div>
  </div>
  {#snippet foot()}
    <button class="knopf" onclick={() => game.close()}>Später</button>
    <button class="knopf haupt" onclick={show}>Zeig her</button>
  {/snippet}
</Fenster>

<style>
  .neu {
    display: flex;
    gap: 18px;
    padding: 20px 22px;
  }
  h1 {
    margin: 2px 0 9px;
  }
  p {
    line-height: 1.42;
  }
</style>
