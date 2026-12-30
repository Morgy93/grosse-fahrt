import { deserialize, headOf, serialize, type SaveHead } from '../sim/save.ts';
import type { GameState } from '../sim/types.ts';

const HEAD = 'grosse-fahrt:kopf:';
const BODY = 'grosse-fahrt:stand:';

export interface Save extends SaveHead {
  id: string;
  saved: number;
  auto: boolean;
}

export const autoId = (g: GameState): string => `auto-${g.seed}`;

export function listSaves(): Save[] {
  const out: Save[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k?.startsWith(HEAD)) continue;
      try {
        const s = JSON.parse(localStorage.getItem(k)!) as Save;
        if (typeof s.saved === 'number' && s.livery) out.push(s);
      } catch {
        // Ein unlesbarer Eintrag soll die übrigen nicht verdecken.
      }
    }
  } catch {
    return [];
  }
  return out.sort((a, b) => b.saved - a.saved);
}

async function pack(text: string): Promise<string> {
  if (typeof CompressionStream === 'undefined') return text;
  const s = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  const b = new Uint8Array(await new Response(s).arrayBuffer());
  let raw = '';
  for (let i = 0; i < b.length; i += 0x8000) raw += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return `gz:${btoa(raw)}`;
}
async function unpack(text: string): Promise<string> {
  if (!text.startsWith('gz:')) return text;
  const b = Uint8Array.from(atob(text.slice(3)), (c) => c.charCodeAt(0));
  return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}

const head = (g: GameState, id: string, auto: boolean): string => JSON.stringify({ ...headOf(g), id, auto, saved: Date.now() } satisfies Save);

/** Räumt die ältesten automatischen Stände, wenn der Platz nicht reicht. */
function put(id: string, h: string, body: string): void {
  for (;;) {
    try {
      localStorage.setItem(BODY + id, body);
      localStorage.setItem(HEAD + id, h);
      return;
    } catch {
      const old = listSaves().filter((s) => s.auto && s.id !== id).pop();
      if (!old) throw new Error('Der Speicher des Browsers ist voll. Lösche einen alten Spielstand oder sichere diesen als Datei.');
      dropSave(old.id);
    }
  }
}

export async function writeSave(g: GameState, id: string, auto: boolean): Promise<void> {
  const h = head(g, id, auto);
  put(id, h, await pack(serialize(g)));
}
/** Beim Verlassen der Seite bleibt keine Zeit zum Packen. */
export function writeNow(g: GameState): void {
  try {
    put(autoId(g), head(g, autoId(g), true), serialize(g));
  } catch {
    // Dann gilt der letzte Monatsstand.
  }
}
export async function readSave(id: string): Promise<GameState> {
  const text = localStorage.getItem(BODY + id);
  if (!text) throw new Error('Diesen Spielstand gibt es nicht mehr.');
  return deserialize(await unpack(text));
}
export function dropSave(id: string): void {
  localStorage.removeItem(HEAD + id);
  localStorage.removeItem(BODY + id);
}

export async function exportSave(g: GameState): Promise<void> {
  const c = headOf(g);
  const name = `${c.name.toLowerCase().replace(/[^a-z0-9äöüß]+/g, '-').replace(/^-|-$/g, '') || 'reederei'}-${new Date(Date.UTC(1955, 0, 1 + Math.floor(c.day))).getUTCFullYear()}.fahrt`;
  const url = URL.createObjectURL(new Blob([await pack(serialize(g))], { type: 'text/plain' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export async function importSave(file: File): Promise<GameState> {
  let text: string;
  try {
    text = await unpack((await file.text()).trim());
  } catch {
    throw new Error('Diese Datei ist kein Spielstand der Großen Fahrt.');
  }
  return deserialize(text);
}
