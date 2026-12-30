<script lang="ts">
  import { closeLine, forecast, lineShips } from '../../sim/lines.ts';
  import Icon from '../bits/Icon.svelte';
  import Frage from '../dialoge/Frage.svelte';
  import { farbe, komma, monatJahr, plusminus, tage } from '../format.ts';
  import { game } from '../spiel.svelte.ts';
  import { hafen } from '../worte.ts';
  import Kurve from '../bits/Funke.svelte';

  let ending = $state(-1);
  const list = $derived.by(() => {
    const g = game.s;
    return g.lines
      .filter((l) => l.owner === 0)
      .map((l) => {
        const ships = lineShips(g, l);
        const f = forecast(g, 0, l.stops, ships, l.speed, l.id);
        const real = l.months.slice(-12);
        return { id: l.id, name: l.name, stops: l.stops.map((p) => hafen(g, p)), ships: ships.map((s) => ({ id: s.id, name: s.name })), since: l.since, f, months: l.months.slice(-24), real: real.length ? real.reduce((a, b) => a + b, 0) / real.length : null, load: f.load.length ? f.load.reduce((a, b) => a + b, 0) / f.load.length : 0 };
      });
  });
</script>

<div class="oben">
  <p>Eine Linie fährt feste Häfen im Kreis. Wer öfter fährt und in den Häfen ein Kontor hat, bekommt mehr Kunden.</p>
  <button class="knopf haupt" onclick={() => game.planLine()}><Icon name="plus" size={18} />Neue Linie planen</button>
</div>
{#if list.length}
  <ul>
    {#each list as l (l.id)}
      <li>
        <div class="was">
          <h3>{l.name}</h3>
          <p class="stopps klein">{#each l.stops as s, i (i)}{#if i}<Icon name="rechts" size={12} />{/if}{s}{/each}<Icon name="rechts" size={12} />{l.stops[0]}</p>
          <p class="klein leise">Seit {monatJahr(l.since)}. {#if l.ships.length}Es fahren {#each l.ships as s, i (s.id)}{i ? (i === l.ships.length - 1 ? ' und ' : ', ') : ''}<button class="verweis" onclick={() => game.select({ kind: 'ship', id: s.id }, { show: true })}>{s.name}</button>{/each}.{:else}<b class="minus">Kein Schiff zugeteilt.</b>{/if}</p>
        </div>
        <dl>
          <div><dt>Umlauf</dt><dd>{l.f.round ? tage(l.f.round) : 'ohne'}</dd></div>
          <div><dt>Abfahrten im Monat</dt><dd>{komma(l.f.perMonth)}</dd></div>
          <div><dt>Auslastung</dt><dd>{Math.round(l.load * 100)} %</dd></div>
          <div><dt>{l.real === null ? 'Erwartet im Monat' : 'Gewinn im Monat'}</dt><dd class={farbe(l.real ?? l.f.profit)}>{plusminus(l.real ?? l.f.profit, true)}</dd></div>
        </dl>
        {#if l.months.length > 2}<div class="funke"><Kurve values={l.months} /></div>{/if}
        <div class="tun">
          <button class="knopf schmal" onclick={() => game.planLine(l.id)}><Icon name="stift" size={16} />Bearbeiten</button>
          <button class="knopf schmal gefahr" onclick={() => (ending = l.id)}>Einstellen</button>
        </div>
      </li>
    {/each}
  </ul>
{:else}
  <p class="leer leise">Noch fährt nichts nach Plan. Gut geeignet sind zwei große Häfen, die sich gegenseitig etwas zu verkaufen haben.</p>
{/if}

{#if ending >= 0}
  <Frage title="Linie einstellen?" yes="Einstellen" no="Weiterfahren" danger close={() => (ending = -1)} act={() => { const id = ending; ending = -1; game.act(() => closeLine(game.g, id)); }}>
    <p>Die Schiffe warten danach im nächsten Hafen auf Order. Was schon an Bord ist, solltest du noch abliefern.</p>
  </Frage>
{/if}

<style>
  .oben {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 24px;
    padding: 14px 24px;
    border-bottom: 1px solid var(--strich);
  }
  .oben p {
    max-width: 620px;
  }
  .oben .knopf {
    flex: none;
  }
  li {
    display: grid;
    grid-template-columns: minmax(220px, 1fr) auto auto auto;
    align-items: center;
    gap: 10px 26px;
    padding: 14px 24px;
    border-bottom: 1px solid var(--strich);
  }
  .stopps {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px 5px;
    margin: 2px 0;
    font-weight: 560;
  }
  dl {
    display: flex;
    gap: 22px;
  }
  dt {
    color: var(--ink-3);
    font-size: 13px;
    line-height: 1.2;
  }
  dd {
    font-weight: 640;
    white-space: nowrap;
  }
  .funke {
    width: 120px;
  }
  .tun {
    display: flex;
    gap: 7px;
    grid-column: -2;
  }
  .leer {
    padding: 22px 24px;
  }
  @media (max-width: 1010px) {
    li {
      grid-template-columns: 1fr;
      padding-inline: 14px;
    }
    .tun {
      grid-column: 1;
    }
    dl {
      flex-wrap: wrap;
      gap: 8px 22px;
    }
    .oben {
      flex-direction: column;
      align-items: flex-start;
      gap: 12px;
      padding-inline: 14px;
    }
  }
</style>
