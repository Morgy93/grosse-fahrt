<script lang="ts">
  import { levelName } from '../../sim/data/levels.ts';
  import { SCENARIOS } from '../../sim/data/scenarios.ts';
  import type { GameState } from '../../sim/types.ts';
  import Flagge from '../bits/Flagge.svelte';
  import Icon from '../bits/Icon.svelte';
  import { datumKurz, geldKurz, mehr } from '../format.ts';
  import { game } from '../spiel.svelte.ts';
  import { dropSave, exportSave, importSave, listSaves, readSave, writeSave, type Save } from '../staende.ts';

  /** Spielstände laden, sichern und als Datei mitnehmen. */
  let { close }: { close: () => void } = $props();

  let list = $state.raw(listSaves());
  let ask = $state('');
  let text = $state('');
  let busy = $state(false);
  let file: HTMLInputElement;

  const mode = (s: Save): string => (s.mode === 'kampagne' ? 'Kampagne' : s.mode === 'frei' ? 'Freies Spiel' : s.mode === 'handel' ? 'Auf eigene Rechnung' : (SCENARIOS.find((x) => x.id === s.mode)?.name ?? 'Szenario'));
  const when = (ms: number): string => {
    const d = new Date(ms);
    const time = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    return d.toDateString() === new Date().toDateString() ? `heute, ${time}` : `${d.toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' })}, ${time}`;
  };
  async function run(f: () => Promise<GameState | void>): Promise<void> {
    if (busy) return;
    busy = true;
    text = '';
    try {
      const g = await f();
      if (g) {
        close();
        if (game.on) game.leave();
        game.open(g);
      } else list = listSaves();
    } catch (e) {
      text = (e as Error).message;
    }
    busy = false;
  }
  function drop(id: string): void {
    if (ask !== id) {
      ask = id;
      return;
    }
    dropSave(id);
    ask = '';
    list = listSaves();
  }
</script>

<div class="tun">
  {#if game.on}
    <button class="knopf haupt" disabled={busy} onclick={() => run(() => writeSave(game.g, `hand-${Date.now()}`, false))}><Icon name="sichern" size={18} />Jetzt sichern</button>
    <button class="knopf" disabled={busy} onclick={() => run(() => exportSave(game.g))}>Als Datei mitnehmen</button>
  {/if}
  <button class="knopf" disabled={busy} onclick={() => file.click()}><Icon name="laden" size={18} />Datei öffnen</button>
  <input bind:this={file} type="file" accept=".fahrt,text/plain" hidden onchange={() => { const f = file.files?.[0]; file.value = ''; if (f) void run(() => importSave(f)); }} />
</div>
{#if text}<p class="fehler" role="alert">{text}</p>{/if}
{#if list.length}
  <ul>
    {#each list as s (s.id)}
      <li>
        <Flagge livery={s.livery} width={45} />
        <div class="was">
          <b>{s.name}</b>
          <span>{mode(s)}, {levelName(s.level)}, {datumKurz(s.day)}</span>
          <span class="leise">{geldKurz(s.worth)} Vermögen, {mehr(s.ships, 'Schiff', 'Schiffe')}. {s.auto ? 'Automatisch gesichert' : 'Gesichert'} {when(s.saved)}</span>
        </div>
        <div class="los">
          <button class={['knopf schmal', { gefahr: ask === s.id }]} onclick={() => drop(s.id)} onblur={() => (ask = '')} aria-label="Spielstand löschen">{#if ask === s.id}Wirklich löschen{:else}<Icon name="muell" size={18} />{/if}</button>
          <button class="knopf schmal" disabled={busy} onclick={() => run(() => readSave(s.id))}>Laden</button>
        </div>
      </li>
    {/each}
  </ul>
{:else}
  <p class="leer leise">Noch ist nichts gesichert. Das Spiel sichert von allein jeden Monat und beim Verlassen.</p>
{/if}

<style>
  .tun {
    display: flex;
    flex-wrap: wrap;
    gap: 9px;
    padding: 16px 20px 14px;
  }
  .fehler {
    margin: 0 20px 12px;
    padding: 8px 12px;
    background: var(--rot-3);
    font-weight: 600;
  }
  ul {
    border-top: 1px solid var(--strich);
  }
  li {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 10px 20px;
    border-bottom: 1px solid var(--strich);
  }
  .was {
    flex: 1;
    display: grid;
    min-width: 0;
    line-height: 1.26;
  }
  .was span {
    font-size: 15px;
  }
  .los {
    display: flex;
    gap: 8px;
  }
  .leer {
    padding: 4px 20px 24px;
  }
  @media (max-width: 560px) {
    li {
      flex-wrap: wrap;
      gap: 8px 12px;
      padding-inline: 14px;
    }
    .was {
      flex-basis: 60%;
    }
    .los {
      margin-left: auto;
    }
    .tun {
      padding-inline: 14px;
    }
  }
</style>
