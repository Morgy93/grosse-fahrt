<script lang="ts">
  import { GOODS, goodName } from '../../sim/data/goods.ts';
  import { PORTS } from '../../sim/data/ports.ts';
  import { closeOffice, OFFICE_NAME, officeCost, officeUpkeep, officeValue, setOffice, storeCapacity, storeUsed } from '../../sim/finance.ts';
  import { buyQuote, officeAt, portPrice, stockOf, tradesNow, yearNow } from '../../sim/market.ts';
  import { buyIntoStore, sellFromStore } from '../../sim/trade.ts';
  import Balken from '../bits/Balken.svelte';
  import Icon from '../bits/Icon.svelte';
  import Frage from '../dialoge/Frage.svelte';
  import { farbe, geld, geldKurz, mehr, monatJahr, plusminus, zahl } from '../format.ts';
  import { game } from '../spiel.svelte.ts';
  import { hafen } from '../worte.ts';

  let closing = $state(-1);
  let buying = $state(-1);
  let good = $state(-1);
  let part = $state(0.5);

  const v = $derived.by(() => {
    const g = game.s;
    const c = g.companies[0];
    const year = yearNow(g);
    return {
      cash: c.cash,
      list: c.offices.map((o) => {
        const cap = storeCapacity(o, year);
        const used = storeUsed(o);
        return {
          port: o.port, name: hafen(g, o.port), level: o.level, art: OFFICE_NAME[o.level], since: monatJahr(o.since), upkeep: officeUpkeep(o, year), cap, used, next: o.level < 3 ? { name: OFFICE_NAME[o.level + 1], cost: officeCost(o.port, (o.level + 1) as 2 | 3, year) } : null, back: officeValue(g, o) * 0.6,
          store: Object.entries(o.store).map(([k, s]) => {
            const now = portPrice(g, o.port, Number(k));
            return { good: Number(k), name: goodName(GOODS[Number(k)], year), tons: s.tons, per: s.cost / s.tons, now, gain: (now - s.cost / s.tons) * s.tons };
          }),
          offers: tradesNow(o.port, year).filter((t) => t.dir > 0 && !GOODS[t.good].fresh).map((t) => ({ good: t.good, name: goodName(GOODS[t.good], year), price: portPrice(g, o.port, t.good), max: Math.floor(Math.min(cap - used, stockOf(g, o.port, t.good), Math.max(0, c.cash) / portPrice(g, o.port, t.good))) })),
        };
      }),
      more: PORTS.map((p, i) => ({ p, i }))
        .filter(({ p, i }) => p.zone <= game.zone && !officeAt(c, i))
        .map(({ i }) => ({ port: i, name: hafen(g, i), visits: g.ports[i].visits, cost: officeCost(i, 1, year) }))
        .sort((a, b) => b.visits - a.visits || a.cost - b.cost)
        .slice(0, 8),
    };
  });
  const deal = $derived.by(() => {
    const o = v.list.find((x) => x.port === buying)?.offers.find((x) => x.good === good);
    if (!o) return null;
    const tons = Math.max(0, Math.round(o.max * part));
    return { tons, cost: tons ? buyQuote(game.g, buying, good, tons) : 0, name: o.name };
  });
  const shut = $derived(v.list.find((x) => x.port === closing));
</script>

<div class="oben"><p>In einem Hafen mit eigenem Kontor wird schneller geladen, es gibt mehr Angebote, die Preise sind von heute, und eigene Ware kann im Lager auf bessere Zeiten warten.</p></div>

{#each v.list as o (o.port)}
  <section>
    <header>
      <div>
        <h2><button class="verweis" onclick={() => game.select({ kind: 'port', index: o.port }, { show: true })}>{o.name}</button></h2>
        <p class="klein leise">{o.art} seit {o.since}, {geld(o.upkeep)} im Monat</p>
      </div>
      <div class="tun">
        {#if o.next}<button class="knopf schmal" disabled={v.cash < o.next.cost} onclick={() => game.act(() => setOffice(game.g, 0, o.port))}>Ausbau zu {o.next.name}, {geldKurz(o.next.cost)}</button>{/if}
        <button class="knopf schmal gefahr" onclick={() => (closing = o.port)}>Schließen</button>
      </div>
    </header>
    <div class="lager">
      <div class="stand"><b>Lager</b><Balken part={o.used / o.cap} height={9} /><span class="klein">{zahl(o.used)} von {zahl(o.cap)} t</span></div>
      {#each o.store as s (s.good)}
        <p class="ware">
          <span><b>{zahl(s.tons)} t {s.name}</b> <span class="klein leise">eingekauft zu {geld(s.per)}, heute {geld(s.now)} je t</span></span>
          <b class={farbe(s.gain)}>{plusminus(s.gain, true)}</b>
          <button class="knopf schmal" onclick={() => game.act(() => sellFromStore(game.g, o.port, s.good, s.tons), 'kasse')}>Verkaufen</button>
        </p>
      {/each}
      {#if buying === o.port}
        <div class="kauf">
          <div class="waren">
            {#each o.offers as x (x.good)}<button aria-pressed={good === x.good} disabled={x.max < 1} onclick={() => (good = x.good)}><b>{x.name}</b><span>{geld(x.price)} je t</span></button>{/each}
          </div>
          {#if deal}
            <label><span><b>{zahl(deal.tons)} t {deal.name}</b><output>{geld(deal.cost)}</output></span><input type="range" min="0" max="1" step="0.01" bind:value={part} aria-label="Menge" /></label>
            <div class="tun">
              <button class="knopf haupt" disabled={deal.tons < 1} onclick={() => { if (game.act(() => buyIntoStore(game.g, o.port, good, deal!.tons), 'kasse')) buying = -1; }}>Einlagern</button>
              <button class="knopf" onclick={() => (buying = -1)}>Abbrechen</button>
            </div>
          {/if}
        </div>
      {:else if o.used < o.cap - 1 && o.offers.length}
        <button class="verweis" onclick={() => { buying = o.port; good = o.offers.find((x) => x.max > 0)?.good ?? -1; part = 0.5; }}>Ware von hier einlagern</button>
      {/if}
      {#if o.used < o.cap * 0.5}<p class="klein leise">Den freien Platz vermietet das Kontor von sich aus.</p>{/if}
    </div>
  </section>
{:else}
  <p class="leer leise">Noch hängt nirgends dein Schild. Am meisten bringt ein Kontor dort, wo deine Schiffe ohnehin ständig liegen.</p>
{/each}

{#if v.more.length}
  <section>
    <h2>Wo noch keins ist</h2>
    <ul>
      {#each v.more as p (p.port)}
        <li>
          <span><button class="verweis" onclick={() => game.select({ kind: 'port', index: p.port }, { show: true })}>{p.name}</button> <span class="klein leise">{p.visits ? mehr(p.visits, 'Anlauf', 'Anläufe') : 'noch nie angelaufen'}</span></span>
          <button class="knopf schmal" disabled={v.cash < p.cost} onclick={() => game.act(() => setOffice(game.g, 0, p.port))}><Icon name="plus" size={16} />Eröffnen für {geldKurz(p.cost)}</button>
        </li>
      {/each}
    </ul>
  </section>
{/if}

{#if shut}
  <Frage title="{shut.art} in {shut.name} schließen?" yes="Schließen" no="Behalten" danger close={() => (closing = -1)} act={() => { const p = closing; closing = -1; game.act(() => closeOffice(game.g, 0, p)); }}>
    <p>Haus, Kran und Lagerbestand gehen zusammen für {geld(shut.back)} weg. Das sind 60 Prozent des Wertes.</p>
  </Frage>
{/if}

<style>
  .oben {
    padding: 14px 24px;
    border-bottom: 1px solid var(--strich);
  }
  .oben p {
    max-width: 760px;
  }
  section {
    padding: 16px 24px 18px;
    border-bottom: 1px solid var(--strich);
  }
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px 20px;
  }
  h2 .verweis {
    color: var(--ink);
    font-weight: 700;
  }
  .tun {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .lager {
    max-width: 760px;
    margin-top: 12px;
  }
  .stand {
    display: grid;
    grid-template-columns: auto minmax(80px, 260px) auto 1fr;
    align-items: center;
    gap: 12px;
    margin-bottom: 8px;
  }
  .ware {
    display: grid;
    grid-template-columns: 1fr auto auto;
    align-items: center;
    gap: 14px;
    padding: 6px 0;
    border-top: 1px solid var(--strich);
  }
  .lager > .klein {
    margin-top: 5px;
  }
  .kauf {
    display: grid;
    gap: 12px;
    margin-top: 6px;
    padding: 12px 14px 14px;
    border: 1px solid var(--strich);
  }
  .waren {
    display: flex;
    flex-wrap: wrap;
    gap: 7px;
  }
  .waren button {
    display: grid;
    padding: 5px 11px 6px;
    border: 1px solid var(--strich);
    border-radius: 3px;
    background: var(--blatt);
    line-height: 1.2;
    text-align: left;
  }
  .waren span {
    color: var(--ink-2);
    font-size: 14px;
  }
  .waren button:disabled {
    opacity: 0.5;
  }
  .waren [aria-pressed='true'] {
    border-color: var(--magenta);
    background: var(--magenta-3);
  }
  label span {
    display: flex;
    justify-content: space-between;
  }
  output {
    font-weight: 660;
  }
  ul {
    max-width: 760px;
    margin-top: 6px;
  }
  li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 6px 0;
    border-bottom: 1px solid var(--strich);
  }
  li:last-child {
    border-bottom: 0;
  }
  .leer {
    padding: 22px 24px;
    border-bottom: 1px solid var(--strich);
  }
  @media (max-width: 760px) {
    section,
    .oben {
      padding-inline: 14px;
    }
    .ware {
      grid-template-columns: 1fr auto;
    }
  }
</style>
