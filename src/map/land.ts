import type { LandReply, LandRequest } from './geo.ts';
import landUrl from './land.bin?url';

let kept: { size: number; reply: Promise<LandReply> } | null = null;

/**
 * Packt die Küsten im Hintergrund aus. Auf dem Handy dauert das ein paar Sekunden,
 * deshalb beginnt es schon auf dem Titelbild. Das Ergebnis bleibt für weitere Partien liegen.
 */
export function prepareLand(small: boolean): Promise<LandReply> {
  const size = small ? 2048 : 4096;
  if (kept?.size === size) return kept.reply;
  const reply = new Promise<LandReply>((resolve, reject) => {
    const w = new Worker(new URL('./land.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<LandReply | string>) => {
      w.terminate();
      if (typeof e.data === 'string') reject(new Error(e.data));
      else resolve(e.data);
    };
    w.onerror = (e) => {
      w.terminate();
      reject(new Error(e.message));
    };
    w.postMessage({ url: new URL(landUrl, location.href).href, size } satisfies LandRequest);
  });
  kept = { size, reply };
  reply.catch(() => {
    if (kept?.reply === reply) kept = null;
  });
  return reply;
}
