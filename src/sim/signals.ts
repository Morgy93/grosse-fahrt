/**
 * Kurzlebige Hinweise des Rechenkerns an die Oberfläche, etwa für Töne und
 * aufsteigende Beträge. Sie gehören nicht zum Spielstand.
 */
export type SignalKind = 'pay' | 'sail' | 'bad' | 'good' | 'news' | 'order' | 'launch' | 'unlock' | 'year' | 'over' | 'arrive';

export interface Signal {
  kind: SignalKind;
  ship: number;
  port: number;
  value: number;
  text?: string;
}

const queue: Signal[] = [];

export function emit(s: Signal): void {
  queue.push(s);
  if (queue.length > 200) queue.splice(0, 100);
}

/** Holt alle Hinweise ab und leert die Schlange. */
export const drain = (): Signal[] => queue.splice(0, queue.length);
