# Große Fahrt

Reederei-Simulation für den Browser: Januar 1955, beim Skat gewinnst du ein rostiges Küstenmotorschiff samt Schulden. Bis 2035 machst du daraus eine Reederei, durch Containerzeit, Ölkrisen, gesperrte Kanäle und die Frage, was nach dem Schweröl kommt. Auf Deutsch, für Desktop und Handy, ohne Anmeldung.

**[Jetzt spielen](https://morgy93.github.io/grosse-fahrt/)**

**Umfang:** eine Kampagne über 80 Jahre, ein zweiter Einstieg als Händler, sechs Szenarien und freies Spiel. 72 Häfen, 34 Waren, acht Schiffstypen, sechs Konkurrenten.

<img src="docs/bilder/karte.jpg" alt="Seekarte mit Flotte, Käufern und Rechnung für eigene Ware" width="270"> <img src="docs/bilder/stapellauf.jpg" alt="Stapellauf eines Neubaus" width="270"> <img src="docs/bilder/see.jpg" alt="Containerschiff auf See" width="270">

## Worum es geht

Es gibt zwei Einstiege. „Neue Reederei“ beginnt 1955 klein und führt Schritt für Schritt durch alles. „Auf eigene Rechnung“ beginnt mit einem Frachter, Geld auf dem Konto und offenen Häfen: Ware kaufen, verschiffen, verkaufen.

- **Fracht fahren:** An jedem Hafen steht auf der Karte, was die Reise dorthin am Tag einbringt. Ziel anklicken, ablegen, weiter.
- **Wachsen:** Schiffe gebraucht kaufen oder auf der Werft bestellen, Kapitäne anheuern und zur Prüfung schicken. Mit jedem Patent öffnet sich ein größerer Teil der Welt.
- **Handeln:** Ware auf eigene Rechnung kaufen und dorthin bringen, wo sie gesucht wird. Die Karte zeigt zu jeder Ware die Käufer und was die Fahrt am Tag bringt. Dazu kommen Lager, Rahmenverträge und eigene Kontore.
- **Laufen lassen:** Schiffe als Tramp, auf festen Linien oder in Charter fahren lassen und sich um das Große kümmern.
- **Selbst einstellen:** Ziel, Dauer, Startkapital und Schwierigkeit sind frei wählbar, auf Wunsch bis hin zu Frachtraten, Gewinnspanne oder Pannen.
- **Durchhalten:** Frachtraten, Ölpreis und Zinsen folgen grob der Wirklichkeit. Flauten kommen bestimmt, nur nicht mit Ansage.

Neues kommt Schritt für Schritt dazu, die Prokuristin Alma Tjaden erklärt es. Alles Weitere steht im Spiel unter „Chronik“: das Handbuch und ein Verzeichnis, welcher Hafen welche Ware verkauft oder sucht und welches Schiff sie trägt.

## Bedienung

| Aktion | Maus oder Finger | Tastatur |
|---|---|---|
| Ziel wählen | Hafen oder Angebot antippen | |
| Vorschlag des Kapitäns | „So machen wir es“ | V |
| Ablegen | Knopf unten in der Tafel | Enter |
| Zeit anhalten, Tempo wählen | Knöpfe oben | Leertaste, 1 bis 3 |
| Vorspulen bis zur nächsten Order | rechter Zeitknopf | N |
| Nächstes wartendes Schiff | Liste links | Tab |
| Karte schieben, vergrößern | ziehen, Mausrad, zwei Finger | Pfeiltasten, +, −, 0 |
| Zurück, Menü | | Esc |

Gespeichert wird automatisch im Browser auf dem eigenen Gerät. Unter „Spielstände“ lässt sich eine Partie als Datei mitnehmen und auf einem anderen Gerät öffnen.

## Entwickeln

Braucht Node 24.

```bash
npm install
npm run dev      # Entwicklung mit sofortiger Anzeige
npm run check    # Typen prüfen
npm test         # Regeln der Simulation prüfen
npm run build    # Fertigen Stand nach dist/ schreiben
npm run e2e      # dist/ in Chromium, Firefox und WebKit anspielen
```

Für `npm run e2e` müssen die Browser einmal geholt werden: `npx playwright-core install chromium firefox webkit`.

| Ordner | Inhalt |
|---|---|
| `src/sim` | Rechenkern ohne Oberfläche. Gleicher Startwert, gleicher Verlauf |
| `src/sim/data` | Häfen, Seewege, Waren, Schiffstypen, Preise, Zeitgeschehen, Szenarien |
| `src/map` | Seekarte |
| `src/scene` | Schiffe, Wasser, Himmel und Werft in 3D |
| `src/audio` | Musik, Geräusche und Hafenklang, komplett im Browser erzeugt |
| `src/ui` | Oberfläche |
| `tools` | Kartendaten, Testspieler, Messungen |

Wer an den Zahlen dreht, sollte danach `npm run balance` laufen lassen. Dabei führen Testspieler mit unterschiedlichem Können ganze Reedereien durch die Jahrzehnte. Endjahr, Zahl der Partien, Modus, Schwierigkeit, Spielweisen und Startjahr lassen sich angeben, zum Beispiel `npm run balance -- 2000 6 handel normal kraemer 1995`. `tests/gleichgewicht.test.ts` schlägt an, sobald der Eigenhandel der reinen Fracht davonläuft oder hinterherhinkt.

Wer Seewege in `src/sim/data/lanes.ts` ändert, baut danach mit `npm run map` die Karte neu, denn die Kanäle werden daraus berechnet. `node tools/check-lanes.ts` meldet Strecken, die über Land führen. Alte Spielstände laufen auf dem neuen Netz weiter.

## Veröffentlichen

Jeder Push auf `main` wird geprüft, gebaut und landet nach ein paar Minuten auf GitHub Pages.

## Herkunft

Angeregt haben das Spiel die deutschen Wirtschaftssimulationen der neunziger Jahre, allen voran „Der Reeder“ von 1995. Übernommen ist daraus nichts, und mit den damaligen Entwicklern hat es nichts zu tun. Firmen und Personen sind erfunden.

- Küstenlinien: [Natural Earth](https://www.naturalearthdata.com) über [world-atlas](https://github.com/topojson/world-atlas), gemeinfrei
- 3D: [three.js](https://threejs.org), Oberfläche: [Svelte](https://svelte.dev), beide MIT-Lizenz
- Schriften: [Sofia Sans](https://github.com/lettersoup/Sofia-Sans) und [Big Shoulders](https://github.com/xotypeco/big_shoulders), SIL Open Font License

Die Lizenztexte stehen in [lizenzen.txt](public/lizenzen.txt).
