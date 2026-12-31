<script lang="ts">
  import { untrack } from 'svelte';
  import { CARGO_CLASS_NAME, GOODS, type CargoClass } from '../../sim/data/goods.ts';
  import { PORTS } from '../../sim/data/ports.ts';
  import { carries, freeSpace, spaceFor, today } from '../../sim/market.ts';
  import { portDistance } from '../../sim/routes.ts';
  import type { GameState, Offer, Ship } from '../../sim/types.ts';
  import { estimate, knotsOf, maskOf, shipById, whyNot } from '../../sim/voyage.ts';
  import { farbe, geld, komma, plusminus, tagen, zahl } from '../format.ts';
  import { game } from '../spiel.svelte.ts';
  import { hafen, ware } from '../worte.ts';

  let who = $state(untrack(() => (game.due[0] ?? game.g.ships.find((s) => s.owner === 0 && s.mode === 'hand') ?? game.g.ships.find((s) => s.owner === 0))?.id ?? -1));
  let cls = $state<CargoClass | ''>('');

  /** Tagesgewinn, wenn dieses Schiff die Ladung von seinem Standort aus holt. */
  function perDay(g: GameState, s: Ship, o: Offer): number | null {
    if (!carries(s.spec, o.good)) return null;
    const unit = spaceFor(s.spec, o.good, 1);
    const tons = Math.min(o.tons, s.spec.tdw / unit);
    if (tons < o.tons - 0.5 && !o.split) return null;
    const at = s.state === 'sea' ? s.dest : s.port;
    const empty: Ship = { ...s, lots: [], work: 0, state: 'idle', port: at };
    if ((at !== o.from && whyNot(g, empty, o.from)) || whyNot(g, empty, o.to)) return null;
    const lot = { good: o.good, tons, to: o.to, pay: (o.pay * tons) / o.tons, due: o.due };
    const run = estimate(g, { ...empty, port: o.from }, [lot], [o.to]);
    if (!Number.isFinite(run.nm)) return null;
    if (at === o.from) return run.perDay;
    const go = estimate(g, empty, [], [o.from]);
    return Number.isFinite(go.nm) ? (run.profit + go.profit) / (run.days + go.days) : null;
  }

  const v = $derived.by(() => {
    const g = game.s;
    const s = shipById(g, who);
    const now = today(g);
    const all: { o: Offer; day: number | null }[] = [];
    PORTS.forEach((p, i) => {
      if (p.zone > game.zone) return;
      for (const o of g.ports[i].offers) {
        if (PORTS[o.to].zone > game.zone || (cls && GOODS[o.good].cls !== cls)) continue;
        const day = s ? perDay(g, s, o) : null;
        if (!s || day !== null) all.push({ o, day });
      }
    });
    all.sort((a, b) => (s ? b.day! - a.day! : b.o.pay - a.o.pay));
    const reach = s && s.state === 'sea' ? Math.max(0, s.total - s.done) / (knotsOf(g, s) * 24) : 0;
    return {
      ship: s ? { name: s.name, where: s.state === 'sea' ? `kommt in ${tagen(reach)} in ${hafen(g, s.dest)} an` : `liegt in ${hafen(g, s.port)}`, free: s.state === 'idle' && s.mode === 'hand', room: freeSpace(s), id: s.id } : null,
      n: all.length,
      ships: g.ships.filter((x) => x.owner === 0).map((x) => ({ id: x.id, name: x.name })),
      rows: all.slice(0, 80).map(({ o, day }) => ({ id: o.id, from: hafen(g, o.from), to: hafen(g, o.to), at: o.from, dest: o.to, good: ware(g, o), kind: CARGO_CLASS_NAME[GOODS[o.good].cls], tons: o.tons, split: o.split, pay: o.pay, per: o.pay / o.tons, left: o.due - now, until: o.until - now, tag: o.tag, day, nm: portDistance(o.from, o.to, s ? maskOf(g, s) : 7), here: !!s && s.state !== 'sea' && s.port === o.from })),
    };
  });
  /** Schiff direkt auf dieses Angebot ansetzen, sonst den Hafen zeigen. */
  function open(r: (typeof v.rows)[number]): void {
    const s = v.ship;
    if (!s?.free) {
      game.select({ kind: 'port', index: r.at }, { show: true });
      return;
    }
    game.select({ kind: 'ship', id: s.id }, { tab: 'order' });
    if (r.here) game.setDraft({ picks: [r.id], buy: [], extra: -1, first: -1 });
    else game.aim(r.at);
  }
  const kinds = Object.entries(CARGO_CLASS_NAME) as [CargoClass, string][];
</script>

<div class="filter">
  <label>Gerechnet für
    <select class="eingabe" bind:value={who}>
      {#each v.ships as s (s.id)}<option value={s.id}>{s.name}</option>{/each}
      <option value={-1}>alle Angebote</option>
    </select>
  </label>
  <label>Ladung
    <select class="eingabe" bind:value={cls}>
      <option value="">jede</option>
      {#each kinds as [id, name] (id)}<option value={id}>{name}</option>{/each}
    </select>
  </label>
  {#if v.ship}<p class="leise">{v.ship.name} {v.ship.where}. Die Anfahrt ist eingerechnet.</p>{/if}
</div>
<table class="tabelle">
  <thead>
    <tr>
      <th>Von</th>
      <th>Nach</th>
      <th>Ladung</th>
      <th class="zahl breit">Strecke</th>
      <th class="zahl breit">Lieferung in</th>
      <th class="zahl">Fracht</th>
      {#if v.ship}<th class="zahl">Am Tag</th>{/if}
    </tr>
  </thead>
  <tbody>
    {#each v.rows as r (r.id)}
      <tr role="button" tabindex="0" onclick={() => open(r)} onkeydown={(e) => e.key === 'Enter' && open(r)}>
        <td class="von"><b>{r.from}</b>{#if r.here}<small>hier liegt das Schiff</small>{/if}</td>
        <td class="nach">{r.to}</td>
        <td class="last">{zahl(r.tons)} t {r.good} {#if r.tag === 'eilig'}<i class="marke gelb">eilig</i>{/if}{#if r.tag === 'heiss'}<i class="marke rot">nicht ganz sauber</i>{/if}{#if r.tag === 'rahmen'}<i class="marke magenta">Vertrag</i>{/if}<small>{r.kind}{r.split ? ', teilbar' : ''}</small></td>
        <td class="zahl breit">{zahl(r.nm)} sm</td>
        <td class="zahl breit">{tagen(r.left)}</td>
        <td class="zahl geld"><b>{geld(r.pay)}</b><small>{komma(r.per)} $ je t</small></td>
        {#if v.ship}<td class="zahl tag"><b class={farbe(r.day ?? 0)}>{plusminus(r.day ?? 0, true)}</b></td>{/if}
      </tr>
    {:else}
      <tr><td colspan="7" class="leer">Zurzeit findet sich nichts Passendes.</td></tr>
    {/each}
  </tbody>
</table>
{#if v.n > v.rows.length}<p class="leise mehr">Die {v.rows.length} besten von {zahl(v.n)} Angeboten.</p>{/if}

<style>
  .filter {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 22px;
    padding: 12px 24px;
    border-bottom: 1px solid var(--strich);
  }
  label {
    display: flex;
    align-items: center;
    gap: 9px;
    color: var(--ink-2);
    white-space: nowrap;
  }
  select.eingabe {
    width: auto;
    max-width: 200px;
    min-height: 34px;
    padding: 2px 8px;
    color: var(--ink);
  }
  th:first-child,
  td:first-child {
    padding-left: 24px;
  }
  th:last-child,
  td:last-child {
    padding-right: 24px;
  }
  td b {
    font-weight: 660;
  }
  small {
    display: block;
    color: var(--ink-2);
    font-size: 14px;
    line-height: 1.2;
  }
  .leer {
    padding: 24px;
  }
  .mehr {
    padding: 12px 24px 18px;
  }
  /* Schmal: jede Zeile wird zum kleinen Frachtzettel. */
  @media (max-width: 760px) {
    .filter {
      padding-inline: 14px;
    }
    thead,
    .breit,
    .von small {
      display: none;
    }
    tbody tr {
      display: grid;
      grid-template-columns: auto 1fr auto;
      gap: 1px 5px;
      padding: 9px 14px 10px;
      border-bottom: 1px solid var(--strich);
    }
    .tabelle td {
      padding: 0;
      border: 0;
    }
    .nach::before {
      content: 'nach ';
      color: var(--ink-2);
    }
    .last {
      grid-area: 2 / 1 / 3 / 3;
      font-size: 15px;
      line-height: 1.25;
    }
    .tag {
      grid-area: 1 / 3;
    }
    .geld {
      grid-area: 2 / 3;
      font-size: 15px;
    }
    .geld b {
      font-weight: 420;
    }
    .leer {
      grid-column: 1 / -1;
    }
  }
</style>
