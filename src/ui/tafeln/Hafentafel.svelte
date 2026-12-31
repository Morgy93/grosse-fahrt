<script lang="ts">
  import { GOODS, goodName } from '../../sim/data/goods.ts';
  import { PORTS, ZONE_NAME } from '../../sim/data/ports.ts';
  import { OFFICE_NAME, officeCost, setOffice } from '../../sim/finance.ts';
  import { has } from '../../sim/goals.ts';
  import { hasBox, iced, isShut, knownPrice, livePrices, officeAt, portDraft, portSize, today, tradesNow, yearNow } from '../../sim/market.ts';
  import { curve } from '../../sim/util.ts';
  import Icon from '../bits/Icon.svelte';
  import { geld, geldKurz, komma, tagen, zahl } from '../format.ts';
  import { game } from '../spiel.svelte.ts';
  import { hafen, lage, ware } from '../worte.ts';

  let { index }: { index: number } = $props();
  const GROESSE = ['Anlegestelle', 'kleiner Hafen', 'mittlerer Hafen', 'großer Hafen', 'Großhafen', 'Welthafen'];

  const v = $derived.by(() => {
    const g = game.s;
    const p = PORTS[index];
    const st = g.ports[index];
    const year = yearNow(g);
    const office = officeAt(g.companies[0], index);
    const size = portSize(index, year);
    const list = (dir: 1 | -1) =>
      tradesNow(index, year)
        .filter((t) => (dir > 0 ? t.dir > 0 : t.dir < 0))
        .sort((a, b) => curve(b.weight, year) - curve(a.weight, year))
        .map((t) => ({ good: t.good, name: goodName(GOODS[t.good], year), k: knownPrice(g, index, t.good) }));
    return {
      p, year, office, name: hafen(g, index), size,
      art: GROESSE[Math.min(5, Math.max(0, Math.round(size * 0.85)))],
      open: p.zone <= game.zone,
      shut: isShut(g, index) ? st.shutWhy : iced(g, index) ? 'Vereist, nur für Eisklasse' : st.queue > 1.2 ? 'Stau auf der Reede' : '',
      draft: portDraft(index, year), box: hasBox(index, year), bond: Math.round(st.bond),
      ex: list(1), im: list(-1), live: livePrices(g, index), seen: st.seenDay >= 0 ? Math.floor(today(g) - st.seenDay) : -1,
      ships: g.ships.filter((s) => s.owner === 0 && s.port === index && s.state !== 'sea').map((s) => ({ id: s.id, name: s.name, text: lage(g, s).text })),
      coming: g.ships.filter((s) => s.owner === 0 && s.state === 'sea' && s.dest === index).map((s) => ({ id: s.id, name: s.name })),
      offers: [...st.offers].sort((a, b) => b.pay - a.pay).slice(0, 14).map((o) => ({ id: o.id, text: `${zahl(o.tons)} t ${ware(g, o)}`, to: hafen(g, o.to), pay: o.pay, tag: o.tag })),
      canOffice: has(g, 'kontore') && p.zone <= game.zone && (!office || office.level < 3),
      cost: officeCost(index, ((office?.level ?? 0) + 1) as 1 | 2 | 3, year),
      cash: g.companies[0].cash,
      waiting: game.due[0],
    };
  });
</script>

{#snippet posten(t: { good: number; name: string; k: { price: number } | null })}
  <p><button title="Auf der Karte zeigen, wer {t.name} verkauft und wer sie sucht" onclick={() => game.showGood(t.good)}>{t.name}</button><b>{t.k ? geldKurz(t.k.price) : ''}</b></p>
{/snippet}

<div class="tafel">
  <header>
    <div>
      <h2>{v.name}</h2>
      <p class="klein leise">{v.art}, {ZONE_NAME[v.p.zone]}</p>
    </div>
    <button class="symbolknopf" onclick={() => game.select(null)} aria-label="Tafel schließen"><Icon name="zu" /></button>
  </header>
  <div class="rollt">
    <p class="text">{v.p.text}</p>
    {#if v.shut}<p class="warnung"><Icon name="achtung" size={18} />{v.shut}</p>{/if}
    <dl class="felder">
      <div><dt>Wassertiefe</dt><dd>{komma(v.draft)} m</dd></div>
      <div><dt>Container</dt><dd>{v.box ? 'Terminal' : 'keins'}</dd></div>
      <div><dt>Dein Ansehen</dt><dd>{v.bond} von 100</dd></div>
    </dl>

    {#if v.ships.length || v.coming.length}
      <section>
        <h3>Deine Schiffe</h3>
        {#each v.ships as s (s.id)}<p><button class="verweis" onclick={() => game.select({ kind: 'ship', id: s.id })}>{s.name}</button> <span class="klein leise">{s.text}</span></p>{/each}
        {#each v.coming as s (s.id)}<p><button class="verweis" onclick={() => game.select({ kind: 'ship', id: s.id }, { show: true })}>{s.name}</button> <span class="klein leise">ist auf dem Weg hierher</span></p>{/each}
      </section>
    {/if}

    {#if v.office || v.canOffice}
      <section class="kontor">
        <div>
          <h3>{v.office ? OFFICE_NAME[v.office.level] : 'Noch kein Kontor'}</h3>
          <p class="klein leise">{v.office ? 'Schnelleres Laden, mehr Angebote, frische Preise und ein Lager.' : 'Ein eigenes Büro bringt schnelleres Laden, mehr Angebote, frische Preise und ein Lager.'}</p>
        </div>
        {#if v.canOffice}
          <button class="knopf schmal" disabled={v.cash < v.cost} onclick={() => game.act(() => setOffice(game.g, 0, index))}>{v.office ? `Ausbau zu ${OFFICE_NAME[v.office.level + 1]}` : 'Eröffnen'}, {geldKurz(v.cost)}</button>
        {/if}
      </section>
    {/if}

    <section class="waren">
      <div>
        <h3>Verkauft</h3>
        {#each v.ex as t (t.good)}{@render posten(t)}{/each}
      </div>
      <div>
        <h3>Sucht</h3>
        {#each v.im as t (t.good)}{@render posten(t)}{/each}
      </div>
      <p class="klein leise stand">{v.live ? 'Preise je Tonne, von heute' : v.seen >= 0 ? `Preise je Tonne, vor ${tagen(v.seen)} gesehen` : 'Übliche Preise je Tonne, hier war noch keins deiner Schiffe'}</p>
    </section>

    {#if v.offers.length}
      <section>
        <h3>Fracht ab {v.name}</h3>
        {#each v.offers as o (o.id)}
          <p class="posten"><span>{o.text}<small>nach {o.to}{#if o.tag === 'eilig'}, eilig{/if}</small></span><b>{geld(o.pay)}</b></p>
        {/each}
      </section>
    {/if}
  </div>
  {#if v.waiting}
    <footer><button class="knopf" onclick={() => game.select({ kind: 'ship', id: v.waiting.id })}><Icon name="links" size={18} />Zurück zur Order der {v.waiting.name}</button></footer>
  {/if}
</div>

<style>
  .tafel {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
  }
  header {
    display: flex;
    justify-content: space-between;
    padding: 10px 6px 9px 14px;
    border-bottom: 1px solid var(--rahmen);
  }
  .rollt {
    flex: 1;
    min-height: 0;
  }
  .text {
    padding: 11px 14px 12px;
  }
  .warnung {
    display: flex;
    gap: 8px;
    align-items: center;
    padding: 7px 14px;
    background: var(--gelb-3);
    font-weight: 600;
  }
  section {
    padding: 11px 14px 12px;
    border-bottom: 1px solid var(--strich);
  }
  .felder {
    grid-template-columns: repeat(3, 1fr);
  }
  .kontor {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .kontor .knopf {
    flex: none;
    max-width: 150px;
  }
  .waren {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px 18px;
  }
  .waren p:not(.stand) {
    display: flex;
    justify-content: space-between;
    gap: 6px;
    padding-top: 3px;
    font-size: 15px;
    line-height: 1.25;
  }
  .waren b {
    font-weight: 560;
    white-space: nowrap;
  }
  .waren button {
    padding: 0;
    border: 0;
    background: none;
    text-align: left;
    text-decoration: underline var(--strich);
    text-underline-offset: 3px;
  }
  .waren button:hover {
    color: var(--magenta);
    text-decoration-color: currentColor;
  }
  .stand {
    grid-column: 1 / -1;
  }
  .posten {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    padding: 5px 0;
    border-top: 1px solid var(--strich);
    line-height: 1.25;
  }
  h3 + .posten {
    margin-top: 6px;
  }
  .posten b {
    font-weight: 620;
    white-space: nowrap;
  }
  small {
    display: block;
    color: var(--ink-2);
    font-size: 14px;
  }
  footer {
    padding: 10px 14px;
    border-top: 1px solid var(--rahmen);
  }
  footer .knopf {
    width: 100%;
  }
</style>
