<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import { game } from '../spiel.svelte.ts';
  import Icon from './Icon.svelte';

  /** Fenster über allem. Solange es offen ist, steht die Zeit. */
  let {
    close,
    title = '',
    width = 520,
    bare = false,
    children,
    foot,
  }: { close?: () => void; title?: string; width?: number; bare?: boolean; children: Snippet; foot?: Snippet } = $props();

  let el: HTMLDialogElement;
  onMount(() => {
    game.holds++;
    el.showModal();
    el.focus();
    return () => {
      game.holds--;
    };
  });
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<dialog
  bind:this={el}
  class={{ bare }}
  style:--breite="{width}px"
  aria-label={title || undefined}
  oncancel={(e) => {
    e.preventDefault();
    close?.();
  }}
  tabindex="-1"
  onclick={(e) => {
    if (e.target === el) close?.();
  }}
  onkeydown={(e) => {
    // Eingabetaste bestätigt, solange nicht gerade ein anderer Knopf gemeint ist.
    if (e.key !== 'Enter' || (e.target as HTMLElement).closest('button, a, select')) return;
    const main = el.querySelector<HTMLButtonElement>('.haupt:not(:disabled)');
    if (!main) return;
    e.preventDefault();
    main.click();
  }}
>
  <div class={bare ? 'inhalt' : 'inhalt blatt'}>
    {#if title && !bare}
      <header>
        <h2>{title}</h2>
        {#if close}<button class="symbolknopf" onclick={close} aria-label="Schließen"><Icon name="zu" /></button>{/if}
      </header>
    {/if}
    <div class="mitte rollt">{@render children()}</div>
    {#if foot}<footer>{@render foot()}</footer>{/if}
  </div>
</dialog>

<style>
  dialog {
    width: min(var(--breite), 100vw - 24px);
    max-width: none;
    max-height: calc(100dvh - 32px);
    padding: 0;
    border: 0;
    background: none;
    color: var(--ink);
    outline: none;
    overflow: visible;
  }
  dialog::backdrop {
    background: var(--schleier);
  }
  dialog[open] {
    animation: auf 0.22s cubic-bezier(0.2, 0.9, 0.3, 1);
  }
  dialog[open]::backdrop {
    animation: dunkel 0.22s;
  }
  @keyframes auf {
    from {
      transform: translateY(14px);
      opacity: 0;
    }
  }
  @keyframes dunkel {
    from {
      opacity: 0;
    }
  }
  .inhalt {
    display: flex;
    flex-direction: column;
    max-height: calc(100dvh - 32px);
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 8px 10px 20px;
    border-bottom: 1px solid var(--rahmen);
  }
  .mitte {
    flex: 1;
    min-height: 0;
  }
  footer {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 10px;
    padding: 12px 20px;
    border-top: 1px solid var(--strich);
  }
</style>
