<script lang="ts">
  import { inWords, tradeCapital } from '../../sim/data/aims.ts';
  import { PORT_INDEX } from '../../sim/data/ports.ts';
  import { tradeShip, type NewGame } from '../../sim/game.ts';
  import { zahl } from '../format.ts';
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
    ship: string;
    rename: (n: string) => void;
    back: () => void;
    start: (o: Pick<NewGame, 'home' | 'level' | 'difficulty' | 'goals' | 'years'>) => void;
  }
  let { firm, set, year, pick, ship, rename, back, start }: Props = $props();
  let home = $state('hamburg');
  let rules = $state.raw(vorgaben('worth1', 20));

  const capital = $derived(tradeCapital(year));
  const tdw = $derived(tradeShip(year, PORT_INDEX[home]).spec.tdw);
</script>

<Rahmen title="Auf eigene Rechnung" {back}>
  <p>Ein Frachter mit {zahl(tdw)} Tonnen, {inWords(capital)} auf dem Konto und alle Häfen offen. Du kaufst Ware, wo sie billig ist, und verkaufst sie, wo man sie braucht. Der Gewinn gehört dir, das Risiko auch.</p>
  <Startjahr {year} {pick} />
  <Hafenwahl {year} {home} pick={(p) => (home = p)} goods />
  <label class="feld"><span class="klein leise">Dein Schiff heißt</span><input class="eingabe" value={ship} oninput={(e) => rename(e.currentTarget.value)} maxlength="18" autocomplete="off" spellcheck="false" /></label>
  <Firma {firm} {set} />
  <Vorgaben v={rules} set={(v) => (rules = v)} {year} {capital} />
  {#snippet foot()}<button class="knopf haupt" onclick={() => start({ home, ...alsStart(rules, year, capital) })}>Leinen los</button>{/snippet}
</Rahmen>

<style>
  .feld {
    display: grid;
    gap: 5px;
  }
</style>
