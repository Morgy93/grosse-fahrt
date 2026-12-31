<script lang="ts">
  import { untrack } from 'svelte';
  import { SCENARIOS } from '../../sim/data/scenarios.ts';
  import { netWorth } from '../../sim/finance.ts';
  import { playOn } from '../../sim/game.ts';
  import { progressOf, scoreOf } from '../../sim/goals.ts';
  import { today, yearNow } from '../../sim/market.ts';
  import Fenster from '../bits/Fenster.svelte';
  import Flagge from '../bits/Flagge.svelte';
  import Icon from '../bits/Icon.svelte';
  import Wertung from '../bits/Wertung.svelte';
  import { geldKurz, zahl } from '../format.ts';
  import { note } from '../ruhm.ts';
  import { game } from '../spiel.svelte.ts';

  const v = $derived.by(() => {
    const g = game.s;
    const score = scoreOf(g);
    const c = g.companies[0];
    const broke = g.over === 2 && c.cash < 0 && today(g) < g.endDay;
    return {
      won: g.over === 1, broke, score, text: g.overText, firm: c.name, livery: { ...c.livery }, from: Math.floor(g.startDay / 365.25 + 1955), to: Math.floor(yearNow(g)), plan: SCENARIOS.find((s) => s.id === g.mode)?.name ?? (g.mode === 'handel' ? 'Auf eigene Rechnung' : ''), goals: g.goals.map((x) => ({ text: x.text, done: progressOf(g, x).done })),
      tiles: [
        { name: 'Vermögen', v: geldKurz(netWorth(g, 0)) },
        { name: 'Schiffe', v: zahl(g.ships.filter((s) => s.owner === 0).length) },
        { name: 'Ladungen', v: zahl(g.totals.deliveries) },
        { name: 'Seemeilen', v: zahl(g.totals.nm) },
      ],
    };
  });
  untrack(() => note(game.g));

  function on(): void {
    playOn(game.g);
    game.close();
  }
</script>

<Fenster width={620}>
  <header>
    <Flagge livery={v.livery} width={96} />
    <div>
      <p class="klein">{v.firm}, {v.from} bis {v.to}{v.plan ? `, ${v.plan}` : ''}</p>
      <h1>{v.broke ? 'Zahlungsunfähig' : v.goals.length ? (v.won ? 'Geschafft' : 'Nicht geschafft') : v.score.rank.name}</h1>
    </div>
  </header>
  {#if v.text || v.goals.length}<div class="text">
    {#if v.text}<p>{v.text}</p>{/if}
    {#if v.goals.length}<ul>{#each v.goals as z (z.text)}<li class={{ ja: z.done }}><Icon name={z.done ? 'haken' : 'zu'} size={18} />{z.text}</li>{/each}</ul>{/if}
  </div>{/if}
  <dl class="felder vier">{#each v.tiles as t (t.name)}<div><dt>{t.name}</dt><dd>{t.v}</dd></div>{/each}</dl>
  {#if !v.broke}
    <div class="text punkte"><Wertung score={v.score} />{#if v.goals.length}<p class="rang">Damit bist du: <b>{v.score.rank.name}</b></p>{/if}</div>
  {/if}
  {#snippet foot()}
    <button class="knopf" onclick={() => game.leave()}>Zum Titelbild</button>
    {#if !v.broke}<button class="knopf haupt" onclick={on}>Weiterfahren ohne Ziel</button>{/if}
  {/snippet}
</Fenster>

<style>
  header {
    display: flex;
    align-items: center;
    gap: 20px;
    padding: 20px 24px;
    background: var(--ink);
    color: var(--blatt);
  }
  h1 {
    margin-top: 3px;
    font-size: clamp(32px, 7vw, 46px);
  }
  .text {
    padding: 16px 24px;
    font-size: 17.5px;
    line-height: 1.42;
  }
  ul {
    margin-top: 10px;
  }
  li {
    display: flex;
    align-items: center;
    gap: 9px;
    color: var(--ink-2);
  }
  li > :global(svg) {
    color: var(--rot);
  }
  .ja {
    color: var(--ink);
  }
  .ja > :global(svg) {
    color: var(--gruen);
  }
  .punkte {
    font-size: 16px;
  }
  .rang {
    margin-top: 8px;
  }
</style>
