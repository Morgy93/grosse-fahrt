<script lang="ts">
  import { today } from '../sim/market.ts';
  import Flagge from './bits/Flagge.svelte';
  import Icon from './bits/Icon.svelte';
  import { prefs } from './einstellungen.svelte.ts';
  import { datum, datumKurz, geld, geldKurz } from './format.ts';
  import { BLAETTER } from './navigation.ts';
  import { game, type Speed } from './spiel.svelte.ts';

  let { menu }: { menu: () => void } = $props();
  const v = $derived.by(() => {
    const g = game.s;
    const c = g.companies[0];
    return { name: c.name, livery: c.livery, day: Math.floor(today(g)), cash: c.cash, rep: Math.round(c.rep), red: c.cash < 0, due: game.due.length };
  });
  const gears: { s: Speed; icon: string; name: string }[] = [
    { s: 1, icon: 'gang1', name: 'Langsam (1)' },
    { s: 2, icon: 'gang2', name: 'Normal (2)' },
    { s: 3, icon: 'gang3', name: 'Schnell (3)' },
  ];
  const mute = $derived(prefs.all.musik + prefs.all.ton === 0);
</script>

<header class="leiste">
  <button class="firma" onclick={() => game.go('kontor')} title="Zum Kontor">
    <Flagge livery={v.livery} width={45} />
    <span>{v.name}</span>
  </button>

  <nav aria-label="Bereiche">
    {#each BLAETTER as b (b.id)}
      <button aria-current={game.screen === b.id ? 'page' : undefined} onclick={() => game.go(b.id)}>
        {b.name}
        {#if b.id === 'karte' && v.due && game.screen !== 'karte'}<i class="punkt">{v.due}</i>{/if}
      </button>
    {/each}
  </nav>

  <div class="uhr">
    <time><span class="lang">{datum(v.day)}</span><span class="kurz">{datumKurz(v.day)}</span></time>
    <div class="gang" role="group" aria-label="Zeit">
      <button aria-pressed={!game.speed && !game.rush} onclick={() => game.setSpeed(0)} title="Anhalten (Leertaste)" aria-label="Anhalten"><Icon name="pause" size={20} /></button>
      {#each gears as x (x.s)}
        <button aria-pressed={game.speed === x.s && !game.rush} onclick={() => game.setSpeed(x.s)} title={x.name} aria-label={x.name}><Icon name={x.icon} size={20} /></button>
      {/each}
      <button aria-pressed={game.rush} onclick={() => game.skip()} title="Weiter bis zur nächsten Order oder Frage (N)" aria-label="Weiter bis zur nächsten Order"><Icon name="weiter" size={20} /></button>
    </div>
  </div>

  <button class={['kasse', { rot: v.red }]} onclick={() => game.go('kontor', 'bank')} title="Kasse">
    <b class="lang">{geld(v.cash)}</b><b class="kurz">{geldKurz(v.cash)}</b>
  </button>
  <button class="ruf" onclick={() => game.go('chronik', 'zahlen')} title="Ansehen der Reederei, 0 bis 100">
    <Icon name="stern" size={18} />{v.rep}
  </button>
  <button class="symbolknopf" onclick={menu} aria-label="Menü" title="Menü (Esc)"><Icon name={mute ? 'stumm' : 'menue'} /></button>
</header>

<style>
  .leiste {
    position: relative;
    z-index: 30;
    display: flex;
    align-items: stretch;
    height: var(--leiste);
    padding-inline: max(10px, env(safe-area-inset-left)) max(6px, env(safe-area-inset-right));
    border-bottom: 1px solid var(--rahmen);
    background: var(--blatt);
  }
  .leiste > button {
    align-self: center;
  }
  .firma {
    display: flex;
    align-items: center;
    gap: 11px;
    max-width: 250px;
    padding: 6px 14px 6px 2px;
    border: 0;
    background: none;
    font-size: 17px;
    font-weight: 700;
    line-height: 1.1;
    text-align: left;
  }
  .firma span {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }
  nav {
    display: flex;
    margin-right: auto;
  }
  nav button {
    position: relative;
    padding: 0 13px;
    border: 0;
    background: none;
    font-weight: 600;
    color: var(--ink-2);
  }
  nav button:hover {
    color: var(--ink);
    background: var(--blatt-2);
  }
  nav button[aria-current] {
    color: var(--ink);
  }
  nav button[aria-current]::after {
    content: '';
    position: absolute;
    inset: auto 10px -1px;
    height: 4px;
    background: var(--magenta);
  }
  .punkt {
    display: inline-block;
    min-width: 18px;
    margin-left: 3px;
    padding-inline: 4px;
    border-radius: 9px;
    background: var(--gelb);
    color: #1c2a33;
    font-size: 13px;
    font-style: normal;
    font-weight: 700;
    line-height: 18px;
    text-align: center;
  }
  .uhr {
    display: flex;
    align-items: center;
    gap: 12px;
    padding-inline: 14px;
  }
  time {
    min-width: 142px;
    font-size: 18px;
    font-weight: 660;
    text-align: right;
  }
  .gang {
    display: flex;
    border: 1px solid var(--rahmen);
    border-radius: 3px;
    overflow: hidden;
  }
  .gang button {
    display: grid;
    place-items: center;
    width: 35px;
    height: 34px;
    padding: 0;
    border: 0;
    border-left: 1px solid var(--strich);
    background: var(--blatt);
  }
  .gang button:first-child {
    border-left: 0;
  }
  .gang button:hover {
    background: var(--blatt-3);
  }
  .gang button[aria-pressed='true'] {
    background: var(--ink);
    color: var(--blatt);
  }
  .gang button:focus-visible {
    outline-offset: -3px;
  }
  .kasse,
  .ruf {
    display: flex;
    align-items: center;
    gap: 5px;
    padding: 6px 10px;
    border: 0;
    border-radius: 3px;
    background: none;
  }
  .kasse:hover,
  .ruf:hover {
    background: var(--blatt-2);
  }
  .kasse {
    min-width: 118px;
    justify-content: flex-end;
    font-size: 19px;
  }
  .kasse b {
    font-weight: 700;
  }
  .kurz {
    display: none;
  }
  .rot {
    color: var(--rot);
  }
  .ruf {
    font-size: 17px;
    font-weight: 640;
  }
  @media (max-width: 1240px) {
    .firma span {
      display: none;
    }
    nav button {
      padding: 0 10px;
    }
  }
  @media (max-width: 1010px) {
    nav {
      display: none;
    }
    .firma {
      margin-right: auto;
    }
    .firma span {
      display: -webkit-box;
    }
  }
  @media (max-width: 760px) {
    .firma {
      padding-right: 6px;
    }
    .firma span,
    .lang,
    .ruf {
      display: none;
    }
    .kurz {
      display: inline;
    }
    .leiste {
      display: grid;
      grid-template: 'flagge datum gang menue' 1fr 'flagge kasse gang menue' 1fr / auto 1fr auto auto;
      column-gap: 6px;
    }
    .uhr {
      display: contents;
    }
    .firma {
      grid-area: flagge;
    }
    time {
      grid-area: datum;
      align-self: end;
      min-width: 0;
      color: var(--ink-2);
      font-size: 14px;
      line-height: 1.2;
      text-align: left;
      white-space: nowrap;
    }
    .leiste > .kasse {
      grid-area: kasse;
      align-self: start;
      justify-content: flex-start;
      min-width: 0;
      padding: 0;
      font-size: 17px;
      line-height: 1.15;
      white-space: nowrap;
    }
    .gang {
      grid-area: gang;
      align-self: center;
    }
    .leiste > .symbolknopf {
      grid-area: menue;
    }
    .gang button {
      width: 38px;
      height: 40px;
    }
    .gang button:nth-child(2) {
      display: none;
    }
  }
</style>
