<script lang="ts">
  import { EXAM_DAYS, examMiles } from '../../sim/fleet.ts';
  import { FEATURES, has } from '../../sim/goals.ts';
  import { game } from '../spiel.svelte.ts';

  const touch = matchMedia('(pointer: coarse)').matches;
  const KEYS: readonly [string, string][] = [
    ['Leertaste', 'Zeit anhalten und weiterlaufen lassen'],
    ['1, 2, 3', 'Tempo wählen'],
    ['N', 'Vorlauf bis zur nächsten Order oder Frage'],
    ['Tabulator', 'Nächstes wartendes Schiff'],
    ['V', 'Den Kapitän um einen Vorschlag bitten'],
    ['Eingabe', 'Ablegen'],
    ['Pfeile, +, −, 0', 'Karte schieben, vergrößern, ganz zeigen'],
    ['Esc', 'Zurück, Auswahl aufheben, Menü'],
  ];
  const trading = $derived(has(game.s, 'handel'));
  const later = $derived.by(() => {
    const g = game.s;
    return FEATURES.filter((f) => !has(g, f.id)).map((f) => ({ name: f.name, need: f.need }));
  });
</script>

<div class="buch">
  <section>
    <h2>Fracht fahren</h2>
    <p>Liegt ein Schiff frei im Hafen, bleibt die Zeit stehen und auf der Karte steht an jedem Ziel, was die Fahrt dorthin am Tag einbringt. Grün heißt Gewinn. Gelb heißt Verlust, aber weniger, als das Liegen kosten würde. Rot heißt: Lass es.</p>
    <p>Klick ein Ziel an, und die beste Ladung dafür wird vorgemerkt. Im Zettel rechts kannst du einzelne Posten an- und abwählen, auch für mehrere Häfen auf einmal. Dann ablegen.</p>
    <p>Wer zu spät liefert, verliert für jeden Tag sechs Prozent der Fracht und etwas Ansehen.</p>
  </section>
  <section>
    <h2>Fahrt und Verbrauch</h2>
    <p>Volle Kraft spart Tage, frisst aber unverhältnismäßig viel Treibstoff. Sparfahrt lohnt sich, wenn Öl teuer ist und die Frist es hergibt. Ein Schiff kostet auch im Hafen jeden Tag Geld.</p>
  </section>
  <section>
    <h2>Zustand</h2>
    <p>Jede Meile, jeder Sturm und jedes Jahr nagen am Schiff. Unter der Hälfte häufen sich die Pannen, und langsamer wird es auch. Im Dock wird es wieder hergerichtet, alte Schiffe erreichen dabei aber nicht mehr die volle Punktzahl.</p>
    <p>Ab dem zwölften Jahr steigen außerdem die Betriebskosten, jenseits der zwanzig immer schneller. Irgendwann ist der Schrotthändler der bessere Kunde.</p>
  </section>
  <section>
    <h2>Kapitäne und Patente</h2>
    <p>Kleine Fahrt heißt Nord- und Ostsee. Nach {examMiles(1).toLocaleString('de-DE')} Seemeilen kann ein Kapitän die Prüfung für die Mittlere Fahrt ablegen, nach {examMiles(2).toLocaleString('de-DE')} die für die Große. Beides dauert {EXAM_DAYS} Tage. Man kann auch jemanden anheuern, der das Patent schon hat.</p>
    <p>Seemannschaft bringt das Schiff heil durch schlechtes Wetter, Verhandeln bringt bessere Fracht, wenn der Kapitän selbst sucht.</p>
  </section>
  <section>
    <h2>Eigene Ware</h2>
    <p>Wer selbst einkauft, trägt das Risiko und behält die ganze Spanne. Im Reiter „Eigene Ware“ steht zu jeder Ware der beste Käufer und was die Fahrt dorthin am Tag einbringt. Schlag eine auf, stell die Menge ein und leg ab. Verkauft wird nach der Ankunft unter „An Bord“.</p>
    <p>Beim Erzeuger kostet eine Ware überall ungefähr gleich viel. Der Käufer zahlt umso mehr, je weiter der nächste Erzeuger weg ist. Dafür dauert die Reise dorthin auch länger.</p>
    <p>Große Mengen verderben den Preis, beim Kauf wie beim Verkauf. Nach einem Monat ist davon noch knapp die Hälfte zu spüren. Obst, Fisch und Fleisch verderben auch so.</p>
    <p>Fremde Fracht für denselben Hafen fährt mit, solange Platz ist. Wer was verkauft, wer es sucht und in welches Schiff es passt, steht im <button class="verweis" onclick={() => (game.page = 'waren')}>Warenverzeichnis</button>.</p>
    {#if trading}<button class="knopf schmal" onclick={() => game.learn()}>Alma zeigt es dir auf der Karte</button>{/if}
  </section>
  <section>
    <h2>Trampfahrt, Linie, Charter</h2>
    <p>Trampschiffe suchen sich ihre Ladung selbst und behalten acht Prozent. Linienschiffe fahren feste Häfen im Kreis ab und brauchen ein paar Wochen, bis die Kundschaft davon weiß. Verchartert bringt ein Schiff jeden Tag dieselbe Summe, egal wie der Markt steht.</p>
  </section>
  <section>
    <h2>Ansehen und Umwelt</h2>
    <p>Pünktlichkeit und gehaltenes Wort bringen Ansehen. Davon hängen Zinsen, Kreditrahmen, Verträge und die Zahl der Kunden ab. Die Umweltbilanz spielt anfangs keine Rolle. Später schon.</p>
  </section>
  {#if !touch}
    <section>
      <h2>Tasten</h2>
      <dl>{#each KEYS as [k, t] (k)}<dt>{k}</dt><dd>{t}</dd>{/each}</dl>
    </section>
  {/if}
  {#if later.length}
    <section>
      <h2>Kommt noch</h2>
      <dl>{#each later as f (f.name)}<dt>{f.name}</dt><dd>{f.need}</dd>{/each}</dl>
    </section>
  {/if}
</div>

<style>
  .buch {
    columns: 2;
    column-gap: 40px;
    column-rule: 1px solid var(--strich);
    padding: 20px 24px 26px;
  }
  section {
    margin-bottom: 20px;
    break-inside: avoid;
  }
  p {
    max-width: 62ch;
    margin-top: 6px;
  }
  .knopf {
    margin-top: 10px;
  }
  dl {
    display: grid;
    grid-template-columns: max-content 1fr;
    gap: 4px 16px;
    margin-top: 8px;
  }
  dt {
    font-weight: 640;
  }
  @media (max-width: 860px) {
    .buch {
      columns: 1;
      padding-inline: 14px;
    }
  }
</style>
