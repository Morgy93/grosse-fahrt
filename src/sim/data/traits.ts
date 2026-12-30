import type { TraitId } from '../types.ts';

export const TRAITS: Record<TraitId, { name: string; text: string; good: boolean }> = {
  sturm: { name: 'Sturmerprobt', text: 'Halbiert Schäden bei schwerem Wetter.', good: true },
  sparsam: { name: 'Sparfuchs', text: 'Braucht neun Prozent weniger Treibstoff.', good: true },
  puenktlich: { name: 'Pünktlich', text: 'Holt auf jeder Reise einen Tag Verspätung heraus.', good: true },
  eis: { name: 'Eisfahrer', text: 'Kennt jede Rinne und nimmt im Eis keinen Schaden.', good: true },
  haendler: { name: 'Händlernase', text: 'Findet als selbstständiger Trampfahrer bessere Fracht.', good: true },
  schlitzohr: { name: 'Schlitzohr', text: 'Heiße Ware fliegt seltener auf.', good: true },
  beliebt: { name: 'Gern gesehen', text: 'Der Ruf wächst bei jeder Lieferung schneller.', good: true },
  mechaniker: { name: 'Schraubt selbst', text: 'Das Schiff verschleißt um ein Drittel langsamer.', good: true },
  raser: { name: 'Bleifuß', text: 'Vier Prozent schneller, aber mehr Verschleiß.', good: true },
  pechvogel: { name: 'Pechvogel', text: 'Zieht Ärger an. Dafür mit kleiner Heuer zufrieden.', good: false },
  glueck: { name: 'Glückskind', text: 'Es geht einfach seltener etwas schief.', good: true },
  nachteule: { name: 'Nachteule', text: 'Lässt nachts laden. Liegezeiten sind zehn Prozent kürzer.', good: true },
};
export const TRAIT_IDS = Object.keys(TRAITS) as TraitId[];
