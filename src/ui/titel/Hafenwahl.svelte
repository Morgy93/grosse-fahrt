<script lang="ts">
  import { PORTS, portName } from '../../sim/data/ports.ts';

  /** Heimathafen aus allen 72 Häfen. */
  let { year, home, pick }: { year: number; home: string; pick: (id: string) => void } = $props();

  const ports = $derived(PORTS.map((p) => ({ id: p.id, name: portName(p, year) })).sort((a, b) => a.name.localeCompare(b.name, 'de')));
</script>

<label><span class="klein leise">Heimathafen</span><select class="eingabe" value={home} onchange={(e) => pick(e.currentTarget.value)}>{#each ports as p (p.id)}<option value={p.id}>{p.name}</option>{/each}</select></label>

<style>
  label {
    display: grid;
    gap: 5px;
  }
</style>
