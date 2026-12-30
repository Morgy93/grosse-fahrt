<script lang="ts" module>
  /** Gefüllte Zeichen für die Zeit, sonst Linien auf einem Raster von 24 Punkten. */
  const FILL: Record<string, string> = {
    pause: 'M7 5h3.6v14H7zM13.4 5H17v14h-3.600z',
    gang1: 'M8 5l10 7-10 7z',
    gang2: 'M4 5l8 7-8 7zM12.500 5l8 7-8 7z',
    gang3: 'M2 6l6 6-6 6zM9 6l6 6-6 6zM16 6l6 6-6 6z',
    weiter: 'M4 5l7 7-7 7zM11 5l7 7-7 7zM18.500 5H21v14h-2.500z',
  };
  const LINE: Record<string, string> = {
    karte: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14',
    schiff: 'M3 14h18l-2.500 5h-13zM6 14V9h7v5M9 9V5h3v4M16 14v-3h3',
    markt: 'M4 21V4h13M4 8l5-4M17 4v5M17 9a3 3 0 1 1-3 3.200M2 21h7',
    fracht: 'M4 3h11l5 5v13H4zM15 3v5h5M8 12h8M8 16h6',
    kontor: 'M4 21V9l8-6 8 6v12zM10 21v-6h4v6M8 11h1.500M14.500 11H16',
    chronik: 'M12 6c-2-1.600-5-2-8-2v14c3 0 6 .4 8 2 2-1.600 5-2 8-2V4c-3 0-6 .4-8 2zM12 6v14',
    regler: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
    ton: 'M4 9.500v5h3.500L12 18V6L7.500 9.500zM15 9.500a3.500 3.500 0 0 1 0 5M17.500 7a7 7 0 0 1 0 10',
    stumm: 'M4 9.500v5h3.500L12 18V6L7.500 9.500zM15.500 9.500l5 5M20.500 9.500l-5 5',
    zu: 'M6 6l12 12M18 6L6 18',
    plus: 'M12 5v14M5 12h14',
    minus: 'M5 12h14',
    links: 'M14.500 5L8 12l6.500 7',
    rechts: 'M9.500 5l6.500 7-6.500 7',
    runter: 'M5 9l7 6.500L19 9',
    hoch: 'M5 15l7-6.500L19 15',
    haken: 'M4.500 12.500l5 5L19.500 7',
    achtung: 'M12 4l9 16H3zM12 10v4.500M12 17.200v.3',
    anker: 'M12 8v13M12 8a2.500 2.500 0 1 1 0-5 2.500 2.500 0 0 1 0 5zM7.500 11h9M4 14c.500 4 3.500 7 8 7s7.500-3 8-7',
    uhr: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7.500V12l3 2',
    welt: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 2.500 3.500 6 3.500 9s-.5 6.500-3.500 9c-3-2.500-3.500-6-3.500-9S9 5.500 12 3z',
    auge: 'M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM12 9.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z',
    stift: 'M4 20l1-4.500L16 4.500 19.500 8 8.500 19zM13.500 7l3.500 3.500',
    wuerfel: 'M4 4h16v16H4zM8.500 8.500h.01M15.500 8.500h.01M12 12h.01M8.500 15.500h.01M15.500 15.500h.01',
    laden: 'M12 3v11M7.500 10l4.500 4.500L16.500 10M4 16v5h16v-5',
    sichern: 'M12 15V4M7.500 8.500L12 4l4.500 4.500M4 16v5h16v-5',
    muell: 'M5 7h14M9 7V4h6v3M7 7l1 14h8l1-14M10.500 11v6M13.500 11v6',
    ziel: 'M12 21s7-6.500 7-11.500a7 7 0 1 0-14 0C5 14.500 12 21 12 21zM12 7a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z',
    rat: 'M4 5h16v11h-9l-4.500 4v-4H4z',
    schraube: 'M14.500 6.500a4 4 0 0 1 5-3l-2.700 2.700 1 2 2 .8L22 6.500a4.200 4.200 0 0 1-5.500 5.200L7.500 21 3 16.500l9.300-9a4 4 0 0 1 2.200-1z',
    stern: 'M12 3.500l2.600 5.600 6 .7-4.400 4.100 1.200 6-5.400-3-5.400 3 1.200-6L3.400 9.800l6-.7z',
    frage: 'M9 9a3 3 0 1 1 4.500 2.600c-1 .6-1.500 1.200-1.500 2.400M12 17.500v.3M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
    kreis: 'M12 6.500a5.500 5.500 0 1 0 0 11 5.500 5.500 0 0 0 0-11z',
    tausch: 'M7 4L3.500 7.500 7 11M3.500 7.500H20M17 13l3.500 3.500L17 20M20.500 16.500H4',
    menue: 'M4 7h16M4 12h16M4 17h16',
    see: 'M2 9c2.500 0 2.500 2 5 2s2.500-2 5-2 2.500 2 5 2 2.500-2 5-2M2 15c2.500 0 2.500 2 5 2s2.500-2 5-2 2.500 2 5 2 2.500-2 5-2',
  };
</script>

<script lang="ts">
  let { name, size = 22 }: { name: string; size?: number } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
  {#if FILL[name]}
    <path d={FILL[name]} fill="currentColor" />
  {:else}
    <path d={LINE[name] ?? ''} fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
  {/if}
</svg>

<style>
  svg {
    display: block;
    flex: none;
  }
</style>
