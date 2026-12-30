<script lang="ts">
  import { CARGO_CLASS_NAME, type CargoClass } from '../../sim/data/goods.ts';
  import { HISTORY } from '../../sim/data/history.ts';
  import { SHIP_CLASS, type EngineId, type ExtraId, type ShipClassId } from '../../sim/data/ships.ts';
  import { fuelPrice, rateOf } from '../../sim/market.ts';
  import type { News } from '../../sim/types.ts';
  import { yearOf } from '../../sim/util.ts';
  import Fenster from '../bits/Fenster.svelte';
  import Kopf from '../bits/Kopf.svelte';
  import Schiffsbild from '../bits/Schiffsbild.svelte';
  import { datum, geld } from '../format.ts';
  import { game } from '../spiel.svelte.ts';

  let { news }: { news: News } = $props();

  /** Pressefoto zur Meldung: Typ, Tragfähigkeit, Knoten, Antrieb. */
  const FOTO: Record<string, [ShipClassId, number, number, EngineId, ExtraId[]?]> = {
    suez56: ['stueckgut', 11_000, 15, 'dampf'], box66: ['container', 9_500, 16, 'dampf', ['kraene']], suez67: ['tanker', 62_000, 16, 'dampf'], oel73: ['tanker', 210_000, 15.5, 'dampf'], suez75: ['stueckgut', 14_000, 18, 'diesel'],
    oel79: ['tanker', 240_000, 15.5, 'dampf'], krise82: ['massengut', 58_000, 15, 'diesel'], mauer: ['kuemo', 1_900, 11, 'diesel'], wto: ['container', 68_000, 24, 'diesel'], krach08: ['container', 105_000, 24.5, 'diesel2'],
    pandemie: ['container', 150_000, 22, 'diesel2'], quer21: ['container', 199_000, 22.5, 'diesel2'], krieg22: ['massengut', 58_000, 14, 'diesel2'], rotes23: ['container', 160_000, 21, 'diesel2'], gruen28: ['container', 62_000, 18, 'ammoniak'], polar30: ['massengut', 72_000, 14, 'lng', ['eis']],
  };
  const PREIS = [[1955, '15 Pfennig'], [1965, '25 Pfennig'], [1974, '50 Pfennig'], [1984, '1 Mark'], [1994, '1,50 Mark'], [2002, '1,10 Euro'], [2012, '1,80 Euro'], [2022, '2,90 Euro'], [2032, '4,20 Euro']] as const;
  const stand = (x: number): string => (x > 1.6 ? 'sehr hoch' : x > 1.15 ? 'hoch' : x > 0.85 ? 'normal' : x > 0.6 ? 'niedrig' : 'im Keller');

  const v = $derived.by(() => {
    const g = game.s;
    const year = yearOf(news.day);
    const h = HISTORY.find((x) => x.title === news.title);
    const f = h && FOTO[h.id];
    const kinds: CargoClass[] = ['S', 'K', 'B', 'T'];
    return {
      text: h?.text ?? news.text, hint: h?.hint ?? '', no: Math.floor(news.day) + 4117, price: [...PREIS].reverse().find((p) => p[0] <= year)![1],
      foto: f ? { look: { spec: { cls: f[0], tdw: f[1], speed: f[2], engine: f[3], extras: f[4] ?? [], quality: 1 as const }, built: year - 2, a: '#1f2a33', b: '#f6f1e4', c: '#f6f1e4', hull: '#22303c', load: 1, seed: 3 }, name: SHIP_CLASS[f[0]].name } : null,
      fuel: geld(fuelPrice(g)), rates: kinds.map((k) => ({ name: CARGO_CLASS_NAME[k], text: stand(rateOf(g, k)) })),
    };
  });
</script>

<Fenster bare width={720} close={() => game.close()}>
  <article class="zeitung">
    <p class="rand"><span>Nr. {v.no}</span><span>{datum(news.day)}</span><span>{v.price}</span></p>
    <h1>Hafenkurier</h1>
    <h2>{news.title}</h2>
    {#if v.foto}<div class="foto"><Schiffsbild look={v.foto.look} height={190} /></div>{/if}
    <div class="spalten">
      <p class="text">{v.text}</p>
      <aside>
        <h3>Vom Frachtenmarkt</h3>
        <dl>
          {#each v.rates as r (r.name)}<div><dt>{r.name}</dt><dd>{r.text}</dd></div>{/each}
          <div><dt>Treibstoff je t</dt><dd>{v.fuel}</dd></div>
        </dl>
      </aside>
    </div>
    {#if v.hint}<div class="alma"><Kopf who="alma" size={46} /><p>{v.hint}</p></div>{/if}
    <button class="knopf haupt" onclick={() => game.close()}>Weiter</button>
  </article>
</Fenster>

<style>
  .zeitung {
    display: grid;
    padding: 14px 28px 20px;
    border: 1px solid #1c2a33;
    background: #eee9dc;
    color: #22282b;
    box-shadow: var(--schatten);
    animation: dreh 0.42s cubic-bezier(0.2, 0.9, 0.3, 1);
  }
  @keyframes dreh {
    from {
      transform: rotate(-9deg) scale(0.72);
    }
  }
  .rand {
    display: flex;
    justify-content: space-between;
    font-size: 14px;
  }
  h1 {
    padding: 4px 0 9px;
    border-block: 1px solid currentColor;
    border-bottom-width: 4px;
    border-bottom-style: double;
    font-size: clamp(46px, 11vw, 84px);
    font-weight: 700;
    text-align: center;
    line-height: 0.95;
  }
  h2 {
    margin: 15px 0 12px;
    font-size: clamp(26px, 5.4vw, 38px);
    font-weight: 780;
    line-height: 1.04;
    text-wrap: balance;
  }
  .foto {
    --luft-1: #d5d1c5;
    --luft-2: #e4dfd2;
    --see-1: #8d8c85;
    --see-2: #66675f;
    margin-bottom: 14px;
    border: 1px solid #22282b;
    filter: grayscale(1) sepia(0.16) contrast(1.12);
  }
  .spalten {
    display: grid;
    grid-template-columns: 1fr 200px;
    gap: 26px;
  }
  .text {
    font-size: 18px;
    line-height: 1.44;
  }
  aside {
    padding-left: 18px;
    border-left: 1px solid #a7a294;
    font-size: 15px;
  }
  h3 {
    margin-bottom: 4px;
  }
  dl div {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    padding: 2px 0;
  }
  dd {
    font-weight: 660;
    white-space: nowrap;
  }
  .alma {
    display: flex;
    align-items: center;
    gap: 14px;
    margin-top: 16px;
    padding: 10px 14px 10px 10px;
    border: 1px solid #1c2a33;
    background: #fdfefc;
    font-size: 16.5px;
    line-height: 1.38;
  }
  .knopf {
    justify-self: end;
    margin-top: 16px;
    border-color: #b5127c;
    background: #b5127c;
    color: #fff;
  }
  @media (max-width: 600px) {
    .zeitung {
      padding: 10px 16px 14px;
    }
    .spalten {
      grid-template-columns: 1fr;
      gap: 14px;
    }
    aside {
      padding: 10px 0 0;
      border-top: 1px solid #a7a294;
      border-left: 0;
    }
  }
</style>
