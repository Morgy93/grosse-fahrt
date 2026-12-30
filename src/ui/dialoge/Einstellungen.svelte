<script lang="ts">
  import { onMount } from 'svelte';
  import { klang } from '../../audio/klang.ts';
  import { prefs, type Settings } from '../einstellungen.svelte.ts';
  import Wahl from '../bits/Wahl.svelte';

  const set = <K extends keyof Settings>(k: K, v: Settings[K]): void => {
    prefs.all[k] = v;
    prefs.save();
  };
  const flags: { k: 'zeitung' | 'weiter' | 'sparsam'; name: string; text: string }[] = [
    { k: 'zeitung', name: 'Zeitung und Jahresbericht aufschlagen', text: 'Sonst kommen große Nachrichten nur als kurze Meldung.' },
    { k: 'weiter', name: 'Nach der letzten Order geht es von allein weiter', text: 'Die Zeit läuft im vorigen Tempo, sobald kein Schiff mehr wartet.' },
    { k: 'sparsam', name: 'Schlichtere Grafik', text: 'Für ältere Rechner und lange Akkulaufzeit. Gilt ab dem nächsten Start.' },
  ];

  let programm = $state(klang.programm);
  onMount(() => {
    const t = setInterval(() => (programm = klang.programm), 500);
    return () => clearInterval(t);
  });
</script>

<div class="liste">
  <section>
    <h3>Farben</h3>
    <Wahl label="Farben" value={prefs.all.thema} options={[{ id: 'auto', name: 'Automatisch' }, { id: 'tag', name: 'Tag' }, { id: 'nacht', name: 'Nacht' }]} pick={(x) => set('thema', x)} />
  </section>
  <section class="regler">
    <label><span>Musik <b>{Math.round(prefs.all.musik * 100)} %</b></span><input type="range" min="0" max="1" step="0.05" value={prefs.all.musik} oninput={(e) => set('musik', +e.currentTarget.value)} /></label>
    <label><span>Geräusche <b>{Math.round(prefs.all.ton * 100)} %</b></span><input type="range" min="0" max="1" step="0.05" value={prefs.all.ton} oninput={(e) => set('ton', +e.currentTarget.value)} onchange={() => klang.play('glocke')} /></label>
    {#if prefs.all.musik > 0}
      <p class="programm klein"><span class="leise">{programm ? `Es spielt: ${programm}` : 'Die Kapelle macht Pause.'}</span> <button class="verweis" onclick={() => klang.weiter()}>Nächstes Stück</button></p>
    {/if}
  </section>
  <section>
    {#each flags as f (f.k)}
      <label class="haken"><input type="checkbox" checked={prefs.all[f.k]} onchange={(e) => set(f.k, e.currentTarget.checked)} /><span><b>{f.name}</b><br /><span class="klein leise">{f.text}</span></span></label>
    {/each}
  </section>
</div>

<style>
  .liste {
    display: grid;
    gap: 18px;
    padding: 16px 20px 20px;
  }
  h3 {
    margin-bottom: 7px;
  }
  .regler {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 24px;
  }
  .regler label span {
    display: flex;
    justify-content: space-between;
    font-weight: 660;
  }
  .programm {
    grid-column: 1 / -1;
    margin: -10px 0 0;
  }
  .regler b {
    font-weight: 560;
  }
  .haken {
    display: flex;
    gap: 11px;
    padding: 6px 0;
    line-height: 1.25;
  }
  .haken b {
    font-weight: 640;
  }
  input[type='checkbox'] {
    flex: none;
    width: 19px;
    height: 19px;
    margin: 1px 0 0;
    accent-color: var(--magenta);
  }
  @media (max-width: 480px) {
    .regler {
      grid-template-columns: 1fr;
      gap: 10px;
    }
  }
</style>
