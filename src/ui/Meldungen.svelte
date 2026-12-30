<script lang="ts">
  import { game } from './spiel.svelte.ts';
  import Icon from './bits/Icon.svelte';

  interface Props {
    left?: number;
    /** Unter null heißt: oben statt unten. */
    bottom?: number;
    max?: number;
    /** Kein Platz. Neuigkeiten warten, nur Antworten auf einen Handgriff kommen durch. */
    tight?: boolean;
  }
  let { left = 12, bottom = 14, max = 3, tight = false }: Props = $props();
  const list = $derived(game.toasts.filter((t) => !tight || !t.patient).slice(-max));

  /** Räumt eine Meldung weg, sobald sie lange genug zu sehen war. Verdrängte kommen nicht noch einmal. */
  const shown = new Set<number>();
  const fade = (id: number, chars: number) => () => {
    if (shown.has(id)) return;
    shown.add(id);
    setTimeout(() => {
      shown.delete(id);
      game.dismiss(id);
    }, 5200 + chars * 32);
  };
</script>

<div class="meldungen" style:left="{left}px" style:bottom={bottom < 0 ? undefined : `${bottom}px`} style:top={bottom < 0 ? 'calc(var(--leiste) + 12px)' : undefined} aria-live="polite">
  {#each list as t (t.id)}
    <div class="blatt {t.tone < 0 ? 'schlecht' : t.tone > 0 ? 'gut' : ''}" {@attach fade(t.id, t.text.length)}>
      <button
        class="inhalt"
        onclick={() => {
          if (t.ship >= 0 && game.g.ships.some((s) => s.id === t.ship && s.owner === 0)) game.select({ kind: 'ship', id: t.ship }, { show: true });
          else if (t.port >= 0) game.select({ kind: 'port', index: t.port }, { show: true });
          game.dismiss(t.id);
        }}
      >
        <b>{t.title}</b>
        {#if t.text}<span>{t.text}</span>{/if}
      </button>
      <button class="weg" onclick={() => game.dismiss(t.id)} aria-label="Meldung schließen"><Icon name="zu" size={15} /></button>
    </div>
  {/each}
</div>

<style>
  .meldungen {
    position: absolute;
    z-index: 25;
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: min(340px, calc(100vw - 24px));
    pointer-events: none;
  }
  .blatt {
    display: flex;
    align-items: flex-start;
    border-left-width: 5px;
    border-left-color: var(--ink-3);
    pointer-events: auto;
    animation: rein 0.3s cubic-bezier(0.2, 0.9, 0.3, 1);
  }
  .gut {
    border-left-color: var(--gruen);
  }
  .schlecht {
    border-left-color: var(--rot);
  }
  @keyframes rein {
    from {
      transform: translateX(-24px);
      opacity: 0;
    }
  }
  .inhalt {
    flex: 1;
    padding: 7px 0 9px 11px;
    border: 0;
    background: none;
    text-align: left;
  }
  .inhalt b {
    display: block;
    font-size: 16px;
    font-weight: 670;
    line-height: 1.25;
  }
  .inhalt span {
    display: block;
    margin-top: 1px;
    color: var(--ink-2);
    font-size: 14.5px;
    line-height: 1.28;
  }
  .weg {
    padding: 9px;
    border: 0;
    background: none;
    color: var(--ink-3);
  }
  .weg:hover {
    color: var(--ink);
  }
</style>
