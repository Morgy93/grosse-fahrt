<script lang="ts">
  import { viewEvent } from '../../sim/events.ts';
  import { captainOf, shipById } from '../../sim/voyage.ts';
  import { yearNow } from '../../sim/market.ts';
  import Fenster from '../bits/Fenster.svelte';
  import Kopf from '../bits/Kopf.svelte';
  import { game, type Sheet } from '../spiel.svelte.ts';
  import { lage } from '../worte.ts';

  /** Eine Frage aus dem Alltag und danach, was aus der Antwort wurde. */
  let { sheet }: { sheet: Extract<Sheet, { kind: 'ereignis' | 'folge' }> } = $props();

  const v = $derived.by(() => {
    const g = game.s;
    const e = sheet.kind === 'ereignis' ? g.pending.find((x) => x.id === sheet.id) : undefined;
    const view = e ? viewEvent(g, e) : null;
    const ship = shipById(g, sheet.kind === 'folge' ? sheet.ship : (e?.ship ?? -1));
    const cap = ship && (view?.scope ?? (sheet.kind === 'folge' ? sheet.scope : 'firma')) !== 'firma' ? captainOf(g, ship) : undefined;
    return {
      title: view?.title ?? (sheet.kind === 'folge' ? sheet.title : ''), text: view?.text ?? (sheet.kind === 'folge' ? sheet.text : ''), options: view?.options ?? [],
      cap: cap ? { ...cap } : undefined, who: cap ? cap.name : 'Alma Tjaden', what: cap && ship ? `${ship.name}, ${lage(g, ship).text.replace(/^(Nach|Wartet|Im|Lädt|Löscht|Festgelegt|Aufgelegt|Ohne|Liegt) /, (x) => x.toLowerCase())}` : 'Kontor', year: yearNow(g), lost: sheet.kind === 'ereignis' && !view,
    };
  });
  $effect(() => {
    if (v.lost) game.close();
  });
  function key(e: KeyboardEvent): void {
    const n = Number(e.key) - 1;
    if (sheet.kind === 'ereignis' && v.options[n]?.can) game.decide(sheet.id, n);
  }
</script>

<svelte:window onkeydown={key} />

<Fenster width={540} close={sheet.kind === 'folge' ? () => game.close() : undefined}>
  <div class="wer">
    {#if v.cap}<Kopf captain={v.cap} year={v.year} size={62} />{:else}<Kopf who="alma" size={62} />{/if}
    <p><b>{v.who}</b><br /><span class="klein leise">{v.what}</span></p>
  </div>
  {#key sheet.kind}
    <div class={['inhalt', { folge: sheet.kind === 'folge' }]}>
      <h2>{v.title}</h2>
      <p aria-live="polite">{v.text}</p>
      {#if sheet.kind === 'ereignis'}
        <ol>
          {#each v.options as o, i (i)}
            <li>
              <button disabled={!o.can} onclick={() => game.decide(sheet.id, i)}><b>{o.label}</b>{#if o.hint}<span>{o.hint}</span>{/if}</button>
            </li>
          {/each}
        </ol>
      {:else}<button class="knopf haupt" onclick={() => game.close()}>Weiter</button>{/if}
    </div>
  {/key}
</Fenster>

<style>
  .wer {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 14px 20px;
    border-bottom: 1px solid var(--strich);
    background: var(--blatt-2);
    line-height: 1.25;
  }
  .inhalt {
    display: grid;
    gap: 8px;
    padding: 16px 20px 20px;
  }
  .inhalt > p {
    font-size: 17px;
    line-height: 1.42;
  }
  .folge {
    animation: rein 0.24s ease-out;
  }
  @keyframes rein {
    from {
      transform: translateX(14px);
      opacity: 0;
    }
  }
  .knopf {
    justify-self: end;
    margin-top: 8px;
  }
  ol {
    display: grid;
    gap: 8px;
    margin-top: 8px;
  }
  li button {
    display: flex;
    flex-direction: column;
    gap: 1px;
    width: 100%;
    padding: 9px 14px 10px;
    border: 1px solid var(--rahmen);
    border-radius: 3px;
    background: var(--blatt);
    line-height: 1.25;
    text-align: left;
  }
  li button:hover:not(:disabled) {
    border-color: var(--magenta);
    background: var(--magenta-3);
  }
  li button b {
    font-weight: 660;
  }
  li button span {
    color: var(--ink-2);
    font-size: 15px;
  }
  li button:disabled {
    border-color: var(--strich);
    color: var(--ink-3);
  }
</style>
