<script lang="ts">
  import { PORTS, portName, type Zone } from '../../sim/data/ports.ts';
  import { portSize, yearNow } from '../../sim/market.ts';
  import Fenster from '../bits/Fenster.svelte';
  import Kopf from '../bits/Kopf.svelte';
  import { game } from '../spiel.svelte.ts';

  let { zone }: { zone: Zone } = $props();
  const v = $derived.by(() => {
    const g = game.s;
    const year = yearNow(g);
    const cap = g.captains.find((c) => c.owner === 0 && c.zone >= zone);
    const list = PORTS.map((p, i) => ({ name: portName(p, year), zone: p.zone, size: portSize(i, year) })).filter((p) => p.zone > game.zone && p.zone <= zone);
    return { cap: cap ? { ...cap } : undefined, year, n: list.length, names: list.sort((a, b) => b.size - a.size).slice(0, 7).map((p) => p.name) };
  });
</script>

<Fenster width={560} close={() => game.close()}>
  <div class="gebiet">
    {#if v.cap}<Kopf captain={v.cap} year={v.year} size={96} />{/if}
    <div>
      <p class="klein leise">{v.cap ? `${v.cap.name} hat das Patent` : 'Neues Patent'}</p>
      <h1>{zone === 3 ? 'Große Fahrt' : 'Mittlere Fahrt'}</h1>
      {#if zone === 3}
        <p>Jetzt steht uns die ganze Welt offen. {v.n} Häfen kommen dazu, darunter {v.names.slice(0, -1).join(', ')} und {v.names[v.names.length - 1]}. Durch Suez und Panama geht es gegen Gebühr, ums Kap umsonst, aber länger.</p>
      {:else}
        <p>Die Karte wird größer. {v.n} Häfen kommen dazu, darunter {v.names.slice(0, -1).join(', ')} und {v.names[v.names.length - 1]}. Die Wege sind länger, dafür zahlen die Leute auch mehr.</p>
      {/if}
      <p class="leise">Fahren darf dorthin nur, wer das Patent hat. Wer auf welchem Schiff sitzt, ist also ab jetzt wichtig.</p>
    </div>
  </div>
  {#snippet foot()}<button class="knopf haupt" onclick={() => game.close()}>Karte aufschlagen</button>{/snippet}
</Fenster>

<style>
  .gebiet {
    display: flex;
    gap: 20px;
    padding: 22px 24px;
  }
  h1 {
    margin: 2px 0 9px;
    font-size: 40px;
  }
  p {
    line-height: 1.42;
  }
  .leise:last-child {
    margin-top: 8px;
  }
  @media (max-width: 520px) {
    .gebiet {
      flex-direction: column;
      gap: 12px;
      padding: 16px 18px;
    }
  }
</style>
