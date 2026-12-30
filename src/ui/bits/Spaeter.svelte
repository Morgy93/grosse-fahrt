<script lang="ts">
  import { FEATURES, type FeatureId } from '../../sim/goals.ts';
  import Kopf from './Kopf.svelte';

  /** Platzhalter für einen Bereich, den es erst später im Spiel gibt. */
  let { feature }: { feature: FeatureId } = $props();
  const f = $derived(FEATURES.find((x) => x.id === feature)!);
</script>

<div class="spaeter">
  <Kopf who="alma" size={96} />
  <div>
    <h2>{f.name}</h2>
    <p>Das kommt {f.need}. Bis dahin halten wir den Schreibtisch frei.</p>
  </div>
</div>

<style>
  .spaeter {
    display: flex;
    align-items: center;
    gap: 22px;
    max-width: 560px;
    padding: 34px 24px 40px;
  }
  p {
    margin-top: 5px;
  }
</style>
