<script lang="ts">
  import { SHIP_CLASS } from '../../sim/data/ships.ts';
  import type { GameState, Livery } from '../../sim/types.ts';
  import Flaggeneditor from '../bits/Flaggeneditor.svelte';
  import Schiffsbild from '../bits/Schiffsbild.svelte';
  import { game } from '../spiel.svelte.ts';
  import { aussehen, hafen } from '../worte.ts';

  const v = $derived.by(() => {
    const g = game.s;
    const c = g.companies[0];
    // Das größte Schiff mit den Farben der Reederei steht Modell.
    const s = g.ships.filter((x) => x.owner === 0).sort((a, b) => Number(!!a.hull) - Number(!!b.hull) || b.spec.tdw - a.spec.tdw)[0];
    return { name: c.name, livery: { ...c.livery }, home: hafen(g, c.home), ship: s ? { name: s.name, typ: SHIP_CLASS[s.spec.cls].name, look: aussehen(s, { ...c.livery }, 0.5) } : null, opts: { ...g.opts } };
  });
  const paint = (l: Livery): void => {
    game.g.companies[0].livery = l;
    game.bump();
  };
  const RULES: readonly { id: keyof GameState['opts']; name: string; text: string }[] = [
    { id: 'autoPause', name: 'Zeit anhalten, wenn ein Schiff auf Order wartet', text: 'Sonst läuft sie weiter, und das Schiff wartet mit einem gelben Zeichen im Hafen.' },
    { id: 'captainsDecide', name: 'Kapitäne entscheiden Kleinigkeiten selbst', text: 'Fragen von der Brücke kommen dann nur noch auf den Tisch, wenn viel daran hängt.' },
    { id: 'autoDock', name: 'Schiffe fahren von allein ins Dock', text: 'Gilt für Trampfahrt und Linie, sobald der Zustand unter 58 Prozent fällt und genug Geld da ist.' },
  ];
</script>

<div class="haus">
  <section>
    <h2>Name und Flagge</h2>
    <label class="name"><span class="klein leise">Name der Reederei, Heimathafen {v.home}</span>
      <input class="eingabe" value={v.name} maxlength="28" onchange={(e) => { const t = e.currentTarget.value.trim(); if (t) { game.g.companies[0].name = t; game.bump(); } }} />
    </label>
    <Flaggeneditor livery={v.livery} set={paint} />
  </section>
  <section>
    {#if v.ship}
      <Schiffsbild look={v.ship.look} height={220} frame />
      <p class="klein leise unter">{v.ship.typ} {v.ship.name}. Farben einzelner Schiffe änderst du am Schiff selbst.</p>
    {/if}
    <h2>Dienstanweisung</h2>
    {#each RULES as r (r.id)}
      <label class="regel">
        <input type="checkbox" checked={v.opts[r.id]} onchange={(e) => { game.g.opts[r.id] = e.currentTarget.checked; game.bump(); }} />
        <span><b>{r.name}</b><small>{r.text}</small></span>
      </label>
    {/each}
  </section>
</div>

<style>
  .haus {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }
  section {
    padding: 20px 24px 24px;
  }
  section + section {
    border-left: 1px solid var(--strich);
  }
  .name {
    display: block;
    margin: 12px 0 16px;
  }
  .name span {
    display: block;
    margin-bottom: 4px;
  }
  .unter {
    margin: 7px 0 20px;
  }
  .regel {
    display: flex;
    gap: 10px;
    margin-top: 11px;
    line-height: 1.25;
    cursor: pointer;
  }
  .regel input {
    flex: none;
    width: 18px;
    height: 18px;
    margin: 1px 0 0;
    accent-color: var(--magenta);
  }
  .regel b {
    font-weight: 640;
  }
  small {
    display: block;
    color: var(--ink-2);
    font-size: 14px;
  }
  @media (max-width: 860px) {
    .haus {
      grid-template-columns: 1fr;
    }
    section {
      padding-inline: 14px;
    }
    section + section {
      border-top: 1px solid var(--strich);
      border-left: 0;
    }
  }
</style>
