<script lang="ts">
  import { PORTS } from '../../sim/data/ports.ts';
  import { HOMES, LEVELS, type NewGame } from '../../sim/game.ts';
  import type { GameState } from '../../sim/types.ts';
  import Firma from './Firma.svelte';
  import type { Firm } from './firma.ts';
  import Karten from './Karten.svelte';
  import Rahmen from './Rahmen.svelte';

  interface Props {
    firm: Firm;
    set: (f: Firm) => void;
    ship: string;
    rename: (n: string) => void;
    back: () => void;
    start: (o: Pick<NewGame, 'home' | 'level'>) => void;
  }
  let { firm, set, ship, rename, back, start }: Props = $props();
  let home = $state(HOMES[0].port);
  let level = $state<GameState['level']>('normal');

  const homes = HOMES.map((h) => ({ id: h.port, name: PORTS.find((p) => p.id === h.port)!.name, text: h.text }));
  const levels = (Object.keys(LEVELS) as GameState['level'][]).map((id) => ({ id, name: LEVELS[id].name, text: LEVELS[id].text }));
</script>

<Rahmen title="Neue Reederei" {back}>
  <p>Januar 1955. In einer Kneipe am Hafen hast du mit einem Grand mit Vieren ein Küstenmotorschiff gewonnen. Rostig, aber es schwimmt.</p>
  <label>Es heißt<input class="eingabe" value={ship} oninput={(e) => rename(e.currentTarget.value)} maxlength="18" autocomplete="off" spellcheck="false" /></label>
  <Firma {firm} {set} />
  <Karten label="Heimathafen" value={home} options={homes} pick={(x) => (home = x)} />
  <Karten label="Schwierigkeit" value={level} options={levels} pick={(x) => (level = x)} />
  {#snippet foot()}<button class="knopf haupt" onclick={() => start({ home, level })}>Reederei gründen</button>{/snippet}
</Rahmen>

<style>
  p {
    line-height: 1.4;
  }
  label {
    margin-top: -10px;
    color: var(--ink-2);
    font-size: 14px;
  }
  .eingabe {
    margin-top: 3px;
    color: var(--ink);
    font-size: 17px;
  }
</style>
