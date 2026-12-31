<script lang="ts">
  import { GOODS, goodName } from '../../sim/data/goods.ts';
  import { PORT_INDEX, PORTS, portName } from '../../sim/data/ports.ts';
  import { tradesNow } from '../../sim/market.ts';

  /** Heimathafen aus allen 72 Häfen. Mit `goods` steht darunter, womit dort gehandelt wird. */
  let { year, home, pick, goods = false }: { year: number; home: string; pick: (id: string) => void; goods?: boolean } = $props();

  const ports = $derived(PORTS.map((p) => ({ id: p.id, name: portName(p, year) })).sort((a, b) => a.name.localeCompare(b.name, 'de')));
  const list = $derived.by(() => {
    const l = tradesNow(PORT_INDEX[home], year).filter((t) => !['A', 'G', 'T'].includes(GOODS[t.good].cls));
    const names = (dir: number): string => l.filter((t) => t.dir === dir).map((t) => goodName(GOODS[t.good], year)).join(', ');
    return { sells: names(1), wants: names(-1) };
  });
</script>

<label><span class="klein leise">Heimathafen</span><select class="eingabe" value={home} onchange={(e) => pick(e.currentTarget.value)}>{#each ports as p (p.id)}<option value={p.id}>{p.name}</option>{/each}</select></label>
{#if goods}
  <dl class="klein">
    <dt>Verkauft</dt><dd>{list.sells || 'nichts, was dein Frachter laden kann. Du fängst mit fremder Fracht an oder fährst leer los.'}</dd>
    {#if list.wants}<dt>Sucht</dt><dd>{list.wants}</dd>{/if}
  </dl>
{/if}

<style>
  label {
    display: grid;
    gap: 5px;
  }
  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 3px 10px;
    margin-top: -12px;
    line-height: 1.3;
  }
  dt {
    color: var(--ink-2);
  }
</style>
