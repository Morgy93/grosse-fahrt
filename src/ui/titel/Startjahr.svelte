<script lang="ts">
  /** Startjahr mit einem Satz dazu, was einen dort erwartet. */
  let { year, pick }: { year: number; pick: (y: number) => void } = $props();
  const era = $derived(
    year < 1966 ? 'Stückgut, Sackkarren und jede Menge Hafenarbeiter' : year < 1973 ? 'Die ersten Kisten kommen, der Suezkanal ist zu' : year < 1980 ? 'Teures Öl und viel zu viele Tanker' : year < 1990 ? 'Flaute, Pleiten und billige Schiffe' : year < 2003 ? 'Die Welt handelt, die Schiffe wachsen' : year < 2009 ? 'Der größte Boom, den es je gab' : year < 2020 ? 'Überkapazitäten und strenge Abgasregeln' : 'Knappe Kisten und neue Antriebe',
  );
</script>

<label><span>Startjahr<b>{year}</b></span><input type="range" min="1955" max="2025" value={year} oninput={(e) => pick(Number(e.currentTarget.value))} /><span class="klein leise">{era}</span></label>

<style>
  label {
    display: grid;
    gap: 5px;
  }
  span:first-child {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    color: var(--ink-2);
    font-size: 14px;
  }
  b {
    color: var(--ink);
    font: 700 34px/1 var(--stempel);
  }
</style>
