<script lang="ts">
  import { untrack } from 'svelte';
  import { outlook } from '../../sim/ai.ts';
  import { PORTS } from '../../sim/data/ports.ts';
  import { SHIP_NAMES } from '../../sim/data/names.ts';
  import { beamOf, buildDays, burnPerDay, crewOf, draftOf, ENGINES, EXTRAS, lengthOf, SHIP_CLASS, SHIP_CLASSES, teuOf, type EngineId, type ExtraId, type ShipClassId, type ShipSpec } from '../../sim/data/ships.ts';
  import { newbuildPrice, orderShip, yardMax, yardQueue, yardsNow } from '../../sim/fleet.ts';
  import { hasBox, passMask, portDraft, today, yearNow } from '../../sim/market.ts';
  import { PANAMA, SUEZ } from '../../sim/routes.ts';
  import { clamp, curve } from '../../sim/util.ts';
  import Icon from '../bits/Icon.svelte';
  import Schiffsbild from '../bits/Schiffsbild.svelte';
  import { geld, geldKurz, knoten, komma, monatJahr, plusminus, zahl } from '../format.ts';
  import { game } from '../spiel.svelte.ts';
  import { aussehen } from '../worte.ts';

  const year = $derived(yearNow(game.s));
  const free = (): string => {
    const taken = new Set(game.g.ships.map((s) => s.name).concat(game.g.orders.map((o) => o.name)));
    const l = SHIP_NAMES.filter((n) => !taken.has(n));
    return l[Math.floor(Math.random() * l.length)] ?? 'Neubau';
  };

  let cls = $state<ShipClassId>(untrack(() => (year > 1968 ? 'container' : 'stueckgut')));
  /** Größe und Fahrt als Anteil zwischen kleinstem und größtem Wert. */
  let size = $state(0.45);
  let pace = $state(0.5);
  let engine = $state<EngineId>(untrack(() => (year >= 1986 ? 'diesel2' : 'diesel')));
  let extras = $state<ExtraId[]>([]);
  let yardId = $state('deichwerft');
  let name = $state(free());

  const classes = $derived(SHIP_CLASSES.filter((c) => year >= c.from));
  const yards = $derived(yardsNow(year).filter((y) => yardMax(y, cls, year) >= curve(SHIP_CLASS[cls].min, year)));
  const yard = $derived(yards.find((y) => y.id === yardId) ?? yards[0]);
  const engines = $derived(ENGINES.filter((e) => year >= e.from && year < e.until));
  const options = $derived(EXTRAS.filter((e) => year >= e.from && (!e.only || e.only.includes(cls))));
  const must = $derived<ExtraId[]>(cls === 'tanker' && year >= 1993 ? ['doppel'] : []);

  const v = $derived.by(() => {
    const g = game.s;
    const c = SHIP_CLASS[cls];
    const lo = curve(c.min, year);
    const hi = Math.max(lo, yardMax(yard, cls, year));
    const raw = lo * (hi / lo) ** size;
    const grid = raw < 3000 ? 50 : raw < 20_000 ? 250 : raw < 100_000 ? 1000 : 5000;
    const tdw = clamp(Math.round(raw / grid) * grid, lo, hi);
    const top = curve(c.speed[2], year);
    const speed = Math.round((c.speed[0] + (top - c.speed[0]) * pace) * 2) / 2;
    const spec: ShipSpec = { cls, tdw, speed, engine: engines.some((e) => e.id === engine) ? engine : engines[0].id, extras: [...new Set([...must, ...extras])].filter((e) => options.some((o) => o.id === e)), quality: yard.quality };
    const price = newbuildPrice(g, spec, yard);
    const o = outlook(g, spec, year, 100, price);
    const deep = draftOf(tdw) - 0.25;
    const mask = passMask(g, tdw);
    const ready = today(g) + yardQueue(g, cls) + buildDays(spec, yard);
    const cash = g.companies[0].cash;
    return {
      c, spec, tdw, speed, price, o, down: price * 0.3, ready, cash, look: aussehen({ spec, built: year, hull: '', id: 3 }, g.companies[0].livery, 0.6),
      len: lengthOf(spec), beam: beamOf(spec), draft: draftOf(tdw), crew: crewOf(spec, year), burn: burnPerDay(spec, year, speed), teu: cls === 'container' ? teuOf(tdw) : 0,
      ports: PORTS.filter((p, i) => p.zone <= c.maxZone && portDraft(i, year) >= deep && (cls !== 'container' || hasBox(i, year) || spec.extras.includes('kraene'))).length, all: PORTS.length,
      suez: !!(mask & SUEZ) || g.shut.suez, panama: !!(mask & PANAMA) || g.shut.panama,
    };
  });
  function order(): void {
    const label = name;
    const ok = game.act(() => {
      const r = orderShip(game.g, 0, label, v.spec, yard);
      if (typeof r === 'string') return r;
    }, 'stempel');
    if (!ok) return;
    game.say(1, `${label} ist bestellt`, `${yard.name} legt den Kiel. Übergabe im ${monatJahr(v.ready)}.`);
    name = free();
    game.page = 'bestellt';
  }
</script>

<div class="werft">
  <div class="plan">
    <Schiffsbild look={v.look} height={230} frame />
    <dl class="felder">
      <div><dt>Länge × Breite</dt><dd>{zahl(v.len)} × {zahl(v.beam)} m</dd></div>
      <div><dt>Tiefgang</dt><dd>{komma(v.draft)} m</dd></div>
      {#if v.teu}<div><dt>Container</dt><dd>{zahl(v.teu)}</dd></div>{/if}
      <div><dt>Besatzung</dt><dd>{zahl(v.crew)}</dd></div>
      <div><dt>Verbrauch am Tag</dt><dd>{komma(v.burn)} t</dd></div>
      <div><dt>Passt in</dt><dd>{v.ports} von {v.all} Häfen</dd></div>
      <div><dt>Kanäle</dt><dd>{v.suez && v.panama ? 'Suez und Panama' : v.suez ? 'nur Suez' : v.panama ? 'nur Panama' : 'zu groß für beide'}</dd></div>
    </dl>
    <div class="preis">
      <div>
        <span class="leise klein">Preis</span>
        <b class="kopf">{geld(v.price)}</b>
      </div>
      <p class="klein">Verdient zurzeit etwa <b class={v.o.perDay > 0 ? 'plus' : 'minus'}>{plusminus(v.o.perDay, true)} am Tag</b>{#if v.o.months < 400}, bezahlt nach {v.o.months > 24 ? `${zahl(v.o.months / 12)} Jahren` : `${zahl(v.o.months)} Monaten`}{/if}. Übergabe im {monatJahr(v.ready)}.</p>
    </div>
    <div class="bestellen">
      <label><span class="nurleser">Name</span><input class="eingabe" bind:value={name} maxlength="24" /></label>
      <button class="symbolknopf" onclick={() => (name = free())} aria-label="Anderer Name" title="Anderer Name"><Icon name="wuerfel" /></button>
      <button class="knopf haupt" disabled={v.cash < v.down || !name.trim()} onclick={order}>Bestellen, {geldKurz(v.down)} Anzahlung</button>
    </div>
    {#if v.cash < v.down}<p class="klein minus">Für die Anzahlung von 30 Prozent fehlen {geldKurz(v.down - v.cash)}.</p>{/if}
  </div>

  <div class="wahlen">
    <section>
      <h3>Typ</h3>
      <div class="typen">
        {#each classes as c (c.id)}<button aria-pressed={cls === c.id} onclick={() => (cls = c.id)}>{c.name}</button>{/each}
      </div>
      <p class="klein leise">{v.c.text}</p>
    </section>
    <section>
      <label class="regler"><span><b>Tragfähigkeit</b><output>{zahl(v.tdw)} t</output></span><input type="range" min="0" max="1" step="0.01" bind:value={size} /></label>
      <label class="regler"><span><b>Reisegeschwindigkeit</b><output>{knoten(v.speed)}</output></span><input type="range" min="0" max="1" step="0.02" bind:value={pace} /></label>
      <p class="klein leise">Der Verbrauch wächst mit der dritten Potenz der Geschwindigkeit. Zwei Knoten weniger sparen oft ein Drittel.</p>
    </section>
    <section>
      <h3>Antrieb</h3>
      {#each engines as e (e.id)}
        <label class="punkt"><input type="radio" name="antrieb" checked={v.spec.engine === e.id} onchange={() => (engine = e.id)} /><span><b>{e.name}</b><small>{e.text}</small></span></label>
      {/each}
    </section>
    <section>
      <h3>Ausstattung</h3>
      {#each options as e (e.id)}
        <label class="punkt">
          <input type="checkbox" checked={v.spec.extras.includes(e.id)} disabled={must.includes(e.id)} onchange={() => (extras = extras.includes(e.id) ? extras.filter((x) => x !== e.id) : [...extras, e.id])} />
          <span><b>{e.name}</b> <i>plus {zahl(e.cost * 100)} %</i><small>{e.text}</small></span>
        </label>
      {/each}
    </section>
    <section>
      <h3>Werft</h3>
      {#each yards as y (y.id)}
        <label class="punkt"><input type="radio" name="werft" checked={yard.id === y.id} onchange={() => (yardId = y.id)} /><span><b>{y.name}</b> <i>{y.place}</i><small>{y.text}</small></span></label>
      {/each}
    </section>
  </div>
</div>

<style>
  .werft {
    display: grid;
    grid-template-columns: minmax(0, 1.25fr) minmax(320px, 1fr);
  }
  .plan {
    position: sticky;
    top: 0;
    align-self: start;
    padding: 20px 24px 24px;
  }
  .felder {
    grid-template-columns: repeat(3, 1fr);
    margin-top: 14px;
    border: 1px solid var(--strich);
  }
  .felder dd {
    font-size: 15.5px;
  }
  /* Sieben Angaben in drei Spalten: Die letzte bekommt die ganze Zeile. */
  .felder > div:last-child:nth-child(3n + 1) {
    grid-column: 1 / -1;
  }
  .preis {
    display: flex;
    align-items: flex-end;
    gap: 24px;
    margin-top: 18px;
  }
  .preis .kopf {
    display: block;
    white-space: nowrap;
  }
  .bestellen {
    display: grid;
    grid-template-columns: 1fr auto auto;
    align-items: center;
    gap: 8px;
    margin-top: 16px;
  }
  .plan > .minus {
    margin-top: 8px;
  }
  .wahlen {
    border-left: 1px solid var(--strich);
  }
  section {
    padding: 16px 24px 17px;
  }
  section + section {
    border-top: 1px solid var(--strich);
  }
  .typen {
    display: flex;
    flex-wrap: wrap;
    gap: 7px;
    margin: 9px 0 10px;
  }
  .typen button {
    min-height: 34px;
    padding: 3px 11px;
    border: 1px solid var(--strich);
    border-radius: 3px;
    background: var(--blatt);
    font-size: 15px;
    font-weight: 620;
  }
  .typen button:hover {
    border-color: var(--rahmen);
  }
  .typen button[aria-pressed='true'] {
    border-color: var(--ink);
    background: var(--ink);
    color: var(--blatt);
  }
  .regler {
    display: block;
    margin-bottom: 4px;
  }
  .regler span {
    display: flex;
    justify-content: space-between;
  }
  .regler b,
  .regler output {
    font-weight: 660;
  }
  .punkt {
    display: flex;
    gap: 10px;
    margin-top: 9px;
    line-height: 1.25;
    cursor: pointer;
  }
  .punkt input {
    flex: none;
    width: 17px;
    height: 17px;
    margin: 2px 0 0;
    accent-color: var(--magenta);
  }
  .punkt b {
    font-weight: 640;
  }
  .punkt i {
    color: var(--ink-3);
    font-size: 14px;
    font-style: normal;
  }
  small {
    display: block;
    color: var(--ink-2);
    font-size: 14px;
  }
  @media (max-width: 860px) {
    .werft {
      grid-template-columns: 1fr;
    }
    .plan {
      position: static;
      padding: 12px;
    }
    .preis {
      flex-direction: column;
      align-items: flex-start;
      gap: 6px;
    }
    .bestellen {
      grid-template-columns: 1fr auto;
    }
    .bestellen .haupt {
      grid-column: 1 / -1;
    }
    .wahlen {
      border-left: 0;
      border-top: 1px solid var(--strich);
    }
    section {
      padding-inline: 14px;
    }
  }
</style>
