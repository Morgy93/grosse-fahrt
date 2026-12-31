<script lang="ts">
  import { GOODS, goodName } from '../../sim/data/goods.ts';
  import { PORTS } from '../../sim/data/ports.ts';
  import { runningContracts, deliverSupply } from '../../sim/contracts.ts';
  import { buyQuote, carries, freeSpace, knownPrice, officeAt, portPrice, sellQuote, today, tradesNow, yearNow } from '../../sim/market.ts';
  import { portDistance } from '../../sim/routes.ts';
  import { buyGoods, buyMax, dealFor, dealsFrom, freshness, ownLots, sellGoods, storeGoods, unstoreGoods } from '../../sim/trade.ts';
  import { maskOf, shipById, whyNot } from '../../sim/voyage.ts';
  import { farbe, geld, geldKurz, plusminus, tage, tagen, zahl } from '../format.ts';
  import { game } from '../spiel.svelte.ts';
  import { hafen } from '../worte.ts';

  let { id }: { id: number } = $props();
  let open = $state(-1);
  let part = $state(1);

  const v = $derived.by(() => {
    const g = game.s;
    const s = shipById(g, id)!;
    const year = yearNow(g);
    const now = today(g);
    const mask = maskOf(g, s);
    /** Wo es zuletzt mehr gab: höchster bekannter Preis in erreichbaren Häfen. */
    const best = (good: number): { port: number; price: number; age: number; nm: number }[] =>
      PORTS.map((_, port) => ({ port, k: port === s.port ? null : knownPrice(g, port, good) }))
        .filter((x) => x.k && !whyNot(g, s, x.port) && tradesNow(x.port, year).some((t) => t.good === good && t.dir < 0))
        .map((x) => ({ port: x.port, price: x.k!.price, age: x.k!.age, nm: portDistance(s.port, x.port, mask) }))
        .filter((x) => Number.isFinite(x.nm))
        .sort((a, b) => b.price - a.price)
        .slice(0, 3);
    const office = officeAt(g.companies[0], s.port);
    const deals = dealsFrom(g, s);
    return {
      s, year, office,
      room: freeSpace(s),
      own: ownLots(s).map((l) => {
        const fresh = freshness(g, l.good, l.day);
        const value = sellQuote(g, s.port, l.good, l.tons) * fresh;
        const deal = tradesNow(s.port, year).some((t) => t.good === l.good);
        const c = runningContracts(g).find((x) => x.supply && x.good === l.good && x.to === s.port);
        return { good: l.good, name: goodName(GOODS[l.good], year), tons: l.tons, cost: l.cost, value, fresh, deal, wants: tradesNow(s.port, year).some((t) => t.good === l.good && t.dir < 0), contract: c, best: best(l.good) };
      }),
      buy: tradesNow(s.port, year)
        .filter((t) => t.dir > 0 && carries(s.spec, t.good))
        .map((t) => {
          const max = buyMax(g, s, t.good);
          const price = portPrice(g, s.port, t.good);
          return { good: t.good, name: goodName(GOODS[t.good], year), price, max, deals: deals.filter((d) => d.good === t.good).slice(0, 4), fresh: GOODS[t.good].fresh ?? 0 };
        }),
      store: office ? Object.entries(office.store).map(([k, x]) => ({ good: Number(k), name: goodName(GOODS[Number(k)], year), tons: x.tons })) : [],
      now,
    };
  });
  /** Menge und Preis des gerade aufgeklappten Kaufs. */
  const deal = $derived.by(() => {
    const b = v.buy.find((x) => x.good === open);
    const tons = b ? Math.floor(b.max * part) : 0;
    if (!b || tons < 1) return { tons, cost: 0, to: [] };
    const age = (port: number): number => knownPrice(game.g, port, b.good)?.age ?? Infinity;
    return { tons, cost: buyQuote(game.g, v.s.port, b.good, tons), to: b.deals.map((d) => ({ ...dealFor(game.g, v.s, b.good, d.to, b.max, tons), age: age(d.to) })).sort((x, y) => y.perDay - x.perDay) };
  });
</script>

<div class="rollt">
  {#if v.own.length}
    <section>
      <h3>An Bord</h3>
      {#each v.own as l (l.good)}
        <div class="posten">
          <p><b>{zahl(l.tons)} t {l.name}</b>, eingekauft für {geldKurz(l.cost)}{#if l.fresh < 0.99}, nur noch {zahl(l.fresh * 100)} % frisch{/if}</p>
          {#if l.deal}
            <p class="klein">Hier wert: <b>{geld(l.value)}</b>, das sind <span class={farbe(l.value - l.cost)}>{plusminus(l.value - l.cost)}</span></p>
          {:else}<p class="klein leise">Hier handelt niemand damit.</p>{/if}
          {#if l.best.length && l.value < l.cost * 1.02}<p class="klein leise">Besser: {l.best.map((b) => `${hafen(game.g, b.port)} (${geldKurz(b.price)} je t)`).join(', ')}</p>{/if}
          <div class="tun">
            {#if l.contract}<button class="knopf schmal haupt" onclick={() => game.act(() => deliverSupply(game.g, v.s, l.contract!.id), 'kasse')}>Auf Vertrag liefern</button>{/if}
            {#if l.deal}
              <button class={['knopf schmal', { haupt: !l.contract }]} onclick={() => game.act(() => sellGoods(game.g, v.s, l.good, l.tons).error, 'kasse')}>Alles verkaufen</button>
              <button class="knopf schmal" onclick={() => game.act(() => sellGoods(game.g, v.s, l.good, l.tons / 2).error, 'kasse')}>Die Hälfte</button>
            {/if}
            {#if v.office}<button class="knopf schmal" onclick={() => game.act(() => storeGoods(game.g, v.s, l.good, l.tons))}>Einlagern</button>{/if}
          </div>
        </div>
      {/each}
    </section>
  {/if}

  {#if v.store.length}
    <section>
      <h3>Im Lager</h3>
      {#each v.store as l (l.good)}
        <div class="zeile"><span>{zahl(l.tons)} t {l.name}</span><button class="knopf schmal" onclick={() => game.act(() => unstoreGoods(game.g, v.s, l.good, l.tons))}>Laden</button></div>
      {/each}
    </section>
  {/if}

  <section>
    <h3>Einkaufen in {hafen(game.g, v.s.port)}</h3>
    <p class="klein leise">Freier Laderaum: {zahl(v.room)} t. Große Mengen treiben den Preis.</p>
    {#each v.buy as b (b.good)}
      <div class={['ware', { offen: open === b.good }]}>
        <button aria-expanded={open === b.good} onclick={() => { open = open === b.good ? -1 : b.good; part = b.max && b.deals.length ? Math.max(0.05, Math.round((b.deals[0].tons / b.max) * 20) / 20) : 1; }}>
          <span><b>{b.name}</b><small>{b.deals.length ? `${hafen(game.g, b.deals[0].to)}, etwa ${plusminus(b.deals[0].profit, true)}` : 'Kein Abnehmer in Reichweite'}</small></span>
          <span class="preis"><b>{geldKurz(b.price)}</b><small>je Tonne</small></span>
        </button>
        {#if open === b.good}
          <div class="kauf">
            {#if b.max > 0}
              <input type="range" min="0.05" max="1" step="0.05" bind:value={part} aria-label="Menge" />
              <p>{zahl(deal.tons)} t für <b>{geld(deal.cost)}</b></p>
              {#each deal.to as x (x.to)}
                <p class="klein"><button class="verweis" onclick={() => { game.tab = 'order'; game.aim(x.to); }}>{hafen(game.g, x.to)}</button>: <span class={farbe(x.profit)}>etwa {plusminus(x.profit, true)}</span> nach allen Kosten in {tagen(Math.round(x.days))}{x.age === Infinity ? ', nach üblichem Preis' : x.age > 3 ? `, Preis vor ${tagen(x.age)} gehört` : ''}</p>
              {/each}
              {#if b.fresh}<p class="klein leise">Hält etwa {tage(Math.round(b.fresh))}, danach verliert die Ware an Wert.</p>{/if}
              <button class="knopf schmal haupt" onclick={() => { if (game.act(() => buyGoods(game.g, v.s, b.good, deal.tons), 'kasse')) open = -1; }}>Kaufen und laden</button>
            {:else}<p class="klein leise">{v.room < 1 ? 'Der Laderaum ist voll.' : 'Dafür reicht das Geld nicht, oder es ist nichts da.'}</p>{/if}
          </div>
        {/if}
      </div>
    {:else}<p class="nichts">Hier wird nichts verkauft, was dieses Schiff laden könnte.</p>{/each}
  </section>
</div>

<style>
  .rollt {
    flex: 1;
    min-height: 0;
  }
  section {
    padding: 11px 14px 12px;
    border-bottom: 1px solid var(--strich);
  }
  .posten + .posten {
    margin-top: 12px;
    padding-top: 10px;
    border-top: 1px solid var(--strich);
  }
  .tun {
    display: flex;
    flex-wrap: wrap;
    gap: 7px;
    margin-top: 8px;
  }
  .zeile {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: 6px;
  }
  .ware {
    margin-inline: -14px;
    border-top: 1px solid var(--strich);
  }
  .ware:first-of-type {
    margin-top: 9px;
  }
  .ware.offen {
    background: var(--magenta-3);
  }
  .ware > button {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    width: 100%;
    padding: 6px 14px 7px;
    border: 0;
    background: none;
    text-align: left;
  }
  .ware > button:hover {
    background: var(--blatt-2);
  }
  .ware b {
    font-weight: 650;
  }
  small {
    display: block;
    color: var(--ink-2);
    font-size: 14px;
    line-height: 1.2;
  }
  .preis {
    flex: none;
    text-align: right;
  }
  .kauf {
    display: grid;
    gap: 5px;
    padding: 2px 14px 12px;
  }
  .kauf .knopf {
    justify-self: start;
    margin-top: 5px;
  }
  .nichts {
    padding-top: 10px;
  }
</style>
