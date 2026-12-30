<script lang="ts">
  import type { Snippet } from 'svelte';
  import { game } from '../spiel.svelte.ts';
  import Icon from './Icon.svelte';

  /** Großer Bogen über der Karte. Die Unterseiten stecken als Registerkarten oben am Papier. */
  let { title, tabs = [], kopf, children }: { title: string; tabs?: readonly { id: string; name: string; n?: number }[]; kopf?: Snippet<[string]>; children: Snippet<[string]> } = $props();
  const tab = $derived(tabs.some((t) => t.id === game.page) ? game.page : (tabs[0]?.id ?? ''));

  let bar = $state<HTMLDivElement>();
  $effect(() => {
    void tab;
    const b = bar?.querySelector<HTMLElement>('[aria-selected=true]');
    if (b && bar) bar.scrollLeft = b.offsetLeft - (bar.clientWidth - b.offsetWidth) / 2;
  });
</script>

<section class="bogen" aria-label={title}>
  {#if tabs.length > 1}
    <div class="register" role="tablist" aria-label={title} bind:this={bar}>
      {#each tabs as t (t.id)}
        <button role="tab" aria-selected={tab === t.id} onclick={() => (game.page = t.id)}>{t.name}{#if t.n}<i>{t.n}</i>{/if}</button>
      {/each}
    </div>
  {/if}
  <div class="blatt papier">
    <header>
      <h1>{title}</h1>
      <div class="rand">{@render kopf?.(tab)}</div>
      <button class="symbolknopf" onclick={() => game.go('karte')} aria-label="Zurück zur Karte" title="Zurück zur Karte (Esc)"><Icon name="zu" /></button>
    </header>
    {#key tab}<div class="rollt inhalt">{@render children(tab)}</div>{/key}
  </div>
</section>

<style>
  .bogen {
    position: absolute;
    z-index: 12;
    inset: calc(var(--leiste) + 14px) 14px 14px;
    display: flex;
    flex-direction: column;
    max-width: 1240px;
    margin-inline: auto;
    animation: hoch 0.26s cubic-bezier(0.2, 0.9, 0.3, 1);
  }
  @keyframes hoch {
    from {
      transform: translateY(26px);
      opacity: 0;
    }
  }
  .register {
    z-index: 1;
    display: flex;
    gap: 5px;
    padding: 0 16px;
    overflow-x: auto;
    scrollbar-width: none;
  }
  .register button {
    flex: none;
    display: flex;
    align-items: center;
    gap: 7px;
    min-height: 37px;
    margin-bottom: 4px;
    padding: 5px 17px 6px;
    border: 1px solid var(--rahmen);
    border-radius: 4px;
    background: var(--blatt-3);
    color: var(--ink-2);
    font-weight: 620;
  }
  .register button:hover {
    color: var(--ink);
  }
  .register button[aria-selected='true'] {
    margin-bottom: -1px;
    padding-bottom: 11px;
    border-bottom: 0;
    border-radius: 4px 4px 0 0;
    background: var(--blatt);
    color: var(--ink);
  }
  .register i {
    min-width: 19px;
    padding: 0 5px;
    border-radius: 9px;
    background: var(--ink-3);
    color: var(--blatt);
    font-size: 13px;
    font-style: normal;
    line-height: 19px;
    text-align: center;
  }
  .papier {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
  header {
    display: flex;
    align-items: center;
    gap: 22px;
    padding: 13px 10px 12px 24px;
    border-bottom: 1px solid var(--rahmen);
  }
  .rand {
    flex: 1;
    min-width: 0;
  }
  .inhalt {
    flex: 1;
    min-height: 0;
  }
  @media (max-width: 1010px) {
    .bogen {
      inset: var(--leiste) 0 58px;
    }
    .papier {
      border-inline: 0;
      border-radius: 0;
    }
    header {
      gap: 12px;
      padding: 9px 6px 9px 16px;
    }
    .register {
      padding: 6px 10px 0;
      background: var(--blatt-2);
    }
    .register button {
      padding-inline: 13px;
    }
  }
  @media (max-width: 600px) {
    h1 {
      font-size: 28px;
    }
  }
</style>
