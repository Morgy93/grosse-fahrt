<script lang="ts">
  import { PORTS, portName } from '../../sim/data/ports.ts';
  import { freeCapital, LEVELS, type NewGame } from '../../sim/game.ts';
  import type { GameState } from '../../sim/types.ts';
  import Wahl from '../bits/Wahl.svelte';
  import { geldKurz } from '../format.ts';
  import Firma from './Firma.svelte';
  import type { Firm } from './firma.ts';
  import Rahmen from './Rahmen.svelte';

  interface Props {
    firm: Firm;
    set: (f: Firm) => void;
    year: number;
    pick: (y: number) => void;
    back: () => void;
    start: (o: Pick<NewGame, 'home' | 'level' | 'capital'>) => void;
  }
  let { firm, set, year, pick, back, start }: Props = $props();
  let level = $state<GameState['level']>('normal');
  let capital = $state<0 | 1 | 2>(1);
  let home = $state('hamburg');

  const levels = (Object.keys(LEVELS) as GameState['level'][]).map((id) => ({ id, name: LEVELS[id].name, hint: LEVELS[id].text }));
  const ports = $derived(PORTS.map((p) => ({ id: p.id, name: portName(p, year) })).sort((a, b) => a.name.localeCompare(b.name, 'de')));
  const money = $derived(([0, 1, 2] as const).map((i) => ({ id: i, name: geldKurz(freeCapital(year, i)) })));
  const era = $derived(
    year < 1966 ? 'Stückgut, Sackkarren und jede Menge Hafenarbeiter' : year < 1973 ? 'Die ersten Kisten kommen, der Suezkanal ist zu' : year < 1980 ? 'Teures Öl und viel zu viele Tanker' : year < 1990 ? 'Flaute, Pleiten und billige Schiffe' : year < 2003 ? 'Die Welt handelt, die Schiffe wachsen' : year < 2009 ? 'Der größte Boom, den es je gab' : year < 2020 ? 'Überkapazitäten und strenge Abgasregeln' : 'Knappe Kisten und neue Antriebe',
  );
</script>

<Rahmen title="Freies Spiel" {back}>
  <p>Kein Skatblatt, keine Schulden, kein Schiff. Dafür Geld auf der Bank und alle Möglichkeiten von Anfang an.</p>
  <label class="jahr"><span>Startjahr<b>{year}</b></span><input type="range" min="1955" max="2025" value={year} oninput={(e) => pick(Number(e.currentTarget.value))} /><span class="klein leise">{era}</span></label>
  <div class="feld"><p class="klein leise">Startkapital</p><Wahl label="Startkapital" value={capital} options={money} pick={(x) => (capital = x)} /></div>
  <label class="feld"><span class="klein leise">Heimathafen</span><select class="eingabe" bind:value={home}>{#each ports as p (p.id)}<option value={p.id}>{p.name}</option>{/each}</select></label>
  <Firma {firm} {set} />
  <div class="feld"><p class="klein leise">Schwierigkeit</p><Wahl label="Schwierigkeit" value={level} options={levels} pick={(x) => (level = x)} /><p class="klein leise">{LEVELS[level].text}</p></div>
  {#snippet foot()}<button class="knopf haupt" onclick={() => start({ home, level, capital })}>Reederei gründen</button>{/snippet}
</Rahmen>

<style>
  .feld,
  .jahr {
    display: grid;
    gap: 5px;
  }
  .jahr span:first-child {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    color: var(--ink-2);
    font-size: 14px;
  }
  .jahr b {
    color: var(--ink);
    font: 700 34px/1 var(--stempel);
  }
</style>
