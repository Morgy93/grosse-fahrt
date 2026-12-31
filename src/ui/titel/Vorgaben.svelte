<script lang="ts">
  import { aims } from '../../sim/data/aims.ts';
  import { difficultyOf, LEVEL_IDS, LEVELS, RULES, type Level } from '../../sim/data/levels.ts';
  import { lastYear } from '../../sim/game.ts';
  import Wahl from '../bits/Wahl.svelte';
  import { DAUER, type Vorgaben } from './vorgaben.ts';

  /** Ziel, Dauer und Schwierigkeit, auf Wunsch bis zum einzelnen Wert. */
  let { v, set, year, capital }: { v: Vorgaben; set: (v: Vorgaben) => void; year: number; capital: number } = $props();

  const groups = $derived(aims(year, capital));
  const levels: { id: Level; name: string; hint?: string }[] = [...LEVEL_IDS.map((id) => ({ id, name: LEVELS[id].name, hint: LEVELS[id].text })), { id: 'eigen', name: 'Eigene' }];
  // Wer noch nie selbst geregelt hat, beginnt mit den Werten der Stufe, die gerade gewählt war.
  const fresh = $derived(RULES.every((r) => v.werte[r.id] === 1));

  function level(id: Level): void {
    set({ ...v, level: id, werte: id === 'eigen' && fresh && v.level !== 'eigen' ? difficultyOf(v.level) : v.werte });
  }
  const percent = (x: number): string => `${Math.round(x * 100)}\u00a0%`;
</script>

<div class="ziel">
  <label><span class="klein leise">Ziel</span>
    <select class="eingabe" value={v.ziel} onchange={(e) => set({ ...v, ziel: e.currentTarget.value })}>
      <option value="">Ohne Ziel</option>
      {#each groups as g (g.name)}<optgroup label={g.name}>{#each g.list as z (z.id)}<option value={z.id}>{z.goal.text}</option>{/each}</optgroup>{/each}
    </select>
  </label>
  <label><span class="klein leise">Dauer</span>
    <select class="eingabe" value={v.jahre} onchange={(e) => set({ ...v, jahre: Number(e.currentTarget.value) })}>
      {#each DAUER as n (n)}<option value={n}>{n} Jahre, bis {year + n}</option>{/each}
      <option value={-1}>Bis Ende {lastYear(year)}</option>
      <option value={0}>Ohne Ende</option>
    </select>
  </label>
</div>
<div class="stufe">
  <p class="klein leise">Schwierigkeit</p>
  <Wahl label="Schwierigkeit" value={v.level} options={levels} pick={level} />
  {#if v.level === 'eigen'}
    <p class="klein leise">100 % ist jeweils der Wert der Stufe „{LEVELS.normal.name}“. <button type="button" class="verweis" onclick={() => set({ ...v, werte: difficultyOf('normal') })}>Alles auf 100 %</button></p>
    <div class="regler">
      {#each RULES as r (r.id)}
        <label>
          <span>{r.name}<b>{percent(v.werte[r.id])}</b></span>
          <input type="range" min={r.min} max={r.max} step="0.05" value={v.werte[r.id]} aria-valuetext={percent(v.werte[r.id])} oninput={(e) => set({ ...v, werte: { ...v.werte, [r.id]: Number(e.currentTarget.value) } })} />
          <small>{r.text}</small>
        </label>
      {/each}
    </div>
  {:else}
    <p class="klein leise">{LEVELS[v.level].text}</p>
  {/if}
</div>

<style>
  .ziel {
    display: grid;
    gap: 12px;
  }
  .ziel label,
  .stufe {
    display: grid;
    gap: 5px;
    min-width: 0;
  }
  select {
    width: 100%;
    text-overflow: ellipsis;
  }
  .regler {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 14px 22px;
    margin-top: 8px;
  }
  .regler label {
    display: grid;
    align-content: start;
    gap: 2px;
  }
  .regler span {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    font-weight: 620;
  }
  small {
    color: var(--ink-2);
    font-size: 14px;
    line-height: 1.25;
  }
  @media (max-width: 420px) {
    .regler {
      grid-template-columns: 1fr;
    }
  }
</style>
