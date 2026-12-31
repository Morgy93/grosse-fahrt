<script lang="ts">
  import { GOODS } from '../../sim/data/goods.ts';
  import { carries, today, yearNow } from '../../sim/market.ts';
  import { skillOf } from '../../sim/modes.ts';
  import { ownLots } from '../../sim/trade.ts';
  import type { Offer } from '../../sim/types.ts';
  import { captainOf } from '../../sim/voyage.ts';
  import { geld, geldKurz, plusminus, reihe, tage, tagen, zahl } from '../format.ts';
  import { blocked, suggest, ventures, type Choice } from '../plan.ts';
  import { game, type OrderView } from '../spiel.svelte.ts';
  import { hafen, ware } from '../worte.ts';
  import Ablegen from './Ablegen.svelte';
  import Fahrt from './Fahrt.svelte';
  import Rat from './Rat.svelte';

  let { o, compact = false }: { o: OrderView; compact?: boolean } = $props();

  let more = $state(false);
  const cap = $derived(captainOf(game.s, o.ship));
  // Der Rat gilt für den ganzen Tag und kostet etwas Rechenzeit, daher nur bei Tageswechsel neu.
  const day = $derived(Math.floor(today(game.s)));
  const hint = $derived.by(() => {
    void day;
    void o.ship.id;
    return suggest(game.g, o.ship);
  });
  /** Brächte eigene Ware deutlich mehr, sagt er das auch. */
  const goods = $derived.by(() => {
    void day;
    if (!game.tabs.includes('handel') || ownLots(o.ship).length) return null;
    const b = ventures(game.g, o.ship, o.ship.speed)[0];
    return b && b.r.perDay > Math.max(0, hint?.perDay ?? 0, o.list[0]?.est.perDay ?? 0) * 1.15 ? { perDay: b.r.perDay, what: reihe(b.buy.slice(0, 2).map((x) => ware(game.g, x))), to: b.to } : null;
  });
  const v = $derived.by(() => {
    const g = game.s;
    const now = today(g);
    const picks = new Set(game.draft?.picks);
    const stops = o.r.stops;
    const goal = game.draft?.extra ?? -1;
    return {
      picks, goal,
      held: o.ship.lots.map((l) => ({ text: `${zahl(l.tons)} t ${ware(g, l)}`, to: l.to < 0 ? 'eigene Ware' : `nach ${hafen(g, l.to)}`, late: l.to >= 0 && l.due < now, left: Math.ceil(l.due - now), own: l.to < 0 })),
      list: o.list.map((c) => ({ ...c, name: hafen(g, c.to), goods: [...new Set(c.all.map((x) => ware(g, x)))].join(', '), on: stops.includes(c.to), offers: c.all.map((x) => line(x, c)) })),
      out: blocked(g, o.ship).map((b) => ({ id: b.offer.id, text: `${zahl(b.offer.tons)} t ${ware(g, b.offer)} nach ${hafen(g, b.offer.to)}`, why: b.why })),
      buys: o.r.buys.map((x) => ({ good: x.good, text: `${zahl(x.tons)} t ${ware(g, x)}`, cost: x.cost })),
      there: goal >= 0 && !o.r.buys.length ? g.ports[goal].offers.filter((x) => carries(o.ship.spec, x.good)).sort((a, b) => b.pay - a.pay).slice(0, 3).map((x) => `${ware(g, x)} nach ${hafen(g, x.to)}, ${geldKurz(x.pay)}`) : [],
      now,
    };
  });
  function line(x: Offer, c: Choice) {
    const g = game.g;
    const p = o.r.parts.find((q) => q.offer.id === x.id);
    return { id: x.id, name: ware(g, x), tons: x.tons, part: p && p.tons < x.tons - 0.5 ? p.tons : 0, pay: p ? p.pay : x.pay, left: Math.floor(x.due - today(g)), tag: x.tag, tight: x.due - today(g) < c.est.days * 1.15, fresh: !!GOODS[x.good].fresh };
  }
</script>

<div class="liste rollt" data-tour="angebote">
  {#if cap}
    <Rat {cap} year={yearNow(game.g)}>
      {#if hint}
        <p>
          {#if hint.perDay < 0}
            Gewinn bringt gerade nichts. Am wenigsten verlieren wir so: {ware(game.g, { good: hint.good })} {hint.at === o.ship.port ? '' : `ab ${hafen(game.g, hint.at)} `}nach {hafen(game.g, hint.to)},
          {:else if hint.at === o.ship.port}
            {ware(game.g, { good: hint.good })} nach {hafen(game.g, hint.to)}, das bringt
          {:else}
            Hier lohnt es nicht. Ab {hafen(game.g, hint.at)} gibt es {ware(game.g, { good: hint.good })} für {hafen(game.g, hint.to)}, das bringt samt Anfahrt
          {/if}
          rund {geldKurz(Math.round(hint.perDay / 5) * 5)} am Tag.{hint.onward ? ' Von dort geht es gut weiter.' : ''}
          <button class="verweis" onclick={() => game.advise(o.ship)}>So machen wir es</button>
        </p>
      {:else if !goods}
        <p>Ehrlich gesagt lohnt sich gerade gar nichts. Ich würde ein paar Tage warten{skillOf(game.g, o.ship) < 0.6 ? ', aber ich bin auch kein Kaufmann' : ''}.</p>
      {/if}
      {#if goods}
        <p>
          {hint ? 'Mit eigener Ware wären es' : 'Mit fremder Fracht wird das nichts. Eigene Ware brächte'} rund {geldKurz(Math.round(goods.perDay / 5) * 5)}{hint ? '' : ' am Tag'}: {goods.what} nach {hafen(game.g, goods.to)}.
          <button class="verweis" onclick={() => game.turn('handel')}>Zur Ware</button>
        </p>
      {/if}
    </Rat>
  {/if}

  {#if v.held.length}
    <section class="bord">
      <h4>Noch an Bord</h4>
      {#each v.held as h, i (i)}
        <p><b>{h.text}</b> {h.to}{#if !h.own}, <span class={{ minus: h.late }}>{h.late ? 'überfällig' : `fällig in ${tagen(h.left)}`}</span>{/if}</p>
      {/each}
    </section>
  {/if}

  {#if v.buys.length}
    <section class="bord">
      <h4>Auf dem Einkaufszettel für {hafen(game.g, v.goal)}</h4>
      {#each v.buys as x (x.good)}
        <p class="kauf"><span><b>{x.text}</b> für {geldKurz(x.cost)}</span><button class="verweis klein" onclick={() => game.openGood(x.good)}>Streichen</button></p>
      {/each}
    </section>
  {:else if v.goal >= 0}
    <section class="leer">
      <h4>Leerfahrt nach {hafen(game.g, v.goal)}</h4>
      <p class="leise klein">{v.there.length ? 'Dort liegt für dieses Schiff:' : 'Dort liegt zurzeit nichts für dieses Schiff.'}</p>
      {#each v.there as t, i (i)}<p class="klein">{t}</p>{/each}
    </section>
  {/if}

  {#if v.list.length}
    <ul class="ziele">
      {#each v.list as c (c.to)}
        <li class={{ on: c.on }} onpointerenter={() => (game.hint = c.to)} onpointerleave={() => (game.hint = -1)}>
          <button class="ziel" aria-expanded={c.on} onclick={() => (c.on && !o.r.parts.some((p) => p.offer.to !== c.to) ? game.setDraft({ picks: [], extra: -1, first: -1 }) : game.aim(c.to))}>
            <span class="wo"><b>{c.name}</b><small>{c.goods}</small></span>
            <span class="wert"><b class={c.tone}>{plusminus(c.est.perDay, true)}</b><small>am Tag, {tage(c.est.days)}</small></span>
          </button>
          {#if c.on}
            <div class="posten">
              {#each c.offers as x (x.id)}
                <label>
                  <input type="checkbox" checked={v.picks.has(x.id)} onchange={() => game.check(x.id)} />
                  <span class="was">
                    {x.part ? `${zahl(x.part)} von ${zahl(x.tons)}` : zahl(x.tons)} t {x.name}
                    {#if x.tag === 'eilig'}<i class="marke gelb">eilig</i>{/if}
                    {#if x.tag === 'heiss'}<i class="marke rot">nicht ganz sauber</i>{/if}
                    {#if x.tag === 'rahmen'}<i class="marke magenta">Vertrag</i>{/if}
                    <small class={{ minus: x.tight }}>Frist {tage(x.left)}{x.fresh ? ', verdirbt' : ''}</small>
                  </span>
                  <span class="lohn">{geld(x.pay)}</span>
                </label>
              {/each}
            </div>
          {/if}
        </li>
      {/each}
    </ul>
  {:else}
    <p class="nichts">Für dieses Schiff liegt hier zurzeit keine Ladung. Du kannst einen anderen Hafen auf der Karte anklicken und leer dorthin fahren.</p>
  {/if}

  {#if v.out.length}
    <section class="aus">
      <button class="verweis klein" onclick={() => (more = !more)}>{more ? 'Weniger zeigen' : `${v.out.length} weitere Angebote passen nicht`}</button>
      {#if more}
        {#each v.out as x (x.id)}<p class="klein"><b>{x.text}</b><br /><span class="leise">{x.why}</span></p>{/each}
      {/if}
    </section>
  {/if}
  {#if compact}<Fahrt {o} />{/if}
</div>

<Ablegen {o} {compact} />

<style>
  .liste {
    flex: 1;
    min-height: 120px;
  }
  @media (max-height: 460px) {
    .liste {
      min-height: 72px;
    }
  }
  h4 {
    font-size: 15px;
    font-weight: 660;
  }
  .bord,
  .leer,
  .aus {
    padding: 9px 14px 10px;
    border-bottom: 1px solid var(--strich);
  }
  .bord p {
    font-size: 15px;
  }
  .kauf {
    display: flex;
    justify-content: space-between;
    gap: 12px;
  }
  .aus p {
    margin-top: 7px;
  }
  .nichts {
    padding: 16px 14px;
  }
  .ziele li {
    border-bottom: 1px solid var(--strich);
  }
  .ziel {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    padding: 7px 14px 8px;
    border: 0;
    background: none;
    text-align: left;
  }
  .ziel:hover {
    background: var(--blatt-2);
  }
  .ziel:focus-visible {
    outline-offset: -3px;
  }
  li.on {
    background: var(--magenta-3);
  }
  li.on .ziel {
    background: none;
  }
  .wo {
    min-width: 0;
  }
  .wo b,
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
  .posten {
    padding: 0 14px 9px;
  }
  label {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 5px 9px;
    border: 1px solid var(--strich);
    border-bottom: 0;
    background: var(--blatt);
    font-size: 15.5px;
    line-height: 1.25;
    cursor: pointer;
  }
  label:last-child {
    border-bottom: 1px solid var(--strich);
  }
  label:hover {
    background: var(--blatt-2);
  }
  input[type='checkbox'] {
    width: 18px;
    height: 18px;
    margin: 1px 0 0;
    accent-color: var(--magenta);
  }
  .was {
    flex: 1;
  }
  .was i {
    font-style: normal;
  }
  .lohn {
    font-weight: 640;
    white-space: nowrap;
  }
</style>
