<script lang="ts">
  /** Waagerechte Balken, der größte füllt die Breite. Der Wert steht am Ende. */
  let { rows, format }: { rows: readonly { name: string; value: number; bad?: boolean }[]; format: (v: number) => string } = $props();
  const top = $derived(Math.max(1, ...rows.map((r) => Math.abs(r.value))));
</script>

<dl>
  {#each rows as r (r.name)}
    <dt>{r.name}</dt>
    <dd><i class={{ rot: r.bad }} style:width="calc((100% - 92px) * {Math.abs(r.value) / top})"></i><span>{format(r.value)}</span></dd>
  {/each}
</dl>

<style>
  dl {
    display: grid;
    grid-template-columns: minmax(104px, max-content) 1fr;
    align-items: center;
    gap: 7px 14px;
  }
  dt {
    line-height: 1.15;
  }
  dd {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  i {
    min-width: 2px;
    height: 14px;
    border-radius: 0 4px 4px 0;
    background: var(--ink);
  }
  .rot {
    background: var(--rot);
  }
  span {
    font-weight: 600;
    white-space: nowrap;
  }
</style>
