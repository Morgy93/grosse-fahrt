import { GOOD_INDEX, GOODS } from './data/goods.ts';
import { PORTS, portName } from './data/ports.ts';
import { WAGES } from './data/prices.ts';
import { ENGINE, SHIP_CLASS } from './data/ships.ts';
import { ageOf, hireCost, makeCaptain, maxCond, removeShip, repairCost, shipValue } from './fleet.ts';
import { INSURANCE } from './finance.ts';
import { award } from './goals.ts';
import { marketFreight, passMask, portSize, today, yearNow } from './market.ts';
import { portDistance } from './routes.ts';
import type { Captain, GameState, PendingEvent, Ship } from './types.ts';
import { chance, clamp, curve, dateOf, nice, pick, pickWeighted, randInt, randRange } from './util.ts';
import { addEco, addRep, book, captainOf, news, ownerOf, shipById, shipLog, shipPosition, spend } from './voyage.ts';

export interface Ctx {
  g: GameState;
  ship: Ship;
  cap: Captain;
  port: number;
  value: number;
  year: number;
  /** Ort auf See. */
  lat: number;
  lon: number;
}

interface Option {
  label: string | ((c: Ctx) => string);
  hint?: string | ((c: Ctx) => string);
  can?: (c: Ctx) => boolean;
  /** Führt die Entscheidung aus und erzählt, was daraus wurde. */
  run: (c: Ctx) => string;
}

export interface EventDef {
  id: string;
  scope: 'see' | 'hafen' | 'firma';
  years?: readonly [number, number];
  /** Kleinigkeiten entscheidet der Kapitän auf Wunsch selbst. */
  minor?: boolean;
  /** Muss noch zutreffen, wenn die Frage auf dem Tisch liegt. */
  need?: (c: Ctx) => boolean;
  /** Tage, bis dasselbe Ereignis wieder vorkommen darf. */
  cool: number;
  weight: (c: Ctx) => number;
  value?: (c: Ctx) => number;
  title: string | ((c: Ctx) => string);
  text: (c: Ctx) => string;
  options: readonly Option[];
  /** Wahl des Kapitäns, wenn er selbst entscheidet. */
  auto: number;
}

// ---------------------------------------------------------------- Helfer

export const money = (v: number): string => {
  const a = Math.abs(v);
  const s = a >= 1e9 ? `${(a / 1e9).toFixed(2).replace('.', ',')}\u00a0Mrd.` : a >= 1e6 ? `${(a / 1e6).toFixed(a >= 1e8 ? 0 : a >= 1e7 ? 1 : 2).replace('.', ',')}\u00a0Mio.` : Math.round(a).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${v < 0 ? '−' : ''}${s}\u00a0$`;
};
const here = (c: Ctx): string => portName(PORTS[c.port], c.year);
/** Betrag passend zur Größe des Schiffes. */
const scaled = (c: Ctx, k: number): number => nice(Math.max(120, k * (c.ship.spec.tdw / 500) ** 0.62) * curve(WAGES, c.year));
/** Betrag passend zur Größe der Reederei. */
const firm = (c: Ctx, k: number): number => {
  const ships = c.g.ships.filter((s) => s.owner === 0);
  return nice(k * (1 + ships.reduce((a, s) => a + s.spec.tdw, 0) / 2500) ** 0.68 * curve(WAGES, c.year));
};
/** Verspätung auf See: Das Schiff verliert Strecke. */
const delay = (c: Ctx, days: number): void => {
  if (c.ship.state === 'sea') c.ship.done = Math.max(0, c.ship.done - days * c.ship.spec.speed * 24);
  else c.ship.work += days;
};
const pay = (c: Ctx, amount: number): void => spend(c.g, c.ship, 'sonstiges', amount);
/** Schaden am Schiff. Die Versicherung ersetzt ihren Teil. */
export function damage(g: GameState, ship: Ship, points: number): number {
  const cap = captainOf(g, ship);
  const p = points * (cap?.trait === 'sturm' ? 0.5 : 1) * (ship.spec.extras.includes('bruecke') ? 0.5 : 1) * (ship.owner === 0 ? g.difficulty.risk : 1);
  const before = ship.cond;
  ship.cond = Math.max(6, ship.cond - p);
  const real = before - ship.cond;
  const cover = INSURANCE[ownerOf(g, ship).insurance].cover;
  if (cover && real > 4) book(g, ship.owner, 'zinsen', repairCost(g, ship, Math.min(before, maxCond(ageOf(g, ship)))) * cover);
  return real;
}
const hit = (c: Ctx, lo: number, hi: number): number => Math.round(damage(c.g, c.ship, randRange(c.g, lo, hi)));
const luck = (c: Ctx, p: number): boolean => chance(c.g, clamp(p * (c.cap.trait === 'glueck' ? 1.35 : c.cap.trait === 'pechvogel' ? 0.72 : 1), 0, 0.97));
const nav = (c: Ctx): number => c.cap.nav / 100;
const er = (c: Ctx, m: string, f: string): string => (c.cap.female ? f : m);
const kap = (c: Ctx): string => `${er(c, 'Kapitän', 'Kapitänin')} ${c.cap.name.split(' ').slice(1).join(' ')}`;
const cargoOf = (c: Ctx, pred: (cls: string) => boolean): Ship['lots'][number] | undefined => c.ship.lots.find((l) => pred(GOODS[l.good].cls));
const near = (c: Ctx, lat: number, lon: number, r: number): boolean => Math.abs(c.lat - lat) < r && Math.abs(((c.lon - lon + 540) % 360) - 180) < r * 1.4;
const month = (c: Ctx): number => dateOf(today(c.g)).m;

// ---------------------------------------------------------------- Ereignisse

export const EVENTS: readonly EventDef[] = [
  // ------------------------------------------------ Auf See
  {
    id: 'sturm', scope: 'see', cool: 0, weight: () => 0, auto: 1,
    title: 'Schwere See voraus',
    text: (c) => `${kap(c)} meldet elf Windstärken auf Kurs der ${c.ship.name}. Das Barometer fällt so schnell, dass der Steward es abgehängt hat.`,
    options: [
      { label: 'Mitten durch', hint: 'Keine Verspätung, aber es wird rumpeln.', run: (c) => { const d = hit(c, 7, 19); return luck(c, 0.8 - (100 - c.ship.cond) / 300) ? `Die ${c.ship.name} kommt durch. ${d} Punkte Zustand bleiben draußen, ebenso ein Rettungsring und die gute Laune des Kochs.` : (delay(c, 1), `Zwei Luken schlagen leck, die Pumpen laufen eine Nacht lang. ${d} Punkte Schaden und ein Tag Verspätung.`); } },
      { label: 'Beidrehen und abwettern', hint: 'Etwa anderthalb Tage Verspätung, wenig Schaden.', run: (c) => { delay(c, 1.5); const d = hit(c, 1, 5); return `Bug in den Wind, Maschine auf klein. Nach anderthalb Tagen ist es vorbei, Schaden ${d} Punkte.`; } },
      { label: 'Weit ausweichen', hint: (c) => `Zweieinhalb Tage und ${money(scaled(c, 260))} Treibstoff mehr.`, run: (c) => { delay(c, 2.5); pay(c, scaled(c, 260)); return 'Der Umweg ist lang und langweilig. Genau so war er gedacht.'; } },
    ],
  },
  {
    id: 'blinder', scope: 'see', cool: 700, minor: true, weight: (c) => (PORTS[c.ship.port].zone >= 2 ? 1 : 0.35), auto: 0,
    title: 'Jemand sitzt im Kettenkasten',
    text: (c) => `Am zweiten Tag auf See findet der Bootsmann der ${c.ship.name} einen jungen Mann zwischen den Ankerketten. Er ist müde, höflich und kann nach eigener Aussage kochen.`,
    options: [
      { label: 'Ordentlich melden und versorgen', hint: (c) => `Kostet ${money(scaled(c, 420))}, die Behörden danken.`, run: (c) => { pay(c, scaled(c, 420)); addRep(c.g, 0, 2.5); return 'Papiere, warme Mahlzeiten, ein Gespräch mit der Einwanderungsbehörde. Er schreibt später eine Postkarte.'; } },
      { label: 'In die Kombüse stellen', hint: 'Vielleicht ein Glücksgriff, vielleicht ein Bußgeld.', run: (c) => { if (luck(c, 0.62)) { c.cap.nav = Math.min(100, c.cap.nav + 2); addRep(c.g, 0, 1); return 'Er kann wirklich kochen. Die Mannschaft arbeitet seither mit unheimlichem Eifer.'; } const f = scaled(c, 900); pay(c, f); return `Er kann nicht kochen, und der Hafenarzt fragt nach Papieren. Bußgeld: ${money(f)}.`; } },
    ],
  },
  {
    id: 'seenot', scope: 'see', cool: 420, weight: () => 0.9, auto: 0,
    title: 'SOS auf Kanal 16',
    text: (c) => `Zwölf Meilen querab treibt ein Kutter ohne Maschine, fünf Leute an Bord. Die ${c.ship.name} ist am nächsten dran. Der Kunde wartet, die See auch nicht.`,
    options: [
      { label: 'Kurs auf den Kutter', hint: 'Kostet gut einen Tag.', run: (c) => { delay(c, 1.2); addRep(c.g, 0, 6); award(c.g, 'retter'); shipLog(c.g, c.ship, 'Fünf Fischer aus Seenot gerettet.'); return 'Alle fünf stehen abends in fremden Pullovern in der Messe. Die Küstenfunkstelle sagt Danke, und die Zeitung sagt es auch.'; } },
      { label: 'Position weitergeben, weiterfahren', hint: 'Kein Zeitverlust. Kein schönes Gefühl.', run: (c) => { if (chance(c.g, 0.55)) { addRep(c.g, 0, -9); return 'Ein anderer Frachter holt die Leute heraus. Sein Kapitän erzählt überall, wer vorbeigefahren ist.'; } addRep(c.g, 0, -2); return 'Ein anderer Frachter übernimmt. An Bord spricht den Rest der Reise niemand über das Thema.'; } },
    ],
  },
  {
    id: 'maschine', scope: 'see', cool: 120, weight: (c) => 0.25 + ((100 - c.ship.cond) / 45) ** 2, auto: 0,
    title: 'Die Maschine schweigt',
    text: (c) => `Auf der ${c.ship.name} ist es plötzlich sehr ruhig. Ein Kolbenring hat sich verabschiedet. ${kap(c)} fragt, wie es weitergehen soll.`,
    options: [
      { label: 'Bordmittel und Flüche', hint: (c) => `Gelingt etwa in ${Math.round((0.45 + nav(c) * 0.35 + (c.cap.trait === 'mechaniker' ? 0.2 : 0)) * 100)} von 100 Fällen.`, run: (c) => { if (luck(c, 0.45 + nav(c) * 0.35 + (c.cap.trait === 'mechaniker' ? 0.2 : 0))) { delay(c, 0.7); return 'Nach siebzehn Stunden läuft sie wieder. Der Chief behält den alten Kolbenring als Aschenbecher.'; } delay(c, 2.6); const d = hit(c, 3, 8); return `Der Flicken hält zwei Stunden. Dann noch einmal von vorn: zweieinhalb Tage verloren, ${d} Punkte Schaden.`; } },
      { label: 'Schlepper rufen', hint: (c) => `${money(scaled(c, 1500))} und ein halber Tag.`, run: (c) => { pay(c, scaled(c, 1500)); delay(c, 0.5); return 'Der Schlepperkapitän ist freundlich. Bei dem Tarif wäre es auch schlimm, wenn nicht.'; } },
      { label: 'Mit halber Kraft weiter', hint: 'Langsam und nicht gut für die Maschine.', run: (c) => { delay(c, 1.6); const d = hit(c, 4, 9); return `Es klopft bis in den Hafen. ${d} Punkte Schaden, aber gespart ist gespart.`; } },
    ],
  },
  {
    id: 'ladung', scope: 'see', need: (c) => !!cargoOf(c, (k) => k === 'S'), cool: 260, minor: true, weight: (c) => (cargoOf(c, (k) => k === 'S') ? 0.9 : 0), auto: 0,
    title: 'Es poltert im Laderaum',
    text: (c) => { const l = cargoOf(c, (k) => k === 'S')!; return `In der Dünung hat sich Ladung gelöst. ${GOODS[l.good].name} rutscht durch den Raum der ${c.ship.name} wie ein Betrunkener durch den Flur.`; },
    options: [
      { label: 'Beidrehen und neu verzurren', hint: 'Knapp ein Tag Verspätung.', run: (c) => { delay(c, 0.8); return 'Acht Leute, vierzig Ketten, eine sehr lange Nacht. Alles steht wieder, wo es hingehört.'; } },
      { label: 'Wird schon halten', hint: 'In zwei von drei Fällen stimmt das sogar.', run: (c) => { if (luck(c, 0.64)) return 'Es hält. Der Lademeister behauptet, er habe das gewusst.'; const l = cargoOf(c, (k) => k === 'S')!; const lost = l.pay * 0.35; l.pay -= lost; l.tons *= 0.75; const d = hit(c, 2, 6); return `Ein Viertel der Ladung ist hin, dazu ${d} Punkte am Schiff. Die Fracht sinkt um ${money(lost)}.`; } },
    ],
  },
  {
    id: 'kuehlung', scope: 'see', need: (c) => !!cargoOf(c, (k) => k === 'K'), cool: 240, weight: (c) => (cargoOf(c, (k) => k === 'K') ? 1.5 : 0), auto: 0,
    title: 'Es wird warm im Kühlraum',
    text: (c) => { const l = cargoOf(c, (k) => k === 'K')!; return `Der Verdichter auf der ${c.ship.name} streikt. ${l.tons.toLocaleString('de-DE')} Tonnen ${GOODS[l.good].name} beginnen, sich bemerkbar zu machen.`; },
    options: [
      { label: 'Ersatzteil einfliegen lassen', hint: (c) => money(scaled(c, 950)), run: (c) => { pay(c, scaled(c, 950)); return 'Ein Hubschrauber, ein Paket, ein kurzes Winken. Zwölf Stunden später ist es wieder kalt.'; } },
      { label: 'Improvisieren', hint: 'Der Chief hat eine Idee und einen Gartenschlauch.', run: (c) => { const l = cargoOf(c, (k) => k === 'K')!; if (luck(c, 0.5 + nav(c) * 0.2)) return 'Der Gartenschlauch hält. Der Chief lässt sich die Konstruktion patentieren.'; const lost = l.pay * 0.55; l.pay -= lost; return `Der Gartenschlauch hält nicht. Mehr als die Hälfte ist Fischfutter, die Fracht sinkt um ${money(lost)}.`; } },
      { label: 'Volle Fahrt', hint: 'Schneller ankommen, bevor es riecht.', run: (c) => { c.ship.done = Math.min(c.ship.total - 5, c.ship.done + c.ship.spec.speed * 14); pay(c, scaled(c, 300)); const l = cargoOf(c, (k) => k === 'K')!; const lost = l.pay * 0.18; l.pay -= lost; return `Der Schornstein glüht, ein Teil ist gerettet. Abzug: ${money(lost)}.`; } },
    ],
  },
  {
    id: 'nebel', scope: 'see', cool: 220, minor: true, weight: (c) => (c.lat > 48 && c.lat < 62 && c.lon > -8 && c.lon < 26 ? 1.3 : c.lat > 40 && c.lat < 50 && c.lon > -66 && c.lon < -42 ? 1.4 : 0), auto: 0,
    title: 'Sicht: eine Schiffslänge',
    text: (c) => `Nebel, dick wie Erbsensuppe. Von irgendwo tutet es, von irgendwo anders auch. ${kap(c)} hat den Kopf schon seit Stunden im Radar${c.year < 1960 ? ', soweit man das Gerät so nennen darf' : ''}.`,
    options: [
      { label: 'Fahrt raus und tuten', hint: 'Kostet ein paar Stunden.', run: (c) => { delay(c, 0.6); return 'Vierzehn Stunden im Schritttempo. Als die Sonne kommt, liegt ein Fischkutter so nah, dass man sich die Zeitung reichen kann.'; } },
      { label: 'Tempo halten', hint: (c) => `Kollisionsgefahr etwa ${c.ship.spec.extras.includes('bruecke') ? 7 : 15} Prozent.`, run: (c) => { if (luck(c, c.ship.spec.extras.includes('bruecke') ? 0.93 : 0.85)) return 'Niemand war im Weg. Das weiß man leider immer erst hinterher.'; const d = hit(c, 11, 24); const f = scaled(c, 1300); pay(c, f); return `Ein Rumpeln, ein langer Kratzer, sehr laute Worte in zwei Sprachen. ${d} Punkte Schaden und ${money(f)} an den anderen.`; } },
    ],
  },
  {
    id: 'eisberg', scope: 'see', cool: 500, weight: (c) => (c.lat > 41 && c.lat < 56 && c.lon > -58 && c.lon < -34 && month(c) >= 2 && month(c) <= 6 ? 3 : 0), auto: 0,
    title: 'Weiß am Horizont',
    text: (c) => `Vor Neufundland treiben mehr Eisberge als üblich. Einer sieht aus wie eine Kathedrale. ${kap(c)} hätte lieber Abstand.`,
    options: [
      { label: 'Südlich herum', hint: 'Ein knapper Tag Umweg.', run: (c) => { delay(c, 0.9); return 'Der Koch fotografiert die Kathedrale. Aus sicherer Entfernung, wie alle bestätigen.'; } },
      { label: 'Ausguck verdoppeln, Kurs halten', hint: 'Geht meistens gut. Meistens.', run: (c) => { if (luck(c, 0.9 + (c.cap.trait === 'eis' ? 0.08 : 0))) return 'Zwei Mann im Bug, eine Thermoskanne, kein Kratzer.'; const d = hit(c, 20, 38); delay(c, 0.8); return `Der sichtbare Teil war nicht das Problem. ${d} Punkte Schaden.`; } },
    ],
  },
  {
    id: 'wale', scope: 'see', cool: 480, minor: true, weight: (c) => (Math.abs(c.lat) > 20 ? 0.5 : 0.25), auto: 0,
    title: 'Vorfahrt für Vierzigtonner',
    text: (c) => `Eine Walfamilie kreuzt den Kurs der ${c.ship.name}, in aller Ruhe und mit Nachwuchs.`,
    options: [
      { label: 'Maschine drosseln', hint: 'Ein paar Stunden, die niemand bereut.', run: (c) => { delay(c, 0.3); addEco(c.g, 0, 3); addRep(c.g, 0, 1); return 'Die Freiwache steht an der Reling und sagt lange nichts. Das kleinste Tier winkt mit der Fluke, da sind sich alle einig.'; } },
      { label: 'Kurs halten', run: (c) => { if (chance(c.g, 0.25)) { addEco(c.g, 0, -6); addRep(c.g, 0, -2); return 'Ein dumpfer Schlag. Es steht nicht im Logbuch, aber ein Passagierdampfer hat es gesehen.'; } return 'Die Wale tauchen rechtzeitig ab. Klügere geben nach.'; } },
    ],
  },
  {
    id: 'piraten', scope: 'see', cool: 260, auto: 1,
    weight: (c) => (c.year > 1988 && c.year < 2006 && near(c, 3, 101, 7) ? 5 : c.year > 2005 && c.year < 2014 && near(c, 10, 52, 13) ? 7 : c.year > 2011 && c.year < 2022 && near(c, 3, 4, 8) ? 4 : 0),
    title: 'Schnelle Boote achteraus',
    text: (c) => `Drei Skiffs mit starken Motoren halten auf die ${c.ship.name} zu. An Bord der Skiffs: Leitern. Das ist kein gutes Zeichen.`,
    options: [
      { label: 'Volle Kraft und Feuerlöschschläuche', hint: (c) => `Schnelle Schiffe entkommen leichter. Chance etwa ${Math.round(clamp(0.3 + (c.ship.spec.speed - 11) * 0.055 + nav(c) * 0.2, 0.2, 0.92) * 100)} Prozent.`, run: (c) => { if (luck(c, clamp(0.3 + (c.ship.spec.speed - 11) * 0.055 + nav(c) * 0.2, 0.2, 0.92))) { addRep(c.g, 0, 2); shipLog(c.g, c.ship, 'Piraten abgehängt.'); return 'Zickzack, Wasserwand, Schraubenwasser. Nach vierzig Minuten drehen sie ab. In der Messe zittern noch die Tassen.'; } const f = nice(Math.max(scaled(c, 9000), shipValue(c.g, c.ship) * 0.06)); pay(c, f); delay(c, 9); return `Sie kommen an Bord. Nach neun Tagen und ${money(f)} Lösegeld ist die Mannschaft frei und unverletzt. Das Schiff fährt weiter.`; } },
      { label: 'Umkehren und auf den Konvoi warten', hint: 'Drei Tage Verspätung, dafür sicher.', run: (c) => { delay(c, 3); return 'Eine Fregatte vorn, eine hinten, dazwischen elf Frachter wie Enten. Alle kommen durch.'; } },
      { label: 'Wachleute an Bord nehmen', hint: (c) => money(scaled(c, 2600)), run: (c) => { pay(c, scaled(c, 2600)); return 'Vier schweigsame Herren zeigen sich an der Reling. Die Boote verlieren das Interesse.'; } },
    ],
  },
  {
    id: 'flaschenpost', scope: 'see', cool: 1500, minor: true, weight: () => 0.3, auto: 0,
    title: 'Post aus dem Meer',
    text: (c) => `Der Schiffsjunge der ${c.ship.name} fischt eine Flasche aus dem Wasser. Darin ein Zettel, sieben Jahre alt: „Bitte antworte, wo bist du?“ Ohne Unterschrift, aber mit Adresse.`,
    options: [
      { label: 'Antworten und ein Foto beilegen', run: (c) => { addRep(c.g, 0, 2.5); return 'Die Antwort steht Wochen später in einer Lokalzeitung, mit Foto des Schiffes. Drei neue Kunden melden sich.'; } },
      { label: 'Zettel rahmen, in die Messe hängen', run: (c) => { c.cap.nav = Math.min(100, c.cap.nav + 1); return 'Er hängt seitdem neben dem Barometer. Man schaut häufiger auf den Zettel.'; } },
    ],
  },
  {
    id: 'koch', scope: 'see', cool: 900, minor: true, weight: () => 0.5, auto: 0,
    title: 'Aufstand in der Messe',
    text: (c) => `Auf der ${c.ship.name} gibt es den neunten Tag in Folge Labskaus. Die Mannschaft hat eine Abordnung geschickt. Sie ist nüchtern, das macht es ernst.`,
    options: [
      { label: 'Im nächsten Hafen neuen Koch suchen', hint: (c) => money(scaled(c, 360)), run: (c) => { pay(c, scaled(c, 360)); c.cap.nav = Math.min(100, c.cap.nav + 1); return 'Der Neue kocht am ersten Abend Rouladen. Es wird geklatscht.'; } },
      { label: 'Labskaus ist ein Kulturgut', hint: 'Das Schiff wird darunter leiden.', run: (c) => { const d = hit(c, 1.5, 4); return `Seither wird Rost eher betrachtet als entfernt. ${d} Punkte Zustand gehen verloren.`; } },
    ],
  },
  {
    id: 'wrack', scope: 'see', cool: 1400, weight: () => 0.35, auto: 0,
    title: 'Das Echolot zeigt etwas Großes',
    text: (c) => `Unter der ${c.ship.name} liegt ein Wrack, das auf keiner Karte steht. ${kap(c)} hat die Position notiert und die Augenbrauen gehoben.`,
    options: [
      { label: 'Position an ein Museum verkaufen', hint: (c) => `Sicher ${money(firm(c, 1500))}.`, run: (c) => { const v = firm(c, 1500); book(c.g, 0, 'sonstiges', v); addRep(c.g, 0, 1); return `Das Museum zahlt ${money(v)} und schickt eine Einladung zur Ausstellung.`; } },
      { label: 'Taucher schicken', hint: (c) => `${money(firm(c, 1800))} Einsatz, offener Ausgang.`, can: (c) => c.g.companies[0].cash > firm(c, 1800), run: (c) => { const v = firm(c, 1800); book(c.g, 0, 'sonstiges', -v); if (luck(c, 0.42)) { const w = nice(v * randRange(c.g, 3, 6)); book(c.g, 0, 'sonstiges', w); return `Kupferbarren und eine Kiste mit Silberbesteck. Erlös: ${money(w)}.`; } return 'Vierhundert Badewannen, englische Fertigung, alle mit Loch.'; } },
    ],
  },
  {
    id: 'altoel', scope: 'see', years: [1955, 1990], cool: 600, weight: (c) => (c.ship.spec.cls === 'tanker' ? 2 : 0.7), auto: 0,
    title: 'Eine dunkle Nacht, ein voller Schmutztank',
    text: (c) => `Der Schmutzwassertank der ${c.ship.name} ist voll Altöl. Der Maschinist räuspert sich: Es sei Neumond, und hier draußen sehe das ja keiner.`,
    options: [
      { label: 'Im Hafen entsorgen', hint: (c) => money(scaled(c, 380)), run: (c) => { pay(c, scaled(c, 380)); addEco(c.g, 0, 4); return 'Ein Tankwagen, eine Quittung, ein ruhiges Gewissen.'; } },
      { label: 'Über Bord damit', hint: 'Spart Geld. Kostet anderes.', run: (c) => { addEco(c.g, 0, -11); if (chance(c.g, 0.3)) { const f = scaled(c, 2800); pay(c, f); addRep(c.g, 0, -5); return `Ein Suchflugzeug fotografiert die Spur samt Schiffsname. ${money(f)} Strafe und ein sehr unschöner Artikel.`; } return 'Am Morgen ist das Wasser wieder blau. Vier Tage später liegen auf einer Hallig schwarze Vögel.'; } },
    ],
  },
  {
    id: 'schriftsteller', scope: 'see', years: [1955, 1998], cool: 2200, minor: true, weight: (c) => (c.ship.total > 1500 ? 0.4 : 0), auto: 0,
    title: 'Ein Passagier mit Schreibmaschine',
    text: (c) => `Auf der ${c.ship.name} reist eine Schriftstellerin mit, die in Ruhe arbeiten möchte. Jetzt bittet sie, für ein Kapitel eine Nacht vor Anker gehen zu dürfen. Wegen der Stille.`,
    options: [
      { label: 'Eine Nacht Stille, bitte sehr', hint: 'Ein halber Tag für die Literatur.', run: (c) => { delay(c, 0.5); if (chance(c.g, 0.6)) { addRep(c.g, 0, 6); return `Der Roman spielt auf einem Frachter namens ${c.ship.name} und verkauft sich hunderttausendfach.`; } addRep(c.g, 0, 1); return 'Der Roman handelt am Ende von Kühen. Aber die Widmung ist nett.'; } },
      { label: 'Fahrplan ist Fahrplan', run: () => 'Sie schreibt stattdessen über einen herzlosen Reeder. Zum Glück unter anderem Namen.' },
    ],
  },
  {
    id: 'navigation', scope: 'see', years: [2004, 2060], cool: 900, weight: () => 0.6, auto: 0,
    title: 'Laut Bildschirm fahren wir durch München',
    text: (c) => `Die Satellitennavigation der ${c.ship.name} spinnt, vermutlich ein Störsender. ${kap(c)} holt etwas Staubiges aus Messing aus der Schublade.`,
    options: [
      { label: 'Mit dem Sextanten weiter', hint: (c) => `Kommt auf das Können an, Chance etwa ${Math.round((0.5 + nav(c) * 0.45) * 100)} Prozent.`, run: (c) => { if (luck(c, 0.5 + nav(c) * 0.45)) { c.cap.nav = Math.min(100, c.cap.nav + 3); return 'Mittagshöhe, Tabelle, Bleistift: Abweichung zwei Meilen. Die jungen Offiziere wollen jetzt alle einen Sextanten.'; } delay(c, 1.7); return 'Die Insel, die am Morgen auftaucht, ist sehr schön. Es ist nur die falsche.'; } },
      { label: 'Warten, bis das Signal zurück ist', hint: 'Knapp ein Tag.', run: (c) => { delay(c, 0.9); return 'Nach zwanzig Stunden verlässt die Anzeige Bayern.'; } },
    ],
  },
  {
    id: 'treibgut', scope: 'see', years: [1972, 2060], cool: 800, minor: true, weight: () => 0.45, auto: 0,
    title: 'Container treibt an Backbord',
    text: (c) => `Neben der ${c.ship.name} schwimmt ein verlorener Container, noch verschlossen. Er ist ein Hindernis für andere, oder eine Überraschung.`,
    options: [
      { label: 'Bergen', hint: 'Ein halber Tag Arbeit.', run: (c) => { delay(c, 0.5); addEco(c.g, 0, 1); if (chance(c.g, 0.5)) { const v = scaled(c, 1700); book(c.g, 0, 'sonstiges', v); return `${pick(c.g, ['Dreitausend Badeenten', 'Turnschuhe, leider nur linke', 'Sechshundert Gitarren', 'Regenschirme, ausgerechnet'])}. Der Bergelohn beträgt ${money(v)}.`; } return 'Leer bis auf einen Zettel: „Bitte nicht stürzen“.'; } },
      { label: 'Position melden und vorbei', run: (c) => { addRep(c.g, 0, 0.7); return 'Die Küstenwache notiert es und seufzt.'; } },
    ],
  },
  {
    id: 'schiffskatze', scope: 'see', cool: 1800, minor: true, weight: () => 0.35, auto: 0,
    title: 'Nachwuchs in der Kartenkammer',
    text: (c) => `Die Schiffskatze der ${c.ship.name} hat fünf Junge bekommen. Auf der Seekarte. Auf der einzigen vom nächsten Hafen.`,
    options: [
      { label: 'Liegen lassen, langsam einlaufen', hint: 'Ein paar Stunden.', run: (c) => { delay(c, 0.3); addRep(c.g, 0, 1); c.ship.cond = Math.min(100, c.ship.cond + 1.5); return 'Der Lotse bringt Milch mit. Ratten sind an Bord seitdem kein Thema mehr.'; } },
      { label: 'Umziehen in die Lotsenkoje', run: () => 'Die Katze trägt alle fünf noch in derselben Nacht zurück. Man einigt sich auf eine Pause für die Kartenkammer.' },
    ],
  },

  // ------------------------------------------------ Im Hafen
  {
    id: 'streik', scope: 'hafen', cool: 330, weight: (c) => (c.g.ports[c.port].shutUntil > today(c.g) ? 0 : 0.9), value: (c) => randInt(c.g, 4, 11), auto: 0,
    title: (c) => `Streik in ${here(c)}`,
    text: (c) => `Die Schauerleute haben die Haken an die Wand gehängt. Es geht um Zulagen und um eine Kantine, deren Fenster nicht aufgehen. Die ${c.ship.name} liegt mittendrin.`,
    options: [
      { label: 'Abwarten', hint: (c) => `Etwa ${c.value} Tage steht alles still.`, run: (c) => { c.g.ports[c.port].shutUntil = today(c.g) + c.value; c.g.ports[c.port].shutWhy = 'Streik'; return `Nach ${c.value} Tagen geht es weiter. Die Fenster gehen jetzt auf.`; } },
      { label: 'Zuschlag für die eigene Pier zahlen', hint: (c) => money(scaled(c, 850)), run: (c) => { pay(c, scaled(c, 850)); c.g.ports[c.port].bond = Math.max(0, c.g.ports[c.port].bond - 4); return 'Deine Ladung bewegt sich, die der anderen nicht. Man merkt sich so etwas, auf beiden Seiten.'; } },
      { label: 'Suppe und Kaffee ausschenken', hint: (c) => `${money(scaled(c, 160))}, und warten.`, run: (c) => { pay(c, scaled(c, 160)); const d = Math.max(2, c.value - 3); c.g.ports[c.port].shutUntil = today(c.g) + d; c.g.ports[c.port].shutWhy = 'Streik'; c.g.ports[c.port].bond = Math.min(100, c.g.ports[c.port].bond + 14); addRep(c.g, 0, 2); return `Nach ${d} Tagen ist Schluss, und dein Schiff wird als erstes entladen. In ${here(c)} hast du jetzt Freunde.`; } },
    ],
  },
  {
    id: 'inspektion', scope: 'hafen', cool: 200, weight: (c) => (c.ship.cond < 68 ? ((75 - c.ship.cond) / 16) ** 1.5 : 0), auto: 0,
    title: 'Besuch mit Klemmbrett',
    text: (c) => `Die Hafenbehörde in ${here(c)} sieht sich die ${c.ship.name} an. Der Prüfer drückt mit dem Daumen gegen ein Schott. Der Daumen gewinnt.`,
    options: [
      { label: 'Mängel sofort beheben', hint: (c) => `${money(repairCost(c.g, c.ship, Math.min(100, c.ship.cond + 14)) * 1.15)} und zwei Tage.`, run: (c) => { const f = repairCost(c.g, c.ship, Math.min(100, c.ship.cond + 14)) * 1.15; pay(c, f); c.ship.cond = Math.min(maxCond(ageOf(c.g, c.ship)), c.ship.cond + 14); delay(c, 2); return 'Zwei Tage Schweißen und Pönen. Der Prüfer nickt, das ist bei ihm ein Gefühlsausbruch.'; } },
      { label: 'Umschlag ins Klemmbrett legen', hint: (c) => `${money(scaled(c, 520))}. Wenn er ablehnt, wird es peinlich.`, run: (c) => { if (luck(c, 0.62)) { pay(c, scaled(c, 520)); return 'Das Schott ist nun doch in Ordnung. Der Umschlag auch.'; } const f = scaled(c, 2400); pay(c, f); addRep(c.g, 0, -8); delay(c, 2); return `Er liest laut vor, was im Umschlag steht. ${money(f)} Strafe, und die Kollegen erzählen es weiter.`; } },
      { label: 'Freundlich diskutieren', hint: (c) => `Verhandlungsgeschick, Chance etwa ${Math.round((0.25 + c.cap.trade / 200) * 100)} Prozent.`, run: (c) => { if (luck(c, 0.25 + c.cap.trade / 200)) return `${kap(c)} redet eine Stunde über Schotten im Allgemeinen. Am Ende gibt es eine Frist und zwei Einladungen zum Essen.`; delay(c, 4); return 'Der Prüfer hat viel Zeit. Das Schiff jetzt auch: vier Tage an der Kette.'; } },
    ],
  },
  {
    id: 'geschenk', scope: 'hafen', cool: 420, minor: true, weight: (c) => (PORTS[c.port].zone === 1 ? 0.15 : 0.7), auto: 1,
    title: 'Ein Formular fehlt',
    text: (c) => `In ${here(c)} fehlt Formular 17b. Der Beamte bedauert das sehr. Es gebe da allerdings einen kürzeren Weg, der über seine Schreibtischschublade führt.`,
    options: [
      { label: 'Schublade füllen', hint: (c) => money(scaled(c, 240)), run: (c) => { pay(c, scaled(c, 240)); if (chance(c.g, 0.12)) { addRep(c.g, 0, -4); return 'Am nächsten Tag steht der Beamte in der Zeitung, und du als Beispiel daneben.'; } return 'Formular 17b taucht auf. Es war die ganze Zeit unter der Schublade.'; } },
      { label: 'Quittung verlangen', hint: 'Dauert anderthalb Tage.', run: (c) => { delay(c, 1.5); addRep(c.g, 0, 1.5); return 'Eine Quittung gibt es nicht, eine Entschuldigung nach anderthalb Tagen schon.'; } },
    ],
  },
  {
    id: 'quarantaene', scope: 'hafen', cool: 700, weight: (c) => (PORTS[c.port].zone >= 2 ? 0.5 : 0.12), auto: 1,
    title: 'Gelbe Flagge gehisst',
    text: (c) => `Zwei Mann der ${c.ship.name} haben Fieber, und der Hafenarzt in ${here(c)} hat eine lebhafte Fantasie.`,
    options: [
      { label: 'Fünf Tage Quarantäne', run: (c) => { delay(c, 5); return 'Es war die Suppe. Nach fünf Tagen sind alle gesund und im Skat deutlich besser.'; } },
      { label: 'Eigene Ärztin einfliegen', hint: (c) => `${money(scaled(c, 780))}, ein Tag.`, run: (c) => { pay(c, scaled(c, 780)); delay(c, 1); return 'Die Ärztin schaut auf zwei Zungen und dann in die Suppe. Diagnose nach vier Minuten.'; } },
    ],
  },
  {
    id: 'hafenfest', scope: 'hafen', cool: 650, minor: true, weight: (c) => (month(c) >= 4 && month(c) <= 8 ? 0.7 : 0), auto: 0,
    title: (c) => `Hafenfest in ${here(c)}`,
    text: (c) => `Man bittet die ${c.ship.name} zum Tag der offenen Luke. Es gibt eine Blaskapelle und die ernste Absicht, Kinder ans Steuerrad zu lassen.`,
    options: [
      { label: 'Fähnchen raus', hint: 'Ein Tag Liegezeit.', run: (c) => { delay(c, 1); c.g.ports[c.port].bond = Math.min(100, c.g.ports[c.port].bond + 16); addRep(c.g, 0, 1.5); return `Elfhundert Besucher und ein Kompass, der seither nach Süden zeigt. In ${here(c)} kennt dich jetzt jedes Kind.`; } },
      { label: 'Keine Zeit', run: () => 'Die Kapelle spielt für den Schlepper nebenan. Er hat sich gefreut.' },
    ],
  },
  {
    id: 'kranunfall', scope: 'hafen', cool: 500, weight: (c) => (c.ship.lots.some((l) => l.to >= 0 && GOODS[l.good].cls === 'S') ? 0.6 : 0), auto: 0,
    title: 'Vom Kran gefallen',
    text: (c) => `In ${here(c)} ist eine Kiste aus dem Netz gerutscht. ${pick(c.g, ['Der Kai ist jetzt bedeckt mit Kuckucksuhren. Einige gehen noch.', 'Darin war ein Konzertflügel. Er klang noch einmal, sehr kurz.', 'Vierhundert Gläser Gewürzgurken. Die Möwen sind begeistert.'])}`,
    options: [
      { label: 'Den Kunden sofort anrufen', hint: (c) => `Schadenersatz ${money(scaled(c, 480))}.`, run: (c) => { pay(c, scaled(c, 480)); addRep(c.g, 0, 2); return 'So ein Anruf ist unangenehm und selten. Der Kunde bucht im nächsten Monat wieder.'; } },
      { label: 'War schon so', hint: 'Spart Geld, falls es jemand glaubt.', run: (c) => { if (chance(c.g, 0.4)) return 'Erstaunlich: Es glaubt jemand.'; addRep(c.g, 0, -4); c.g.ports[c.port].bond = Math.max(0, c.g.ports[c.port].bond - 10); return 'Der Kranführer hat es gesehen, der Zoll auch und die Möwen sowieso.'; } },
    ],
  },
  {
    id: 'sonderfracht', scope: 'hafen', cool: 300, auto: 1,
    weight: (c) => (c.ship.mode === 'hand' && SHIP_CLASS[c.ship.spec.cls].holds.includes('S') && c.ship.spec.cls !== 'container' && specialPorts(c).length ? 1.3 : 0),
    value: (c) => pick(c.g, specialPorts(c)) * 10 + randInt(c.g, 0, 7),
    title: 'Ungewöhnliche Ladung',
    text: (c) => `${SPECIAL[c.value % 10].text} Ziel: ${portName(PORTS[Math.floor(c.value / 10)], c.year)}. ${kap(c)} wartet auf deine Antwort, die Ladung ist schon laut.`,
    options: [
      { label: (c) => `Übernehmen für ${money(specialPay(c))}`, hint: (c) => `${Math.round(portDistance(c.port, Math.floor(c.value / 10), 7))} Seemeilen, 60 Tonnen Laderaum. Verspätung wird übel genommen.`, can: (c) => c.ship.spec.tdw - c.ship.lots.reduce((a, l) => a + l.tons * GOODS[l.good].stow, 0) > 75, run: (c) => { const to = Math.floor(c.value / 10); const nm = portDistance(c.port, to, 7); c.ship.lots.push({ good: GOOD_INDEX.maschinen, tons: 60, from: c.port, to, pay: specialPay(c), due: Math.round(today(c.g) + nm / (c.ship.spec.speed * 24) * 1.35 + 6), cost: 0, tag: 'eilig', ref: 0, day: today(c.g), note: SPECIAL[c.value % 10].name }); c.ship.work += 0.5; return `${SPECIAL[c.value % 10].name} ist an Bord. Der Bootsmann hat noch Fragen.`; } },
      { label: 'Dankend ablehnen', run: () => 'Die Ladung schaut dir lange nach.' },
    ],
  },
  {
    id: 'ratten', scope: 'hafen', cool: 700, minor: true, weight: (c) => (c.ship.lots.length || c.ship.cond > 80 ? 0.3 : 0.6), auto: 0,
    title: 'Blinde Passagiere mit Schwanz',
    text: (c) => `Auf der ${c.ship.name} fehlen ein Sack Mehl, ein Stück Tau und ein Filzhut. Der Verdacht fällt auf Ratten.`,
    options: [
      { label: 'Kammerjäger', hint: (c) => money(scaled(c, 210)), run: (c) => { pay(c, scaled(c, 210)); delay(c, 0.5); return 'Einen halben Tag riecht es nach Labor, dann ist Ruhe. Der Filzhut bleibt verschwunden.'; } },
      { label: 'Eine Katze einstellen', hint: 'Günstiger. Eigenwilliger.', run: (c) => { if (chance(c.g, 0.72)) { c.ship.cond = Math.min(100, c.ship.cond + 1); return 'Sie heißt Direktor und nimmt ihre Aufgabe ernst.'; } const d = hit(c, 1, 3); return `Sie heißt Direktor und schläft zwanzig Stunden am Tag. Die Ratten verlegen Kabel neu, ${d} Punkte Schaden.`; } },
    ],
  },
  {
    id: 'abwerben', scope: 'hafen', cool: 700, weight: (c) => (c.cap.nav + c.cap.trade > 110 ? 0.9 : 0.1), value: (c) => nice(hireCost(c.cap, c.year) * 1.5 + 600), auto: 0,
    title: 'Ein Angebot am Nebentisch',
    text: (c) => `In einer Kneipe in ${here(c)} sitzt ein Herr von der Konkurrenz neben ${kap(c)} und zahlt die Runde. Es geht um mehr Heuer und eine größere Kajüte.`,
    options: [
      { label: 'Mitbieten', hint: (c) => money(c.value), can: (c) => c.g.companies[0].cash > c.value, run: (c) => { book(c.g, 0, 'betrieb', -c.value); c.cap.nav = Math.min(100, c.cap.nav + 2); return `${kap(c)} bleibt und bestellt die nächste Runde auf deinen Namen.`; } },
      { label: 'An die Treue appellieren', hint: 'Kostet nichts, außer vielleicht einen Kapitän.', run: (c) => { const years = (today(c.g) - c.cap.joined) / 365; if (chance(c.g, clamp(0.35 + years * 0.09, 0, 0.9))) { addRep(c.g, 0, 1); return `„Ich hab hier schon den Kaffee, wie ich ihn mag“, sagt ${c.cap.name}. Thema erledigt.`; } c.cap.owner = -1; c.cap.ship = -1; c.ship.captain = -1; return `Am Morgen ist die Kajüte leer. ${c.cap.name} hat die Topfpflanze dagelassen.`; } },
    ],
  },

  // ------------------------------------------------ Reederei
  {
    id: 'skat', scope: 'firma', cool: 1300, weight: (c) => (c.year < 1990 ? 0.7 : 0), value: (c) => firm(c, 1400), auto: 0,
    title: 'Besuch von Tjark Onnen',
    text: () => 'Der alte Tjark steht im Kontor, die Karten schon in der Hand. Er habe seit jenem Abend im Januar nicht mehr gut geschlafen. Ob du ihm eine Revanche gibst?',
    options: [
      { label: (c) => `Einmal Skat, Einsatz ${money(c.value)}`, can: (c) => c.g.companies[0].cash > c.value, hint: 'Er mischt gut. Vielleicht zu gut.', run: (c) => { if (chance(c.g, 0.5)) { book(c.g, 0, 'sonstiges', c.value); return `Grand mit dreien, Schneider. Tjark zahlt ${money(c.value)} und lächelt trotzdem.`; } book(c.g, 0, 'sonstiges', -c.value); return `Tjark spielt Null Ouvert und gewinnt ${money(c.value)}. „Jetzt schlafe ich wieder“, sagt er.`; } },
      { label: 'Kaffee ja, Karten nein', run: (c) => { addRep(c.g, 0, 1); return 'Er erzählt bis abends von früher. Zwei der Geschichten sind wahr, und eine davon ist ein guter Rat.'; } },
    ],
  },
  {
    id: 'presse', scope: 'firma', cool: 900, weight: () => 0.6, auto: 0,
    title: 'Die Zeitung will an Bord',
    text: () => 'Eine Reporterin möchte wissen, wie es auf deinen Schiffen wirklich aussieht. Sie hat feste Schuhe an und eine Taschenlampe dabei.',
    options: [
      { label: 'Alle Türen öffnen', hint: 'Gut gepflegte Schiffe machen gute Artikel.', run: (c) => { const mine = c.g.ships.filter((s) => s.owner === 0); const avg = mine.reduce((a, s) => a + s.cond, 0) / Math.max(1, mine.length); if (avg > 70) { addRep(c.g, 0, 7); return '„So geht das auch“, steht über dem Artikel. Man kann ihn sich rahmen lassen.'; } if (avg > 52) { addRep(c.g, 0, 1); return 'Der Artikel ist ausgewogen. Das Foto zeigt leider den Rost.'; } addRep(c.g, 0, -7); return '„Schwimmende Särge“ heißt die Überschrift. Die Taschenlampe war sehr hell.'; } },
      { label: 'Kein Kommentar', run: (c) => { addRep(c.g, 0, -1.5); return 'Der Artikel erscheint trotzdem und besteht hauptsächlich aus Fragezeichen.'; } },
    ],
  },
  {
    id: 'heuer', scope: 'firma', cool: 1500, weight: (c) => (c.g.ships.filter((s) => s.owner === 0).length >= 3 ? 0.8 : 0), value: (c) => firm(c, 2600), auto: 0,
    title: 'Die Seeleute wollen mehr',
    text: () => 'Eine Abordnung deiner Mannschaften sitzt im Kontor, die Mützen auf den Knien. Sie haben eine Liste. Die Liste ist lang, aber nicht unverschämt.',
    options: [
      { label: 'Unterschreiben', hint: (c) => `${money(c.value)} auf einen Schlag, der Ruf steigt.`, run: (c) => { book(c.g, 0, 'betrieb', -c.value); addRep(c.g, 0, 5); for (const s of c.g.ships) if (s.owner === 0) s.cond = Math.min(100, s.cond + 2); return 'Man schüttelt sich die Hände. In den nächsten Wochen glänzen auf allen Schiffen die Beschläge.'; } },
      { label: 'Hart bleiben', hint: 'Es könnte sein, dass einige Schiffe ein paar Tage liegen bleiben.', run: (c) => { addRep(c.g, 0, -3); if (chance(c.g, 0.55)) { let n = 0; for (const s of c.g.ships) if (s.owner === 0 && s.state !== 'sea') { s.work += 5; if (s.state === 'idle') { s.state = 'wait'; s.until = today(c.g) + 5; s.next = -1; } n++; } return n ? `${n === 1 ? 'Ein Schiff liegt' : `${n} Schiffe liegen`} fünf Tage fest. Danach unterschreibst du doch, nur ohne Händedruck.` : 'Gestreikt wird, aber gerade ist alles auf See. Glück gehabt.'; } return 'Sie setzen die Mützen wieder auf und gehen. Es ist ein sehr leiser Abgang.'; } },
    ],
  },
  {
    id: 'ausflaggen', scope: 'firma', years: [1964, 1996], cool: 4000, weight: (c) => (c.g.companies[0].flag === 0 && c.g.ships.filter((s) => s.owner === 0).length >= 3 ? 0.9 : 0), auto: 1,
    title: 'Ein Anwalt und eine sehr kleine Flagge',
    text: () => 'Ein Herr mit leiser Stimme erklärt, dass deine Schiffe auch in Monrovia oder Panama registriert sein könnten. Man müsse dafür nirgends hinfahren. Die Heuern wären niedriger, die Vorschriften auch.',
    options: [
      { label: 'Ausflaggen', hint: 'Betriebskosten sinken um 28 Prozent, Schiffe verschleißen schneller, der Ruf leidet.', run: (c) => { c.g.companies[0].flag = 2; addRep(c.g, 0, -9); return 'Am Heck weht jetzt etwas anderes. Alma hat dazu nichts gesagt, aber sehr laut die Tür zugemacht.'; } },
      { label: 'Die Flagge bleibt', run: (c) => { addRep(c.g, 0, 4); return 'Der Herr packt die kleine Flagge wieder ein. In den Mannschaftsmessen wird darauf angestoßen.'; } },
    ],
  },
  {
    id: 'register', scope: 'firma', years: [1989.3, 1999], cool: 4000, weight: (c) => (c.g.companies[0].flag !== 1 ? 1.2 : 0), auto: 0,
    title: 'Das zweite Register',
    text: (c) => `Der Bundestag hat ein zweites Schiffsregister geschaffen: deutsche Flagge, internationale Heuern.${c.g.companies[0].flag === 2 ? ' Du könntest damit zurückkehren.' : ''}`,
    options: [
      { label: 'Eintragen lassen', hint: (c) => (c.g.companies[0].flag === 2 ? 'Betriebskosten steigen leicht, der Ruf steigt deutlich.' : 'Betriebskosten sinken um 14 Prozent.'), run: (c) => { const back = c.g.companies[0].flag === 2; c.g.companies[0].flag = 1; addRep(c.g, 0, back ? 7 : -2); return back ? 'Die alte Flagge geht wieder hoch. Am Kai stehen drei Leute und tun, als hätten sie etwas im Auge.' : 'Ein Kompromiss mit Stempel. Er wird viele Jahre halten.'; } },
      { label: 'Alles lassen, wie es ist', run: () => 'Der Antrag wandert in die Ablage. Dort ist es warm und voll.' },
    ],
  },
  {
    id: 'duennsaeure', scope: 'firma', years: [1960, 1989], cool: 1600, weight: (c) => (c.g.ships.some((s) => s.owner === 0 && s.spec.tdw < 40000) ? 0.8 : 0), value: (c) => firm(c, 6500), auto: 1,
    title: 'Ein diskreter Auftrag',
    text: (c) => `Ein Chemiewerk zahlt ${money(c.value)}, wenn eines deiner Schiffe regelmäßig einen Tank Dünnsäure hinausfährt und leer zurückkommt. Es sei alles genehmigt. Man möge nur nicht darüber reden.`,
    options: [
      { label: 'Annehmen', hint: 'Viel Geld. Die Nordsee wird es sich merken.', run: (c) => { book(c.g, 0, 'sonstiges', c.value); addEco(c.g, 0, -20); if (c.year > 1978 && chance(c.g, 0.55)) { addRep(c.g, 0, -12); return 'Beim dritten Mal wartet draußen ein Schlauchboot mit Kamera. Das Bild geht um die Welt.'; } return 'Das Geld ist auf dem Konto. Die Fischer sagen, die Schollen sähen in letzter Zeit merkwürdig aus.'; } },
      { label: 'Ablehnen', run: (c) => { addEco(c.g, 0, 6); addRep(c.g, 0, 1); return 'Alma heftet das Schreiben ab, unter „Leute, die man nicht zurückruft“.'; } },
    ],
  },
  {
    id: 'steuer', scope: 'firma', cool: 2000, weight: () => 0.45, value: (c) => firm(c, 2400), auto: 0,
    title: 'Steuerprüfung',
    text: () => 'Zwei Herren mit identischen Aktentaschen möchten die Bücher der letzten fünf Jahre sehen. Einer hat eine Frage zu einer Rechnung über „diverse Bananen“.',
    options: [
      { label: 'Nachzahlen und lächeln', hint: (c) => money(c.value), run: (c) => { book(c.g, 0, 'sonstiges', -c.value); return 'Sie bedanken sich und prüfen beim Hinausgehen den Türrahmen.'; } },
      { label: 'Steuerberaterin einschalten', hint: (c) => `${money(c.value * 0.35)}, meistens reicht das.`, run: (c) => { book(c.g, 0, 'sonstiges', -c.value * 0.35); if (chance(c.g, 0.64)) return 'Sie redet drei Stunden über Abschreibungen auf Anker. Am Ende bekommst du etwas zurück: deine Ruhe.'; book(c.g, 0, 'sonstiges', -c.value * 1.1); return `Die Herren hatten auch eine Steuerberaterin. ${money(c.value * 1.1)} Nachzahlung.`; } },
    ],
  },
  {
    id: 'verein', scope: 'firma', cool: 1500, weight: () => 0.55, value: (c) => firm(c, 900), auto: 1,
    title: 'Der Ruderverein braucht ein Boot',
    text: (c) => `Der Ruderverein in ${portName(PORTS[c.g.companies[0].home], c.year)} hat ein Loch, genauer: sein Achter hat eines. Ob die Reederei helfen könne, man würde auch den Namen aufs Boot schreiben.`,
    options: [
      { label: 'Ein neues Boot stiften', hint: (c) => money(c.value), can: (c) => c.g.companies[0].cash > c.value, run: (c) => { book(c.g, 0, 'sonstiges', -c.value); addRep(c.g, 0, 4); return 'Der Achter wird Landesmeister. Auf jedem Siegerfoto steht dein Name, leicht nass.'; } },
      { label: 'Einen Eimer Teer schicken', run: (c) => { addRep(c.g, 0, 0.5); return 'Der Verein bedankt sich für den Humor. Das Boot schwimmt, meistens.'; } },
    ],
  },
  {
    id: 'lehrlinge', scope: 'firma', cool: 1600, weight: (c) => (c.g.ships.filter((s) => s.owner === 0).length >= 2 ? 0.7 : 0), value: (c) => firm(c, 1500), auto: 0,
    title: 'Drei Bewerbungen',
    text: () => 'Drei junge Leute wollen zur See. Eine kann navigieren, einer kann reden, die dritte kann beides, sagt sie jedenfalls.',
    options: [
      { label: 'Ausbilden', hint: (c) => `${money(c.value)}. Du bekommst sofort ein Nachwuchstalent mit Patent.`, can: (c) => c.g.companies[0].cash > c.value, run: (c) => { book(c.g, 0, 'betrieb', -c.value); const k = makeCaptain(c.g, c.year > 1962 && chance(c.g, 0.5) ? 2 : 1); k.owner = 0; k.joined = today(c.g); k.born = c.year - 26; k.nav = Math.max(k.nav, 45); k.trade = Math.max(k.trade, 40); if (k.trait === 'pechvogel') k.trait = 'glueck'; c.g.captains.push(k); addRep(c.g, 0, 1.5); return `${k.name} besteht als ${k.female ? 'Beste' : 'Bester'} und wartet jetzt auf ein eigenes Schiff.`; } },
      { label: 'Später vielleicht', run: () => 'Die dritte heuert bei der Konkurrenz an. Sie konnte wirklich beides.' },
    ],
  },
  {
    id: 'computer', scope: 'firma', years: [1974, 1992], cool: 5000, weight: () => 1, value: (c) => firm(c, 5200), auto: 0,
    title: 'Ein Kasten, der rechnet',
    text: () => 'Ein Vertreter baut im Kontor ein beigefarbenes Gerät auf. Es könne alle Frachtlisten im Kopf behalten, sagt er. Alma fragt, ob es auch Kaffee kocht.',
    options: [
      { label: 'Kaufen', hint: (c) => `${money(c.value)}. Bringt mehr Angebote in Häfen mit Kontor.`, can: (c) => c.g.companies[0].cash > c.value, run: (c) => { book(c.g, 0, 'kontor', -c.value); for (const o of c.g.companies[0].offices) c.g.ports[o.port].bond = Math.min(100, c.g.ports[o.port].bond + 22); addRep(c.g, 0, 3); return 'Nach vier Wochen gibt Alma zu, dass er nicht dumm ist. Nach acht Wochen hat er einen Namen: Herr Kasten.'; } },
      { label: 'Wir haben Alma', run: (c) => { addRep(c.g, 0, 1); return 'Alma sagt nichts. Aber der Kaffee ist an diesem Tag besonders gut.'; } },
    ],
  },
  {
    id: 'museum', scope: 'firma', years: [1980, 2060], cool: 3000, weight: (c) => (c.g.ships.some((s) => s.owner === 0 && ageOf(c.g, s) > 34 && s.state === 'idle') ? 1.6 : 0), auto: 1,
    value: (c) => c.g.ships.filter((s) => s.owner === 0 && ageOf(c.g, s) > 34 && s.state === 'idle').sort((a, b) => a.built - b.built)[0]?.id ?? 0,
    title: 'Das Museum fragt nach einem alten Schiff',
    text: (c) => { const s = shipById(c.g, c.value); return `Das Schifffahrtsmuseum hätte gern die ${s?.name ?? 'alte Dame'}, Baujahr ${Math.floor(s?.built ?? 1930)}. Man würde sie erhalten, mit Schildern und Kordeln.`; },
    options: [
      { label: 'Verschenken', hint: 'Das Schiff verlässt die Flotte. Der Ruf steigt kräftig.', run: (c) => { const s = shipById(c.g, c.value); if (!s) return 'Das Schiff ist inzwischen nicht mehr da.'; s.lots = []; removeShip(c.g, s); addRep(c.g, 0, 14); award(c.g, 'museum'); return `Die ${s.name} liegt jetzt am Museumskai. Sonntags sitzen dort alte Männer und erklären sie Leuten, die gar nicht gefragt haben.`; } },
      { label: 'Sie fährt noch', run: (c) => { addRep(c.g, 0, 2); return 'Der Museumsdirektor nickt. Er habe es gehofft, sagt er, und nimmt ein Foto mit.'; } },
    ],
  },
  {
    id: 'klima', scope: 'firma', years: [2018, 2060], cool: 1600, weight: (c) => (c.g.companies[0].eco < 55 ? 1.4 : 0.3), value: (c) => firm(c, 5200), auto: 1,
    title: 'Schlauchboote vor dem Kontor',
    text: () => 'Zwanzig junge Leute blockieren die Pier. Auf einem Transparent steht der Name deiner Reederei, richtig geschrieben. Eine von ihnen heißt Tjaden und ist Almas Enkelin.',
    options: [
      { label: 'Reinbitten und zuhören', hint: (c) => `Danach ${money(c.value)} für sauberere Schiffe.`, can: (c) => c.g.companies[0].cash > c.value, run: (c) => { book(c.g, 0, 'werft', -c.value); addEco(c.g, 0, 14); addRep(c.g, 0, 5); return 'Es dauert bis Mitternacht. Zwei der Vorschläge sparen sogar Treibstoff.'; } },
      { label: 'Kaffee bringen, Zeitplan zeigen', hint: 'Überzeugt nur, wenn es einen gibt.', run: (c) => { const green = c.g.ships.filter((s) => s.owner === 0 && ENGINE[s.spec.engine].co2 < 0.5).length + c.g.orders.filter((o) => o.owner === 0 && ENGINE[o.spec.engine].co2 < 0.5).length; if (green > 0) { addRep(c.g, 0, 5); return 'Du zeigst auf das grüne Schiff. Man nickt, trinkt den Kaffee aus und nimmt das Transparent wieder mit.'; } addRep(c.g, 0, -4); return 'Der Zeitplan ist ein leeres Blatt. Das Foto davon ist es nicht.'; } },
      { label: 'Aussitzen', run: (c) => { addRep(c.g, 0, -6); return 'Sie haben mehr Geduld als du. Es wird ein langer Dienstag.'; } },
    ],
  },
  {
    id: 'rivaleninfo', scope: 'firma', cool: 1100, weight: (c) => (c.g.companies.some((x) => x.id > 0 && x.alive) ? 0.5 : 0), value: (c) => firm(c, 700), auto: 1,
    title: 'Eine Aktentasche im Zug',
    text: (c) => { const r = c.g.companies.filter((x) => x.id > 0 && x.alive).sort((a, b) => b.rep - a.rep)[0]; return `Im Abteil lag eine Tasche von ${r?.name ?? 'der Konkurrenz'}. Darin: Kundenlisten, Preise und ein Butterbrot.`; },
    options: [
      { label: 'Zurückschicken, ungelesen', run: (c) => { addRep(c.g, 0, 3); return 'Zwei Tage später kommt ein Dankschreiben. Das Butterbrot wird darin lobend erwähnt.'; } },
      { label: 'Nur kurz hineinsehen', hint: 'Neue Kunden in drei Häfen. Falls es niemand merkt.', run: (c) => { const ports = PORTS.map((_, i) => i).filter((i) => c.g.ports[i].visits > 0); for (let i = 0; i < 3 && ports.length; i++) c.g.ports[pick(c.g, ports)].bond += 12; if (chance(c.g, 0.35)) { addRep(c.g, 0, -7); return 'Die Listen helfen. Leider stand auf dem Butterbrot ein Name, und du hast es gegessen.'; } return 'Drei neue Kunden, und das Butterbrot war mit Leberwurst.'; } },
    ],
  },
  {
    id: 'umtaufen', scope: 'firma', need: (c) => !!shipById(c.g, c.value), cool: 2600, weight: (c) => (c.g.ships.some((s) => s.owner === 0 && s.captain >= 0) ? 0.35 : 0), auto: 1,
    value: (c) => pick(c.g, c.g.ships.filter((s) => s.owner === 0 && s.captain >= 0)).id,
    title: 'Hochzeit in Uniform',
    text: (c) => { const s = shipById(c.g, c.value)!; const k = captainOf(c.g, s); return `${k?.name ?? 'Ein Kapitän'} heiratet und bittet um einen Gefallen: Ob die ${s.name} für die Feier ein Wochenende im Hafen bleiben dürfe?`; },
    options: [
      { label: 'Natürlich, mit Musik', hint: (c) => `Das Buffet kostet ${money(firm(c, 260))}.`, run: (c) => { book(c.g, 0, 'betrieb', -firm(c, 260)); const s = shipById(c.g, c.value); const k = s && captainOf(c.g, s); if (k) { k.nav = Math.min(100, k.nav + 4); k.trade = Math.min(100, k.trade + 4); } addRep(c.g, 0, 1.5); return 'Es wird bis zum Morgengrauen getanzt, auf Luke zwei. Die Ehe hält, das Schiff auch.'; } },
      { label: 'Eine Karte muss reichen', run: () => 'Alma schreibt eine sehr schöne Karte. Sie unterschreibt vorsichtshalber allein.' },
    ],
  },
];

/** Sonderladungen für das Ereignis „Ungewöhnliche Ladung“. */
const SPECIAL = [
  { name: 'Elefantendame Gudrun', text: 'Der Zirkus Barlotti ist pleite, seine Elefantendame zieht um. Sie heißt Gudrun, mag Rübenmus und keine Dampfpfeifen.' },
  { name: 'Kirchenorgel in 212 Kisten', text: 'Eine Gemeinde hat sich eine Orgel gekauft. Sie steckt in 212 Kisten, beschriftet von jemandem mit Humor.' },
  { name: 'Straßenbahnwagen Linie 6', text: 'Eine Straßenbahn hat die Stadt gewechselt, amtlich und endgültig. Fahrgäste sind keine mehr drin, vermutlich.' },
  { name: 'Zwölf Pinguine samt Pfleger', text: 'Zwölf Pinguine müssen in ihren neuen Zoo. Der Pfleger reist mit und spricht ausschließlich mit den Pinguinen.' },
  { name: 'Bronzestatue, liegend', text: 'Ein General aus Bronze soll verreisen. Er liegt auf dem Rücken, zeigt nach oben und passt durch keine normale Luke.' },
  { name: 'Filmteam mit falschem Leuchtturm', text: 'Ein Filmteam braucht dringend einen Leuchtturm am anderen Ende der Welt. Sie haben ihren eigenen dabei, aus Sperrholz.' },
  { name: 'Karussell mit 24 Holzpferden', text: 'Ein Karussell mit 24 Pferden, von denen eines wiehert. Niemand weiß, welches.' },
  { name: 'Rennjachten für die Regatta', text: 'Vier Rennjachten müssen zur Regatta. Die Eigner kommen auch und haben Meinungen zu deinem Schiff.' },
] as const;

/** Häfen, in die eine Sonderladung von hier aus reisen könnte. */
function specialPorts(c: Ctx): number[] {
  const zone = Math.min(c.cap.zone, SHIP_CLASS[c.ship.spec.cls].maxZone);
  const mask = passMask(c.g, c.ship.spec.tdw);
  return PORTS.map((_, i) => i).filter((i) => {
    if (i === c.port || PORTS[i].zone > zone || PORTS[i].ice || portSize(i, c.year) <= 1.2) return false;
    const nm = portDistance(c.port, i, mask);
    return nm > 250 && nm < 5200;
  });
}

function specialPay(c: Ctx): number {
  const to = Math.floor(c.value / 10);
  return nice(marketFreight(c.g, GOOD_INDEX.maschinen, 500, c.port, to) * 1.5 + 900);
}

const DEF: Record<string, EventDef> = Object.fromEntries(EVENTS.map((e) => [e.id, e]));

// ---------------------------------------------------------------- Ablauf

const nobody: Captain = { id: -1, name: 'der Erste Offizier', female: false, zone: 1, nm: 0, nav: 20, trade: 20, trait: 'nachteule', born: 1900, face: 1, owner: 0, ship: -1, joined: 0, exam: 0 };

function context(g: GameState, ship: Ship | undefined, port: number, value: number): Ctx {
  const s = ship ?? g.ships.find((x) => x.owner === 0) ?? g.ships[0];
  const pos = s ? { ...shipPosition(s) } : { lat: 0, lon: 0 };
  return { g, ship: s, cap: (s && captainOf(g, s)) ?? nobody, port: port >= 0 ? port : (s?.port ?? 0), value, year: yearNow(g), lat: pos.lat, lon: ((pos.lon + 540) % 360) - 180 };
}

export interface EventView {
  title: string;
  text: string;
  scope: EventDef['scope'];
  options: { label: string; hint: string; can: boolean }[];
}

export function viewEvent(g: GameState, e: PendingEvent): EventView | null {
  const def = DEF[e.def];
  if (!def) return null;
  const ship = shipById(g, e.ship);
  if (e.ship >= 0 && !ship) return null;
  // Texte dürfen würfeln, ohne den Spielverlauf zu verändern.
  const keep = g.rng;
  const c = context(g, ship, e.port, e.value);
  if (def.need && !def.need(c)) return null;
  g.rng = (e.id * 7919) | 0;
  const str = (v: string | ((x: Ctx) => string) | undefined): string => (typeof v === 'function' ? v(c) : (v ?? ''));
  const view = { title: str(def.title), text: def.text(c), scope: def.scope, options: def.options.map((o) => ({ label: str(o.label), hint: str(o.hint), can: o.can ? o.can(c) : true })) };
  g.rng = keep;
  return view;
}

export function resolveEvent(g: GameState, id: number, option: number): string {
  const e = g.pending.find((x) => x.id === id);
  if (!e) return '';
  g.pending = g.pending.filter((x) => x !== e);
  const def = DEF[e.def];
  const ship = shipById(g, e.ship);
  if (!def || (e.ship >= 0 && !ship)) return '';
  const c = context(g, ship, e.port, e.value);
  const o = def.options[option];
  if (!o || (o.can && !o.can(c)) || (def.need && !def.need(c))) return '';
  g.totals.events++;
  const text = o.run(c);
  if (ship && def.scope !== 'firma') shipLog(g, ship, `${typeof def.title === 'function' ? def.title(c) : def.title}: ${text.split('. ')[0]}.`.replace('..', '.'));
  return text;
}

function raise(g: GameState, def: EventDef, ship: Ship | undefined, port: number): void {
  const c = context(g, ship, port, 0);
  const value = def.value ? def.value(c) : 0;
  g.cooldown[def.id] = today(g) + def.cool;
  const e: PendingEvent = { id: g.nextId++, def: def.id, day: today(g), ship: def.scope === 'firma' ? -1 : (ship?.id ?? -1), port: def.scope === 'hafen' ? port : -1, value };
  g.pending.push(e);
  if (def.scope !== 'firma' && ship && (ship.mode !== 'hand' || (def.minor && g.opts.captainsDecide))) {
    const view = viewEvent(g, e);
    const can = view?.options[def.auto]?.can ?? true;
    const text = resolveEvent(g, e.id, can ? def.auto : def.options.length - 1);
    if (!def.minor && text) news(g, 'schiff', 0, `${ship.name}: ${view?.title ?? ''}`, text, { ship: ship.id });
  }
}

/** Täglicher Wurf, ob etwas passiert. Höchstens ein Ereignis zur selben Zeit. */
export function dailyEvents(g: GameState): void {
  if (g.pending.length) return;
  const mine = g.ships.filter((s) => s.owner === 0);
  if (!mine.length || g.totals.deliveries < 2) return;
  const p = (0.021 + Math.min(0.02, mine.length * 0.0022)) * (0.75 + g.difficulty.risk * 0.25);
  if (!chance(g, p)) return;
  const now = today(g);
  const year = yearNow(g);
  const picks: { def: EventDef; ship: Ship | undefined; port: number; w: number }[] = [];
  const ship = pick(g, mine);
  const at = ship.state === 'sea' ? 'see' : 'hafen';
  for (const def of EVENTS) {
    if (def.years && (year < def.years[0] || year > def.years[1])) continue;
    if ((g.cooldown[def.id] ?? -1) > now) continue;
    if (def.scope !== 'firma' && (def.scope !== at || ship.captain < 0 || ship.state === 'laid' || ship.state === 'repair' || ship.mode === 'charter')) continue;
    const c = context(g, ship, ship.port, 0);
    const w = def.weight(c) * (def.scope === 'firma' ? 0.55 : 1);
    if (w > 0) picks.push({ def, ship: def.scope === 'firma' ? undefined : ship, port: ship.port, w });
  }
  const x = pickWeighted(g, picks, (q) => q.w);
  if (x) raise(g, x.def, x.ship, x.port);
}

/** Löst das Sturmereignis für ein Schiff aus, das in schweres Wetter läuft. */
export function raiseStorm(g: GameState, ship: Ship): void {
  if (g.pending.length < 2) raise(g, DEF.sturm, ship, -1);
}
