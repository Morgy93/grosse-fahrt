import { PORTS } from './data/ports.ts';
import { ENGINE, teuOf } from './data/ships.ts';
import { netWorth } from './finance.ts';
import { today, yearNow } from './market.ts';
import { NODES } from './routes.ts';
import { emit } from './signals.ts';
import type { GameState, Goal, Ship } from './types.ts';
import { addRep, news } from './voyage.ts';

const mine = (g: GameState): Ship[] => g.ships.filter((s) => s.owner === 0);
export const patent = (g: GameState): number => Math.max(1, ...g.captains.filter((c) => c.owner === 0).map((c) => c.zone));

// ---------------------------------------------------------------- Freischaltungen

export type FeatureId = 'handel' | 'markt' | 'kapitaene' | 'vertraege' | 'kontore' | 'linien' | 'werft' | 'boerse';

export interface Feature {
  id: FeatureId;
  name: string;
  /** Alma erklärt, worum es geht. */
  text: string;
  /** Was dafür noch nötig ist. */
  need: string;
  test: (g: GameState) => boolean;
}

export const FEATURES: readonly Feature[] = [
  { id: 'handel', name: 'Eigenhandel', text: 'Du musst nicht immer nur fremde Kisten fahren. Kauf selbst Ware, wo sie billig ist, und verkauf sie dort, wo sie fehlt. Der Laderaum ist derselbe, nur das Risiko ist jetzt deins.', need: 'nach drei Lieferungen', test: (g) => g.totals.deliveries >= 3 },
  { id: 'markt', name: 'Schiffsmarkt', text: 'Fiete Brodersen makelt mit gebrauchten Schiffen. Er schwört bei jedem, es sei nur sonntags gefahren worden. Schau dir den Zustand an, nicht den Lack.', need: 'nach fünf Lieferungen', test: (g) => g.totals.deliveries >= 5 },
  { id: 'kapitaene', name: 'Freie Trampfahrt', text: 'Zwei Schiffe, ein Schreibtisch, das wird eng. Wenn du magst, sucht sich ein Kapitän seine Ladung selbst. Acht Prozent behält er dafür. Oder du verleihst das ganze Schiff gegen feste Tagesrate.', need: 'mit dem zweiten Schiff', test: (g) => mine(g).length >= 2 },
  { id: 'vertraege', name: 'Rahmenverträge', text: 'Man traut uns größere Mengen zu. Ein Vertrag bringt sichere Fracht und einen Bonus. Und eine Strafe, wenn wir uns verschätzen. Rechne vorher, ich rechne danach.', need: 'nach vierzehn Lieferungen und mit ordentlichem Ruf', test: (g) => g.totals.deliveries >= 14 && g.companies[0].rep >= 38 },
  { id: 'kontore', name: 'Kontore', text: 'Ein eigenes Büro am Kai ist mehr als ein Schild. Dort wird schneller geladen, es gibt mehr Angebote, frische Preise und ein Lager für eigene Ware.', need: 'nach zwanzig Lieferungen oder ab 180.000 Dollar Vermögen', test: (g) => g.totals.deliveries >= 20 || netWorth(g, 0) > 180_000 },
  { id: 'linien', name: 'Liniendienst', text: 'Feste Häfen, feste Tage, feste Kundschaft. Eine Linie braucht ein paar Wochen, bis die Lager voll sind. Danach fährt sie fast von allein.', need: 'mit drei Schiffen und einem Kontor', test: (g) => mine(g).length >= 3 && g.companies[0].offices.length >= 1 },
  { id: 'werft', name: 'Neubauten', text: 'Wir können jetzt eigene Schiffe zeichnen lassen. Länge, Maschine, Kräne, alles nach Wunsch. Bezahlt wird bei Bestellung und bei Übergabe, und dazwischen dreht sich gern mal der Markt.', need: 'ab 650.000 Dollar Vermögen', test: (g) => netWorth(g, 0) > 650_000 },
  { id: 'boerse', name: 'Börse', text: 'Die Konkurrenz ist käuflich, jedenfalls in Prozenten. Anteile bringen Dividende. Und wer mehr als die Hälfte hat, darf die Schornsteine umstreichen.', need: 'ab vier Millionen Dollar Vermögen', test: (g) => netWorth(g, 0) > 4_000_000 && g.companies.some((c) => c.id > 0 && c.alive) },
];
export const has = (g: GameState, f: FeatureId): boolean => g.unlocked.includes(f);

export function checkFeatures(g: GameState): void {
  for (const f of FEATURES) {
    if (g.unlocked.includes(f.id) || !f.test(g)) continue;
    g.unlocked.push(f.id);
    news(g, 'firma', 1, `Neu im Kontor: ${f.name}`, f.text, { topic: `neu:${f.id}` });
    emit({ kind: 'unlock', ship: -1, port: -1, value: 0, text: f.id });
    return;
  }
}

// ---------------------------------------------------------------- Kapitel und Meilensteine

export interface Milestone {
  id: string;
  chapter: number;
  name: string;
  /** Aufgabe, solange sie offen ist. */
  task: string;
  test: (g: GameState) => boolean;
}

export const CHAPTERS: readonly { name: string; years: string; done: string }[] = [
  { name: 'Kleine Fahrt', years: 'ab 1955', done: 'Als das Schiff hier ankam, war es ein Spielgewinn mit Schulden. Jetzt ist es eine Reederei. Ich habe ein zweites Schild bestellt.' },
  { name: 'Mittlere Fahrt', years: 'die späten Fünfziger', done: 'In Lissabon hat man mich am Telefon mit Namen begrüßt. Das ist mir in zwanzig Jahren nicht passiert.' },
  { name: 'Große Fahrt', years: 'die Sechziger', done: 'Neulich fragte jemand, wo unsere Schiffe gerade sind. Ich musste auf den Globus zeigen, und zwar auf beide Seiten.' },
  { name: 'Die Kiste', years: 'die Siebziger', done: 'Früher roch der Hafen nach Kaffee und Teer. Jetzt riecht er nach Blech. Aber die Zahlen sind schön.' },
  { name: 'Raue See', years: 'die Achtziger und Neunziger', done: 'Wir haben Jahre überstanden, in denen andere ihre Anker verkauft haben. Das vergesse ich nicht.' },
  { name: 'Weltreederei', years: 'ab der Jahrtausendwende', done: 'Man nennt uns jetzt systemrelevant. Ich finde, wir sind vor allem pünktlich.' },
  { name: 'Kurs Null', years: 'die Zwanziger und danach', done: 'Kein Ruß mehr auf der Wäscheleine am Deich. Meine Großmutter hätte gesagt: Geht doch.' },
];

const visited = (g: GameState): number => g.ports.reduce((a, p) => a + (p.visits > 0 ? 1 : 0), 0);
const passes = (g: GameState, a: string, b = a): boolean =>
  g.ships.some((s) => s.owner === 0 && s.state === 'sea' && s.nodes.some((n) => NODES[n].id === a) && s.nodes.some((n) => NODES[n].id === b));

export const MILESTONES: readonly Milestone[] = [
  { id: 'fracht', chapter: 0, name: 'Erste Fracht', task: 'Liefere eine Ladung ab.', test: (g) => g.totals.deliveries >= 1 },
  { id: 'zehn', chapter: 0, name: 'Zehn Mal gut gegangen', task: 'Liefere zehn Ladungen ab.', test: (g) => g.totals.deliveries >= 10 },
  { id: 'zweit', chapter: 0, name: 'Flotte im Plural', task: 'Besitze zwei Schiffe.', test: (g) => mine(g).length >= 2 },
  { id: 'quitt', chapter: 0, name: 'Quitt', task: 'Zahle den Kredit vollständig zurück.', test: (g) => g.totals.deliveries >= 3 && g.companies[0].loan <= 0 },

  { id: 'mittlere', chapter: 1, name: 'Mittlere Fahrt', task: 'Ein Kapitän erwirbt das Patent für die Mittlere Fahrt.', test: (g) => patent(g) >= 2 },
  { id: 'kontor', chapter: 1, name: 'Ein Schild am Kai', task: 'Eröffne ein Kontor.', test: (g) => g.companies[0].offices.length >= 1 },
  { id: 'vertrag', chapter: 1, name: 'Wort gehalten', task: 'Erfülle einen Vertrag.', test: () => false },
  { id: 'million', chapter: 1, name: 'Die erste Million', task: 'Erreiche ein Vermögen von einer Million Dollar.', test: (g) => netWorth(g, 0) >= 1e6 },

  { id: 'grosse', chapter: 2, name: 'Große Fahrt', task: 'Ein Kapitän erwirbt das Patent für die Große Fahrt.', test: (g) => patent(g) >= 3 },
  { id: 'aequator', chapter: 2, name: 'Neptun an Bord', task: 'Laufe einen Hafen südlich des Äquators an.', test: (g) => PORTS.some((p, i) => p.lat < 0 && g.ports[i].visits > 0) },
  { id: 'linie', chapter: 2, name: 'Nach Fahrplan', task: 'Betreibe eine Linie mit zwei Schiffen.', test: (g) => g.lines.some((l) => l.owner === 0 && g.ships.filter((s) => s.owner === 0 && s.line === l.id).length >= 2) },
  { id: 'neubau', chapter: 2, name: 'Stapellauf', task: 'Lass ein Schiff nach eigenen Wünschen bauen.', test: () => false },

  { id: 'kiste', chapter: 3, name: 'Stapelbar', task: 'Nimm ein Containerschiff in Fahrt.', test: (g) => mine(g).some((s) => s.spec.cls === 'container') },
  { id: 'zehnschiffe', chapter: 3, name: 'Zehn Schornsteine', task: 'Besitze zehn Schiffe.', test: (g) => mine(g).length >= 10 },
  { id: 'kanaele', chapter: 3, name: 'Schleusengeld', task: 'Fahre durch den Suezkanal und den Panamakanal.', test: (g) => g.milestones.xsuez !== undefined && g.milestones.xpanama !== undefined },
  { id: 'zehnmio', chapter: 3, name: 'Achtstellig', task: 'Erreiche ein Vermögen von zehn Millionen Dollar.', test: (g) => netWorth(g, 0) >= 1e7 },

  { id: 'horn', chapter: 4, name: 'Kap Hoorn', task: 'Umrunde Südamerika.', test: () => false },
  { id: 'dreissig', chapter: 4, name: 'Dreißig Jahre', task: 'Halte die Reederei dreißig Jahre über Wasser.', test: (g) => today(g) - g.startDay >= 30 * 365.25 },
  { id: 'haefen40', chapter: 4, name: 'Stempelheft', task: 'Laufe vierzig verschiedene Häfen an.', test: (g) => visited(g) >= 40 },
  { id: 'hundertmio', chapter: 4, name: 'Neunstellig', task: 'Erreiche ein Vermögen von hundert Millionen Dollar.', test: (g) => netWorth(g, 0) >= 1e8 },

  { id: 'uebernahme', chapter: 5, name: 'Freundliche Übernahme', task: 'Übernimm einen Mitbewerber.', test: () => false },
  { id: 'zwanzig', chapter: 5, name: 'Zwanzig Schornsteine', task: 'Besitze zwanzig Schiffe.', test: (g) => mine(g).length >= 20 },
  { id: 'terminal', chapter: 5, name: 'Eigene Kräne', task: 'Baue ein Kontor zum Terminal aus.', test: (g) => g.companies[0].offices.some((o) => o.level === 3) },
  { id: 'milliarde', chapter: 5, name: 'Zehnstellig', task: 'Erreiche ein Vermögen von einer Milliarde Dollar.', test: (g) => netWorth(g, 0) >= 1e9 },

  { id: 'gruen', chapter: 6, name: 'Sauberer Schornstein', task: 'Nimm ein Schiff in Fahrt, das kaum noch CO₂ ausstößt.', test: (g) => mine(g).some((s) => ENGINE[s.spec.engine].co2 < 0.5) },
  { id: 'polar', chapter: 6, name: 'Durch das Eis', task: 'Schicke ein Schiff durch die Nordostpassage.', test: () => false },
  { id: 'null', chapter: 6, name: 'Kurs Null', task: 'Fahre mit einer Flotte, die kaum noch CO₂ ausstößt.', test: (g) => mine(g).length >= 5 && greenShare(g) > 0.95 },
];

/** Verborgene Auszeichnungen außerhalb der Kapitel. */
export const EXTRAS_FOUND: readonly { id: string; name: string; text: string }[] = [
  { id: 'museum', name: 'Für die Nachwelt', text: 'Ein altes Schiff dem Museum geschenkt.' },
  { id: 'retter', name: 'Mensch über Bord', text: 'Fünf Leute aus Seenot geholt.' },
  { id: 'coup', name: 'Der große Schnitt', text: 'Eine Ladung für mehr als das Anderthalbfache des Einkaufs verkauft.' },
  { id: 'alle', name: 'Überall gewesen', text: 'Alle Häfen der Karte angelaufen.' },
  { id: 'elefant', name: 'Gudrun reist erster Klasse', text: 'Einen Elefanten pünktlich abgeliefert.' },
  { id: 'treue', name: 'Zwanzig Jahre an Bord', text: 'Ein Kapitän ist dir zwanzig Jahre treu geblieben.' },
];

/** Anteil der Tragfähigkeit mit sauberem Antrieb. */
export function greenShare(g: GameState): number {
  const s = mine(g);
  const all = s.reduce((a, x) => a + x.spec.tdw, 0);
  return all ? s.reduce((a, x) => a + (ENGINE[x.spec.engine].co2 < 0.5 ? x.spec.tdw : 0), 0) / all : 0;
}

export function award(g: GameState, id: string): void {
  if (g.milestones[id] !== undefined) return;
  g.milestones[id] = today(g);
  const m = MILESTONES.find((x) => x.id === id);
  const e = EXTRAS_FOUND.find((x) => x.id === id);
  if (!m && !e) return;
  addRep(g, 0, 1.5);
  emit({ kind: 'good', ship: -1, port: -1, value: 0, text: `meilenstein:${id}` });
  if (m && MILESTONES.filter((x) => x.chapter === m.chapter).every((x) => g.milestones[x.id] !== undefined)) {
    const c = CHAPTERS[m.chapter];
    g.milestones[`kapitel${m.chapter}`] = today(g);
    news(g, 'firma', 1, `Kapitel abgeschlossen: ${c.name}`, c.done, { big: true, topic: `kapitel:${m.chapter}` });
  }
}

/** Prüft Durchfahrten auf laufenden Reisen und alle offenen Meilensteine. */
export function checkMilestones(g: GameState): void {
  if (g.milestones.xsuez === undefined && passes(g, 'portsaid', 'suez')) g.milestones.xsuez = today(g);
  if (g.milestones.xpanama === undefined && passes(g, 'colon', 'panaS')) g.milestones.xpanama = today(g);
  if (g.milestones.horn === undefined && (passes(g, 'horn') || passes(g, 'magM'))) award(g, 'horn');
  if (g.milestones.polar === undefined && passes(g, 'laptew')) award(g, 'polar');
  for (const m of MILESTONES) if (g.milestones[m.id] === undefined && m.test(g)) award(g, m.id);
  if (g.milestones.alle === undefined && visited(g) === PORTS.length) award(g, 'alle');
  if (g.milestones.treue === undefined && g.captains.some((c) => c.owner === 0 && c.joined > 0 && today(g) - c.joined > 20 * 365.25)) award(g, 'treue');
}

// ---------------------------------------------------------------- Ziele und Schlusswertung

export interface Progress {
  now: number;
  done: boolean;
  /** 0 bis 1 für den Balken. */
  part: number;
}

export function progressOf(g: GameState, goal: Goal): Progress {
  const s = mine(g);
  const up = (now: number): Progress => ({ now, done: now >= goal.value, part: Math.min(1, Math.max(0, now / goal.value)) });
  switch (goal.kind) {
    case 'worth': return up(netWorth(g, 0));
    case 'ships': return up(s.length);
    case 'tons': return up(g.totals.tons);
    case 'sold': return up(g.totals.sold);
    case 'zone': return up(patent(g));
    case 'teu': return up(s.reduce((a, x) => a + (x.spec.cls === 'container' ? teuOf(x.spec.tdw) : 0), 0));
    case 'green': return up(greenShare(g) * 100);
    case 'profit': return up(g.stats.slice(-12).reduce((a, m) => a + Object.entries(m.ledger).reduce((b, [k, v]) => (k === 'schiffe' || k === 'sonstiges' ? b : b + v), 0), 0));
    case 'survive': return { now: yearNow(g), done: today(g) >= g.endDay - 1, part: Math.min(1, (today(g) - g.startDay) / Math.max(1, g.endDay - g.startDay)) };
    case 'debt': {
      const loan = g.companies[0].loan;
      return { now: loan, done: loan <= goal.value, part: loan <= goal.value ? 1 : Math.max(0, Math.min(0.99, goal.value > 0 ? goal.value / loan : 1 - loan / Math.max(loan, 1))) };
    }
    case 'rank': {
      const me = netWorth(g, 0);
      const rank = 1 + g.companies.filter((c) => c.id > 0 && c.alive && netWorth(g, c.id) > me).length;
      return { now: rank, done: rank <= goal.value, part: rank <= goal.value ? 1 : goal.value / rank };
    }
  }
}

export const RANKS: readonly { from: number; name: string; text: string }[] = [
  { from: 0, name: 'Landratte mit Boot', text: 'Es schwimmt. Das ist mehr, als viele von sich sagen können.' },
  { from: 1500, name: 'Stammgast am Kai', text: 'Man kennt deine Schiffe, und man lässt sie gern vorbei.' },
  { from: 2500, name: 'Solide Adresse', text: 'Wer etwas Wichtiges zu verschicken hat, ruft bei Alma an.' },
  { from: 3500, name: 'Hanseatische Größe', text: 'Im Hafenclub hängt ein Porträt. Es ist nicht besonders gut, aber es hängt.' },
  { from: 4600, name: 'Macht auf den Meeren', text: 'Wenn du eine Route änderst, ändern andere ihre Pläne.' },
  { from: 5700, name: 'Institution', text: 'In Lehrbüchern bist du ein eigenes Kapitel. Mit Fußnoten.' },
  { from: 6700, name: 'Legende der Großen Fahrt', text: 'Es gibt ein Lied über dich. Es hat elf Strophen, und alle kennen den Refrain.' },
];

export interface Score {
  worth: number;
  rep: number;
  eco: number;
  milestones: number;
  ports: number;
  total: number;
  rank: (typeof RANKS)[number];
}

export function scoreOf(g: GameState): Score {
  const c = g.companies[0];
  const worth = Math.round(900 * Math.max(0, Math.log10(Math.max(1, netWorth(g, 0)) / 30_000)));
  const rep = Math.round(c.rep * 8);
  const eco = Math.round(c.eco * 5);
  const milestones = 40 * (MILESTONES.filter((m) => g.milestones[m.id] !== undefined).length + EXTRAS_FOUND.filter((m) => g.milestones[m.id] !== undefined).length);
  const ports = visited(g) * 6;
  const total = worth + rep + eco + milestones + ports;
  return { worth, rep, eco, milestones, ports, total, rank: [...RANKS].reverse().find((r) => total >= r.from) ?? RANKS[0] };
}
