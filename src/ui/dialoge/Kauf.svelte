<script lang="ts">
  import { interestRate, mortgage } from '../../sim/finance.ts';
  import { buyUsed } from '../../sim/fleet.ts';
  import { yearNow } from '../../sim/market.ts';
  import type { UsedShip } from '../../sim/types.ts';
  import { geld, geldKurz, komma } from '../format.ts';
  import { game } from '../spiel.svelte.ts';
  import { hafen, typ } from '../worte.ts';
  import Frage from './Frage.svelte';
  import { untrack } from 'svelte';

  let { offer, close }: { offer: UsedShip; close: () => void } = $props();
  let name = $state(untrack(() => offer.name));

  const v = $derived.by(() => {
    const g = game.s;
    const c = g.companies[0];
    const gap = Math.max(0, Math.ceil(offer.price - Math.max(0, c.cash)));
    const room = mortgage(g, offer.price * 0.9);
    return { cash: c.cash, gap, room, ok: gap <= room, rest: Math.max(0, c.cash - offer.price), rate: interestRate(g, c) * 100, spare: g.captains.find((x) => x.owner === 0 && x.ship < 0 && !x.exam)?.name, year: yearNow(g), pool: g.captains.some((x) => x.owner < 0) };
  });
  function buy(): void {
    let id = -1;
    const ok = game.act(() => {
      const r = buyUsed(game.g, 0, offer, name, v.room);
      if (typeof r === 'string') return r;
      id = r.id;
    }, 'horn');
    if (!ok) return;
    close();
    game.select({ kind: 'ship', id }, { show: true });
  }
</script>

<Frage title="{offer.name} kaufen" yes={v.gap ? 'Mit Kredit kaufen' : 'Kaufen'} act={buy} {close} disabled={!v.ok || !name.trim()} width={500}>
  <label class="name"><span>Name unter deiner Flagge</span><input class="eingabe" bind:value={name} maxlength="24" /></label>
  <dl>
    <div><dt>{typ(offer)} in {hafen(game.g, offer.port)}</dt><dd>{geld(offer.price)}</dd></div>
    <div><dt>Aus der Kasse</dt><dd>{geld(offer.price - v.gap)}</dd></div>
    {#if v.gap}<div><dt>Von der Bank, zu {komma(v.rate)} % im Jahr</dt><dd>{geld(v.gap)}</dd></div>{/if}
    <div class="rest"><dt>Danach in der Kasse</dt><dd>{geld(v.rest)}</dd></div>
  </dl>
  {#if !v.ok}<p class="minus">Die Bank legt höchstens {geldKurz(v.room)} dazu. Es fehlen {geldKurz(v.gap - v.room)}.</p>
  {:else if v.rest < offer.price * 0.02}<p>Danach ist die Kasse fast leer. Treibstoff und Hafengeld kommen trotzdem.</p>{/if}
  <p class="leise">{v.spare ? `${v.spare} übernimmt das Schiff.` : v.pool ? 'Einen Kapitän heuerst du gleich danach an.' : 'Im Heuerbüro sitzt gerade niemand, das Schiff müsste erst einmal warten.'}</p>
</Frage>

<style>
  .name span {
    display: block;
    margin-bottom: 4px;
    color: var(--ink-2);
    font-size: 14px;
  }
  dl {
    margin: 14px 0 12px;
  }
  dl div {
    display: flex;
    justify-content: space-between;
    gap: 14px;
    padding: 6px 0;
    border-top: 1px solid var(--strich);
  }
  dd {
    font-weight: 640;
    white-space: nowrap;
  }
  .rest {
    border-top-color: var(--rahmen) !important;
  }
  p + p {
    margin-top: 6px;
  }
</style>
