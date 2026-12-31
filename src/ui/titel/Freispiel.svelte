<script lang="ts">
  import { freeCapital, type NewGame } from '../../sim/game.ts';
  import Wahl from '../bits/Wahl.svelte';
  import { geldKurz } from '../format.ts';
  import Firma from './Firma.svelte';
  import type { Firm } from './firma.ts';
  import Hafenwahl from './Hafenwahl.svelte';
  import Rahmen from './Rahmen.svelte';
  import Startjahr from './Startjahr.svelte';
  import { alsStart, vorgaben } from './vorgaben.ts';
  import Vorgaben from './Vorgaben.svelte';

  interface Props {
    firm: Firm;
    set: (f: Firm) => void;
    year: number;
    pick: (y: number) => void;
    back: () => void;
    start: (o: Pick<NewGame, 'home' | 'level' | 'capital' | 'difficulty' | 'goals' | 'years'>) => void;
  }
  let { firm, set, year, pick, back, start }: Props = $props();
  let capital = $state<0 | 1 | 2>(1);
  let home = $state('hamburg');
  let rules = $state.raw(vorgaben('', -1));

  const money = $derived(([0, 1, 2] as const).map((i) => ({ id: i, name: geldKurz(freeCapital(year, i)) })));
</script>

<Rahmen title="Freies Spiel" {back}>
  <p>Kein Skatblatt, keine Schulden, kein Schiff. Dafür Geld auf der Bank und alle Möglichkeiten von Anfang an.</p>
  <Startjahr {year} {pick} />
  <div class="feld"><p class="klein leise">Startkapital</p><Wahl label="Startkapital" value={capital} options={money} pick={(x) => (capital = x)} /></div>
  <Hafenwahl {year} {home} pick={(p) => (home = p)} />
  <Firma {firm} {set} />
  <Vorgaben v={rules} set={(v) => (rules = v)} {year} capital={freeCapital(year, capital)} />
  {#snippet foot()}<button class="knopf haupt" onclick={() => start({ home, capital, ...alsStart(rules, year, freeCapital(year, capital)) })}>Reederei gründen</button>{/snippet}
</Rahmen>

<style>
  .feld {
    display: grid;
    gap: 5px;
  }
</style>
