<script lang="ts">
  import { PORTS } from '../../sim/data/ports.ts';
  import { lineName } from '../../sim/lines.ts';
  import { yearNow } from '../../sim/market.ts';
  import { lineHurdle } from '../../sim/modes.ts';
  import { portDistance } from '../../sim/routes.ts';
  import type { SpeedMode } from '../../sim/types.ts';
  import { captainOf, maskOf } from '../../sim/voyage.ts';
  import Balken from '../bits/Balken.svelte';
  import Icon from '../bits/Icon.svelte';
  import Wahl from '../bits/Wahl.svelte';
  import { farbe, komma, meilen, plusminus, tage, zahl } from '../format.ts';
  import { game } from '../spiel.svelte.ts';
  import { hafen, MODE_NAME, typ } from '../worte.ts';

  let busy = $state(false);

  const v = $derived.by(() => {
    const g = game.s;
    const d = game.line;
    const p = game.plan;
    if (!d || !p) return null;
    const year = yearNow(g);
    const mask = p.ships.length ? maskOf(g, p.ships[0]) : 7;
    return {
      d, f: p.f, idea: d.stops.length > 1 ? lineName(d.stops, year) : '',
      ok: d.stops.length > 1 && p.ships.length > 0 && !p.f.problems.length,
      stops: d.stops.map((port, i) => ({ port, name: hafen(g, port), nm: portDistance(port, d.stops[(i + 1) % d.stops.length], mask), load: p.stops.length === d.stops.length ? p.f.load[i] : undefined })),
      mixed: new Set(p.ships.map((s) => s.spec.cls)).size > 1 ? p.ships[0].name : '',
      ships: g.ships
        .filter((s) => s.owner === 0)
        .sort((a, b) => Number(d.ships.includes(b.id)) - Number(d.ships.includes(a.id)) || b.spec.tdw - a.spec.tdw)
        .map((s) => ({
          id: s.id, name: s.name, typ: typ(s), tdw: s.spec.tdw, on: d.ships.includes(s.id),
          why: !captainOf(g, s) ? 'ohne Kapitän' : s.mode === 'linie' && s.line === d.id ? '' : lineHurdle(g, s, d.stops),
          now: s.mode === 'linie' ? (g.lines.find((l) => l.id === s.line)?.name ?? '') : MODE_NAME[s.mode],
        })),
      zone: game.zone, free: PORTS.length,
    };
  });
  const move = (i: number, by: number): void => {
    const s = [...v!.d.stops];
    [s[i], s[i + by]] = [s[i + by], s[i]];
    game.setLine({ stops: s });
  };
  async function propose(): Promise<void> {
    busy = true;
    await game.proposeLine();
    busy = false;
  }
</script>

{#if v}
  <div class="tafel">
    <header>
      <h2>{v.d.id < 0 ? 'Neue Linie' : 'Linie bearbeiten'}</h2>
      <button class="symbolknopf" onclick={() => game.closePlan()} aria-label="Planung verwerfen"><Icon name="zu" /></button>
    </header>
    <div class="rollt">
      <section>
        <h3>Schiffe</h3>
        <ul class="schiffe">
          {#each v.ships as s (s.id)}
            <li>
              <label class={{ aus: s.why && !s.on }}>
                <input type="checkbox" checked={s.on} disabled={!!s.why && !s.on} onchange={() => game.setLine({ ships: s.on ? v.d.ships.filter((x) => x !== s.id) : [...v.d.ships, s.id] })} />
                <span><b>{s.name}</b> {s.typ}, {zahl(s.tdw)} t<small class={{ minus: s.why && s.on }}>{s.why || s.now}</small></span>
              </label>
            </li>
          {/each}
        </ul>
        {#if v.mixed}<p class="klein leise">Die Vorschau rechnet alle Schiffe so, als wären sie die {v.mixed}.</p>{/if}
      </section>

      <section>
        <h3>Häfen im Umlauf</h3>
        {#if v.stops.length}
          <ol>
            {#each v.stops as s, i (i)}
              <li>
                <div class="halt">
                  <i>{i + 1}</i><b>{s.name}</b>
                  <button class="symbolknopf" disabled={i === 0} onclick={() => move(i, -1)} aria-label="{s.name} früher anlaufen"><Icon name="hoch" size={16} /></button>
                  <button class="symbolknopf" disabled={i === v.stops.length - 1} onclick={() => move(i, 1)} aria-label="{s.name} später anlaufen"><Icon name="runter" size={16} /></button>
                  <button class="symbolknopf" onclick={() => game.setLine({ stops: v.d.stops.filter((_, k) => k !== i) })} aria-label="{s.name} streichen"><Icon name="zu" size={16} /></button>
                </div>
                {#if v.stops.length > 1}
                  <div class="etappe klein leise">
                    {#if s.load !== undefined}<span class="voll"><Balken part={s.load} tone={s.load > 0.6 ? 'gut' : s.load > 0.35 ? 'mau' : 'schlecht'} height={5} /></span>{zahl(s.load * 100)} % voll,{/if}
                    {meilen(s.nm)}{i === v.stops.length - 1 ? ' zurück zum Anfang' : ''}
                  </div>
                {/if}
              </li>
            {/each}
          </ol>
          <p class="klein leise">{v.d.ships.length ? 'Die Zahlen auf der Karte zeigen, was ein weiterer Halt im Monat zusätzlich bringt.' : 'Such zuerst ein Schiff aus, dann zeigt die Karte, was sich lohnt.'}</p>
        {:else}
          <p class="leise">Klick die Häfen auf der Karte in der Reihenfolge an, in der sie angelaufen werden sollen. Vom letzten geht es zurück zum ersten.</p>
          <button class="knopf schmal rat" disabled={!v.d.ships.length || busy} onclick={propose}><Icon name="rat" size={17} />{busy ? 'Alma rechnet' : v.d.ships.length ? 'Alma, schlag was vor' : 'Für einen Vorschlag erst ein Schiff wählen'}</button>
        {/if}
      </section>

      <section>
        <Wahl label="Fahrt" value={v.d.speed} options={[{ id: 0 as SpeedMode, name: 'Spar' }, { id: 1 as SpeedMode, name: 'Marsch' }, { id: 2 as SpeedMode, name: 'Volle Kraft' }]} pick={(speed) => game.setLine({ speed })} />
      </section>

      {#if v.f.round}
        <dl class="felder">
          <div><dt>Umlauf</dt><dd>{tage(v.f.round)}</dd></div>
          <div><dt>Abfahrten im Monat</dt><dd>{komma(v.f.perMonth)}</dd></div>
          <div><dt>Gewinn im Monat</dt><dd class={farbe(v.f.profit)}>{plusminus(v.f.profit, true)}</dd></div>
        </dl>
      {/if}
      {#if v.stops.length > 1 && v.d.ships.length}
        {#each v.f.problems.slice(0, 4) as p (p)}<p class="hinweis rot klein"><Icon name="achtung" size={17} />{p}</p>{/each}
      {/if}
      {#each v.f.notes as n (n)}<p class="hinweis klein"><Icon name="achtung" size={17} />{n}</p>{/each}

      <section>
        <label class="name"><span class="klein leise">Name der Linie</span><input class="eingabe" value={v.d.name} placeholder={v.idea || 'ergibt sich aus den Häfen'} maxlength="32" oninput={(e) => game.setLine({ name: e.currentTarget.value })} /></label>
      </section>
    </div>
    <footer>
      <button class="knopf haupt" disabled={!v.ok} onclick={() => game.saveLine()}>{v.d.id < 0 ? 'Linie eröffnen' : 'Änderungen übernehmen'}</button>
      <button class="knopf" onclick={() => game.closePlan()}>Verwerfen</button>
    </footer>
  </div>
{/if}

<style>
  .tafel {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 6px 8px 14px;
    border-bottom: 1px solid var(--rahmen);
  }
  .rollt {
    flex: 1;
    min-height: 0;
  }
  section {
    padding: 11px 14px 13px;
    border-bottom: 1px solid var(--strich);
  }
  .schiffe {
    max-height: 178px;
    margin: 7px -14px 0;
    padding-inline: 14px;
    overflow: auto;
    scrollbar-width: thin;
  }
  .schiffe + p {
    margin-top: 7px;
  }
  label {
    display: flex;
    gap: 9px;
    padding: 4px 0;
    line-height: 1.22;
    cursor: pointer;
  }
  .aus {
    color: var(--ink-3);
    cursor: default;
  }
  input[type='checkbox'] {
    flex: none;
    width: 17px;
    height: 17px;
    margin: 2px 0 0;
    accent-color: var(--magenta);
  }
  small {
    display: block;
    color: var(--ink-3);
    font-size: 14px;
  }
  ol {
    margin: 7px 0 9px;
  }
  .halt {
    display: flex;
    align-items: center;
  }
  .halt i {
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    margin-right: 10px;
    border-radius: 50%;
    background: var(--magenta);
    color: var(--auf-farbe);
    font-size: 14px;
    font-style: normal;
    font-weight: 700;
  }
  .halt b {
    flex: 1;
    font-weight: 640;
  }
  .halt .symbolknopf {
    width: 30px;
    height: 30px;
    color: var(--ink-2);
  }
  .halt .symbolknopf:disabled {
    visibility: hidden;
  }
  .etappe {
    display: flex;
    align-items: center;
    gap: 7px;
    min-height: 24px;
    margin-left: 10px;
    padding-left: 21px;
    border-left: 2px solid var(--magenta);
  }
  .voll {
    width: 74px;
  }
  .rat {
    margin-top: 10px;
  }
  .felder {
    grid-template-columns: 1fr 1.25fr 1.25fr;
    border-top: 0;
  }
  .hinweis {
    display: flex;
    gap: 8px;
    padding: 7px 14px;
    border-bottom: 1px solid var(--strich);
    background: var(--gelb-3);
  }
  .hinweis.rot {
    background: var(--rot-3);
  }
  .name {
    display: block;
    padding: 0;
    cursor: auto;
  }
  .name span {
    display: block;
    margin-bottom: 3px;
  }
  footer {
    display: flex;
    gap: 9px;
    padding: 11px 14px;
    border-top: 1px solid var(--rahmen);
  }
  footer .haupt {
    flex: 1;
  }
</style>
