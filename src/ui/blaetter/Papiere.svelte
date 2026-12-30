<script lang="ts">
  import { FLAGS, INSURANCE, insuranceCost, reflag } from '../../sim/finance.ts';
  import { today, yearNow } from '../../sim/market.ts';
  import { dailyCost } from '../../sim/voyage.ts';
  import { geld, spanne } from '../format.ts';
  import { game } from '../spiel.svelte.ts';

  const v = $derived.by(() => {
    const g = game.s;
    const c = g.companies[0];
    const run = g.ships.filter((s) => s.owner === 0).reduce((a, s) => a + dailyCost(g, s), 0) * 30.4;
    const wait = (g.cooldown.flagge ?? 0) - today(g);
    return {
      ins: c.insurance, flag: c.flag, wait, cost: INSURANCE.map((_, i) => insuranceCost(g, c, i as 0 | 1 | 2)),
      flags: FLAGS.map((o, i) => {
        const early = yearNow(g) < o.from;
        return { name: o.name, text: o.text, off: early || (wait > 0 && c.flag !== i), note: early ? `ab ${o.from}` : c.flag === i ? 'so fährst du jetzt' : `Betrieb rund ${geld((run * o.cost) / FLAGS[c.flag].cost)} statt ${geld(run)} im Monat` };
      }),
    };
  });
</script>

<section>
  <h2>Versicherung</h2>
  <p class="leise">Gilt für die ganze Flotte. Der Beitrag richtet sich nach dem Wert der Schiffe und nach deinem Ruf.</p>
  <div class="karten" role="radiogroup" aria-label="Versicherung">
    {#each INSURANCE as o, i (o.name)}
      <button role="radio" aria-checked={v.ins === i} onclick={() => game.act(() => { game.g.companies[0].insurance = i as 0 | 1 | 2; })}>
        <b>{o.name}</b>
        <span>{o.text}</span>
        <i>{v.cost[i] ? `${geld(v.cost[i])} im Monat` : 'kostenlos'}</i>
      </button>
    {/each}
  </div>
</section>
<section>
  <h2>Flagge am Heck</h2>
  <p class="leise">Wo die Schiffe registriert sind, entscheidet über Heuern und Vorschriften. Wechseln lässt sich das einmal im Jahr.</p>
  <div class="karten" role="radiogroup" aria-label="Flagge">
    {#each v.flags as o, i (o.name)}
      <button role="radio" aria-checked={v.flag === i} disabled={o.off} onclick={() => game.act(() => reflag(game.g, i as 0 | 1 | 2))}>
        <b>{o.name}</b>
        <span>{o.text}</span>
        <i>{o.note}</i>
      </button>
    {/each}
  </div>
  {#if v.wait > 0}<p class="klein leise">Der letzte Wechsel ist noch frisch. Der nächste geht in {spanne(v.wait)}.</p>{/if}
</section>

<style>
  section {
    padding: 20px 24px 22px;
  }
  section + section {
    border-top: 1px solid var(--strich);
  }
  .karten {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 12px;
    margin: 13px 0 8px;
  }
  button {
    display: flex;
    flex-direction: column;
    gap: 5px;
    padding: 12px 15px 13px;
    border: 1px solid var(--strich);
    border-radius: 3px;
    background: var(--blatt);
    text-align: left;
  }
  button:hover:not(:disabled) {
    border-color: var(--rahmen);
  }
  button:disabled {
    color: var(--ink-3);
  }
  [aria-checked='true'] {
    border-color: var(--magenta);
    background: var(--magenta-3);
    box-shadow: inset 0 0 0 1px var(--magenta);
  }
  b {
    font-size: 17px;
    font-weight: 680;
  }
  span {
    flex: 1;
    line-height: 1.3;
  }
  i {
    font-style: normal;
    font-weight: 620;
  }
  @media (max-width: 860px) {
    .karten {
      grid-template-columns: 1fr;
    }
    section {
      padding-inline: 14px;
    }
  }
</style>
