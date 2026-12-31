<script lang="ts">
  import { SCENARIOS } from '../../sim/data/scenarios.ts';
  import { hasEnd } from '../../sim/game.ts';
  import { today } from '../../sim/market.ts';
  import { captainOf } from '../../sim/voyage.ts';
  import Fenster from '../bits/Fenster.svelte';
  import Kopf from '../bits/Kopf.svelte';
  import { datum, geld, zahl } from '../format.ts';
  import { game } from '../spiel.svelte.ts';
  import { hafen, ware } from '../worte.ts';

  /** Almas erster Brief. */
  const v = $derived.by(() => {
    const g = game.s;
    const c = g.companies[0];
    const plan = SCENARIOS.find((s) => s.id === g.mode);
    const ship = g.ships.find((s) => s.owner === 0);
    const first = g.ports[c.home].offers[0];
    return {
      place: hafen(g, c.home), day: datum(today(g)), firm: c.name, cash: geld(c.cash), loan: geld(c.loan), kind: plan ? 'plan' : g.mode, letter: plan?.letter ?? '', cap: ship ? (captainOf(g, ship)?.name ?? '') : '',
      task: { name: plan?.name ?? 'Dein Ziel', end: hasEnd(g) ? datum(g.endDay) : '', goals: g.goals.map((x) => x.text) },
      ship: ship ? { name: ship.name, built: Math.floor(ship.built), tdw: zahl(ship.spec.tdw) } : null,
      cargo: first ? `${zahl(first.tons)} Tonnen ${ware(g, first)} für ${hafen(g, first.to)}` : 'ein paar Angebote',
    };
  });
</script>

<Fenster width={640} close={() => game.close()}>
  <article>
    <header>
      <Kopf who="alma" size={74} />
      <p class="leise">{v.place}, {v.day}</p>
    </header>
    <p>Moin,</p>
    {#if v.kind === 'plan'}
      <p>{v.letter}</p>
    {:else if v.kind === 'handel'}
      <p>andere lassen sich fürs Fahren bezahlen. Du willst die Ware selbst kaufen und selbst verkaufen. Mein letzter Chef hat das auch mal probiert, mit Ananas. Reden wir nicht darüber.</p>
      <p>Auf dem Konto sind {v.cash}. Am Kai liegt die {v.ship?.name}, {v.ship?.tdw} Tonnen, Baujahr {v.ship?.built}, auf der Brücke steht {v.cap}. Was {v.place} zu verkaufen hat und wer es haben will, findest du beim Schiff unter „Eigene Ware“. Billig laden, teuer löschen, und der Weg dazwischen darf den Unterschied nicht auffressen. Mehr Geheimnis ist nicht dabei.</p>
    {:else if v.kind === 'frei'}
      <p>{v.cash} auf der Bank, drei Kapitäne auf dem Flur und kein einziges Schiff. Ungewöhnliche Reihenfolge, aber ich habe schon Schlimmeres gebucht.</p>
      <p>Auf dem Schiffsmarkt findest du Gebrauchtes für sofort und Werften für Leute mit Geduld. Kauf etwas, das zu deinen Häfen passt, dann reden wir über Fracht.</p>
    {:else}
      <p>ich bin Alma Tjaden. Elf Jahre lang habe ich Tjark Onnen die Bücher geführt. Seit gestern Abend führe ich sie für dich, das hat er mir auf einem Bierdeckel mitgeteilt.</p>
      <p>Du hast also beim Skat die {v.ship?.name} gewonnen, mit einem Grand mit Vieren. Glückwunsch. Baujahr {v.ship?.built}, {v.ship?.tdw} Tonnen, sie schwimmt. Dazu gehören Kapitän Behrends, der mit der Maschine redet, und {v.loan} Schulden, die Tjark beim Mischen vergessen hat zu erwähnen.</p>
      <p>In der Kasse sind {v.cash}, und am Kai liegen {v.cargo}. Fang damit an, den Rest zeige ich dir unterwegs.</p>
    {/if}
    {#if v.task.goals.length}
      <section>
        <h2>{v.task.name}</h2>
        {#if v.task.end}<p class="leise">Zu schaffen bis zum {v.task.end}:</p>{/if}
        <ul>{#each v.task.goals as z (z)}<li>{z}</li>{/each}</ul>
      </section>
    {/if}
    <p class="gruss">Alma Tjaden<br /><span class="klein leise">Prokuristin, {v.firm}</span></p>
  </article>
  {#snippet foot()}<button class="knopf haupt" onclick={() => game.close()}>An die Arbeit</button>{/snippet}
</Fenster>

<style>
  article {
    display: grid;
    gap: 12px;
    padding: 24px 30px 20px;
    font-size: 17.5px;
    line-height: 1.46;
  }
  header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 20px;
  }
  .gruss {
    margin-top: 6px;
    font-weight: 660;
    line-height: 1.3;
  }
  .klein {
    font-weight: 420;
  }
  section {
    margin-top: 4px;
    padding: 12px 16px 14px;
    border: 1px solid var(--strich);
    background: var(--blatt-2);
    line-height: 1.32;
  }
  ul {
    margin-top: 6px;
    font-weight: 620;
  }
  li {
    padding-left: 18px;
    background: radial-gradient(circle at 6px 0.68em, var(--magenta) 3px, transparent 3.6px) no-repeat;
  }
  @media (max-width: 600px) {
    article {
      padding: 16px 18px 14px;
      font-size: 16.5px;
    }
  }
</style>
