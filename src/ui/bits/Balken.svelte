<script lang="ts">
  let { part, second = 0, tone = '', height = 7, label = '' }: { part: number; second?: number; tone?: '' | 'gut' | 'mau' | 'schlecht' | 'wahl'; height?: number; label?: string } = $props();
  const w = (v: number): string => `${Math.min(100, Math.max(0, v * 100))}%`;
</script>

<div class="balken {tone}" style:height="{height}px" role="img" aria-label={label || `${Math.round(part * 100)} Prozent`}>
  <i style:width={w(part)}></i>
  {#if second > 0}<b style:left={w(part)} style:width={w(Math.min(second, 1 - part))}></b>{/if}
</div>

<style>
  .balken {
    position: relative;
    width: 100%;
    overflow: hidden;
    border-radius: 1px;
    background: var(--blatt-3);
  }
  i,
  b {
    position: absolute;
    inset-block: 0;
    left: 0;
    background: var(--ink);
    transition: width 0.25s;
  }
  b {
    background: var(--magenta);
  }
  .gut i {
    background: var(--gruen);
  }
  .mau i {
    background: var(--gelb);
  }
  .schlecht i {
    background: var(--rot);
  }
  .wahl i {
    background: var(--magenta);
  }
</style>
