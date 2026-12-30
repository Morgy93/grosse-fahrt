import type { Screen } from './spiel.svelte.ts';

export const BLAETTER: readonly { id: Screen; name: string; icon: string }[] = [
  { id: 'karte', name: 'Karte', icon: 'karte' },
  { id: 'flotte', name: 'Flotte', icon: 'schiff' },
  { id: 'markt', name: 'Schiffsmarkt', icon: 'markt' },
  { id: 'geschaeft', name: 'Fracht', icon: 'fracht' },
  { id: 'kontor', name: 'Kontor', icon: 'kontor' },
  { id: 'chronik', name: 'Chronik', icon: 'chronik' },
];
