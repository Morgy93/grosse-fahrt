<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { Chart, type FlagMark, type Pick, type PortMark, type ShipMark } from '../map/chart.ts';
  import { colorsOf } from '../map/theme.ts';
  import { yOf } from '../map/geo.ts';
  import { GOODS, goodName } from '../sim/data/goods.ts';
  import { PORTS } from '../sim/data/ports.ts';
  import { iced, isShut, knownPrice, officeAt, portSize, tradesNow, yearNow } from '../sim/market.ts';
  import { routeNodes, track, type Track } from '../sim/routes.ts';
  import type { GameState, Ship } from '../sim/types.ts';
  import { maskOf, shipById, shipPosition, whyNot } from '../sim/voyage.ts';
  import Icon from './bits/Icon.svelte';
  import { prefs } from './einstellungen.svelte.ts';
  import { geldKurz, komma, plusminus, preis, reihe, schild, tagen, zahl } from './format.ts';
  import type { Tone } from './plan.ts';
  import { game } from './spiel.svelte.ts';
  import { aussehen, fuellung, hafen, lage, typ } from './worte.ts';

  let { insets }: { insets: { left: number; right: number; top: number; bottom: number } } = $props();

  let host: HTMLDivElement;
  let layer: HTMLDivElement;
  let chart = $state.raw<Chart | null>(null);
  let tip = $state.raw<{ pick: Pick; x: number; y: number } | null>(null);

  const pos = { lon: 0, lat: 0, course: 0 };
  const marks = new Map<number, ShipMark>();
  let live: { s: Ship; m: ShipMark }[] = [];
  let portSign = '';
  let flagSign = '';
  let netSign = '';
  let previewSign = '';

  const home = (): { x: number; y: number; span: number } => {
    const p = PORTS[game.g.companies[0].home];
    return { x: p.lon + (game.zone === 1 ? 3 : 0), y: yOf(p.lat) + (game.zone === 1 ? 2 : 0), span: game.zone === 1 ? 19 : game.zone === 2 ? 46 : 90 };
  };

  onMount(() => {
    const c = new Chart(host, { theme: prefs.theme, view: home(), calm: prefs.ruhig, small: prefs.klein });
    c.setZone(game.zone, false);
    c.jump(home());
    c.onPick = pick;
    c.onHover = (p, x, y) => (tip = p ? { pick: p, x, y } : null);
    chart = c;
    game.chart = c;
    game.where = (s) => {
      shipPosition(s, pos, game.extra(s));
      return { lon: pos.lon, lat: pos.lat };
    };
    return () => {
      game.chart = null;
      c.dispose();
    };
  });

  function pick(p: Pick | null, double: boolean): void {
    tip = null;
    if (!p) {
      if (!game.order && !game.line) game.select(null);
      return;
    }
    if (p.kind === 'ship') {
      const s = shipById(game.g, p.id);
      if (s?.owner === 0 && !game.line) game.select(p);
      return;
    }
    if (double) return;
    if (game.line) game.toggleStop(p.index);
    else if (game.order) game.aim(p.index);
    else game.select(p);
  }

  // ---------------------------------------------------------------- Vom Spielstand auf die Karte

  function putShips(g: GameState, c: Chart): void {
    const list: ShipMark[] = [];
    const berths = new Map<number, number>();
    const alive = new Set<number>();
    live = [];
    for (const own of [true, false]) {
      for (const s of g.ships) {
        if ((s.owner === 0) !== own) continue;
        const sea = s.state === 'sea';
        shipPosition(s, pos, game.extra(s));
        if (!own && !c.inZone(pos.lon, pos.lat)) continue;
        let berth = 0;
        if (!sea) {
          berth = berths.get(s.port) ?? 0;
          if (!own && berth > 5) continue;
          berths.set(s.port, berth + 1);
        }
        const load = Math.round(fuellung(s) * 4) / 4;
        const look = aussehen(s, g.companies[s.owner].livery, load);
        let m = marks.get(s.id);
        if (m) Object.assign(m, { own, look, lon: pos.lon, lat: pos.lat, course: pos.course, port: sea ? -1 : s.port, berth, track: sea ? track(s.nodes) : null, done: s.done });
        else {
          m = { id: s.id, own, lon: pos.lon, lat: pos.lat, course: pos.course, tdw: s.spec.tdw, look, port: sea ? -1 : s.port, berth, track: sea ? track(s.nodes) : null, done: s.done };
          marks.set(s.id, m);
        }
        alive.add(s.id);
        list.push(m);
        if (sea) live.push({ s, m });
      }
    }
    for (const id of marks.keys()) if (!alive.has(id)) marks.delete(id);
    c.setShips(list);
  }

  /** So viele Käufer eigener Ware bekommen eine Zahl. Mehr davon machen die Karte unleserlich. */
  const BUYERS = 16;

  function putPorts(g: GameState, c: Chart): void {
    const year = yearNow(g);
    const o = game.order;
    const line = game.line;
    const notes = new Map<number, { text: string; tone: Tone | 'halt'; pull?: number }>();
    if (game.trade) game.trade.list.forEach((x, i) => (i < BUYERS || x.to === game.draft?.extra) && notes.set(x.to, { text: schild(x.r.perDay), tone: x.tone, pull: 1 - i / BUYERS }));
    else if (o) o.list.forEach((x) => notes.set(x.to, { text: schild(x.est.perDay), tone: x.tone }));
    else if (!line && game.ware >= 0) {
      PORTS.forEach((_, i) => {
        const t = tradesNow(i, year).find((x) => x.good === game.ware);
        const price = t ? knownPrice(g, i, t.good)!.price : 0;
        if (t) notes.set(i, { text: price < 99.5 ? komma(price) : zahl(price), tone: t.dir > 0 ? 'halt' : 'gut' });
      });
    }
    // Beim Planen einer Linie: die Nummern der Halte und die acht einträglichsten weiteren Häfen.
    const halts = new Map<number, string>();
    line?.stops.forEach((p, i) => halts.set(p, halts.has(p) ? `${halts.get(p)}, ${i + 1}` : `${i + 1}`));
    const more = new Map([...(game.plan?.next ?? [])].filter(([p, x]) => x > 0 && !halts.has(p)).sort((a, b) => b[1] - a[1]).slice(0, 8));
    const here = new Map<number, number>();
    for (const s of g.ships) if (s.owner === 0 && s.state !== 'sea') here.set(s.port, (here.get(s.port) ?? 0) + 1);
    const list: PortMark[] = PORTS.map((p, index) => {
      const d = notes.get(index);
      const open = o ? index === o.ship.port || !whyNot(g, o.ship, index) : p.zone <= game.zone;
      return {
        index, name: hafen(g, index), lon: p.lon, lat: p.lat, size: portSize(index, year), open, office: !!officeAt(g.companies[0], index),
        shut: isShut(g, index) ? 'streik' : iced(g, index) ? 'eis' : '', ships: here.get(index) ?? 0,
        note: d ? d.text : halts.has(index) ? `Halt ${halts.get(index)}` : more.has(index) ? schild(more.get(index)!) : '', tone: d ? d.tone : halts.has(index) ? 'halt' : more.has(index) ? 'gut' : '', pull: d?.pull,
      };
    });
    const sign = list.map((m) => `${m.name}${m.open ? 1 : 0}${m.office ? 1 : 0}${m.shut}${m.ships}${m.note}${m.tone}${Math.round(m.size * 2)}`).join();
    if (sign === portSign) return;
    portSign = sign;
    c.setPorts(list);
    c.setIce(list.filter((m) => m.shut === 'eis' && c.inZone(m.lon, m.lat)).map((m) => ({ lon: m.lon, lat: m.lat })));
  }

  function putFlags(g: GameState, c: Chart): void {
    const list: FlagMark[] = [];
    for (const co of g.companies) {
      if (!co.alive) continue;
      const places = co.id === 0 ? co.offices.map((x) => ({ port: x.port, level: x.level as number })) : [{ port: co.home, level: 2 }];
      if (co.id === 0 && !places.some((x) => x.port === co.home)) places.push({ port: co.home, level: 1 });
      for (const x of places) if (c.inZone(PORTS[x.port].lon, PORTS[x.port].lat)) list.push({ port: x.port, lon: PORTS[x.port].lon, lat: PORTS[x.port].lat, livery: co.livery, level: x.level, own: co.id === 0 });
    }
    const sign = `${game.zone}${JSON.stringify(list)}`;
    if (sign === flagSign) return;
    flagSign = sign;
    c.setFlags(list);
  }

  const legs = (ship: Ship, from: number, stops: readonly number[]): Track[] => {
    const mask = maskOf(game.g, ship);
    let at = from;
    const out: Track[] = [];
    for (const s of stops) {
      const n = routeNodes(at, s, mask);
      if (n.length > 1) out.push(track(n));
      at = s;
    }
    return out;
  };

  function putRoutes(g: GameState, c: Chart): void {
    const sel = game.sel?.kind === 'ship' ? shipById(g, game.sel.id) : undefined;
    const shown = sel?.state === 'sea' ? sel : game.follow >= 0 ? shipById(g, game.follow) : undefined;
    c.setRoute(shown?.state === 'sea' ? track(shown.nodes) : null, shown?.done ?? 0);
    const o = game.order;
    const stops = o ? (game.hint >= 0 ? [game.hint] : o.r.stops) : [];
    const l = game.line;
    const sign = o ? `${o.ship.id}:${stops.join()}` : '';
    if (sign !== previewSign) {
      previewSign = sign;
      c.setPreview(o ? legs(o.ship, o.ship.port, stops) : []);
    }
    const net = l ? `plan:${l.stops.join()}` : game.sel?.kind === 'port' ? '' : g.lines.filter((x) => x.owner === 0).map((x) => `${x.id}:${x.stops.join('-')}`).join();
    if (net !== netSign) {
      netSign = net;
      const loops = l ? [{ stops: l.stops, strong: true }] : net ? g.lines.filter((x) => x.owner === 0).map((x) => ({ stops: x.stops, strong: false })) : [];
      const color = colorsOf(prefs.theme).route;
      c.setNetwork(loops.filter((x) => x.stops.length > 1).map((x) => ({ color, strong: x.strong, tracks: x.stops.map((p, i) => track(routeNodes(p, x.stops[(i + 1) % x.stops.length], 7))) })));
    }
  }

  $effect(() => {
    if (!chart) return;
    const g = game.s;
    chart.setZone(game.zone, true);
    putShips(g, chart);
    putPorts(g, chart);
    putFlags(g, chart);
    putRoutes(g, chart);
    chart.setStorms(g.storms.map((s) => ({ id: s.id, lon: s.lon, lat: s.lat, radius: s.radius, power: s.power })));
  });
  $effect(() => {
    if (!chart) return;
    chart.select(game.sel);
    chart.highlight(game.hint >= 0 ? { kind: 'port', index: game.hint } : null);
  });
  $effect(() => {
    if (!chart) return;
    chart.setTheme(prefs.theme);
    // Das Liniennetz trägt seine Farbe selbst und muss neu gezogen werden.
    netSign = '-';
    untrack(() => game.bump());
  });
  $effect(() => {
    if (!chart) return;
    chart.setInsets(insets, { left: 0, right: 0, top: insets.top, bottom: 0 });
    // Schiebt sich eine Tafel über das gewählte Schiff oder den Hafen, rückt die Karte nach.
    untrack(() => {
      const p = game.sel;
      const s = p?.kind === 'ship' ? shipById(game.g, p.id) : undefined;
      if (game.draft) game.survey();
      else if (p?.kind === 'port') chart!.reveal(PORTS[p.index].lon, PORTS[p.index].lat);
      else if (s) {
        shipPosition(s, pos, game.extra(s));
        chart!.reveal(pos.lon, pos.lat);
      }
    });
  });

  // ---------------------------------------------------------------- Laufendes Bild

  export function frame(now: number): void {
    if (!chart) return;
    if (game.running) {
      for (const { s, m } of live) {
        const x = game.extra(s);
        shipPosition(s, pos, x);
        m.lon = pos.lon;
        m.lat = pos.lat;
        m.course = pos.course;
        m.done = s.done + x;
      }
      chart.touch();
    }
    chart.tick(now);
    for (const el of layer.children as HTMLCollectionOf<HTMLElement>) {
      const id = Number(el.dataset.id);
      const at = el.dataset.art === 'schiff' ? chart.shipAt(id) : chart.portAt(id);
      const seen = !!at?.seen;
      el.style.visibility = seen ? '' : 'hidden';
      if (at) el.style.transform = `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px)`;
    }
  }

  /** Warenkarte: Wer verkauft, wer sucht? */
  const market = $derived(game.ware >= 0 && !game.order && !game.line ? { name: goodName(GOODS[game.ware], yearNow(game.s)) } : null);
  const waits = $derived.by(() => {
    const g = game.s;
    return g.ships.filter((s) => s.owner === 0 && s.state === 'idle' && s.mode === 'hand' && s.captain >= 0 && !(game.sel?.kind === 'ship' && game.sel.id === s.id)).map((s) => ({ id: s.id, name: s.name }));
  });
  const hover = $derived.by(() => {
    const g = game.s;
    if (!tip) return null;
    if (tip.pick.kind === 'ship') {
      const s = shipById(g, tip.pick.id);
      if (!s) return null;
      const own = s.owner === 0;
      return { title: s.name, sub: own ? lage(g, s).text : `${typ(s)} der ${g.companies[s.owner].name}`, extra: own ? [...new Set(s.lots.map((l) => GOODS[l.good].name))].slice(0, 3).join(', ') : '' };
    }
    const i = tip.pick.index;
    const p = g.ports[i];
    const o = game.order;
    const t = game.trade;
    if (o && t && i !== o.ship.port) {
      const x = t.list.find((y) => y.to === i);
      const goods = (l: readonly { good: number }[]): string => reihe(l.map((y) => goodName(GOODS[y.good], yearNow(g))));
      if (x) return { title: hafen(g, i), sub: `${plusminus(x.r.perDay, true)} am Tag`, extra: `${goods(x.r.goods.filter((y) => y.to === i))}: etwa ${plusminus(x.r.profit, true)} in ${tagen(x.r.est!.days)}` };
      const why = whyNot(g, o.ship, i);
      return { title: hafen(g, i), sub: why || (game.focus.length ? `Kein Käufer für ${goods(game.focus.map((good) => ({ good })))}` : 'Kauft nichts von hier. Klick für eine Leerfahrt.'), extra: '' };
    }
    const d = o?.list.find((x) => x.to === i);
    if (o && i !== o.ship.port) {
      if (d) return { title: hafen(g, i), sub: `${plusminus(d.est.perDay, true)} am Tag`, extra: `${geldKurz(d.est.revenue)} Fracht in ${Math.round(d.est.days)} Tagen` };
      return { title: hafen(g, i), sub: whyNot(g, o.ship, i) || 'Keine Ladung dorthin. Klick für eine Leerfahrt.', extra: '' };
    }
    const shut = isShut(g, i) ? `Geschlossen: ${p.shutWhy}` : '';
    const w = market && tradesNow(i, yearNow(g)).find((x) => x.good === game.ware);
    if (w) return { title: hafen(g, i), sub: `${w.dir > 0 ? 'Verkauft' : 'Sucht'} ${market!.name} zu ${preis(knownPrice(g, i, w.good)!.price)} je Tonne`, extra: shut };
    return { title: hafen(g, i), sub: shut || (PORTS[i].zone <= game.zone ? `${p.offers.length} Angebote am Schwarzen Brett` : 'Noch ohne passendes Patent'), extra: '' };
  });
</script>

<div class={['karte', { gedimmt: game.screen !== 'karte' }]}>
  <div class="seekarte" bind:this={host} role="application" aria-label="Seekarte. Häfen und Schiffe lassen sich auch über die Listen auswählen."></div>
  <div class="schilder" bind:this={layer}>
    {#each waits as w (w.id)}
      <button class="wartet" data-art="schiff" data-id={w.id} onclick={() => game.select({ kind: 'ship', id: w.id })}><span>{w.name}</span></button>
    {/each}
    {#each game.floats as f (f.id)}
      <div class="betrag" data-art="hafen" data-id={f.port}><b class={f.value < 0 ? 'minus' : 'plus'} onanimationend={() => game.sink(f.id)}>{plusminus(f.value, true)}</b></div>
    {/each}
  </div>
  {#if market}
    <div class="warenkarte blatt" style:left="{insets.left + 12}px" style:top="{insets.top + 12}px">
      <b>{market.name}</b>
      <span class="sie">verkauft</span>
      <span class="ihn">sucht</span>
      <small>Dollar je Tonne</small>
      <button class="symbolknopf" onclick={() => (game.ware = -1)} aria-label="Warenkarte schließen" title="Warenkarte schließen"><Icon name="zu" size={16} /></button>
    </div>
  {/if}
  {#if hover && tip}
    <div class="tipp blatt" style:left="{Math.min(tip.x + 16, innerWidth - 260)}px" style:top="{tip.y + 18}px">
      <b>{hover.title}</b>
      <span>{hover.sub}</span>
      {#if hover.extra}<span class="leise">{hover.extra}</span>{/if}
    </div>
  {/if}
  <div class="lupe blatt" style:left="{insets.left + 12}px" style:bottom="{insets.bottom + 14}px">
    <button class="symbolknopf" onclick={() => chart?.zoomBy(0.62)} aria-label="Näher heran" title="Näher heran (+)"><Icon name="plus" /></button>
    <button class="symbolknopf" onclick={() => chart?.zoomBy(1.6)} aria-label="Weiter weg" title="Weiter weg (−)"><Icon name="minus" /></button>
    <button class="symbolknopf" onclick={() => chart?.overview()} aria-label="Ganzes Fahrtgebiet" title="Ganzes Fahrtgebiet (0)"><Icon name="welt" /></button>
  </div>
</div>

<style>
  .karte,
  .seekarte {
    position: absolute;
    inset: 0;
  }
  .schilder {
    position: absolute;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
  }
  .warenkarte {
    position: absolute;
    z-index: 3;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 3px 9px;
    max-width: calc(100vw - 24px);
    padding: 3px 3px 3px 13px;
  }
  .warenkarte span {
    padding: 0 7px 1px;
    border-radius: 2px;
    color: var(--auf-farbe);
    background: var(--magenta);
    font-size: 14px;
    font-weight: 620;
  }
  .warenkarte .ihn {
    color: var(--auf-gruen);
    background: var(--gruen);
  }
  .warenkarte small {
    color: var(--ink-2);
    font-size: 14px;
  }
  .wartet {
    position: absolute;
    left: 0;
    top: 0;
    width: 0;
    height: 0;
    padding: 0;
    border: 0;
    background: none;
  }
  .wartet span {
    position: absolute;
    bottom: 13px;
    left: 0;
    transform: translateX(-50%);
    padding: 1px 8px 2px;
    border: 1px solid #1c2a33;
    border-radius: 2px;
    background: var(--gelb);
    color: #1c2a33;
    font-size: 14.5px;
    font-weight: 660;
    line-height: 18px;
    white-space: nowrap;
    pointer-events: auto;
    animation: melden 0.35s cubic-bezier(0.2, 1.6, 0.4, 1);
  }
  .wartet span::after {
    content: '';
    position: absolute;
    left: calc(50% - 4px);
    bottom: -5px;
    width: 8px;
    height: 8px;
    border: solid #1c2a33;
    border-width: 0 1px 1px 0;
    background: var(--gelb);
    transform: rotate(45deg);
  }
  @keyframes melden {
    from {
      transform: translateX(-50%) translateY(8px) scale(0.6);
      opacity: 0;
    }
  }
  .betrag {
    position: absolute;
    left: 0;
    top: 0;
    width: 0;
    height: 0;
  }
  .betrag b {
    position: absolute;
    left: 0;
    bottom: 10px;
    font-size: 19px;
    font-weight: 760;
    white-space: nowrap;
    text-shadow: var(--karte-hof);
    animation: steigen 2.4s ease-out forwards;
  }
  @keyframes steigen {
    from {
      transform: translate(-50%, 6px);
      opacity: 0;
    }
    14% {
      transform: translate(-50%, -8px);
      opacity: 1;
    }
    70% {
      opacity: 1;
    }
    to {
      transform: translate(-50%, -52px);
      opacity: 0;
    }
  }
  .tipp {
    position: absolute;
    z-index: 5;
    display: flex;
    flex-direction: column;
    max-width: 250px;
    padding: 6px 11px 8px;
    font-size: 14.5px;
    line-height: 1.28;
    pointer-events: none;
  }
  .tipp b {
    font-size: 16px;
  }
  .lupe {
    position: absolute;
    z-index: 4;
    display: flex;
    flex-direction: column;
    box-shadow: none;
    transition: left 0.2s;
  }
  .lupe button + button {
    border-top: 1px solid var(--strich);
    border-radius: 0;
  }
  @media (max-width: 760px) {
    .lupe {
      display: none;
    }
  }
</style>
