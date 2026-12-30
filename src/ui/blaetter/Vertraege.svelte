<script lang="ts">
  import { acceptContract, afloat, declineContract, openContracts, runningContracts } from '../../sim/contracts.ts';
  import { GOODS } from '../../sim/data/goods.ts';
  import { carries, marketFreight, portPrice, spaceFor, today } from '../../sim/market.ts';
  import { portDistance } from '../../sim/routes.ts';
  import type { Contract } from '../../sim/types.ts';
  import { captainOf, whyNot } from '../../sim/voyage.ts';
  import Balken from '../bits/Balken.svelte';
  import { datum, geld, geldKurz, komma, tage, zahl } from '../format.ts';
  import { game } from '../spiel.svelte.ts';
  import { hafen, ware } from '../worte.ts';

  const v = $derived.by(() => {
    const g = game.s;
    const now = today(g);
    const view = (c: Contract) => {
      // Welches Schiff würde das am besten erledigen, und wie viele Reisen braucht es?
      const fit = g.ships.filter((s) => s.owner === 0 && captainOf(g, s) && carries(s.spec, c.good) && !whyNot(g, s, c.to) && (c.supply || !whyNot(g, s, c.from))).sort((a, b) => b.spec.tdw - a.spec.tdw)[0];
      const trips = fit ? Math.ceil((c.tons - c.done) / (fit.spec.tdw / spaceFor(fit.spec, c.good, 1))) : 0;
      return {
        c, id: c.id, good: ware(g, { good: c.good }), from: c.supply ? '' : hafen(g, c.from), to: hafen(g, c.to), nm: c.supply ? 0 : portDistance(c.from, c.to, 7), total: c.tons * c.rate, sea: afloat(g, c), left: c.until - now, open: c.open - now, late: c.until - now < 30 && c.done < c.tons * 0.8,
        fit: fit?.name ?? '', trips,
        // Was dieselbe Menge heute ohne Vertrag bringen würde
        free: c.supply ? portPrice(g, c.to, c.good) : marketFreight(g, c.good, c.tons / Math.max(1, trips || 3), c.from, c.to) / (c.tons / Math.max(1, trips || 3)),
      };
    };
    return { open: openContracts(g).map(view), run: runningContracts(g).map(view) };
  });
</script>

{#snippet kopf(c: (typeof v.open)[number])}
  <h3>{zahl(c.c.tons)} t {c.good}</h3>
  <p>{c.c.supply ? `Eigene Ware nach ${c.to} liefern` : `${c.from} nach ${c.to}, ${zahl(c.nm)} Seemeilen`}</p>
{/snippet}

<section>
  <h2>Laufende Verträge</h2>
  {#if v.run.length}
    <ul>
      {#each v.run as c (c.id)}
        <li>
          <div class="was">{@render kopf(c)}</div>
          <div class="stand">
            <Balken part={c.c.done / c.c.tons} second={c.sea / c.c.tons} tone="gut" height={9} />
            <p class="klein">{zahl(c.c.done)} t geliefert{#if c.sea}, {zahl(c.sea)} t unterwegs{/if}. <span class={{ minus: c.late }}>Noch {tage(Math.max(0, Math.round(c.left)))} Zeit.</span></p>
          </div>
          <dl>
            <div><dt>Je Tonne</dt><dd>{komma(c.c.rate, 2)} $</dd></div>
            <div><dt>Bonus</dt><dd class="plus">{geldKurz(c.c.bonus)}</dd></div>
            <div><dt>Strafe</dt><dd class="minus">{geldKurz(c.c.penalty)}</dd></div>
          </dl>
        </li>
      {/each}
    </ul>
    <p class="leise klein">Ladung für Verträge liegt im Ausgangshafen ganz oben in der Liste und lässt sich in Teilen abholen.</p>
  {:else}<p class="leise">Zurzeit keine.</p>{/if}
</section>

<section>
  <h2>Angebote</h2>
  {#if v.open.length}
    <ul>
      {#each v.open as c (c.id)}
        <li>
          <div class="was">
            {@render kopf(c)}
            <p class="klein leise">{c.fit ? `Die ${c.fit} bräuchte dafür ${c.trips === 1 ? 'eine Reise' : `${zahl(c.trips)} Reisen`}.` : 'Dafür hast du gerade kein passendes Schiff.'}{GOODS[c.c.good].fresh && c.c.supply ? ' Die Ware verdirbt.' : ''}</p>
          </div>
          <dl>
            <div><dt>{c.c.supply ? 'Verkaufswert' : 'Fracht'}</dt><dd>{geldKurz(c.total)}</dd></div>
            <div><dt>Je Tonne</dt><dd>{komma(c.c.rate, 2)} $</dd></div>
            <div><dt>Freier Markt</dt><dd>{komma(c.free, 2)} $</dd></div>
            <div><dt>Bonus</dt><dd class="plus">{geldKurz(c.c.bonus)}</dd></div>
            <div><dt>Strafe</dt><dd class="minus">{geldKurz(c.c.penalty)}</dd></div>
            <div><dt>Fertig bis</dt><dd>{datum(c.c.until)}</dd></div>
          </dl>
          <div class="tun">
            <button class="knopf haupt" onclick={() => { if (game.act(() => acceptContract(game.g, c.id))) game.say(1, 'Vertrag unterschrieben', `${c.good} nach ${c.to}, insgesamt ${geld(c.total)}.`); }}>Zusagen</button>
            <button class="knopf" onclick={() => game.act(() => declineContract(game.g, c.id), 'papier')}>Ablehnen</button>
            <span class="klein leise">Bedenkzeit {tage(Math.max(1, Math.round(c.open)))}</span>
          </div>
        </li>
      {/each}
    </ul>
  {:else}<p class="leise">Gerade fragt niemand an. Ein guter Ruf hilft.</p>{/if}
</section>

<style>
  section {
    padding: 18px 24px 22px;
  }
  section + section {
    border-top: 1px solid var(--strich);
  }
  ul {
    display: grid;
    gap: 12px;
    margin: 12px 0 10px;
  }
  li {
    display: grid;
    grid-template-columns: minmax(200px, 1fr) auto;
    align-items: center;
    gap: 10px 24px;
    padding: 13px 16px 14px;
    border: 1px solid var(--strich);
    border-radius: 3px;
  }
  .stand {
    grid-column: 1;
  }
  .stand p {
    margin-top: 4px;
  }
  dl {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 24px;
    grid-column: 2;
    grid-row: 1;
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
  .tun {
    grid-column: 1 / -1;
    display: flex;
    align-items: center;
    gap: 9px;
  }
  .tun span {
    margin-left: 6px;
  }
  @media (max-width: 860px) {
    section {
      padding-inline: 14px;
    }
    li {
      grid-template-columns: 1fr;
    }
    dl,
    .stand {
      grid-column: 1;
      grid-row: auto;
    }
  }
</style>
