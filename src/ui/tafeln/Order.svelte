<script lang="ts">
  import { GOODS } from '../../sim/data/goods.ts';
  import { carries, today } from '../../sim/market.ts';
  import { skillOf } from '../../sim/modes.ts';
  import type { Offer, SpeedMode } from '../../sim/types.ts';
  import { captainOf } from '../../sim/voyage.ts';
  import Balken from '../bits/Balken.svelte';
  import Icon from '../bits/Icon.svelte';
  import Kopf from '../bits/Kopf.svelte';
  import Wahl from '../bits/Wahl.svelte';
  import { farbe, geld, geldKurz, komma, plusminus, tage, tagen, zahl } from '../format.ts';
  import { blocked, suggest, type Choice } from '../plan.ts';
  import { game, type OrderView } from '../spiel.svelte.ts';
  import { hafen, ware } from '../worte.ts';
  import { yearNow } from '../../sim/market.ts';

  let { o }: { o: OrderView } = $props();

  let more = $state(false);
  const cap = $derived(captainOf(game.s, o.ship));
  // Der Rat gilt für den ganzen Tag und kostet etwas Rechenzeit, daher nur bei Tageswechsel neu.
  const day = $derived(Math.floor(today(game.s)));
  const hint = $derived.by(() => {
    void day;
    void o.ship.id;
    return suggest(game.g, o.ship);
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
      there: goal >= 0 ? g.ports[goal].offers.filter((x) => carries(o.ship.spec, x.good)).sort((a, b) => b.pay - a.pay).slice(0, 3).map((x) => `${ware(g, x)} nach ${hafen(g, x.to)}, ${geldKurz(x.pay)}`) : [],
      now,
    };
  });
  function line(x: Offer, c: Choice) {
    const g = game.g;
    const p = o.r.parts.find((q) => q.offer.id === x.id);
    return { id: x.id, name: ware(g, x), tons: x.tons, part: p && p.tons < x.tons - 0.5 ? p.tons : 0, pay: p ? p.pay : x.pay, left: Math.floor(x.due - today(g)), tag: x.tag, tight: x.due - today(g) < c.est.days * 1.15, fresh: !!GOODS[x.good].fresh };
  }
  const speeds: { id: SpeedMode; name: string; hint: string }[] = [
    { id: 0, name: 'Spar', hint: 'Langsam, braucht gut die Hälfte des Treibstoffs' },
    { id: 1, name: 'Marsch', hint: 'Übliche Reisegeschwindigkeit' },
    { id: 2, name: 'Volle Kraft', hint: 'Schnell, durstig und auf Kosten der Maschine' },
  ];
  const cost = $derived(o.r.est ? o.r.est.fuel + o.r.est.opex + o.r.est.fees + o.r.est.canal : 0);
  const load = $derived((o.ship.spec.tdw - o.r.free) / o.ship.spec.tdw);
</script>

<div class="liste rollt" data-tour="angebote">
  {#if hint && cap}
    <div class="rat">
      <Kopf captain={cap} year={yearNow(game.g)} size={44} />
      <p>
        {#if hint.perDay < 0}
          Gewinn bringt gerade nichts. Am wenigsten verlieren wir so: {ware(game.g, { good: hint.good })} {hint.at === o.ship.port ? '' : `ab ${hafen(game.g, hint.at)} `}nach {hafen(game.g, hint.to)},
        {:else if hint.at === o.ship.port}
          {ware(game.g, { good: hint.good })} nach {hafen(game.g, hint.to)}, das bringt
        {:else}
          Hier lohnt es nicht. Ab {hafen(game.g, hint.at)} gibt es {ware(game.g, { good: hint.good })} für {hafen(game.g, hint.to)}, das bringt samt Anfahrt
        {/if}
        rund {geldKurz(Math.round(hint.perDay / 5) * 5)} am Tag.
        <button class="verweis" onclick={() => game.advise(o.ship)}>So machen wir es</button>
      </p>
    </div>
  {:else if cap}
    <div class="rat">
      <Kopf captain={cap} year={yearNow(game.g)} size={44} />
      <p>Ehrlich gesagt lohnt sich gerade gar nichts. Ich würde ein paar Tage warten{skillOf(game.g, o.ship) < 0.6 ? ', aber ich bin auch kein Kaufmann' : ''}.</p>
    </div>
  {/if}

  {#if v.held.length}
    <section class="bord">
      <h4>Noch an Bord</h4>
      {#each v.held as h, i (i)}
        <p><b>{h.text}</b> {h.to}{#if !h.own}, <span class={{ minus: h.late }}>{h.late ? 'überfällig' : `fällig in ${tagen(h.left)}`}</span>{/if}</p>
      {/each}
    </section>
  {/if}

  {#if v.goal >= 0}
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
</div>

<footer>
  <div class="raum">
    <Balken part={load} second={o.r.used / o.ship.spec.tdw} height={10} label="Laderaum" />
    <span class="klein">{o.r.used + o.ship.spec.tdw - o.r.free > 0 ? `${zahl(((o.r.used + o.ship.spec.tdw - o.r.free) / o.ship.spec.tdw) * 100)} % beladen` : 'leer'}</span>
  </div>
  <div class="fahrt">
    <Wahl label="Fahrt" value={game.draft?.speed ?? 1} options={speeds} pick={(s) => game.setDraft({ speed: s })} />
  </div>
  {#if o.r.est}
    {#if o.r.stops.length > 1}
      <p class="weg klein">
        {#each o.r.stops as s, i (s)}{#if i}<Icon name="rechts" size={13} />{/if}<button class={['verweis', { jetzt: i === 0 }]} title="Zuerst hierhin" onclick={() => game.setDraft({ first: s })}>{hafen(game.g, s)}</button>{/each}
      </p>
    {/if}
    <dl class="felder">
      <div><dt>Dauer</dt><dd>{tage(o.r.est.days)}</dd></div>
      <div><dt>Fracht</dt><dd>{geldKurz(o.r.est.revenue)}</dd></div>
      <div title="Treibstoff {geld(o.r.est.fuel)}, Schiff und Mannschaft {geld(o.r.est.opex)}, Hafengeld {geld(o.r.est.fees)}{o.r.est.canal ? `, Kanal ${geld(o.r.est.canal)}` : ''}"><dt>Kosten</dt><dd>{geldKurz(cost)}</dd></div>
      <div><dt>Am Tag</dt><dd class={o.tone === 'gut' ? farbe(o.r.est.perDay) : o.tone === 'schlecht' ? 'minus' : ''}>{plusminus(o.r.est.perDay, true)}</dd></div>
    </dl>
    {#if o.r.est.late > 0.5}<p class="warnung klein"><Icon name="achtung" size={17} />Das wird {tage(Math.ceil(o.r.est.late))} zu spät. Je Tag gehen sechs Prozent der Fracht verloren.</p>{/if}
    {#if o.r.why}<p class="warnung klein"><Icon name="achtung" size={17} />{o.r.why}</p>{/if}
  {/if}
  <div class="tun">
    <button class="knopf haupt" data-tour="ablegen" disabled={!o.r.stops.length || !!o.r.why} onclick={() => game.depart()}>
      {o.r.stops.length ? `Ablegen nach ${hafen(game.g, o.r.stops[0])}` : 'Wähle ein Ziel'}
    </button>
    <button class="knopf" title="Das Schiff bleibt liegen, und die Zeit läuft weiter" onclick={() => game.snooze(o.ship)}>Warten</button>
  </div>
  {#if o.r.est && o.r.est.nm > 0}<p class="leise klein strecke">{zahl(o.r.est.nm)} Seemeilen, {komma(o.r.est.seaDays)} Tage See, {komma(o.r.est.portDays)} Tage Hafen</p>{/if}
</footer>

<style>
  .liste {
    flex: 1;
    min-height: 120px;
  }
  h4 {
    font-size: 15px;
    font-weight: 660;
  }
  .rat {
    display: flex;
    gap: 11px;
    align-items: flex-start;
    padding: 10px 14px;
    border-bottom: 1px solid var(--strich);
    background: var(--blatt-2);
    font-size: 15px;
    line-height: 1.32;
  }
  .rat .verweis {
    white-space: nowrap;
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
  footer {
    flex: none;
    border-top: 1px solid var(--rahmen);
    background: var(--blatt);
  }
  .raum {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 14px 8px;
  }
  .raum span {
    flex: none;
    min-width: 82px;
    text-align: right;
  }
  .fahrt {
    padding: 0 14px 10px;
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
  footer .felder {
    grid-template-columns: repeat(4, auto);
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
  .strecke {
    padding: 0 14px 10px;
  }
  .strecke,
  .fahrt {
    margin-top: -1px;
  }
</style>
