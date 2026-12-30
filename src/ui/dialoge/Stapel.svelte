<script lang="ts">
  import { game, type Sheet } from '../spiel.svelte.ts';
  import Brief from './Brief.svelte';
  import Ereignis from './Ereignis.svelte';
  import Gebiet from './Gebiet.svelte';
  import Jahresbericht from './Jahresbericht.svelte';
  import Kapitelschluss from './Kapitelschluss.svelte';
  import Neuerung from './Neuerung.svelte';
  import Schluss from './Schluss.svelte';
  import Stapellauf from './Stapellauf.svelte';
  import Zeitung from './Zeitung.svelte';

  /** Legt vor, was der Reihe nach auf den Schreibtisch kommt. */
  const top = $derived(game.sheets[0]);
  /** Frage und Folge gehören zusammen und bleiben im selben Fenster. */
  const key = (s: Sheet): string => (s.kind === 'ereignis' || s.kind === 'folge' ? `frage${s.id}` : s.kind === 'zeitung' ? `zeitung${s.news.id}` : s.kind === 'stapellauf' ? `lauf${s.ship}` : s.kind === 'neu' ? `neu${s.feature}` : s.kind === 'jahr' ? `jahr${s.year}` : s.kind === 'kapitel' ? `kapitel${s.n}` : s.kind);
</script>

{#if top}
  {#key key(top)}
    {#if top.kind === 'brief'}<Brief />
    {:else if top.kind === 'ereignis' || top.kind === 'folge'}<Ereignis sheet={top} />
    {:else if top.kind === 'zeitung'}<Zeitung news={top.news} />
    {:else if top.kind === 'neu'}<Neuerung id={top.feature} />
    {:else if top.kind === 'kapitel'}<Kapitelschluss n={top.n} />
    {:else if top.kind === 'gebiet'}<Gebiet zone={top.zone} />
    {:else if top.kind === 'jahr'}<Jahresbericht year={top.year} />
    {:else if top.kind === 'stapellauf'}<Stapellauf id={top.ship} />
    {:else}<Schluss />{/if}
  {/key}
{/if}
