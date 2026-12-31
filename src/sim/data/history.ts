import type { Effect } from '../types.ts';

/**
 * Zeitgeschichte der Seefahrt. Daten und Wirkungen folgen in groben Zügen den
 * tatsächlichen Ereignissen. Was nach 2026 kommt, ist erfunden.
 */
export interface HistoryEntry {
  id: string;
  /** Jahr, Monat (1 bis 12), Tag. */
  at: readonly [number, number, number];
  title: string;
  text: string;
  /** Was das für eine Reederei bedeutet, in einem Satz. */
  hint?: string;
  tone?: -1 | 0 | 1;
  big?: boolean;
  set?: { suez?: boolean; panama?: boolean };
  /** Vorübergehende Wirkungen: Art, Schlüssel, Faktor, Dauer in Tagen. */
  fx?: readonly (readonly [Effect['kind'], string, number, number])[];
  /** Hafen für eine Zeit geschlossen: Kennung, Tage, Grund. */
  shut?: readonly [string, number, string];
}

export const HISTORY: readonly HistoryEntry[] = [
  { id: 'start', at: [1955, 1, 4], title: 'Wirtschaftswunder braucht Schiffe', text: 'Die Kräne in den Häfen drehen sich wieder. Kohle, Holz und Maschinen warten auf den Kajen, und wer einen Laderaum hat, wird freundlich gegrüßt.', tone: 1 },
  { id: 'suez56', at: [1956, 11, 1], title: 'Suezkanal gesperrt', text: 'Nach den Kämpfen am Kanal liegen Wracks in der Fahrrinne. Alle Schiffe zwischen Europa und Asien müssen um das Kap der Guten Hoffnung.', hint: 'Reisen nach Asien dauern Wochen länger. Tankerraten schießen nach oben.', tone: -1, big: true, set: { suez: true } },
  { id: 'suez57', at: [1957, 4, 10], title: 'Der Suezkanal ist wieder frei', text: 'Die Räumschiffe sind fertig, der erste Konvoi ist durch. Die Raten geben nach.', tone: 0, set: { suez: false } },
  { id: 'seaway', at: [1959, 4, 25], title: 'Sankt-Lorenz-Seeweg eröffnet', text: 'Hochseeschiffe kommen jetzt bis zu den Großen Seen. In Montreal türmt sich das Getreide.', tone: 1, fx: [['demand', 'montreal', 1.35, 500]] },
  { id: 'kuba', at: [1962, 2, 7], title: 'Kein Handel mehr zwischen Kuba und den USA', text: 'Washington verhängt ein Embargo. Havannas Zucker sucht neue Käufer.', hint: 'Fahrten zwischen Havanna und US-Häfen entfallen. Zucker für Europa und Leningrad wird häufiger.', tone: -1 },
  { id: 'tabak66', at: [1966, 1, 10], title: 'Kein Tabak mehr aus Rhodesien', text: 'Nach der einseitigen Unabhängigkeit des Landes schließen sich die Märkte. In den Lagerhäusern stapeln sich Ballen, die offiziell niemand hat.', hint: 'Tabak aus anderen Häfen wird für ein gutes Jahr teurer.', tone: 0, fx: [['price', 'tabak', 1.2, 420], ['demand', 'tabak', 1.2, 420]] },
  { id: 'box66', at: [1966, 5, 5], title: 'Merkwürdige Blechkisten in Europa', text: 'Ein umgebauter Frachter aus Amerika hat in Rotterdam über zweihundert genormte Stahlkisten abgesetzt. Die Hafenarbeiter schauen skeptisch.', hint: 'Containerschiffe laden in Stunden statt in Wochen. Die Werften nehmen jetzt Aufträge an. Stückgutraten werden Jahr für Jahr fallen, wo Terminals stehen.', tone: 0, big: true },
  { id: 'suez67', at: [1967, 6, 6], title: 'Suezkanal geschlossen, diesmal richtig', text: 'Der Kanal ist Frontlinie. Mehrere Frachter sitzen im Bittersee fest. Niemand weiß, wie lange.', hint: 'Der Weg um das Kap lohnt große Tanker. Rechne mit Jahren, nicht mit Monaten.', tone: -1, big: true, set: { suez: true } },
  { id: 'bulk70', at: [1970, 3, 2], title: 'Rohstoffhunger in Japan', text: 'Die Hochöfen an der Bucht von Tokio laufen Tag und Nacht. Erz und Kohle kommen aus immer größeren Entfernungen.', tone: 1 },
  { id: 'kupfer71', at: [1971, 7, 16], title: 'Chile verstaatlicht seine Kupferminen', text: 'Das Parlament in Santiago stimmt ohne Gegenstimme dafür. An den Metallbörsen wird es laut.', hint: 'Kupfer zieht an, bis klar ist, wer künftig die Rechnungen schreibt.', tone: 0, fx: [['price', 'kupfer', 1.12, 260]] },
  { id: 'soja73', at: [1973, 6, 27], title: 'Amerika hält seine Sojabohnen fest', text: 'Die Ernte ist knapp, Washington stoppt die Ausfuhr. Japans Tofumacher und Europas Mastbetriebe rechnen neu.', hint: 'Ölsaaten sind für einige Monate Gold wert. Andere Anbaugebiete springen ein.', tone: 0, fx: [['price', 'oelsaat', 1.25, 130], ['demand', 'oelsaat', 1.3, 400]] },
  { id: 'oel73', at: [1973, 10, 17], title: 'Ölkrise: Die Hähne werden zugedreht', text: 'Die Förderländer drosseln ihre Lieferungen. Der Ölpreis vervierfacht sich binnen Wochen, in Deutschland bleiben sonntags die Straßen leer.', hint: 'Treibstoff wird teuer. Langsamer fahren spart viel. Neue Tanker werden bald niemandem mehr nützen.', tone: -1, big: true },
  { id: 'suez75', at: [1975, 6, 5], title: 'Nach acht Jahren: Suezkanal wieder offen', text: 'Die letzten Minen sind geräumt. Der erste Konvoi fährt unter Sirenengeheul.', hint: 'Der kurze Weg nach Asien ist zurück. Für die ganz großen Tanker ist der Kanal noch zu flach.', tone: 1, big: true, set: { suez: false } },
  { id: 'oel79', at: [1979, 2, 12], title: 'Zweiter Ölschock', text: 'Der Umsturz im Iran lässt den Ölpreis erneut steigen. In den Fjorden Norwegens rosten aufgelegte Tanker.', tone: -1, big: true },
  { id: 'krise82', at: [1982, 9, 1], title: 'Zu viele Schiffe, zu wenig Ladung', text: 'Weltweit liegen über tausend Frachter auf. Banken sind plötzlich selbst Reeder, unfreiwillig.', hint: 'Die Raten sind im Keller, gebrauchte Schiffe spottbillig. Wer jetzt Geld hat, kauft.', tone: -1, big: true },
  { id: 'golf84', at: [1984, 5, 20], title: 'Tankerkrieg im Persischen Golf', text: 'Schiffe werden beschossen, Versicherer verlangen Kriegszuschläge.', tone: -1, fx: [['rate', 'T', 1.25, 420]] },
  { id: 'oel86', at: [1986, 2, 3], title: 'Ölpreis stürzt ab', text: 'Zu viel Öl am Markt. Bunkern macht wieder Freude.', tone: 1 },
  { id: 'tanker89', at: [1989, 3, 24], title: 'Tankerunglück vor Alaska', text: 'Zehntausende Tonnen Rohöl verseuchen die Küste. Der Ruf nach sicheren Tankern wird Gesetz.', hint: 'Doppelhüllen werden Pflicht. Alte Einhüllentanker verlieren Jahr für Jahr an Wert.', tone: -1 },
  { id: 'mauer', at: [1989, 11, 10], title: 'Die Mauer ist offen', text: 'In Berlin tanzen sie auf dem Beton. Im Osten warten Häfen, die lange für sich geblieben sind.', hint: 'Die Ostseehäfen brauchen in den nächsten Jahren alles.', tone: 1, big: true, fx: [['demand', 'danzig', 1.35, 1400], ['demand', 'leningrad', 1.25, 1400], ['demand', 'luebeck', 1.3, 1400]] },
  { id: 'kuwait90', at: [1990, 8, 2], title: 'Kuwait besetzt', text: 'Der Hafen ist geschlossen, der Ölpreis springt.', tone: -1, shut: ['kuwait', 210, 'Krieg am Golf'], fx: [['fuel', '*', 1.35, 170], ['rate', 'T', 1.2, 200]] },
  { id: 'reis93', at: [1993, 11, 5], title: 'Kalter Sommer in Japan, leere Reissäcke', text: 'Zum ersten Mal seit Jahrzehnten muss das Land in großen Mengen Reis einführen. Über den Geschmack wird im Fernsehen gestritten.', hint: 'Reis ist gefragt. Wer aus Bangkok oder New Orleans kommt, wird freundlich empfangen.', tone: 1, fx: [['price', 'reis', 1.15, 330], ['demand', 'reis', 1.5, 330]] },
  { id: 'kobe95', at: [1995, 1, 17], title: 'Schweres Erdbeben in Japan', text: 'Der Hafen von Kobe ist zerstört. Yokohama übernimmt, was es kann.', tone: -1, fx: [['demand', 'yokohama', 1.4, 500]] },
  { id: 'asien97', at: [1997, 10, 24], title: 'Asienkrise', text: 'Währungen fallen, Bestellungen auch. In Bangkok stehen halbfertige Hochhäuser.', tone: -1, fx: [['rate', 'S', 0.88, 420], ['rate', 'B', 0.88, 420]] },
  { id: 'wto', at: [2001, 12, 11], title: 'China tritt der Welthandelsorganisation bei', text: 'Eine nüchterne Meldung auf Seite vier.', hint: 'In den nächsten Jahren braucht China Erz, Öl und Holz, und liefert so ziemlich alles andere.', tone: 1, big: true },
  { id: 'boom04', at: [2004, 1, 20], title: 'Schiffe knapp wie nie', text: 'Vor den Erzhäfen warten hundert Frachter. Werften sind auf Jahre ausgebucht.', tone: 1 },
  { id: 'krach08', at: [2008, 9, 16], title: 'Finanzkrise: Der Welthandel hält die Luft an', text: 'Eine New Yorker Bank fällt, und mit ihr das Vertrauen. Frachtraten verlieren in wenigen Wochen über neunzig Prozent.', hint: 'Kosten senken, Schiffe auflegen, Kredit schonen. Wer durchhält, kauft danach günstig.', tone: -1, big: true },
  { id: 'piraten', at: [2008, 11, 18], title: 'Piraten vor Somalia', text: 'Am Horn von Afrika werden Frachter gekapert. Kriegsschiffe begleiten Konvois.', tone: -1 },
  { id: 'bauxit14', at: [2014, 1, 12], title: 'Indonesien behält seine Rohstoffe', text: 'Unverarbeitetes Erz darf nicht mehr außer Landes. Chinas Hütten suchen Bauxit in Westafrika und Australien.', hint: 'Bauxit fährt jetzt weitere Wege. Das freut die Massengutfahrt.', tone: 1, fx: [['price', 'bauxit', 1.15, 400], ['demand', 'bauxit', 1.5, 500]] },
  { id: 'panama16', at: [2016, 6, 26], title: 'Neue Schleusen in Panama', text: 'Der Kanal nimmt jetzt Schiffe auf, die fast dreimal so viel tragen wie bisher.', hint: 'Schiffe bis 128.000 Tonnen passen durch den Panamakanal.', tone: 1 },
  { id: 'schwefel', at: [2020, 1, 2], title: 'Schluss mit dem Schwefel', text: 'Schiffe dürfen weltweit nur noch schwefelarmen Treibstoff verbrennen.', tone: 0 },
  { id: 'pandemie', at: [2020, 3, 16], title: 'Pandemie: Die Welt steht still', text: 'Häfen arbeiten mit Notbesetzung, Seeleute dürfen nicht von Bord. Dann bestellen alle gleichzeitig Heimtrainer.', hint: 'Erst bricht die Nachfrage ein, danach steigen Containerraten auf nie gesehene Höhen.', tone: -1, big: true, fx: [['demand', '*', 0.85, 150]] },
  { id: 'quer21', at: [2021, 3, 23], title: 'Containerriese steht quer im Suezkanal', text: 'Vierhundert Meter Schiff, zweihundert Meter Kanal. Ein sehr kleiner Bagger gräbt.', hint: 'Der Kanal ist für kurze Zeit dicht.', tone: -1, big: true, set: { suez: true } },
  { id: 'frei21', at: [2021, 3, 30], title: 'Es schwimmt!', text: 'Mit der Springtide kam der Riese frei. Der kleine Bagger bekommt Fanpost.', tone: 1, set: { suez: false } },
  { id: 'krieg22', at: [2022, 2, 24], title: 'Krieg in der Ukraine', text: 'Odessas Hafen ist geschlossen, Getreide und Energie werden knapp und teuer. Europa verhängt Sanktionen gegen Russland.', hint: 'Handel mit St. Petersburg kommt fast zum Erliegen. Getreide aus Übersee ist gefragt.', tone: -1, big: true, shut: ['odessa', 165, 'Krieg'], fx: [['price', 'getreide', 1.15, 300]] },
  { id: 'rotes23', at: [2023, 12, 18], title: 'Angriffe im Roten Meer', text: 'Reedereien schicken ihre Schiffe wieder um das Kap. Der Kanal bleibt offen, aber kaum jemand wagt sich hin.', hint: 'Bis auf Weiteres führt der Weg nach Asien um Afrika.', tone: -1, big: true, set: { suez: true } },
  { id: 'co2', at: [2024, 1, 2], title: 'CO₂ kostet jetzt auch auf See', text: 'Für jede ausgestoßene Tonne wird eine Abgabe fällig. Sie wird Jahr für Jahr steigen.', hint: 'Sparsame Schiffe und neue Antriebe rechnen sich von nun an schneller.', tone: 0 },
  { id: 'rotes26', at: [2026, 9, 1], title: 'Reedereien kehren ins Rote Meer zurück', text: 'Nach langer Ruhe fahren die ersten großen Linien wieder durch den Suezkanal.', tone: 1, set: { suez: false } },
  { id: 'gruen28', at: [2028, 5, 15], title: 'Erstes Frachtschiff fährt mit Ammoniak', text: 'Aus dem Schornstein kommt Wasserdampf. Die Fachpresse fotografiert ihn trotzdem.', hint: 'Ammoniakantriebe sind jetzt bestellbar, und der Treibstoff selbst wird zur Ladung.', tone: 1, big: true },
  { id: 'polar30', at: [2030, 7, 20], title: 'Sommerroute durch das Eis', text: 'Die Nordostpassage ist von Juli bis Oktober regelmäßig befahrbar. Darüber freut sich nicht jeder.', hint: 'Schiffe mit Eisklasse sparen im Sommer Tausende Seemeilen nach Ostasien.', tone: 0, big: true },
  { id: 'abgabe32', at: [2032, 1, 2], title: 'Weltweite Klimaabgabe für Schiffe', text: 'Nach jahrelangem Streit gilt sie überall. Wer noch Schweröl verbrennt, zahlt für den Abschied.', tone: 0 },
];
