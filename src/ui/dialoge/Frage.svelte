<script lang="ts">
  import type { Snippet } from 'svelte';
  import Fenster from '../bits/Fenster.svelte';

  let { title, yes, no = 'Abbrechen', act, close, danger = false, disabled = false, width = 460, children }: { title: string; yes: string; no?: string; act: () => void; close: () => void; danger?: boolean; disabled?: boolean; width?: number; children: Snippet } = $props();
</script>

<Fenster {title} {close} {width}>
  <div class="text">{@render children()}</div>
  {#snippet foot()}
    <button class="knopf" onclick={close}>{no}</button>
    <button class="knopf {danger ? 'gefahr' : 'haupt'}" {disabled} onclick={act}>{yes}</button>
  {/snippet}
</Fenster>

<style>
  .text {
    padding: 16px 20px 18px;
  }
</style>
