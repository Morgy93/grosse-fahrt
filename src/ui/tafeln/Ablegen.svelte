<script lang="ts">
  import Icon from '../bits/Icon.svelte';
  import { geld, geldKurz, plusminus, tage } from '../format.ts';
  import { game, type OrderView } from '../spiel.svelte.ts';
  import { hafen } from '../worte.ts';
  import Fahrt from './Fahrt.svelte';

  /** Rechnung der geplanten Fahrt, für fremde Fracht wie für eigene Ware, und der Knopf zum Ablegen. */
  let { o, none = 'Wähle ein Ziel', compact = false }: { o: OrderView; none?: string; compact?: boolean } = $props();

  const v = $derived.by(() => {
    const { r, tone } = o;
    const sold = r.goods.filter((x) => x.to >= 0);
    const sum = (k: 'cost' | 'income'): number => sold.reduce((a, x) => a + x[k], 0);
    const est = r.est;
    const trip = est ? est.fuel + est.opex + est.fees + est.canal : 0;
    const bill = r.buys.reduce((a, x) => a + x.cost, 0);
    return {
      /** Zu viert nebeneinander passen nur kurze Beträge. */
      betrag: est && est.revenue > 0 ? geldKurz : geld,
      r, est, trip, tone, sold: sold.length > 0, cost: sum('cost'), income: sum('income'),
      color: tone === 'gut' ? 'plus' : tone === 'schlecht' ? 'minus' : '',
      details: est ? `Treibstoff ${geld(est.fuel)}, Schiff und Mannschaft ${geld(est.opex)}, Hafengeld ${geld(est.fees)}${est.canal ? `, Kanal ${geld(est.canal)}` : ''}` : '',
      /** Was nach dem Einkauf in der Kasse bleibt, falls es für die Reise nicht reicht. */
      short: bill > 0 && game.s.companies[0].cash - bill < trip ? Math.max(0, game.s.companies[0].cash - bill) : -1,
    };
  });
</script>

<footer class={{ compact }}>
  {#if !compact}<Fahrt {o} />{/if}
  {#if v.est}
    {#if v.r.stops.length > 1}
      <p class="weg klein">
        {#each v.r.stops as s, i (s)}{#if i}<Icon name="rechts" size={13} />{/if}<button class={['verweis', { jetzt: i === 0 }]} title="Zuerst hierhin" onclick={() => game.setDraft({ first: s })}>{hafen(game.g, s)}</button>{/each}
      </p>
    {/if}
    {#if v.sold}
      <dl class={['felder ware', { vier: v.est.revenue > 0 && !compact }]}>
        {#if !compact}
          <div><dt>Einkauf</dt><dd>{v.betrag(v.cost)}</dd></div>
          <div><dt>Erlös, etwa</dt><dd>{v.betrag(v.income)}</dd></div>
          {#if v.est.revenue > 0}<div><dt>Fracht</dt><dd>{v.betrag(v.est.revenue)}</dd></div>{/if}
          <div title={v.details}><dt>Reise</dt><dd>{v.betrag(v.trip)}</dd></div>
        {/if}
        <div><dt>Dauer</dt><dd>{tage(v.est.days)}</dd></div>
        <div><dt>Gewinn, etwa</dt><dd class={v.color}>{plusminus(v.r.profit, true)}</dd></div>
        <div class="ende"><dt>Am Tag</dt><dd class={v.color}>{plusminus(v.r.perDay, true)}</dd></div>
      </dl>
    {:else}
      <dl class="felder fracht">
        <div><dt>Dauer</dt><dd>{tage(v.est.days)}</dd></div>
        <div><dt>Fracht</dt><dd>{geldKurz(v.est.revenue)}</dd></div>
        <div title={v.details}><dt>Kosten</dt><dd>{geldKurz(v.trip)}</dd></div>
        <div><dt>Am Tag</dt><dd class={v.color}>{plusminus(v.r.perDay, true)}</dd></div>
      </dl>
    {/if}
    {#if v.est.late > 0.5}<p class="warnung klein"><Icon name="achtung" size={17} />Das wird {tage(Math.ceil(v.est.late))} zu spät. Je Tag gehen sechs Prozent der Fracht verloren.</p>{/if}
    {#if v.short >= 0}<p class="warnung klein"><Icon name="achtung" size={17} />Danach sind nur noch {geldKurz(v.short)} in der Kasse. Die Reise kostet mehr.</p>{/if}
    {#if v.r.why}<p class="warnung klein"><Icon name="achtung" size={17} />{v.r.why}</p>{/if}
  {/if}
  <div class="tun">
    <button class="knopf haupt" data-tour="ablegen" disabled={!v.r.stops.length || !!v.r.why} onclick={() => game.depart()}>
      {#if !v.r.stops.length}{none}{:else}{v.r.buys.length ? 'Kaufen, Kurs' : 'Ablegen nach'} {hafen(game.g, v.r.stops[0])}{/if}
    </button>
    <button class="knopf" title="Das Schiff bleibt liegen, und die Zeit läuft weiter" onclick={() => game.snooze(o.ship)}>Warten</button>
  </div>
</footer>

<style>
  footer {
    flex: none;
    border-top: 1px solid var(--rahmen);
    background: var(--blatt);
  }
  .compact .felder {
    border-top: 0;
  }
  .weg {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 3px;
    padding: 0 14px 8px;
  }
  .weg .jetzt {
    color: var(--ink);
    text-decoration: none;
  }
  .fracht {
    grid-template-columns: repeat(4, auto);
  }
  .ware {
    grid-template-columns: repeat(3, 1fr);
  }
  .ware.vier {
    grid-template-columns: repeat(4, auto);
  }
  .vier .ende {
    grid-column: span 2;
  }
  .warnung {
    display: flex;
    gap: 8px;
    padding: 8px 14px 0;
    color: var(--rot);
    font-weight: 560;
  }
  .tun {
    display: flex;
    gap: 8px;
    padding: 11px 14px 8px;
  }
  .tun .haupt {
    flex: 1;
    min-height: 44px;
    font-size: 17px;
  }
  @media (max-height: 460px) {
    .tun {
      padding-block: 5px;
    }
    .tun .haupt {
      min-height: 38px;
    }
  }
</style>
