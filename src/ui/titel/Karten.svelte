<script lang="ts" generics="T extends string | number">
  /** Auswahl aus wenigen Möglichkeiten mit einem Satz dazu. */
  let { value, options, pick, label }: { value: T; options: readonly { id: T; name: string; text: string }[]; pick: (v: T) => void; label: string } = $props();
</script>

<div class="karten" role="radiogroup" aria-label={label}>
  <p class="klein leise">{label}</p>
  {#each options as o (o.id)}
    <button type="button" role="radio" aria-checked={o.id === value} onclick={() => pick(o.id)}><b>{o.name}</b><span>{o.text}</span></button>
  {/each}
</div>

<style>
  .karten {
    display: grid;
  }
  p {
    margin-bottom: 5px;
  }
  button {
    display: grid;
    gap: 1px;
    margin-top: -1px;
    padding: 9px 12px 10px 38px;
    border: 1px solid var(--strich);
    background: radial-gradient(circle at 20px 21px, var(--blatt) 6px, var(--ink-3) 6.5px 7.5px, transparent 8px);
    text-align: left;
  }
  button:nth-of-type(1) {
    border-radius: 3px 3px 0 0;
  }
  button:last-child {
    border-radius: 0 0 3px 3px;
  }
  button:hover {
    background-color: var(--blatt-2);
  }
  button[aria-checked='true'] {
    position: relative;
    border-color: var(--magenta);
    background: radial-gradient(circle at 20px 21px, var(--magenta) 3.6px, var(--blatt) 4.2px 6px, var(--magenta) 6.5px 7.5px, transparent 8px) var(--magenta-3);
  }
  b {
    font-weight: 670;
  }
  span {
    color: var(--ink-2);
    font-size: 14.5px;
    line-height: 1.28;
  }
</style>
