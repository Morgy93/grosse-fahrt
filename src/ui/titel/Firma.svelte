<script lang="ts">
  import Flagge from '../bits/Flagge.svelte';
  import Flaggeneditor from '../bits/Flaggeneditor.svelte';
  import Icon from '../bits/Icon.svelte';
  import { FIRMS, type Firm } from './firma.ts';

  /** Name und Hausflagge. Der Editor klappt nur auf Wunsch auf. */
  let { firm, set, open = false }: { firm: Firm; set: (f: Firm) => void; open?: boolean } = $props();
  // svelte-ignore state_referenced_locally
  let edit = $state(open);

  function dice(): void {
    const l = FIRMS.filter((n) => n !== firm.name);
    set({ ...firm, name: l[Math.floor(Math.random() * l.length)] });
  }
</script>

<div class="firma">
  <div class="zeile">
    <button type="button" class="flagge" onclick={() => (edit = !edit)} aria-expanded={edit} aria-label="Flagge ändern" title="Flagge ändern"><Flagge livery={firm.livery} width={66} /></button>
    <label>Name der Reederei<span><input class="eingabe" value={firm.name} oninput={(e) => set({ ...firm, name: e.currentTarget.value })} maxlength="26" autocomplete="off" spellcheck="false" /><button type="button" class="symbolknopf" onclick={dice} aria-label="Namen würfeln" title="Namen würfeln"><Icon name="wuerfel" /></button></span></label>
  </div>
  <button type="button" class="verweis" onclick={() => (edit = !edit)}>{edit ? 'Flagge und Farben ausblenden' : 'Flagge und Farben ändern'}</button>
  {#if edit}<Flaggeneditor big={false} livery={firm.livery} set={(l) => set({ ...firm, livery: l })} />{/if}
</div>

<style>
  .firma {
    display: grid;
    gap: 10px;
  }
  .zeile {
    display: flex;
    align-items: flex-end;
    gap: 14px;
  }
  .flagge {
    padding: 0;
    border: 0;
    background: none;
  }
  label {
    flex: 1;
    min-width: 0;
    color: var(--ink-2);
    font-size: 14px;
  }
  label span {
    display: flex;
    gap: 4px;
    margin-top: 3px;
  }
  .eingabe {
    min-width: 0;
    color: var(--ink);
    font-size: 17px;
  }
  .symbolknopf {
    flex: none;
    width: 42px;
    height: 42px;
  }
  .verweis {
    justify-self: start;
    font-size: 15px;
  }
</style>
