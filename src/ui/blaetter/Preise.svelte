<script lang="ts">
  import { CARGO_CLASS_NAME, GOODS, goodName, type CargoClass } from '../../sim/data/goods.ts';
  import { PORTS } from '../../sim/data/ports.ts';
  import { knownPrice, tradesNow, yearNow } from '../../sim/market.ts';
  import { portDistance } from '../../sim/routes.ts';
  import { geld, tagen, zahl } from '../format.ts';
  import { game } from '../spiel.svelte.ts';
  import { hafen } from '../worte.ts';

  let cls = $state<CargoClass | ''>('');
  interface Quote {
    port: number;
    name: string;
    price: number;
    age: number;
  }
  const v = $derived.by(() => {
    const g = game.s;
    const year = yearNow(g);
    const out = new Map<number, { buy?: Quote; sell?: Quote; ports: number }>();
    PORTS.forEach((p, i) => {
      if (p.zone > game.zone) return;
      for (const t of tradesNow(i, year)) {
        const k = knownPrice(g, i, t.good);
        if (!k) continue;
        const e = out.get(t.good) ?? { ports: 0 };
        e.ports++;
        const q = { port: i, name: hafen(g, i), price: k.price, age: k.age };
        if (t.dir > 0 && (!e.buy || q.price < e.buy.price)) e.buy = q;
        if (t.dir < 0 && (!e.sell || q.price > e.sell.price)) e.sell = q;
        out.set(t.good, e);
      }
    });
    const rows = [...out]
      .map(([good, e]) => ({ good, name: goodName(GOODS[good], year), cls: GOODS[good].cls, kind: CARGO_CLASS_NAME[GOODS[good].cls], fresh: !!GOODS[good].fresh, ...e, gain: e.buy && e.sell ? e.sell.price - e.buy.price : null, nm: e.buy && e.sell ? portDistance(e.buy.port, e.sell.port, 7) : 0 }))
      .filter((r) => !cls || r.cls === cls)
      .sort((a, b) => (b.gain !== null ? b.gain / b.buy!.price : -9) - (a.gain !== null ? a.gain / a.buy!.price : -9));
    return { rows, any: out.size > 0 };
  });
  const kinds = Object.entries(CARGO_CLASS_NAME) as [CargoClass, string][];
  const age = (q: Quote): string => (q.age < 1 ? 'heute' : `vor ${tagen(q.age)}`);
</script>

{#snippet ort(q: Quote | undefined, none: string, kind: string)}
  {#if q}
    <td class={kind}><button class="verweis" onclick={() => game.select({ kind: 'port', index: q.port }, { show: true })}>{q.name}</button><small>{geld(q.price)} je t, {age(q)}</small></td>
  {:else}<td class="leise {kind}">{none}</td>{/if}
{/snippet}

<div class="filter">
  <p>Preise kennst du aus Häfen mit eigenem Kontor von heute, aus allen anderen vom letzten Besuch.</p>
  <label>Ladung
    <select class="eingabe" bind:value={cls}>
      <option value="">jede</option>
      {#each kinds as [id, name] (id)}<option value={id}>{name}</option>{/each}
    </select>
  </label>
</div>
{#if v.any}
  <table class="tabelle">
    <thead><tr><th>Ware</th><th>Am billigsten in</th><th>Am besten bezahlt in</th><th class="zahl">Spanne je t</th><th class="zahl breit">Strecke</th></tr></thead>
    <tbody>
      {#each v.rows as r (r.good)}
        <tr>
          <td class="ware"><b>{r.name}</b><small>{r.kind}{r.fresh ? ', verdirbt' : ''}</small></td>
          {@render ort(r.buy, 'noch kein Anbieter bekannt', 'ein')}
          {@render ort(r.sell, 'noch kein Abnehmer bekannt', 'aus')}
          <td class="zahl spanne">{#if r.gain !== null}<b class={r.gain > 0 ? 'plus' : 'minus'}>{r.gain > 0 ? '+' : ''}{geld(r.gain)}</b><small>{r.gain > 0 ? '+' : ''}{zahl((r.gain / r.buy!.price) * 100)} %</small>{/if}</td>
          <td class="zahl breit">{r.nm ? `${zahl(r.nm)} sm` : ''}</td>
        </tr>
      {/each}
    </tbody>
  </table>
{:else}<p class="leer leise">Noch kennst du keine Preise. Schick ein Schiff in einen Hafen, dann bringt es eine Liste mit.</p>{/if}

<style>
  .filter {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 22px;
    padding: 12px 24px;
    border-bottom: 1px solid var(--strich);
  }
  label {
    display: flex;
    align-items: center;
    gap: 9px;
    color: var(--ink-2);
  }
  select.eingabe {
    width: auto;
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
  @media (max-width: 760px) {
    .filter {
      padding-inline: 14px;
    }
    thead,
    .breit {
      display: none;
    }
    tr {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px 12px;
      padding: 10px 14px 11px;
      border-bottom: 1px solid var(--strich);
    }
    .tabelle td {
      padding: 0;
      border: 0;
    }
    .ein::before,
    .aus::before {
      display: block;
      color: var(--ink-3);
      font-size: 13px;
      line-height: 1.2;
    }
    .ein::before {
      content: 'Am billigsten in';
    }
    .aus::before {
      content: 'Am besten bezahlt in';
    }
    .ware {
      grid-area: 1 / 1;
    }
    .spanne {
      grid-area: 1 / 2;
    }
  }
</style>
