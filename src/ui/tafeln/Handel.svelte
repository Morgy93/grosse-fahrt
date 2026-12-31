<script lang="ts">
  import { deliverSupply, runningContracts } from '../../sim/contracts.ts';
  import { GOODS, goodName } from '../../sim/data/goods.ts';
  import { freeSpace, knownPrice, officeAt, sellQuote, spaceFor, today, tradesNow, yearNow } from '../../sim/market.ts';
  import { buyMax, freshness, ownLots, sellGoods, storeGoods, unstoreGoods, wants } from '../../sim/trade.ts';
  import { captainOf } from '../../sim/voyage.ts';
  import { farbe, geld, geldKurz, plusminus, preis, reihe, schild, tage, tagen, zahl } from '../format.ts';
  import { suggest, ventures } from '../plan.ts';
  import { game, type OrderView, type TradeView } from '../spiel.svelte.ts';
  import { hafen } from '../worte.ts';
  import Ablegen from './Ablegen.svelte';
  import Fahrt from './Fahrt.svelte';
  import Rat from './Rat.svelte';

  let { o, t, compact = false }: { o: OrderView; t: TradeView; compact?: boolean } = $props();

  const name = (good: number): string => goodName(GOODS[good], yearNow(game.g));
  const cap = $derived(captainOf(game.s, o.ship));
  const to = $derived(game.draft?.extra ?? -1);

  /** Was an Bord ist und was im Lager liegt. */
  const v = $derived.by(() => {
    const g = game.s;
    const s = o.ship;
    const year = yearNow(g);
    const here = tradesNow(s.port, year);
    const office = officeAt(g.companies[0], s.port);
    const own = ownLots(s).map((l) => {
      const fresh = freshness(g, l.good, l.day);
      const contract = runningContracts(g).find((x) => x.supply && x.good === l.good && x.to === s.port);
      return { good: l.good, name: name(l.good), tons: l.tons, cost: l.cost, fresh, value: sellQuote(g, s.port, l.good, l.tons) * fresh, deal: here.some((x) => x.good === l.good), contract };
    });
    const sale = own.filter((l) => l.deal && !l.contract);
    return {
      s, own, office, sale,
      gain: sale.reduce((a, l) => a + l.value - l.cost, 0),
      room: freeSpace(s),
      store: office ? Object.entries(office.store).map(([k, x]) => ({ good: Number(k), name: name(Number(k)), tons: x.tons })) : [],
    };
  });

  /** Die Warenliste. Aufgeschlagen ist, was auf dem Zettel steht oder worauf die Karte gerade zeigt. */
  const rows = $derived.by(() => {
    const g = game.s;
    const s = o.ship;
    const open = new Set([...game.focus, ...(game.draft?.buy ?? []).map((x) => x.good)]);
    const buys = new Map(o.r.buys.map((x) => [x.good, x]));
    const room = freeSpace(s) - o.r.buys.reduce((a, x) => a + spaceFor(s.spec, x.good, x.tons), 0);
    const cash = g.companies[0].cash - o.r.buys.reduce((a, x) => a + x.cost, 0);
    const list = t.goods.map((b) => {
      const p = buys.get(b.good) ?? { tons: 0, cost: 0 };
      const max = open.has(b.good) ? buyMax(g, s, b.good, room + spaceFor(s.spec, b.good, p.tons), cash + p.cost) : 0;
      const sale = o.r.goods.find((x) => x.good === b.good && x.to >= 0);
      return { ...b, name: name(b.good), open: open.has(b.good), tons: p.tons, cost: p.cost, max, fresh: GOODS[b.good].fresh ?? 0, sale, age: sale ? (knownPrice(g, sale.to, b.good)?.age ?? Infinity) : 0 };
    });
    const last = list.findLast((x) => x.open)?.good ?? -1;
    return { list, last, many: o.r.buys.length > 1, more: to < 0 ? [] : list.filter((x) => !x.open && wants(x.good, yearNow(g)).includes(to)) };
  });

  // Der Rat gilt für den ganzen Tag, solange sich an Kasse und Laderaum nichts ändert.
  const state = $derived(`${o.ship.id} ${Math.floor(today(game.s))} ${game.s.companies[0].cash | 0} ${v.room | 0}`);
  const hint = $derived.by(() => {
    void state;
    const b = ventures(game.g, o.ship, o.ship.speed)[0];
    const freight = suggest(game.g, o.ship)?.perDay ?? 0;
    const good = b && b.r.perDay > 0 ? b : null;
    return { b: good, freight: freight > Math.max(0, good?.r.perDay ?? 0) * 1.15 ? freight : 0 };
  });
  const rund = (x: number): string => geldKurz(Math.round(x / 5) * 5);
  // Eine aufgeschlagene Ware soll ganz zu sehen sein, auf dem Handy rückt sie an den oberen Rand.
  let box: HTMLDivElement;
  const shown = $derived(rows.list.find((x) => x.open)?.good ?? -1);
  $effect(() => {
    if (shown < 0) return;
    const row = box.querySelector<HTMLElement>('.ware.offen');
    if (!row) return;
    const end = row.offsetTop + row.offsetHeight;
    const top = compact || row.offsetTop < box.scrollTop ? row.offsetTop : end > box.scrollTop + box.clientHeight ? Math.min(row.offsetTop, end - box.clientHeight) : -1;
    if (top >= 0) box.scrollTo({ top, behavior: 'smooth' });
  });
  const sellAll = (): boolean => game.act(() => v.sale.map((l) => sellGoods(game.g, v.s, l.good, l.tons).error).find(Boolean), 'kasse');
</script>

<div class="rollt" bind:this={box}>
  {#if v.own.length}
    <section>
      <h3>An Bord</h3>
      {#each v.own as l (l.good)}
        <div class="posten">
          <p><b>{zahl(l.tons)} t {l.name}</b>, eingekauft für {geldKurz(l.cost)}{#if l.fresh < 0.99}, nur noch {zahl(l.fresh * 100)} % frisch{/if}</p>
          {#if l.deal}
            <p class="klein">Hier wert: <b>{geld(l.value)}</b>, das sind <span class={farbe(l.value - l.cost)}>{plusminus(l.value - l.cost)}</span></p>
          {:else}<p class="klein leise">Hier handelt niemand damit.</p>{/if}
          <div class="tun">
            {#if l.contract}<button class="knopf schmal haupt" onclick={() => game.act(() => deliverSupply(game.g, v.s, l.contract!.id), 'kasse')}>Auf Vertrag liefern</button>{/if}
            {#if l.deal}
              <button class={['knopf schmal', { haupt: !l.contract && v.sale.length < 2 }]} onclick={() => game.act(() => sellGoods(game.g, v.s, l.good, l.tons).error, 'kasse')}>{v.sale.length < 2 ? 'Alles verkaufen' : 'Verkaufen'}</button>
              <button class="knopf schmal" onclick={() => game.act(() => sellGoods(game.g, v.s, l.good, l.tons / 2).error, 'kasse')}>Die Hälfte</button>
            {/if}
            {#if v.office}<button class="knopf schmal" onclick={() => game.act(() => storeGoods(game.g, v.s, l.good, l.tons))}>Einlagern</button>{/if}
          </div>
        </div>
      {/each}
      {#if v.sale.length > 1}
        <button class="knopf haupt alles" onclick={sellAll}>Alles verkaufen, {plusminus(v.gain, true)}</button>
      {/if}
      {#if !game.focus.length && t.list.length}
        <p class="klein weiter">{v.sale.length ? 'Anderswo bringt sie mehr:' : 'Weiter damit nach'}</p>
        <div class="wahl">
          {#each t.list.slice(0, 4) as x (x.to)}
            <button aria-pressed={to === x.to} onpointerenter={() => (game.hint = x.to)} onpointerleave={() => (game.hint = -1)} onclick={() => game.aim(x.to)}>{hafen(game.g, x.to)} <b class={x.tone}>{schild(x.r.perDay)}</b></button>
          {/each}
        </div>
      {/if}
    </section>
  {:else if cap && !(compact && shown >= 0)}
    <Rat {cap} year={yearNow(game.g)}>
      <p>
        {#if hint.b}
          {reihe(hint.b.buy.slice(0, 3).map((x) => name(x.good)))} nach {hafen(game.g, hint.b.to)}, das bringt etwa {rund(hint.b.r.perDay)} am Tag.
          <button class="verweis" onclick={() => game.advise(o.ship)}>So machen wir es</button>
        {:else}Von hier lohnt sich gerade keine eigene Ware.{/if}
      </p>
      {#if hint.freight}
        <p>
          {hint.b ? 'Fremde Fracht brächte mehr, rund' : 'Fremde Fracht bringt rund'} {rund(hint.freight)}{hint.b ? '' : ' am Tag'}.
          <button class="verweis" onclick={() => game.turn('order')}>Zur Fracht</button>
        </p>
      {/if}
    </Rat>
  {/if}

  {#if v.store.length}
    <section>
      <h3>Im Lager</h3>
      {#each v.store as l (l.good)}
        <div class="zeile"><span>{zahl(l.tons)} t {l.name}</span><button class="knopf schmal" onclick={() => game.act(() => unstoreGoods(game.g, v.s, l.good, l.tons))}>Laden</button></div>
      {/each}
    </section>
  {/if}

  <section class="markt" data-tour="waren">
    <h3>Einkaufen in {hafen(game.g, v.s.port)}</h3>
    {#if rows.list.length && (v.room < 1 || game.focus.length || !compact)}<p class="klein leise">{v.room < 1 ? 'Der Laderaum ist voll. Sobald Platz ist, stehen hier Käufer und Gewinn.' : game.focus.length ? 'Auf der Karte stehen die Käufer und was die Fahrt am Tag bringt.' : 'Schlag eine Ware auf oder wähl gleich einen Zielhafen in der Karte.'}</p>{/if}
    {#each rows.list as b (b.good)}
      <div class={['ware', { offen: b.open }]}>
        <button class="kopfzeile" aria-expanded={b.open} onpointerenter={() => (game.hint = b.open ? -1 : (b.best?.to ?? -1))} onpointerleave={() => (game.hint = -1)} onclick={() => { game.hint = -1; game.openGood(b.good); }}>
          <span class="was"><b>{b.name}</b><small>{preis(b.price)} je t{b.best ? `, am besten nach ${hafen(game.g, b.best.to)}` : ''}</small></span>
          {#if b.best}<span class="wert"><b class={b.best.tone}>{plusminus(b.best.r.perDay, true)}</b><small>am Tag, {tage(b.best.r.est!.days)}</small></span>
          {:else}<span class="wert"><small>{b.why}</small></span>{/if}
        </button>
        {#if b.open}
          <div class="kauf">
            {#if b.max > 0}
              <div class="menge">
                <input type="range" min="0" max="100" value={Math.round((b.tons / b.max) * 100)} oninput={(e) => game.setTons(b.good, Math.floor((b.max * Number(e.currentTarget.value)) / 100))} aria-label="Menge {b.name}" aria-valuetext="{zahl(b.tons)} Tonnen" />
                <span>{b.tons ? `${zahl(b.tons)} t` : 'nichts'}</span>
              </div>
              {#if b.tons}
                <!-- Die Summen stehen auf großen Bildschirmen schon unten in der Rechnung. -->
                {#if compact || rows.many}<p>Kostet <b>{geld(b.cost)}</b>{#if b.sale}, {hafen(game.g, b.sale.to)} zahlt etwa <b>{geld((b.sale.income / b.sale.tons) * b.tons)}</b>{/if}.</p>
                {:else}<p>Im Schnitt <b>{preis(b.cost / b.tons)}</b> je Tonne{#if b.sale}, {hafen(game.g, b.sale.to)} zahlt etwa <b>{preis(b.sale.income / b.sale.tons)}</b>{/if}.</p>{/if}
                {#if b.sale && b.age > 3}<p class="klein leise">{b.age === Infinity ? 'Gerechnet mit dem üblichen Preis, dort war noch keins deiner Schiffe.' : `Den Preis hast du vor ${tagen(b.age)} gehört.`}</p>{/if}
              {/if}
              {#if b.fresh}<p class="klein leise">Hält etwa {tage(b.fresh)}, danach verliert die Ware an Wert.</p>{/if}
            {:else}<p class="klein leise">{v.room < 1 ? 'Der Laderaum ist voll.' : 'Dafür reicht das Geld nicht, oder es ist nichts da.'}</p>{/if}
            {#if b.good === rows.last}
              {#if game.focus.length && t.list.length}
                <div class="wahl" role="group" aria-label="Käufer">
                  {#each t.list.slice(0, 5) as x (x.to)}
                    <button aria-pressed={to === x.to} onpointerenter={() => (game.hint = x.to)} onpointerleave={() => (game.hint = -1)} onclick={() => game.aim(x.to)}>{hafen(game.g, x.to)} <b class={x.tone}>{schild(x.r.perDay)}</b></button>
                  {/each}
                </div>
              {/if}
              {#if rows.more.length}
                <p class="dazu klein">{hafen(game.g, to)} sucht auch {#each rows.more as x, i (x.good)}{i ? (i === rows.more.length - 1 ? ' und ' : ', ') : ''}<button class="verweis" title="Dazuladen" onclick={() => game.addGood(x.good)}>{x.name}</button>{/each}.</p>
              {/if}
              {#if o.r.buys.length}<p class="dazu klein"><button class="verweis" onclick={() => game.stockUp()}>Nur kaufen und laden</button>, ohne abzulegen</p>{/if}
            {/if}
          </div>
        {/if}
      </div>
    {:else}<p class="nichts">Hier wird nichts verkauft, was dieses Schiff laden könnte.</p>{/each}
  </section>
  {#if compact}<Fahrt {o} />{/if}
</div>

<Ablegen {o} {compact} none="Wähle Ware oder Ziel" />

<style>
  .rollt {
    position: relative;
    flex: 1;
    min-height: 120px;
  }
  @media (max-height: 460px) {
    .rollt {
      min-height: 72px;
    }
  }
  section {
    padding: 11px 14px 12px;
    border-bottom: 1px solid var(--strich);
  }
  .markt {
    padding-bottom: 0;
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
  .alles {
    width: 100%;
    margin-top: 12px;
  }
  .weiter {
    margin: 12px 0 5px;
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
  .kopfzeile {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    padding: 7px 14px 8px;
    border: 0;
    background: none;
    text-align: left;
  }
  .kopfzeile:hover {
    background: var(--blatt-2);
  }
  .offen .kopfzeile:hover {
    background: none;
  }
  .kopfzeile:focus-visible {
    outline-offset: -3px;
  }
  .was {
    min-width: 0;
  }
  .was b,
  .wert b {
    display: block;
    font-size: 17px;
    font-weight: 660;
    line-height: 1.2;
  }
  small {
    display: block;
    overflow: hidden;
    color: var(--ink-2);
    font-size: 14px;
    line-height: 1.25;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .wert {
    flex: none;
    text-align: right;
  }
  .gut {
    color: var(--gruen);
  }
  .schlecht {
    color: var(--rot);
  }
  .kauf {
    display: grid;
    gap: 6px;
    padding: 0 14px 12px;
  }
  .menge {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .menge input {
    flex: 1;
    min-width: 0;
  }
  .menge span {
    flex: none;
    min-width: 72px;
    font-weight: 640;
    text-align: right;
  }
  .wahl {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 2px;
  }
  .wahl button {
    min-height: 30px;
    padding: 2px 9px 3px;
    border: 1px solid var(--strich);
    border-radius: 3px;
    background: var(--blatt);
    font-size: 15px;
  }
  .wahl button:hover {
    border-color: var(--rahmen);
  }
  .wahl button[aria-pressed='true'] {
    border-color: var(--magenta);
    box-shadow: inset 0 0 0 1px var(--magenta);
  }
  .wahl b {
    font-weight: 640;
  }
  .nichts {
    padding: 10px 0 14px;
  }
  @media (pointer: coarse) {
    .wahl button {
      min-height: 38px;
      padding-inline: 12px;
    }
  }
</style>
