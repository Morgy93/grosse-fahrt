import { klang } from '../audio/klang.ts';
import type { Chart, Pick } from '../map/chart.ts';
import { reachable } from '../sim/ai.ts';
import { PORTS, type Zone } from '../sim/data/ports.ts';
import { viewEvent, resolveEvent } from '../sim/events.ts';
import { newGame, step, waiting, type NewGame } from '../sim/game.ts';
import { EXTRAS_FOUND, has, MILESTONES, patent, type FeatureId } from '../sim/goals.ts';
import { carries, freeSpace, portPrice, today, tradesNow, yearNow } from '../sim/market.ts';
import { drain } from '../sim/signals.ts';
import { runLine } from '../sim/modes.ts';
import { buyGoods, buyMax, ownLots, wants } from '../sim/trade.ts';
import type { GameState, News, Ship } from '../sim/types.ts';
import { clamp, dateOf, TICKS_PER_DAY } from '../sim/util.ts';
import { captainOf, knotsOf, loadOffer, sail, shipById, whyNot } from '../sim/voyage.ts';
import { prefs } from './einstellungen.svelte.ts';
import { choices, lineView, outlets, proposeLine, resolve, suggest, toneOf, ventures, ventureTo, type Choice, type Draft, type LineDraft, type Resolved, type Tone, type Venture } from './plan.ts';
import { autoId, writeNow, writeSave } from './staende.ts';

export type Screen = 'karte' | 'flotte' | 'markt' | 'geschaeft' | 'kontor' | 'chronik';
export type Speed = 0 | 1 | 2 | 3;
export type ShipTab = 'order' | 'handel' | 'schiff';

/** Spieltage je Sekunde für die drei Gänge und den Vorlauf. */
const PACE = [0, 0.6, 2, 7, 24];

export type Sheet =
  | { kind: 'brief' }
  | { kind: 'ereignis'; id: number }
  | { kind: 'folge'; id: number; scope: 'see' | 'hafen' | 'firma'; title: string; text: string; ship: number }
  | { kind: 'zeitung'; news: News }
  | { kind: 'neu'; feature: FeatureId }
  | { kind: 'kapitel'; n: number }
  | { kind: 'gebiet'; zone: Zone }
  | { kind: 'jahr'; year: number }
  | { kind: 'stapellauf'; ship: number }
  | { kind: 'ende' };

export interface Toast {
  id: number;
  tone: -1 | 0 | 1;
  title: string;
  text: string;
  ship: number;
  port: number;
  /** Neuigkeit, die auf einem vollen Bildschirm warten kann. */
  patient: boolean;
}
export interface Float {
  id: number;
  port: number;
  value: number;
}

export interface OrderView {
  ship: Ship;
  list: Choice[];
  r: Resolved;
  tone: Tone;
}
/** Was hier einzukaufen ist und wohin damit. Beides mit dem Einträglichsten zuerst. */
export interface TradeView {
  goods: {
    good: number;
    price: number;
    best: Venture | null;
    /** Warum es kein Geschäft gibt. Leer, wenn nur der Laderaum voll ist. */
    why: string;
  }[];
  /** Ziele auf der Karte: Käufer der aufgeschlagenen Ware, sonst die beste Ladung für jeden Hafen. */
  list: Venture[];
}

let nextId = 1;

class Game {
  /** Zählt mit jeder sichtbaren Änderung hoch. Der Spielstand selbst ist ein schlichtes Objekt. */
  rev = $state(0);
  on = $state(false);
  screen = $state<Screen>('karte');
  /** Unterseite des offenen Blattes. */
  page = $state('');
  speed = $state<Speed>(0);
  rush = $state(false);
  sel = $state.raw<Pick | null>(null);
  tab = $state<ShipTab>('order');
  /** Reiter, in dem der Spieler zuletzt eine Fahrt geplant hat. Damit beginnt auch die nächste. */
  lead: ShipTab = 'order';
  draft = $state.raw<Draft | null>(null);
  /** Aufgeschlagene Waren. Leer heißt: Es darf alles mit, was sich lohnt. */
  focus = $state.raw<readonly number[]>([]);
  /** Ware, deren Verkäufer und Käufer auf der Karte stehen, sonst −1. */
  ware = $state(-1);
  line = $state.raw<LineDraft | null>(null);
  sheets = $state.raw<Sheet[]>([]);
  toasts = $state.raw<Toast[]>([]);
  floats = $state.raw<Float[]>([]);
  /** Offene Fenster, die die Zeit anhalten. */
  holds = $state(0);
  zone = $state<Zone>(1);
  /** Zuletzt losgeschicktes Schiff, dessen Kurs auf der Karte bleibt. */
  follow = $state(-1);
  /** Schiff, von dessen Reling der Spieler gerade schaut, sonst −1. */
  view = $state(-1);
  /** Hafen, den die Order-Tafel gerade hervorhebt. */
  hint = $state(-1);

  g!: GameState;
  chart: Chart | null = null;
  private acc = 0;
  private clock = 0;
  private bumped = 0;
  /** Es ist gerechnet worden, was noch nicht auf dem Bildschirm steht. */
  private stale = false;
  private lastNews = 0;
  private queued = new Set<number>();
  private snoozed = new Set<number>();
  /** Gang, mit dem es nach der Unterbrechung weitergeht. */
  private back: Speed = 0;
  private held: Speed = 0;
  private month = -1;
  private saved = 0;
  private saving = false;

  /** Spielstand lesen und dabei auf Änderungen hören. */
  get s(): GameState {
    void this.rev;
    return this.g;
  }
  get blocked(): boolean {
    return this.sheets.length > 0 || this.holds > 0;
  }
  /** Die Karte liegt gerade ganz verdeckt und braucht nicht gezeichnet zu werden. */
  get covered(): boolean {
    return this.view >= 0 || this.sheets[0]?.kind === 'stapellauf';
  }
  get running(): boolean {
    return !this.blocked && (this.rush || this.speed > 0);
  }

  // ---------------------------------------------------------------- Anfang und Ende

  start(o: NewGame): void {
    const g = newGame(o);
    this.open(g);
    this.sheets = [{ kind: 'brief' }];
    this.autosave(true);
  }
  open(g: GameState): void {
    drain();
    this.g = g;
    this.acc = 0;
    this.speed = 0;
    this.rush = false;
    this.back = 0;
    this.held = 0;
    this.screen = 'karte';
    this.page = '';
    this.view = -1;
    this.sel = null;
    this.draft = null;
    this.focus = [];
    this.ware = -1;
    this.lead = g.mode === 'handel' ? 'handel' : 'order';
    this.line = null;
    this.toasts = [];
    this.floats = [];
    this.sheets = [];
    this.queued.clear();
    this.snoozed.clear();
    this.follow = -1;
    this.lastNews = g.news.length ? g.news[g.news.length - 1].id : 0;
    this.month = dateOf(today(g)).m;
    this.zone = (g.milestones.gebiet3 !== undefined ? 3 : Math.max(patent(g), g.milestones.gebiet2 !== undefined ? 2 : 1)) as Zone;
    this.on = true;
    this.rev++;
    this.collect();
    const first = waiting(g)[0];
    if (first) this.select({ kind: 'ship', id: first.id });
  }
  leave(): void {
    if (this.on) writeNow(this.g);
    this.on = false;
    this.view = -1;
    this.speed = 0;
    this.sheets = [];
    this.sel = null;
    this.chart = null;
  }

  // ---------------------------------------------------------------- Zeit

  setSpeed(s: Speed): void {
    this.rush = false;
    this.back = 0;
    this.held = 0;
    this.speed = s;
    this.acc = 0;
  }
  toggle(): void {
    if (this.rush || this.speed) {
      const s = this.speed;
      this.setSpeed(0);
      this.last = s || this.last;
    } else this.setSpeed(this.last);
  }
  private last: Speed = 2;
  /** Vorlauf bis zur nächsten Order oder Frage. */
  skip(): void {
    if (this.blocked) return;
    if (this.rush) {
      this.rush = false;
      return;
    }
    // Wartet schon jemand, dann ist das die nächste Order.
    const s = this.due[0];
    if (s) {
      this.select({ kind: 'ship', id: s.id }, { show: true, tab: this.startTab(s) });
      if (this.speed) this.interrupt();
      this.say(0, `${s.name} wartet noch auf Order`, 'Mit „Warten“ bleibt das Schiff liegen, und die Zeit läuft weiter.', s.id, s.port);
      klang.play('glocke');
      return;
    }
    this.until = waiting(this.g).length ? today(this.g) + 7 : Infinity;
    this.rush = true;
  }
  /** Tag, an dem der Vorlauf spätestens nach liegenden Schiffen sieht. */
  private until = Infinity;
  /** Nach einer Woche Vorlauf lohnt ein neuer Blick auf die Angebote. */
  private lookAgain(): boolean {
    if (!this.rush || today(this.g) < this.until) return false;
    this.snoozed.clear();
    const s = waiting(this.g)[0];
    this.until = Infinity;
    if (!s) return false;
    this.interrupt();
    this.view = -1;
    this.say(0, `${s.name} liegt noch immer am Kai`, 'Eine Woche ist um. Vielleicht passt jetzt ein Angebot.', s.id, s.port);
    this.offerOrder(s.id);
    klang.play('glocke');
    return true;
  }
  /** Tage seit dem letzten Rechenschritt, für flüssige Fahrt zwischen den Schritten. */
  get part(): number {
    return this.acc / TICKS_PER_DAY;
  }

  frame(now: number): void {
    const dt = Math.min(0.1, Math.max(0, (now - this.clock) / 1000));
    this.clock = now;
    if (!this.on) return;
    if (!this.running) {
      // Beim Anhalten hinkt die Anzeige sonst ein paar Schritte hinterher.
      if (this.stale) this.bump();
      return;
    }
    this.acc += dt * PACE[this.rush ? 4 : this.speed] * TICKS_PER_DAY;
    let n = 0;
    let stop = false;
    while (this.acc >= 1 && !stop && n++ < 48) {
      step(this.g);
      this.stale = true;
      this.acc -= 1;
      stop = this.collect() || this.lookAgain();
    }
    if (stop || n >= 48) this.acc = Math.min(this.acc, 1);
    if (stop) this.acc = 0;
    if (stop || now - this.bumped > 140) {
      this.bumped = now;
      this.bump();
    }
  }

  bump(): void {
    const g = this.g;
    this.stale = false;
    const z = patent(g) as Zone;
    // Die Karte wächst erst, wenn das Blatt dazu gelesen ist. Dann sieht man es auch.
    if (z > this.zone && !this.sheets.some((x) => x.kind === 'gebiet')) this.sheets = [...this.sheets, { kind: 'gebiet', zone: z }];
    this.rev++;
    const m = dateOf(today(g)).m;
    if (m !== this.month) {
      this.month = m;
      this.autosave();
    }
  }

  /** Sammelt ein, was der Rechenkern gemeldet hat. Wahr heißt: Zeit anhalten. */
  private collect(): boolean {
    const g = this.g;
    let stop = false;
    const add: Sheet[] = [];
    for (const s of drain()) {
      if (s.kind === 'pay') {
        this.float(s.port, s.value);
        klang.play('kasse');
      } else if (s.kind === 'bad') {
        if (s.value) this.float(s.port, s.value);
        klang.play('warnung');
      } else if (s.kind === 'good') {
        if (s.text?.startsWith('meilenstein:')) this.milestone(s.text.slice(12));
        else if (s.value) this.float(s.port, s.value);
        klang.play('erfolg');
      } else if (s.kind === 'sail') klang.play('horn', clamp(Math.log10((shipById(g, s.ship)?.spec.tdw ?? 500) / 400) / 2.7, 0, 1));
      else if (s.kind === 'order') {
        this.snoozed.delete(s.ship);
        klang.play('glocke');
        if (g.opts.autoPause || this.rush) {
          stop = true;
          this.interrupt();
          this.view = -1;
        }
        this.offerOrder(s.ship);
      } else if (s.kind === 'launch') add.push({ kind: 'stapellauf', ship: s.ship });
      else if (s.kind === 'unlock') add.push({ kind: 'neu', feature: s.text as FeatureId });
      else if (s.kind === 'year') {
        if (g.over !== 3 || prefs.all.zeitung) add.push({ kind: 'jahr', year: s.value });
      } else if (s.kind === 'over') add.push({ kind: 'ende' });
    }
    for (const n of g.news) {
      if (n.id <= this.lastNews) continue;
      this.lastNews = n.id;
      if (n.topic?.startsWith('kapitel:')) add.push({ kind: 'kapitel', n: Number(n.topic.slice(8)) });
      else if (n.topic) continue;
      else if (n.big && prefs.all.zeitung) add.push({ kind: 'zeitung', news: n });
      else this.say(n.tone, n.title, n.text, n.ship, n.port, true);
    }
    for (const e of g.pending) {
      if (this.queued.has(e.id)) continue;
      this.queued.add(e.id);
      if (viewEvent(g, e)) {
        add.push({ kind: 'ereignis', id: e.id });
        klang.play('papier');
      } else g.pending = g.pending.filter((x) => x !== e);
    }
    if (add.length) {
      this.sheets = [...this.sheets, ...add];
      this.rush = false;
      stop = true;
    }
    return stop;
  }
  private interrupt(): void {
    this.back = this.rush ? this.speed || this.back || 2 : this.speed || this.back;
    this.rush = false;
    this.speed = 0;
  }
  /** Weiter wie zuvor, sobald niemand mehr wartet. */
  private resume(): void {
    if (this.speed || !this.back || !prefs.all.weiter) return;
    this.speed = this.back;
    this.back = 0;
  }

  // ---------------------------------------------------------------- Blätter und Meldungen

  close(): void {
    const [top, ...rest] = this.sheets;
    this.sheets = rest;
    if (top?.kind === 'gebiet') {
      this.g.milestones[`gebiet${top.zone}`] ??= today(this.g);
      this.zone = top.zone;
    }
    this.bump();
  }
  decide(id: number, option: number): void {
    const e = this.g.pending.find((x) => x.id === id);
    const view = e && viewEvent(this.g, e);
    const text = resolveEvent(this.g, id, option);
    const rest = this.sheets.slice(1);
    this.sheets = text ? [{ kind: 'folge', id, scope: view?.scope ?? 'firma', title: view?.title ?? '', text, ship: e?.ship ?? -1 }, ...rest] : rest;
    this.collect();
    this.bump();
  }

  /** Wie lange eine Meldung stehen bleibt, zählt erst ab dem Moment, in dem sie zu sehen ist. */
  say(tone: -1 | 0 | 1, title: string, text = '', ship = -1, port = -1, patient = false): void {
    const t: Toast = { id: nextId++, tone, title, text, ship, port, patient };
    // Dieselbe Meldung zweimal untereinander hilft niemandem.
    this.toasts = [...this.toasts.filter((x) => x.title !== title), t].slice(-3);
  }
  dismiss(id: number): void {
    if (this.toasts.some((t) => t.id === id)) this.toasts = this.toasts.filter((t) => t.id !== id);
  }
  private float(port: number, value: number): void {
    if (port < 0 || this.floats.length > 14) return;
    this.floats = [...this.floats, { id: nextId++, port, value }];
  }
  sink(id: number): void {
    this.floats = this.floats.filter((f) => f.id !== id);
  }
  private milestone(id: string): void {
    const m = MILESTONES.find((x) => x.id === id);
    if (m) this.say(1, m.name, 'Etappe geschafft. Der Ruf wächst.', -1, -1, true);
    const e = EXTRAS_FOUND.find((x) => x.id === id);
    if (e) this.say(1, e.name, e.text, -1, -1, true);
  }

  /** Führt eine Handlung aus. Text als Ergebnis heißt: Es ging nicht. */
  act(run: () => string | void, sound: Parameters<typeof klang.play>[0] = 'stempel'): boolean {
    const why = run();
    if (why) {
      this.say(-1, why);
      klang.play('warnung');
    } else klang.play(sound);
    this.collect();
    this.bump();
    return !why;
  }

  // ---------------------------------------------------------------- Auswahl

  go(screen: Screen, page = ''): void {
    this.view = -1;
    if (screen !== 'karte' && this.screen === 'karte') {
      this.held = this.speed;
      this.speed = 0;
      this.rush = false;
    }
    if (screen === 'karte' && this.screen !== 'karte' && !this.speed && this.held) {
      this.speed = this.held;
      this.held = 0;
    }
    if (screen !== this.screen) klang.play('blatt');
    this.screen = screen;
    this.page = page;
  }
  select(p: Pick | null, o: { show?: boolean; tab?: ShipTab } = {}): void {
    if (p && this.screen !== 'karte') this.go('karte');
    const same = p && this.sel && p.kind === this.sel.kind && (p.kind === 'ship' ? p.id === (this.sel as { id: number }).id : p.index === (this.sel as { index: number }).index);
    if (!same) {
      this.sel = p;
      this.hint = -1;
      this.draft = null;
      this.focus = [];
      if (p?.kind === 'ship') {
        this.ware = -1;
        const s = shipById(this.g, p.id);
        if (s?.owner === 0) {
          this.tab = o.tab ?? this.startTab(s);
          if (this.ready(s)) this.draft = this.blank(s);
          this.follow = -1;
        }
      }
    }
    if (o.tab) this.tab = o.tab;
    if (this.draft && p?.kind === 'ship' && !same) this.survey();
    else if (o.show && p && this.chart) {
      const s = p.kind === 'ship' ? shipById(this.g, p.id) : undefined;
      const port = p.kind === 'port' ? p.index : s && s.state !== 'sea' ? s.port : -1;
      if (port >= 0) this.chart.reveal(PORTS[port].lon, PORTS[port].lat);
      else if (s) {
        const m = this.where(s);
        if (m) this.chart.reveal(m.lon, m.lat);
      }
    }
  }
  /** Nimmt das Schiff gerade eine Order an? */
  ready(s: Ship): boolean {
    const c = captainOf(this.g, s);
    return s.owner === 0 && s.state === 'idle' && s.mode === 'hand' && !!c && !c.exam;
  }
  /** Reiter des gewählten Schiffes, der wichtigste zuerst. */
  tabs = $derived.by((): ShipTab[] => {
    const g = this.s;
    const s = this.sel?.kind === 'ship' ? shipById(g, this.sel.id) : undefined;
    if (!s || !this.ready(s)) return ['schiff'];
    if (!has(g, 'handel') || s.spec.cls === 'auto' || s.spec.cls === 'gas') return ['order', 'schiff'];
    return g.mode === 'handel' ? ['handel', 'order', 'schiff'] : ['order', 'handel', 'schiff'];
  });
  /** Der Reiter, der wirklich offen ist. */
  tabNow = $derived(this.tabs.includes(this.tab) ? this.tab : this.tabs[0]);
  /** Wer mit eigener Ware einläuft, will sie zuerst loswerden. */
  startTab(s: Ship): ShipTab {
    if (!this.ready(s)) return 'schiff';
    return ownLots(s).some((l) => tradesNow(s.port, yearNow(this.g)).some((t) => t.good === l.good)) ? 'handel' : this.lead;
  }
  turn(tab: ShipTab): void {
    this.tab = tab;
    if (tab !== 'schiff') this.lead = tab;
  }
  /** Zeigt das wartende Schiff zusammen mit den besten Zielen. */
  survey(): void {
    const s = this.draft && shipById(this.g, this.draft.ship);
    if (!s || !this.chart) return;
    const at = (i: number): [number, number] => [PORTS[i].lon, PORTS[i].lat];
    this.chart.frameAll([at(s.port), ...(this.trade?.list ?? choices(this.g, s)).slice(0, 7).map((c) => at(c.to))], this.zone === 1 ? 14 : 16);
  }
  /** Alma zeigt am nächsten wartenden Schiff, wie der Handel geht. */
  learn(): void {
    this.g.lesson = 0;
    this.go('karte');
    const s = waiting(this.g).find((x) => x.spec.cls !== 'auto' && x.spec.cls !== 'gas');
    if (s) this.select({ kind: 'ship', id: s.id }, { show: true, tab: 'handel' });
    this.bump();
  }
  /** Zeigt auf der Karte, wer eine Ware verkauft und wer sie sucht. */
  showGood(good: number): void {
    this.go('karte');
    this.line = null;
    this.select(null);
    this.ware = good;
    this.chart?.overview();
  }
  /** Ort auf der Karte, von der Kartenansicht laufend gepflegt. */
  where: (s: Ship) => { lon: number; lat: number } | null = () => null;
  extra(s: Ship): number {
    return s.state === 'sea' ? this.part * 24 * knotsOf(this.g, s) * (s.storm > today(this.g) - 0.5 ? 0.55 : 1) : 0;
  }

  // ---------------------------------------------------------------- Order

  /** Alles, was zur Order des gewählten Schiffes auf den Tisch gehört. */
  order = $derived.by((): OrderView | null => {
    const g = this.s;
    const d = this.draft;
    if (!this.on || !d) return null;
    const ship = shipById(g, d.ship);
    if (!ship || !this.ready(ship)) return null;
    const r = resolve(g, ship, d);
    return { ship, list: choices(g, ship, d.speed), r, tone: toneOf(g, ship, r.perDay) };
  });
  /** Zielhafen wählen: mit der besten Ladung dorthin, sonst leer. */
  aim(port: number): void {
    const o = this.order;
    const d = this.draft;
    if (!o || !d) return;
    if (port === o.ship.port) {
      this.select({ kind: 'port', index: port });
      return;
    }
    const c = this.trade ? undefined : o.list.find((x) => x.to === port);
    // Was für denselben Hafen schon auf dem Einkaufszettel steht, fährt mit.
    if (c) this.setDraft({ picks: c.picks, first: -1, ...(d.extra === port ? {} : { buy: [], extra: -1 }) });
    else if (!this.trade && o.r.stops.includes(port)) this.setDraft({ first: port });
    else {
      const why = whyNot(this.g, o.ship, port);
      if (why) {
        this.say(-1, why, '', o.ship.id, port);
        return;
      }
      if (this.trade) this.sendGoods(o, this.trade, port);
      else this.setDraft({ picks: [], buy: [], extra: port, first: -1 });
    }
    klang.play('klick');
  }
  check(offer: number): void {
    const d = this.draft;
    if (!d) return;
    this.setDraft({ picks: d.picks.includes(offer) ? d.picks.filter((x) => x !== offer) : [...d.picks, offer], ...(d.buy.length ? {} : { extra: -1 }) });
    klang.play('klick');
  }

  blank(s: Ship): Draft {
    return { ship: s.id, picks: [], buy: [], extra: -1, first: -1, speed: s.speed };
  }

  // ---------------------------------------------------------------- Eigene Ware

  private tradeShip = $derived(this.draft?.ship ?? -1);
  private tradeSpeed = $derived(this.draft?.speed ?? 1);
  /** Hängt nicht am Einkaufszettel, sonst liefe die ganze Rechnung bei jedem Zug am Regler neu. */
  trade = $derived.by((): TradeView | null => {
    const g = this.s;
    const ship = this.on && this.tabNow === 'handel' ? shipById(g, this.tradeShip) : undefined;
    if (!ship || !this.ready(ship)) return null;
    const speed = this.tradeSpeed;
    const year = yearNow(g);
    const ok = reachable(g, ship);
    const worth = (v: Venture | null): number => v?.r.perDay ?? -1e12;
    const why = (good: number): string => (freeSpace(ship) < 1 ? '' : !wants(good, year).some((p) => ok[p] && p !== ship.port) ? 'kein Käufer in Reichweite' : buyMax(g, ship, good) < 1 ? 'Geld reicht nicht' : 'lohnt sich nirgends');
    return {
      goods: tradesNow(ship.port, year)
        .filter((t) => t.dir > 0 && carries(ship.spec, t.good))
        .map((t) => ({ good: t.good, price: portPrice(g, ship.port, t.good), best: ventures(g, ship, speed, [t.good])[0] ?? null, why: '' }))
        .map((x) => (x.best ? x : { ...x, why: why(x.good) }))
        .sort((a, b) => worth(b.best) - worth(a.best)),
      list: this.focus.length ? ventures(g, ship, speed, this.focus) : ownLots(ship).length ? outlets(g, ship, speed) : ventures(g, ship, speed),
    };
  });
  /** Angekreuzte Fracht, die ohnehin in diesen Hafen will. */
  private alongTo(port: number): number[] {
    const d = this.draft;
    const s = d && shipById(this.g, d.ship);
    if (!s) return [];
    const there = new Set(this.g.ports[s.port].offers.filter((x) => x.to === port).map((x) => x.id));
    return d.picks.filter((id) => there.has(id));
  }
  private sendGoods(o: OrderView, t: TradeView, port: number): void {
    let v = t.list.find((x) => x.to === port) ?? null;
    if (!v) {
      // Von der aufgeschlagenen Ware will der Hafen nichts. Vielleicht von einer anderen.
      this.focus = [];
      v = ventureTo(this.g, o.ship, port, this.tradeSpeed);
    }
    this.setDraft({ buy: v?.buy ?? [], extra: port, first: -1, picks: this.alongTo(port) });
  }
  /** Schlägt eine Ware auf, merkt den besten Käufer vor und zeigt alle anderen auf der Karte. Ein zweiter Klick streicht sie. */
  openGood(good: number): void {
    const o = this.order;
    const d = this.draft;
    if (!o || !d) return;
    const rest = new Set([...this.focus, ...d.buy.map((x) => x.good)]);
    if (rest.delete(good)) {
      this.focus = [...rest];
      this.setDraft(rest.size ? { buy: d.buy.filter((x) => x.good !== good) } : { buy: [], extra: -1, first: -1 });
    } else {
      const v = ventures(this.g, o.ship, d.speed, [good])[0];
      this.focus = [good];
      this.setDraft({ buy: v?.buy ?? [], extra: v?.to ?? -1, first: -1, picks: v ? this.alongTo(v.to) : [] });
    }
    klang.play('klick');
  }
  /** Nimmt eine weitere Ware für dasselbe Ziel dazu und teilt den Laderaum neu auf. */
  addGood(good: number): void {
    const o = this.order;
    const d = this.draft;
    if (!o || !d || d.extra < 0) return;
    this.focus = [...new Set([...this.focus, ...d.buy.map((x) => x.good), good])];
    const v = ventureTo(this.g, o.ship, d.extra, d.speed, this.focus);
    if (v) this.setDraft({ buy: v.buy });
    klang.play('klick');
  }
  setTons(good: number, tons: number): void {
    const d = this.draft;
    if (d) this.setDraft({ buy: d.buy.some((x) => x.good === good) ? d.buy.map((x) => (x.good === good ? { good, tons } : x)) : [...d.buy, { good, tons }] });
  }
  /** Kauft und lädt, was auf dem Zettel steht, ohne abzulegen. */
  stockUp(): void {
    const o = this.order;
    if (o && this.act(() => this.purchase(o.ship, o.r), 'kasse')) this.focus = [];
  }
  /** Der Zettel ist danach in jedem Fall leer, sonst würde beim nächsten Versuch doppelt gekauft. */
  private purchase(s: Ship, r: Resolved): string {
    this.setDraft({ buy: [] });
    for (const x of r.buys) {
      const why = buyGoods(this.g, s, x.good, x.tons);
      if (why) return why;
    }
    return '';
  }
  /** Schiffe, die auf eine Order warten und nicht ausdrücklich liegen bleiben sollen. */
  get due(): Ship[] {
    return waiting(this.s).filter((s) => !this.snoozed.has(s.id));
  }
  private offerOrder(id: number): void {
    const s = shipById(this.g, id);
    if (!s) return;
    const cur = this.sel?.kind === 'ship' ? shipById(this.g, this.sel.id) : undefined;
    const busy = this.line || (cur && cur.id !== id && cur.owner === 0 && cur.state === 'idle' && cur.mode === 'hand');
    if (this.screen === 'karte' && !busy) {
      this.sel = null;
      this.select({ kind: 'ship', id }, { show: true });
    } else if (this.screen !== 'karte') this.say(0, `${s.name} wartet auf Order`, '', id, s.port);
  }
  setDraft(d: Partial<Draft>): void {
    if (this.draft) this.draft = { ...this.draft, ...d };
  }
  /** Bittet den Kapitän um Rat. */
  advise(s: Ship): boolean {
    if (this.trade) {
      const v = ventures(this.g, s, this.tradeSpeed)[0];
      if (!v) return false;
      this.focus = [];
      this.setDraft({ buy: v.buy, extra: v.to, first: -1, picks: [] });
      return true;
    }
    const h = suggest(this.g, s);
    if (!h) return false;
    this.draft = { ...h.draft, speed: this.draft?.speed ?? s.speed };
    return true;
  }
  /** Lädt, was angekreuzt ist, und legt ab. */
  depart(): void {
    const d = this.draft;
    const s = d && shipById(this.g, d.ship);
    if (!d || !s) return;
    const r = resolve(this.g, s, d);
    if (!r.stops.length) return;
    const ok = this.act(() => {
      if (r.why) return r.why;
      s.speed = d.speed;
      const why = this.purchase(s, r);
      if (why) return why;
      for (const p of r.parts) loadOffer(this.g, s, p.offer);
      return sail(this.g, s, r.stops[0]);
    }, 'stempel');
    if (!ok) return;
    this.follow = s.id;
    this.settle(s.id);
    this.next();
  }
  /** Lässt ein Schiff ohne Order liegen, bis der Spieler von selbst zurückkommt. */
  snooze(s: Ship): void {
    this.snoozed.add(s.id);
    this.settle(s.id);
    this.next();
  }
  /** Nimmt die Bitte um Order vom Bildschirm, sobald sie erledigt ist. */
  private settle(ship: number): void {
    if (this.toasts.some((t) => t.ship === ship && !t.tone)) this.toasts = this.toasts.filter((t) => t.ship !== ship || t.tone);
  }
  private next(): void {
    this.draft = null;
    this.focus = [];
    const n = this.due[0];
    if (n) this.select({ kind: 'ship', id: n.id }, { show: true });
    else {
      this.sel = null;
      this.resume();
    }
    this.rev++;
  }
  // ---------------------------------------------------------------- Linien

  /** Prognose der geplanten Linie, dazu der Mehrwert jedes weiteren Hafens. */
  plan = $derived.by(() => (this.on && this.line ? lineView(this.s, this.line, this.zone) : null));

  planLine(id = -1, ship = -1): void {
    const l = this.g.lines.find((x) => x.id === id);
    this.go('karte');
    this.interrupt();
    this.select(null);
    this.line = l
      ? { id, name: l.name, stops: [...l.stops], speed: l.speed, ships: this.g.ships.filter((s) => s.line === id).map((s) => s.id) }
      : { id: -1, name: '', stops: [], speed: 1, ships: ship >= 0 ? [ship] : [] };
    if (l) this.frameLine();
  }
  setLine(d: Partial<LineDraft>): void {
    if (this.line) this.line = { ...this.line, ...d };
  }
  private frameLine(): void {
    const s = this.line?.stops ?? [];
    if (s.length) this.chart?.frameAll(s.map((i) => [PORTS[i].lon, PORTS[i].lat]), 14);
  }
  async proposeLine(): Promise<void> {
    const d = this.line;
    if (!d) return;
    const stops = await proposeLine(this.g, d, this.zone);
    if (this.line !== d) return;
    if (!stops.length) this.say(-1, 'Damit lohnt sich zurzeit keine Linie', 'Ein größerer Ruf, Kontore in den Häfen oder ein anderes Schiff ändern das.');
    else {
      this.setLine({ stops });
      this.frameLine();
    }
  }
  saveLine(): void {
    const d = this.line;
    if (!d || !this.act(() => runLine(this.g, d))) return;
    this.closePlan();
  }
  closePlan(): void {
    this.line = null;
    this.resume();
  }
  /** Hafen an die Linie hängen oder den letzten gleichen Halt wieder streichen. */
  toggleStop(port: number): void {
    const l = this.line;
    if (!l) return;
    if (PORTS[port].zone > this.zone) {
      this.say(-1, 'Dafür fehlt ein Kapitän mit größerem Patent.');
      return;
    }
    const n = l.stops.length;
    if (l.stops[n - 1] === port) this.setLine({ stops: l.stops.slice(0, -1) });
    else if (n < 10) this.setLine({ stops: [...l.stops, port] });
    klang.play('klick');
  }

  // ---------------------------------------------------------------- Sichern

  autosave(force = false): void {
    const now = performance.now();
    if (this.saving || (!force && now - this.saved < 15_000)) return;
    this.saved = now;
    this.saving = true;
    writeSave(this.g, autoId(this.g), true)
      .catch((e: Error) => this.say(-1, 'Sichern fehlgeschlagen', e.message))
      .finally(() => (this.saving = false));
  }
  quit(): void {
    if (this.on) writeNow(this.g);
  }
}

export const game = new Game();
