<script lang="ts">
  import { klang } from '../audio/klang.ts';
  import { prefs } from './einstellungen.svelte.ts';
  import { game } from './spiel.svelte.ts';
  import Spiel from './Spiel.svelte';
  import Titel from './Titel.svelte';

  $effect(() => {
    document.documentElement.dataset.theme = prefs.theme;
  });
  $effect(() => klang.lautstaerke(prefs.all.musik, prefs.all.ton));
  if (import.meta.env.DEV) Object.assign(window, { game, prefs, klang });
</script>

{#if game.on}<Spiel />{:else}<Titel />{/if}
