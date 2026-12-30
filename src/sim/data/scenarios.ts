import type { Goal } from '../types.ts';
import type { EngineId, ExtraId, ShipClassId } from './ships.ts';

export interface StartShip {
  name: string;
  cls: ShipClassId;
  tdw: number;
  speed: number;
  engine: EngineId;
  extras?: readonly ExtraId[];
  built: number;
  cond: number;
  at: string;
}

export interface Scenario {
  id: string;
  name: string;
  /** Zeitraum als Text für die Auswahl. */
  span: string;
  text: string;
  /** Almas Brief zum Einstieg. */
  letter: string;
  start: readonly [number, number, number];
  end: readonly [number, number, number];
  home: string;
  cash: number;
  loan: number;
  rep: number;
  ships: readonly StartShip[];
  offices?: readonly (readonly [string, 1 | 2 | 3])[];
  goals: readonly Goal[];
}

export const SCENARIOS: readonly Scenario[] = [
  {
    id: 'kueste', name: 'Drei Jahre Küste', span: '1955 bis 1957', start: [1955, 1, 3], end: [1957, 12, 31], home: 'emden',
    text: 'Ein Kümo, drei Jahre, keine Ausreden. Eine kurze Partie für zwischendurch.',
    letter: 'Drei Jahre, dann rechnet die Bank ab. Kleine Schiffe, kurze Wege, viele Entscheidungen. Such dir Ladung für den Rückweg, bevor du losfährst.',
    cash: 9_000, loan: 20_000, rep: 40,
    ships: [{ name: 'Sprotte', cls: 'kuemo', tdw: 520, speed: 9.5, engine: 'diesel', built: 1939, cond: 66, at: 'emden' }],
    goals: [{ kind: 'worth', value: 400_000, text: 'Vermögen von 400.000 Dollar' }, { kind: 'debt', value: 0, text: 'Kein Kredit mehr' }, { kind: 'ships', value: 4, text: 'Vier Schiffe' }],
  },
  {
    id: 'suez', name: 'Um das Kap', span: '1967 bis 1975', start: [1967, 6, 1], end: [1975, 6, 1], home: 'rotterdam',
    text: 'In fünf Tagen schließt der Suezkanal, und zwar für acht Jahre. Du hast drei Schiffe und einen Vorsprung.',
    letter: 'Ein alter Freund aus Port Said sagt, ich solle für nächste Woche nichts durch den Kanal schicken. Er irrt sich selten. Wenn alle um Afrika müssen, werden Schiffe knapp. Vor allem Tanker.',
    cash: 900_000, loan: 1_200_000, rep: 50,
    ships: [
      { name: 'Kap Agulhas', cls: 'tanker', tdw: 38_000, speed: 15, engine: 'dampf', built: 1959, cond: 78, at: 'rotterdam' },
      { name: 'Biskaya', cls: 'stueckgut', tdw: 11_500, speed: 16, engine: 'diesel', built: 1961, cond: 82, at: 'bremerhaven' },
      { name: 'Sturheit', cls: 'stueckgut', tdw: 9_800, speed: 15, engine: 'diesel', built: 1957, cond: 70, at: 'genua' },
    ],
    goals: [{ kind: 'worth', value: 80_000_000, text: 'Vermögen von 80 Millionen Dollar' }, { kind: 'debt', value: 0, text: 'Kein Kredit mehr' }],
  },
  {
    id: 'kiste', name: 'Die Kiste', span: '1966 bis 1980', start: [1966, 5, 2], end: [1980, 12, 31], home: 'bremerhaven',
    text: 'Vier brave Stückgutfrachter, und in Rotterdam stapeln sie Blechkisten. Wer umlernt, gewinnt. Wer wartet, wird Museum.',
    letter: 'Ich habe mir das in Rotterdam angesehen. Ein Kran, ein Haken, eine Kiste, fertig. Unsere Leute brauchen für dieselbe Ladung zwei Wochen. Ich sage das nicht gern, aber wir müssen umdenken.',
    cash: 1_400_000, loan: 1_000_000, rep: 58,
    ships: [
      { name: 'Eintracht', cls: 'stueckgut', tdw: 12_000, speed: 17, engine: 'diesel', built: 1962, cond: 86, at: 'bremerhaven' },
      { name: 'Zuversicht', cls: 'stueckgut', tdw: 12_000, speed: 17, engine: 'diesel', built: 1961, cond: 82, at: 'newyork' },
      { name: 'Ausdauer', cls: 'stueckgut', tdw: 10_500, speed: 15.5, engine: 'diesel', built: 1957, cond: 72, at: 'antwerpen' },
      { name: 'Langmut', cls: 'stueckgut', tdw: 9_400, speed: 14.5, engine: 'diesel', built: 1954, cond: 64, at: 'hamburg' },
    ],
    offices: [['bremerhaven', 2], ['newyork', 1]],
    goals: [{ kind: 'teu', value: 16_000, text: 'Platz für 16.000 Container' }, { kind: 'worth', value: 160_000_000, text: 'Vermögen von 160 Millionen Dollar' }],
  },
  {
    id: 'oel', name: 'Sonntagsfahrverbot', span: '1973 bis 1980', start: [1973, 10, 1], end: [1980, 12, 31], home: 'hamburg',
    text: 'Zwei fast neue Supertanker, ein riesiger Kredit, und in zwei Wochen dreht jemand den Ölhahn zu.',
    letter: 'Dein Vorgänger hat zwei Riesentanker auf Pump gekauft und ist dann sehr plötzlich nach Paraguay gezogen. Die Bank ist freundlich, aber sie blinzelt nicht. Wir müssen da irgendwie durch.',
    cash: 3_000_000, loan: 46_000_000, rep: 48,
    ships: [
      { name: 'Übermut', cls: 'tanker', tdw: 210_000, speed: 15.5, engine: 'dampf', built: 1972, cond: 94, at: 'kuwait' },
      { name: 'Weitsicht', cls: 'tanker', tdw: 165_000, speed: 15.5, engine: 'dampf', built: 1970, cond: 89, at: 'rotterdam' },
      { name: 'Steife Brise', cls: 'massengut', tdw: 42_000, speed: 14.5, engine: 'diesel', built: 1968, cond: 80, at: 'norfolk' },
    ],
    goals: [{ kind: 'survive', value: 1981, text: 'Bis Ende 1980 durchhalten' }, { kind: 'debt', value: 0, text: 'Kein Kredit mehr' }],
  },
  {
    id: 'herbst', name: 'Schwarzer Herbst', span: '2008 bis 2014', start: [2008, 9, 1], end: [2014, 12, 31], home: 'hamburg',
    text: 'Eine große Flotte auf dem Gipfel des Booms, finanziert von einer Bank, die es in zwei Wochen nicht mehr gibt.',
    letter: 'Alle sagen, die Raten steigen immer weiter. Das sagen sie seit vier Jahren, und mir wird davon langsam übel. Wenn das kippt, haben wir viele Schiffe und sehr viele Schulden. Vielleicht verkaufen wir jetzt lieber zwei davon.',
    cash: 30_000_000, loan: 150_000_000, rep: 66,
    ships: [
      { name: 'Hanami', cls: 'container', tdw: 68_000, speed: 24, engine: 'diesel2', built: 2006, cond: 92, at: 'hamburg' },
      { name: 'Kimm', cls: 'container', tdw: 68_000, speed: 24, engine: 'diesel2', built: 2005, cond: 90, at: 'shanghai' },
      { name: 'Fernweh', cls: 'container', tdw: 52_000, speed: 23, engine: 'diesel2', built: 2001, cond: 82, at: 'singapur' },
      { name: 'Gezeitenwende', cls: 'container', tdw: 52_000, speed: 23, engine: 'diesel2', built: 2000, cond: 80, at: 'rotterdam' },
      { name: 'Deichgraf', cls: 'massengut', tdw: 172_000, speed: 14.5, engine: 'diesel2', built: 2004, cond: 88, at: 'vitoria' },
      { name: 'Doggerbank', cls: 'massengut', tdw: 76_000, speed: 14.5, engine: 'diesel2', built: 1999, cond: 76, at: 'norfolk' },
    ],
    offices: [['hamburg', 3], ['shanghai', 2], ['singapur', 1]],
    goals: [{ kind: 'survive', value: 2015, text: 'Bis Ende 2014 durchhalten' }, { kind: 'debt', value: 40_000_000, text: 'Kredit unter 40 Millionen Dollar' }],
  },
  {
    id: 'gruen', name: 'Grüner Korridor', span: '2030 bis 2042', start: [2030, 1, 2], end: [2042, 12, 31], home: 'rotterdam',
    text: 'Eine anständige Flotte, die noch raucht. Zwölf Jahre Zeit, damit aufzuhören, ohne pleitezugehen.',
    letter: 'Meine Enkelin sitzt mit am Tisch und hat einen Rechner dabei. Sie sagt, wenn wir so weiterfahren, zahlen wir in zehn Jahren mehr Abgabe als Heuer. Ich habe nachgerechnet. Sie hat recht, das liegt in der Familie.',
    cash: 90_000_000, loan: 60_000_000, rep: 60,
    ships: [
      { name: 'Nordlicht', cls: 'container', tdw: 92_000, speed: 20, engine: 'diesel2', built: 2019, cond: 86, at: 'rotterdam' },
      { name: 'Abendstern', cls: 'container', tdw: 92_000, speed: 20, engine: 'diesel2', built: 2017, cond: 82, at: 'shanghai' },
      { name: 'Priel', cls: 'massengut', tdw: 82_000, speed: 14, engine: 'diesel2', built: 2015, cond: 78, at: 'santos' },
      { name: 'Kormoran', cls: 'tanker', tdw: 48_000, speed: 14.5, engine: 'diesel2', extras: ['doppel'], built: 2014, cond: 77, at: 'houston' },
      { name: 'Windsbraut', cls: 'auto', tdw: 15_000, speed: 18, engine: 'lng', built: 2022, cond: 90, at: 'bremerhaven' },
    ],
    offices: [['rotterdam', 3], ['shanghai', 2]],
    goals: [{ kind: 'green', value: 95, text: 'Flotte fast ohne CO₂' }, { kind: 'worth', value: 1_000_000_000, text: 'Vermögen von einer Milliarde Dollar' }],
  },
];
