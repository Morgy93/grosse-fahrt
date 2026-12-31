<script lang="ts">
  import { CARGO_CLASS_NAME, GOODS, goodName, type CargoClass } from '../../sim/data/goods.ts';
  import { PORTS } from '../../sim/data/ports.ts';
  import { knownPrice, tradesNow, yearNow } from '../../sim/market.ts';
  import { portDistance } from '../../sim/routes.ts';
  import { preis, tagen, zahl } from '../format.ts';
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
    const out = new Map<number, { from: Quote[]; to: Quote[] }>();
    PORTS.forEach((p, i) => {
      if (p.zone > game.zone) return;
      for (const t of tradesNow(i, year)) {
        const k = knownPrice(g, i, t.good);
        if (!k || (cls && GOODS[t.good].cls !== cls)) continue;
        const e = out.get(t.good) ?? { from: [], to: [] };
        (t.dir > 0 ? e.from : e.to).push({ port: i, name: hafen(g, i), price: k.price, age: k.age });
        out.set(t.good, e);
      }
    });
    const rows = [...out]
      .map(([good, e]) => {
        // Der höchste Preis liegt meist am anderen Ende der Welt. Es zählt, was die Tonne am Tag bringt, bei 14 Knoten und vier Tagen im Hafen.
        let best: { buy?: Quote; sell?: Quote; nm: number; worth: number } = { buy: e.from[0], sell: e.to[0], nm: 0, worth: -Infinity };
        for (const buy of e.from) {
          for (const sell of e.to) {
            const nm = portDistance(buy.port, sell.port, 7);
            const worth = (sell.price - buy.price) / (nm / 336 + 4);
            if (Number.isFinite(nm) && worth > best.worth) best = { buy, sell, nm, worth };
          }
        }
        return { good, name: goodName(GOODS[good], year), kind: CARGO_CLASS_NAME[GOODS[good].cls], fresh: !!GOODS[good].fresh, ...best, gain: best.buy && best.sell ? best.sell.price - best.buy.price : null };
      })
      .sort((a, b) => (b.gain !== null ? b.gain / b.buy!.price : -9) - (a.gain !== null ? a.gain / a.buy!.price : -9));
    return rows;
  });
  const kinds = Object.entries(CARGO_CLASS_NAME) as [CargoClass, string][];
  const age = (q: Quote): string => (q.age === Infinity ? 'üblich' : q.age < 1 ? 'heute' : `vor ${tagen(q.age)}`);
</script>

{#snippet ort(q: Quote | undefined, none: string, kind: string)}
  {#if q}
    <td class={kind}><button class="verweis" onclick={() => game.select({ kind: 'port', index: q.port }, { show: true })}>{q.name}</button><small>{preis(q.price)} je t, {age(q)}</small></td>
  {:else}<td class="leise {kind}">{none}</td>{/if}
{/snippet}

<div class="filter">
  <p>Je Ware die Strecke, auf der sie am meisten bringt. Aus Häfen mit eigenem Kontor kennst du die Preise von heute, aus anderen die vom letzten Besuch. Wo noch keins deiner Schiffe war, steht der übliche Preis. Alle Häfen einer Ware findest du im <button class="verweis" onclick={() => game.go('chronik', 'waren')}>Verzeichnis</button>.</p>
  <label>Ladung
    <select class="eingabe" bind:value={cls}>
      <option value="">jede</option>
      {#each kinds as [id, name] (id)}<option value={id}>{name}</option>{/each}
    </select>
  </label>
</div>
<table class="tabelle">
  <thead><tr><th>Ware</th><th>Kaufen in</th><th>Verkaufen in</th><th class="zahl">Spanne je t</th><th class="zahl breit">Strecke</th></tr></thead>
  <tbody>
    {#each v as r (r.good)}
      <tr>
        <td class="ware"><button class="verweis" title="Auf der Karte zeigen, wer {r.name} verkauft und wer sie sucht" onclick={() => game.showGood(r.good)}>{r.name}</button><small>{r.kind}{r.fresh ? ', verdirbt' : ''}</small></td>
        {@render ort(r.buy, 'noch kein Anbieter bekannt', 'ein')}
        {@render ort(r.sell, 'noch kein Abnehmer bekannt', 'aus')}
        <td class="zahl spanne">{#if r.gain !== null}<b class={r.gain > 0 ? 'plus' : 'minus'}>{r.gain > 0 ? '+' : ''}{preis(r.gain)}</b><small>{r.gain > 0 ? '+' : ''}{zahl((r.gain / r.buy!.price) * 100)} %</small>{/if}</td>
        <td class="zahl breit">{r.nm ? `${zahl(r.nm)} sm` : ''}</td>
      </tr>
    {/each}
  </tbody>
</table>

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
      content: 'Kaufen in';
    }
    .aus::before {
      content: 'Verkaufen in';
    }
    .ware {
      grid-area: 1 / 1;
    }
    .spanne {
      grid-area: 1 / 2;
    }
  }
</style>
