import type { ThemeId } from '../map/theme.ts';
import type { Difficulty, Livery } from '../sim/types.ts';

const KEY = 'grosse-fahrt:einstellungen';

export interface Settings {
  thema: 'auto' | ThemeId;
  /** Lautstärken von 0 bis 1. */
  musik: number;
  ton: number;
  /** Große Schlagzeilen aufschlagen, statt sie nur zu melden. */
  zeitung: boolean;
  /** Nach der letzten Order läuft die Zeit von allein weiter. */
  weiter: boolean;
  /** Schlichtere Grafik für schwache Rechner. */
  sparsam: boolean;
  /** Zuletzt gegründete Reederei, als Vorschlag für die nächste. */
  firma: { name: string; livery: Livery } | null;
  /** Zuletzt selbst eingestellte Spielregeln. */
  regeln: Partial<Difficulty> | null;
}

const START: Settings = { thema: 'auto', musik: 0.6, ton: 0.7, zeitung: true, weiter: true, sparsam: false, firma: null, regeln: null };

function load(): Settings {
  try {
    return { ...START, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>) };
  } catch {
    return { ...START };
  }
}

const dark = matchMedia('(prefers-color-scheme: dark)');
const still = matchMedia('(prefers-reduced-motion: reduce)');
const touch = matchMedia('(pointer: coarse)');

class Preferences {
  all = $state<Settings>(load());
  private system = $state(dark.matches);
  ruhig = $state(still.matches);

  constructor() {
    dark.addEventListener('change', (e) => (this.system = e.matches));
    still.addEventListener('change', (e) => (this.ruhig = e.matches));
  }
  get theme(): ThemeId {
    return this.all.thema === 'auto' ? (this.system ? 'nacht' : 'tag') : this.all.thema;
  }
  /** Handys bekommen die Karte in halber Auflösung, hochkant wie quer. */
  get klein(): boolean {
    return this.all.sparsam || innerWidth < 700 || (touch.matches && innerHeight < 700);
  }
  save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.all));
    } catch {
      // Ohne Speicher gelten die Einstellungen eben nur für diesen Besuch.
    }
  }
}

export const prefs = new Preferences();
