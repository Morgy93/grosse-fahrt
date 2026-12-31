import { GERAEUSCHE, type Klang } from './geraeusche.ts';
import { Hafen } from './hafen.ts';
import { klangbild } from './klangbild.ts';
import { besetzung, Kapelle, stueck } from './kapelle.ts';
import { Meer, type Ort } from './meer.ts';
import { STUECKE } from './noten.ts';

export type { Klang, Ort };

/** Kürzester Abstand zwischen zwei gleichen Geräuschen in Sekunden. Im Vorlauf klingelt sonst die Kasse Sturm. */
const PAUSE: Partial<Record<Klang, number>> = { kasse: 1.6, horn: 5, glocke: 0.9, warnung: 1.2, erfolg: 1.5, papier: 0.3, stempel: 0.09, klick: 0.04 };
/** Wenn das Konto rot ist, spielt die Kapelle keine Tänze. */
const ERNST = ['nebel', 'nacht', 'hoorn'];

const kurve = (x: number): number => Math.max(0, Math.min(1, x)) ** 1.7;

/**
 * Das ganze Klangwerk. Browser geben den Ton erst nach der ersten Berührung
 * frei, bis dahin merkt es sich nur, was es spielen soll.
 */
class Klangwerk {
  private c: AudioContext | null = null;
  private musik!: GainNode;
  private ton!: GainNode;
  private kapelle: Kapelle | null = null;
  private meer: Meer | null = null;
  private kai: Hafen | null = null;
  private laut = { musik: 0, ton: 0 };
  private lage: { ort: Ort; sturm: number; fahrt: boolean } = { ort: 'still', sturm: 0, fahrt: false };
  private hier = { port: -1, jahr: 1955, frost: false, naehe: 0 };
  private warte = 0;
  private jahr = 1955;
  private ernst = false;
  private last = new Map<Klang, number>();
  private jobs: (() => void)[] = [];
  /** Zeitpunkt, ab dem das nächste Stück beginnen darf. */
  private ab = 0;
  private gehabt: string[] = [];

  constructor() {
    if (typeof document === 'undefined') return;
    for (const e of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, () => this.wecken(), { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => this.schlafen());
  }

  private get stumm(): boolean {
    return this.laut.musik + this.laut.ton === 0;
  }

  /** Nach einer Berührung: Klangrechner starten oder nach einer Unterbrechung fortsetzen. */
  private wecken(): void {
    if (document.hidden || this.stumm) return;
    if (this.c) {
      if (this.c.state !== 'running') void this.c.resume().catch(() => {});
      return;
    }
    if (!('AudioContext' in window)) return;
    const c = (this.c = new AudioContext());
    // Fängt Spitzen ab, wenn Musik, Horn und Beifall zusammenkommen.
    const limit = c.createDynamicsCompressor();
    limit.threshold.value = -9;
    limit.knee.value = 8;
    limit.ratio.value = 9;
    limit.attack.value = 0.003;
    limit.release.value = 0.22;
    const trim = c.createGain();
    trim.gain.value = 0.62;
    limit.connect(trim).connect(c.destination);
    this.musik = c.createGain();
    this.ton = c.createGain();
    this.musik.gain.value = 0;
    this.ton.gain.value = kurve(this.laut.ton);
    this.musik.connect(limit);
    this.ton.connect(limit);
    void c.resume().catch(() => {});
    // Der Rest braucht ein paar Zehntelsekunden Rechenzeit und darf den ersten Klick nicht aufhalten.
    setTimeout(() => {
      this.meer = new Meer(c, this.ton);
      this.meer.set(this.lage.ort, this.lage.sturm, this.lage.fahrt);
      this.kai = new Hafen(c, this.ton, this.meer);
      this.anlegen();
    }, 60);
    setTimeout(() => {
      this.kapelle = new Kapelle(c, this.musik);
      this.jobs = this.kapelle.prepare(besetzung(this.jahr));
      this.ab = c.currentTime + 0.4;
      this.pegel();
    }, 260);
    setInterval(() => this.takt(), 200);
  }

  private schlafen(): void {
    const c = this.c;
    if (!c) return;
    if (document.hidden || this.stumm) void c.suspend().catch(() => {});
    else void c.resume().catch(() => {});
  }

  private takt(): void {
    const c = this.c;
    if (!c || c.state !== 'running') return;
    const now = c.currentTime;
    // Im Hafen melden sich dessen eigene Möwen.
    if (this.laut.ton) (this.kai?.da ? this.kai : this.meer)?.tick(now);
    const k = this.kapelle;
    if (!k) return;
    if (this.jobs.length) {
      // Fehlende Aufnahmen nach und nach, je Takt höchstens ein paar Millisekunden.
      const end = performance.now() + 5;
      while (this.jobs.length && performance.now() < end) this.jobs.shift()!();
      return;
    }
    if (!this.laut.musik) {
      if (k.playing) k.stop(0.4);
      return;
    }
    if (k.playing) {
      k.tick(now + 1.1);
      if (!k.playing) this.ab = k.end + 7 + Math.random() * 16;
    } else if (now > this.ab && this.lage.ort !== 'still') this.auflegen();
  }

  private auflegen(): void {
    const k = this.kapelle!;
    const b = besetzung(this.jahr);
    this.jobs = k.prepare(b);
    if (this.jobs.length) return;
    let pool = STUECKE.map((s) => s.id).filter((id) => !this.gehabt.includes(id));
    if (this.ernst) pool = ERNST.filter((id) => this.gehabt.at(-1) !== id);
    const id = !this.gehabt.length ? 'fahrt' : pool[Math.floor(Math.random() * pool.length)];
    this.gehabt = [...this.gehabt, id].slice(-3);
    k.play(stueck(id), b, this.c!.currentTime + 0.25);
  }

  private pegel(): void {
    if (!this.c) return;
    const t = this.c.currentTime;
    this.musik.gain.setTargetAtTime(kurve(this.laut.musik) * 1.8, t, 0.08);
    this.ton.gain.setTargetAtTime(kurve(this.laut.ton), t, 0.05);
  }

  // ---------------------------------------------------------------- Für die Oberfläche

  lautstaerke(musik: number, ton: number): void {
    const vorher = this.stumm;
    this.laut = { musik, ton };
    this.pegel();
    if (this.c && this.stumm !== vorher) this.schlafen();
  }

  /** Meldet, wo der Spieler gerade ist und wie es dort weht. */
  an(ort: Ort, sturm = 0.25, fahrt = false): void {
    const l = this.lage;
    if (l.ort === ort && Math.abs(l.sturm - sturm) < 0.03 && l.fahrt === fahrt) return;
    this.lage = { ort, sturm, fahrt };
    this.meer?.set(ort, sturm, fahrt);
  }

  /** Welcher Hafen zu hören ist, −1 keiner. `naehe` 1 ist am Kai, 0 hinter dem Kontorfenster. */
  hafen(port: number, jahr = 1955, frost = false, naehe = 0.6): void {
    const h = this.hier;
    if (h.port === port && (port < 0 || (h.jahr === jahr && h.frost === frost && h.naehe === naehe))) return;
    this.hier = { port, jahr, frost, naehe };
    clearTimeout(this.warte);
    // Im Vorlauf liegen Schiffe nur einen Augenblick im Hafen, dafür lohnt sich kein Umbau.
    if (port < 0) this.anlegen();
    else this.warte = window.setTimeout(() => this.anlegen(), 350);
  }
  private anlegen(): void {
    const { port, jahr, frost, naehe } = this.hier;
    this.meer?.imHafen(port >= 0);
    this.kai?.set(port < 0 ? null : klangbild(port, jahr, frost), naehe, jahr);
  }

  /** Jahr und Stimmung bestimmen, was die Kapelle als Nächstes spielt und womit. */
  zeit(jahr: number, ernst: boolean): void {
    this.jahr = jahr;
    this.ernst = ernst;
  }

  play(name: Klang, tiefe = 0.3): void {
    const c = this.c;
    if (!c || c.state !== 'running' || !this.laut.ton) return;
    const now = c.currentTime;
    if (now - (this.last.get(name) ?? -99) < (PAUSE[name] ?? 0)) return;
    this.last.set(name, now);
    GERAEUSCHE[name](c, this.ton, now + 0.005, { tiefe });
  }

  /** Was gerade gespielt wird, für die Einstellungen. */
  get programm(): string {
    return this.kapelle?.playing ? `„${this.kapelle.title}“, ${this.kapelle.cast}` : '';
  }
  weiter(): void {
    const k = this.kapelle;
    if (!k || !this.c) return;
    if (k.playing) k.stop(0.7);
    this.ab = this.c.currentTime + 0.9;
  }
}

export const klang = new Klangwerk();
