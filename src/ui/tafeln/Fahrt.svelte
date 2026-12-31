<script lang="ts">
  import type { SpeedMode } from '../../sim/types.ts';
  import Balken from '../bits/Balken.svelte';
  import Wahl from '../bits/Wahl.svelte';
  import { komma, zahl } from '../format.ts';
  import { game, type OrderView } from '../spiel.svelte.ts';

  /** Wie voll und wie schnell. Auf kleinen Bildschirmen steht das am Ende der Liste statt unten fest. */
  let { o }: { o: OrderView } = $props();

  const speeds: { id: SpeedMode; name: string; hint: string }[] = [
    { id: 0, name: 'Spar', hint: 'Langsam, braucht gut die Hälfte des Treibstoffs' },
    { id: 1, name: 'Marsch', hint: 'Übliche Reisegeschwindigkeit' },
    { id: 2, name: 'Volle Kraft', hint: 'Schnell, durstig und auf Kosten der Maschine' },
  ];
  const tdw = $derived(o.ship.spec.tdw);
  const held = $derived(tdw - o.r.free);
  const est = $derived(o.r.est);
</script>

<div class="fahrt">
  <div class="raum">
    <Balken part={held / tdw} second={o.r.used / tdw} height={10} label="Laderaum" />
    <span class="klein">{o.r.used + held > 0 ? `${zahl(((o.r.used + held) / tdw) * 100)} % beladen` : 'leer'}</span>
  </div>
  <Wahl label="Fahrt" value={game.draft?.speed ?? 1} options={speeds} pick={(s) => game.setDraft({ speed: s })} />
  {#if est && est.nm > 0}<p class="leise klein">{zahl(est.nm)} Seemeilen, {komma(est.seaDays)} Tage See, {komma(est.portDays)} Tage Hafen</p>{/if}
</div>

<style>
  .fahrt {
    display: grid;
    gap: 8px;
    padding: 10px 14px;
  }
  .raum {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .raum span {
    flex: none;
    min-width: 82px;
    text-align: right;
  }
</style>
