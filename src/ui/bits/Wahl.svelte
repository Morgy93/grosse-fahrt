<script lang="ts" generics="T extends string | number">
  /** Kleine Auswahl nebeneinanderliegender Möglichkeiten. */
  let { value, options, pick, label }: { value: T; options: readonly { id: T; name: string; hint?: string }[]; pick: (v: T) => void; label: string } = $props();
</script>

<div class="wahl" role="radiogroup" aria-label={label}>
  {#each options as o (o.id)}
    <button type="button" role="radio" aria-checked={o.id === value} title={o.hint} onclick={() => pick(o.id)}>{o.name}</button>
  {/each}
</div>

<style>
  .wahl {
    display: flex;
    border: 1px solid var(--rahmen);
    border-radius: 3px;
    overflow: hidden;
  }
  button {
    flex: 1;
    min-height: 34px;
    padding: 3px 8px;
    border: 0;
    border-left: 1px solid var(--strich);
    background: var(--blatt);
    font-weight: 600;
    line-height: 1.1;
  }
  button:first-child {
    border-left: 0;
  }
  button:hover {
    background: var(--blatt-3);
  }
  button[aria-checked='true'] {
    background: var(--ink);
    color: var(--blatt);
  }
  button:focus-visible {
    outline-offset: -3px;
  }
  @media (pointer: coarse) {
    button {
      min-height: 42px;
    }
  }
</style>
