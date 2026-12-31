<script lang="ts">
  import { levelName, LEVELS, RULES } from '../../sim/data/levels.ts';
  import { SCENARIOS } from '../../sim/data/scenarios.ts';
  import { hasEnd } from '../../sim/game.ts';
  import { CHAPTERS, EXTRAS_FOUND, MILESTONES, progressOf, scoreOf } from '../../sim/goals.ts';
  import Balken from '../bits/Balken.svelte';
  import Icon from '../bits/Icon.svelte';
  import Wertung from '../bits/Wertung.svelte';
  import { datum, monatJahr } from '../format.ts';
  import { game } from '../spiel.svelte.ts';

  const v = $derived.by(() => {
    const g = game.s;
    const day = (id: string): number | undefined => g.milestones[id];
    const chapters = CHAPTERS.map((c, i) => {
      const list = MILESTONES.filter((m) => m.chapter === i).map((m) => ({ id: m.id, name: m.name, task: m.task, day: day(m.id) }));
      return { n: i + 1, name: c.name, years: c.years, list, done: list.filter((m) => m.day !== undefined).length };
    });
    return {
      chapters, now: chapters.findIndex((c) => c.done < c.list.length), score: scoreOf(g),
      found: EXTRAS_FOUND.filter((e) => day(e.id) !== undefined).map((e) => ({ ...e, day: day(e.id)! })), hidden: EXTRAS_FOUND.filter((e) => day(e.id) === undefined).length,
      plan: SCENARIOS.find((s) => s.id === g.mode)?.name ?? 'Dein Ziel', goals: g.goals.map((x) => ({ text: x.text, ...progressOf(g, x) })), end: hasEnd(g) && g.over !== 3 ? datum(g.endDay) : '',
      level: levelName(g.level), text: g.level === 'eigen' ? '' : LEVELS[g.level].text, rules: RULES.map((r) => ({ name: r.name, v: Math.round(g.difficulty[r.id] * 100) })).filter((r) => g.level === 'eigen' && r.v !== 100),
    };
  });
</script>

<div class="seite">
  <div class="links">
    {#if v.goals.length}
      <section class="ziele">
        <h2>{v.plan}</h2>
        {#if v.end}<p class="leise">Zu schaffen bis zum {v.end}.</p>{/if}
        <ul>
          {#each v.goals as z (z.text)}<li class={{ fertig: z.done }}><Icon name={z.done ? 'haken' : 'kreis'} size={18} /><span>{z.text}{#if !z.done}<Balken part={z.part} tone="wahl" height={5} />{/if}</span></li>{/each}
        </ul>
      </section>
    {/if}
    {#each v.chapters as c, i (c.n)}
      <section class={{ blass: v.now >= 0 && i > v.now && !c.done }}>
        <header><span class="kopf">{c.n}</span><div><h2>{c.name}</h2><p class="klein leise">{c.years}</p></div><b>{c.done} von {c.list.length}</b></header>
        <ul>
          {#each c.list as m (m.id)}
            <li class={{ fertig: m.day !== undefined }}><Icon name={m.day !== undefined ? 'haken' : 'kreis'} size={18} /><span><b>{m.name}</b> {#if m.day !== undefined}<small>{monatJahr(m.day)}</small>{:else}{m.task}{/if}</span></li>
          {/each}
        </ul>
      </section>
    {/each}
  </div>
  <aside>
    <section>
      <p class="klein leise">Stünde heute die Bilanz an, wärst du</p>
      <p class="kopf rang">{v.score.rank.name}</p>
      <p>{v.score.rank.text}</p>
      <div class="punkte"><Wertung score={v.score} /></div>
    </section>
    <section class="stufe">
      <h2>{v.level}</h2>
      {#if v.rules.length}<dl>{#each v.rules as r (r.name)}<div><dt>{r.name}</dt><dd>{r.v}&nbsp;%</dd></div>{/each}</dl>{/if}
      <p class="leise">{v.text || (v.rules.length ? 'Alles andere steht auf 100 %.' : 'Alles steht auf 100 %.')}</p>
    </section>
    <section>
      <h2>Nebenbei</h2>
      {#each v.found as e (e.id)}<p class="fund"><b>{e.name}</b> {e.text} <span class="klein leise">{monatJahr(e.day)}</span></p>{/each}
      {#if v.hidden}<p class="leise">{v.found.length ? 'Dazu' : 'Es'} {v.hidden === 1 ? 'gibt es noch eine Auszeichnung, die' : `gibt es ${v.found.length ? 'noch ' : ''}${v.hidden} Auszeichnungen, die`} in keinem Plan {v.hidden === 1 ? 'steht' : 'stehen'}.</p>{/if}
    </section>
  </aside>
</div>

<style>
  .seite {
    display: grid;
    grid-template-columns: 1fr 340px;
  }
  .links section {
    padding: 15px 24px 16px;
    border-bottom: 1px solid var(--strich);
  }
  header {
    display: grid;
    grid-template-columns: 38px 1fr auto;
    align-items: center;
    gap: 8px;
  }
  header b {
    color: var(--ink-2);
    font-weight: 600;
  }
  .blass header {
    opacity: 0.55;
  }
  .blass ul {
    display: none;
  }
  .links ul {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 7px 24px;
    margin: 10px 0 0 46px;
  }
  .ziele ul {
    grid-template-columns: 1fr;
    margin-left: 0;
  }
  li {
    display: flex;
    gap: 8px;
    line-height: 1.3;
  }
  li span {
    flex: 1;
  }
  li b {
    display: block;
    font-weight: 640;
  }
  small {
    color: var(--ink-2);
    font-size: 14px;
  }
  .fertig :global(svg) {
    color: var(--gruen);
  }
  aside {
    border-left: 1px solid var(--strich);
  }
  aside section {
    padding: 18px 24px 20px;
    border-bottom: 1px solid var(--strich);
  }
  .rang {
    margin: 3px 0 8px;
    font-size: 29px;
    text-wrap: balance;
  }
  .punkte {
    margin-top: 14px;
  }
  .fund {
    margin-top: 8px;
  }
  dl {
    margin-top: 6px;
  }
  dl div {
    display: flex;
    justify-content: space-between;
    padding: 2px 0;
  }
  h2 + .leise {
    margin-top: 6px;
  }
  @media (max-width: 960px) {
    .seite {
      grid-template-columns: 1fr;
    }
    aside {
      order: -1;
      border-left: 0;
    }
    aside section:last-child {
      display: none;
    }
  }
  @media (max-width: 600px) {
    .links section,
    aside section {
      padding-inline: 14px;
    }
    .links ul {
      grid-template-columns: 1fr;
      margin-left: 0;
    }
  }
</style>
