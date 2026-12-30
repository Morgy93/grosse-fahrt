<script lang="ts">
  import { SCENARIOS } from '../../sim/data/scenarios.ts';
  import { LEVELS } from '../../sim/game.ts';
  import type { GameState } from '../../sim/types.ts';
  import Flagge from '../bits/Flagge.svelte';
  import Icon from '../bits/Icon.svelte';
  import Wahl from '../bits/Wahl.svelte';
  import { zahl } from '../format.ts';
  import { fame } from '../ruhm.ts';
  import Firma from './Firma.svelte';
  import type { Firm } from './firma.ts';
  import Rahmen from './Rahmen.svelte';

  interface Props {
    firm: Firm;
    set: (f: Firm) => void;
    plan: string;
    pick: (id: string) => void;
    back: () => void;
    start: (level: GameState['level']) => void;
  }
  let { firm, set, plan, pick, back, start }: Props = $props();
  let level = $state<GameState['level']>('normal');
  const best = fame();
  const levels = (Object.keys(LEVELS) as GameState['level'][]).map((id) => ({ id, name: LEVELS[id].name, hint: LEVELS[id].text }));
</script>

<Rahmen title="Szenarien" {back}>
  <ul>
    {#each SCENARIOS as s (s.id)}
      <li class={{ offen: s.id === plan }}>
        <button type="button" aria-expanded={s.id === plan} onclick={() => pick(s.id)}>
          <b>{s.name}</b><span class="klein leise">{s.span}</span>
          {#if best[s.id]?.won}<Icon name="haken" size={18} />{/if}
        </button>
        {#if s.id === plan}
          <div>
            <p>{s.text}</p>
            <ul class="ziele">{#each s.goals as z (z.text)}<li><Icon name="ziel" size={16} />{z.text}</li>{/each}</ul>
            {#if best[s.id]}<p class="klein ruhm"><Flagge livery={best[s.id].livery} width={27} />Bestes Ergebnis: {zahl(best[s.id].total)} Punkte, {best[s.id].firm}</p>{/if}
          </div>
        {/if}
      </li>
    {/each}
  </ul>
  <Firma {firm} {set} />
  <div class="stufe"><p class="klein leise">Schwierigkeit</p><Wahl label="Schwierigkeit" value={level} options={levels} pick={(x) => (level = x)} /><p class="klein leise">{LEVELS[level].text}</p></div>
  {#snippet foot()}<button class="knopf haupt" onclick={() => start(level)}>Antreten</button>{/snippet}
</Rahmen>

<style>
  li button {
    display: flex;
    align-items: baseline;
    gap: 10px;
    width: 100%;
    padding: 9px 4px;
    border: 0;
    border-top: 1px solid var(--strich);
    background: none;
    text-align: left;
  }
  li button b {
    flex: 1;
    font-size: 18px;
    font-weight: 670;
  }
  li button:hover b {
    color: var(--magenta);
  }
  li button :global(svg) {
    align-self: center;
    color: var(--gruen);
  }
  .offen {
    margin-inline: -18px;
    padding-inline: 18px;
    background: var(--magenta-3);
    box-shadow: inset 4px 0 var(--magenta);
  }
  .offen > div {
    display: grid;
    gap: 9px;
    padding: 0 4px 13px;
  }
  .ziele {
    font-weight: 620;
  }
  .ziele li {
    display: flex;
    align-items: center;
    gap: 7px;
  }
  .ziele :global(svg) {
    color: var(--magenta);
  }
  .ruhm {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .stufe {
    display: grid;
    gap: 5px;
  }
</style>
