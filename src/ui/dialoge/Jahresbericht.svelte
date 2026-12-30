<script lang="ts">
  import { netWorth, operating } from '../../sim/finance.ts';
  import { EPOCH_YEAR } from '../../sim/util.ts';
  import Fenster from '../bits/Fenster.svelte';
  import Flagge from '../bits/Flagge.svelte';
  import Kopf from '../bits/Kopf.svelte';
  import { farbe, geldKurz, plusminus, tonnen } from '../format.ts';
  import { game } from '../spiel.svelte.ts';

  let { year }: { year: number } = $props();

  const SAGT: readonly (readonly string[])[] = [
    ['Rot ist eine schöne Farbe für Schornsteine. In der Bilanz mag ich sie nicht.', 'Ich habe die Weihnachtsfeier auf einen Tee reduziert. Ohne Zucker.', 'So ein Jahr hatten andere auch. Die gibt es jetzt nicht mehr.'],
    ['Wir treten auf der Stelle. Im Hafen nennt man das festmachen.', 'Nichts verloren, nichts gewonnen. Das kann mein Bruder auch, und der angelt.', 'Die Kasse ist wie die See im Juli. Es bewegt sich nichts.'],
    ['Schwarze Zahlen. Nicht dick, aber schwarz.', 'Ein ordentliches Jahr. Der Kaffee ist jetzt aus Bohnen.', 'Es geht voran. Ich sage das nicht oft, also merk es dir.'],
    ['Ich habe zweimal nachgerechnet. Beim zweiten Mal war es immer noch gut.', 'Dr. Overbeck hat angerufen. Er wollte nichts, er wollte nur mal hören.', 'Mit so einem Abschluss kann man sich im Hafenclub ans Fenster setzen.'],
  ];

  const v = $derived.by(() => {
    const g = game.s;
    const month = (year - EPOCH_YEAR) * 12;
    const list = g.stats.filter((s) => s.m >= month && s.m < month + 12);
    const before = g.stats.findLast((s) => s.m < month);
    const end = list[list.length - 1];
    const worth = end?.worth[0] ?? netWorth(g, 0);
    const start = before?.worth[0] ?? list[0]?.worth[0] ?? worth;
    const work = list.reduce((a, s) => a + operating(s.ledger), 0);
    const gain = worth - start;
    const grade = gain < -Math.abs(start) * 0.04 ? 0 : gain < Math.abs(start) * 0.03 ? 1 : gain < Math.abs(start) * 0.35 ? 2 : 3;
    const fleet = g.ships.filter((s) => s.owner === 0 && s.months.length > 2).map((s) => ({ name: s.name, v: s.months.reduce((a, x) => a + x, 0) })).sort((a, b) => b.v - a.v);
    const table = g.companies.filter((c) => c.alive && (c.id === 0 || (end?.worth[c.id] ?? 0) > 0)).map((c) => ({ id: c.id, name: c.name, livery: { ...c.livery }, v: end?.worth[c.id] ?? netWorth(g, c.id) })).sort((a, b) => b.v - a.v);
    const top = Math.max(1, ...table.map((r) => r.v));
    return {
      firm: g.companies[0].name, says: SAGT[grade][year % 3], worth, gain, work, tons: (end?.tons ?? 0) - (before?.tons ?? 0), best: fleet[0], worst: fleet.length > 1 ? fleet[fleet.length - 1] : undefined, table: table.map((r) => ({ ...r, part: Math.max(0, r.v) / top })),
    };
  });
</script>

<Fenster width={600} close={() => game.close()}>
  <header>
    <div>
      <p class="klein leise">Jahresabschluss, {v.firm}</p>
      <h1>Das Jahr {year}</h1>
    </div>
  </header>
  <dl class="felder vier">
    <div><dt>Betriebsergebnis</dt><dd class={farbe(v.work)}>{plusminus(v.work, true)}</dd></div>
    <div><dt>Vermögen</dt><dd>{geldKurz(v.worth)}</dd></div>
    <div><dt>Veränderung</dt><dd class={farbe(v.gain)}>{plusminus(v.gain, true)}</dd></div>
    <div><dt>Befördert</dt><dd>{tonnen(v.tons)}</dd></div>
  </dl>
  <div class="alma"><Kopf who="alma" size={58} /><p>{v.says}</p></div>
  <div class="unten">
    <section>
      <h2>Reedereien im Vergleich</h2>
      <ol>
        {#each v.table as r (r.id)}
          <li class={{ ich: r.id === 0 }}><Flagge livery={r.livery} width={33} /><span>{r.name}<i style:width="{r.part * 100}%"></i></span><b>{geldKurz(r.v)}</b></li>
        {/each}
      </ol>
    </section>
    {#if v.best}
      <section>
        <h2>Aus der Flotte</h2>
        <p>Am meisten verdient hat die <b>{v.best.name}</b> mit <span class={farbe(v.best.v)}>{plusminus(v.best.v, true)}</span>.{#if v.worst && v.worst.v < v.best.v}{' '}Schlusslicht ist die <b>{v.worst.name}</b> mit <span class={farbe(v.worst.v)}>{plusminus(v.worst.v, true)}</span>.{/if}</p>
      </section>
    {/if}
  </div>
  {#snippet foot()}<button class="knopf haupt" onclick={() => game.close()}>Auf ein Neues</button>{/snippet}
</Fenster>

<style>
  header {
    padding: 16px 24px 14px;
  }
  h1 {
    font-size: 40px;
  }
  .felder > div {
    padding-inline: 14px;
  }
  .alma {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 14px 24px;
    border-bottom: 1px solid var(--strich);
    background: var(--blatt-2);
    font-size: 17px;
    line-height: 1.4;
  }
  .unten {
    display: grid;
    gap: 16px;
    padding: 16px 24px 20px;
  }
  ol {
    display: grid;
    gap: 9px;
    margin-top: 9px;
  }
  li {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  li span {
    flex: 1;
    line-height: 1.2;
  }
  li i {
    display: block;
    min-width: 2px;
    height: 5px;
    margin-top: 3px;
    border-radius: 0 3px 3px 0;
    background: var(--ink-3);
  }
  .ich span {
    font-weight: 660;
  }
  .ich i {
    background: var(--magenta);
  }
  section p {
    margin-top: 5px;
  }
</style>
