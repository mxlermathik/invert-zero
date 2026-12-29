# INVERT // ZERO

Ein vertikaler First-Person-Plattformer für Maus und Tastatur. Die festen Sektoren 01–05 haben 83 Plattformen, 16 Checkpoints inklusive Start und 21 Energieringe. Das APEX-Tor liegt 131,5 m über dem Start. Geometrien, Texturen, Markierungen, Shader, Spielklänge und die drei Instrumentalsender entstehen lokal. Für das Spiel und eigene Audiodateien ist kein Musikdienst erforderlich.

## Modi und Höhe · 28. Dezember 2026

- **SPEEDRUN (01–05)** bleibt der Standard. Layout, Physik, fünf Splits, Bestzeit und Aufzeichnung bleiben unverändert. Der Speedrun endet am APEX-Tor mit seiner Zeit- und Splitübersicht.
- **ENDLESS CLIMB** behält den gemeinsamen Einstieg, den frei wählbaren Seed, seine Checkpoints und die fortlaufende Höhenmessung. Das APEX-Tor öffnet Sektor 06.
- **DAILY CLIMB** ist der dritte Modus in Startmenü und Pause. Er beginnt ebenfalls bei 01. Das lokale Kalenderdatum bestimmt den Seed, z. B. `2026-12-27` → `20261227`. Bei der Auswahl stehen Datum und Seed zusammen. `?seed=` beeinflusst nur Endless. Ein laufender Daily behält seinen Tag über Mitternacht, auch in der Pause. Der nächste Start verwendet den neuen Tag. Gleicher Tag und gleiche Spielversion ergeben denselben Turm.
- **BREACH** ist der vierte Modus. Er endet am Ausgang von Sektor 10 mit Punkten, Abschüssen und der Zahl der geräumten und durchlaufenen Sektoren. **Endless Breach** öffnet dort Sektor 11. Beide Varianten nutzen den festen Einstieg 01–05 und ab 06 den Turm mit Seed 2026. Datum und `?seed=` beeinflussen BREACH nicht.
- Im Menü den Modus wählen und **PLAY** drücken. Geänderte Modus- oder Mutatorauswahl in der Pause mit **START RUN** ab 01 übernehmen. **Esc** verwirft die Auswahl und setzt den laufenden Versuch fort. **R** führt regulär zum Checkpoint, **F** startet neu.
- **Turm teilen.** In einem laufenden Endless Climb zeigt **Esc** den aktiven Seed, etwa [`?seed=2026`](http://127.0.0.1:5173/?seed=2026). **Copy link** kopiert die vollständige Spieladresse mit genau diesem Seed. Bei gesperrter oder fehlender Zwischenablage wird der Link zur manuellen Kopie markiert. Wer den Link öffnet, wählt im Menü **ENDLESS CLIMB**. Bei einer lokalen Adresse brauchen andere Spieler eine eigene laufende Kopie und können den Teil ab `?seed=` an ihre Spieladresse anhängen.
- Für Endless sind eine bis zehn Dezimalziffern im Bereich 0 bis 4294967295 gültig. Die Anzeige entfernt führende Nullen. Bei fehlender oder ungültiger Angabe wird einmal pro Seitenaufruf ein Seed erzeugt. Er bleibt auch nach **F** erhalten.
- **ALT** misst die Höhe relativ zum Start. **BEST ALT** zeigt den persönlichen Höhenrekord im jeweiligen Modus, bei Daily nur für den Tag des Laufs. Bei jeder vollen 100-m-Marke zeigen beide Klettermodi für 1,65 s eine goldene Meldung und spielen einen kurzen aufsteigenden Ton. Maßgeblich ist die ungerundete Laufhöhe. Fallen, regulärer Respawn und Pause lösen dieselbe Marke kein zweites Mal aus. Ein Neustart gibt alle Marken wieder frei.

### BREACH spielen

Im Menü oder in der Pause **BREACH** wählen. **Endless Breach** ist standardmäßig aus. Der Schalter gilt beim nächsten Start. Die goldenen Tore bleiben in beiden Varianten auch mit aktiven Drohnen und Stalkern offen.

- **Clear** bringt wie bisher einmalig 400 Punkte für die letzte Drohne einschließlich aller Verfolger. Dann verschwinden auch laufende Gegnergeschosse. Das HUD meldet **Air clear** und nennt die übrigen Stalker separat. Jede zerstörte Einheit zählt 100 Punkte und einen Abschuss. Stalker sind optionale Ziele.
- **Rush** bringt wie jeder abgeschlossene Sektor 250 Punkte. Überlebende Drohnen wechseln mit dir die Höhe, reagieren auf die Gravitation und schießen bei freier Sicht. Plattformen bieten Deckung. Die Gegnerzahl, das Tempo und die Schussfrequenz steigen im Endless-Lauf. Ab 36 gleichzeitig aktiven Drohnen rücken weitere Verfolger nach jedem Abschuss nach. Die Anzeige zählt sie mit.
- **Shield** hat vier Segmente. Treffer kosten ein Segment, ein neuer Sektor stellt eines wieder her. Nahkampf und Geschosse teilen sich den kurzen Schutz nach einem Treffer. Bei leerem Schild, Sturz oder **R** geht es mit vollem Schild, Energie und Fokus zum Checkpoint. Waffenwahl, Abschüsse, Verfolger und Punkte bleiben erhalten. **F** startet die aktive Variante ab 01 mit der Pulse-Pistole.
- **Inventar** unten rechts mit **1** für Pulse und **2** für Sword. **Q** oder das Mausrad wechseln direkt zum anderen Slot. Die hervorgehobene Taste und die farbige Oberkante zeigen die aktive Waffe. Beide Balken aktualisieren sich auch bei einem Wechsel. Linksklick greift an, Halten wiederholt den Angriff.
- **Pulse** trifft das erste sichtbare Ziel in Blickrichtung. Eine Drohne braucht zwei Schüsse, ein gepanzerter Stalker sechs. Die zwölf Energieeinheiten laden mit 3,2 Einheiten pro Weltsekunde nach, auch bei gezogenem Schwert. Jeder erfolgreiche Flip gibt sofort vier Einheiten zurück. Ein Flip-Cancel gibt keine zusätzliche Ladung.
- **Sword** schlägt abwechselnd von rechts und links in einem 116° breiten Kegel mit 3,8 m Reichweite. Ein Schlag kann mehrere Gegner treffen. Feste Plattformen geben Deckung. Die Klinge erledigt Drohnen mit einem Schlag und Stalker mit zwei. Treffer lösen 50 ms Hitstop, einen metallischen Ton, ein Trefferkreuz, Funken und Rückstoß aus. Jeder Schwertabschuss gibt drei Pulse-Einheiten zurück. Im Luftfokus kommen eine zweite Leuchtspur und ein kurzer Vorwärtsimpuls hinzu. Sprunghöhe, Flip und Shift-Ladung bleiben dabei erhalten.
- **Stalker** patrouillieren auf einer oder zwei festen oder beweglichen Plattformen pro Sektor. Sie folgen ihrer Plattform auch kopfüber. Die sechs Leuchten am Brustpanzer zeigen die verbleibenden Trefferpunkte. Auf derselben Plattformseite verfolgen sie dich und kündigen einen Schlag mit rotem Visier und angehobenen Armen an. Ein Treffer, Sprung oder Flip unterbricht den Angriff. Beim Sektorwechsel bleiben Stalker zurück.
- **Air focus** beginnt beim Halten der rechten Maustaste im Sprung, im freien Fall oder während der 180°-Rolle. Die Welt verlangsamt sich sanft auf ein Viertel. Die Maus bleibt direkt steuerbar. Am Boden, beim Loslassen und bei leerem Fokus kehrt das normale Tempo zurück. Der Ring ums Fadenkreuz verliert 32 Prozentpunkte pro Echtzeitsekunde und gewinnt am Boden 90 pro Sekunde zurück. Ein Abschuss im Fokus gibt sofort 18 Prozentpunkte. Zoom, Randabdunklung, ein kurzer Luftzug und ein Tiefpass auf 1.150 Hz begleiten den Effekt. Der Filter erfasst Spielklänge, Synth-Radio und lokale Dateien. Spotify und der YouTube-Iframe haben eigene Audioausgänge.

Die Werte stehen in [Tuning.ts](src/gameplay/breach/Tuning.ts). Luftfokus und Drohnen behalten `slowMoScale = 0.25`, `focusDrainRate = 0.32` und `enemySpeed = 5.8`. Der reguläre Bonus von 18 Fokus-Prozentpunkten pro Abschuss im Fokus gilt für beide Waffen. Punkte gelten nur für den aktuellen Lauf. Ranglisten, Ghosts, Mutatoren, Playtest-JSON v2 und die gespeicherten Rekorde bleiben den bisherigen Modi vorbehalten.

| Bereich | Neue Werte |
| --- | --- |
| Schwert | `swordDamage = 3`, `swordRange = 3.8` m, `swordHalfAngle = 58`°, `swordCooldown = 0.275` s |
| Treffer und Fokus | `swordTrailDuration = 0.2` s, `swordHitStop = 0.05` s, `swordKnockback = 5.2` m/s, `swordFocusImpulse = 7` m/s, `swordKillEnergyBonus = 3` |
| Stalker | `groundEnemyHealth = 6`, `groundEnemySpeed = 3.2` m/s, `groundEnemyRadius = 0.78` m, `groundEnemyHeight = 1.8` m |
| Nahkampfangriff | `groundAttackRange = 1.85` m, `groundAttackWindup = 0.38` s, `groundAttackCooldown = 1.2` s |

### Klettersektoren und Mutatoren

Ab Sektor 06 zieht der Generator acht Muster ohne Zurücklegen. Auch beim Wechsel zum nächsten Satz gibt es keine direkte Wiederholung. **Flip Slalom**, **Ring Chain**, **Moving Bridge**, **Bounce Chimney**, **Fracture Stairs** und **Apex Spiral** behalten ihre Baupläne. Hinzu kommen **Moving Fracture** mit pendelnden und festen Bruchplatten vor einem Flip-Cancel sowie **Boost Chicane** mit zwei verketteten schmalen Sprungfeldern und einem Spurwechsel per Dash. Die erweiterte Auswahl kann den Streckenverlauf älterer Seed-Links ab 06 ändern. Eine Vorschau, der aktive Sektor und höchstens zwei zurückliegende Sektoren bleiben geladen. Ältere Chunk-Geometrien werden freigegeben.

Die beiden optionalen Regeln lassen sich bei Endless und Daily vor dem Start kombinieren. Sobald eine davon aktiv ist, kennzeichnet **Unranked** den Lauf. **Run Peak** zeigt seine eigene Spitzenhöhe. Solche Versuche erscheinen für die aktuelle Sitzung separat unter **Unranked**. Reguläre Rekorde und die gespeicherte Rangliste bleiben unverändert. Speedrun ignoriert beide Regeln immer.

| Mutator | Wirkung |
| --- | --- |
| **No checkpoints** | Die Tore bleiben für die Reihenfolge erforderlich. Ein Sturz oder **R** setzt den Lauf samt Zeit, Höhe und Marken auf 01 zurück. |
| **Double dash** | Zwei Dashes nacheinander. Die Zahl am Dash-Meter zeigt die übrigen Ladungen. Beide laden 0,85 s nach dem letzten Dash, durch einen Ring oder bei einem Respawn wieder auf. |

## Arbeitsplan und Stand · 28. Dezember 2026

- [x] Audio-Mix, Hüllkurven, Bewegungsgeräusche und Oberflächen überarbeiten.
- [x] Drei austauschbare Umgebungen mit gemeinsamem Kurs und unverändertem Laufzustand bauen.
- [x] Instrumentalsender, lokale Dateien, Ducking und Bedienung integrieren.
- [x] Musikdienste anbinden, automatisierte Prüfungen und Einrichtungsanleitung ergänzen.
- [x] Aktiven Endless-Seed teilbar machen und Bild und Ton für jede 100-m-Marke gemeinsam auslösen.
- [x] Callback-Adresse im Radio und Player abgleichen, Routing in Entwicklung und Vorschau prüfen und die interne Weiterleitung für eigene Server dokumentieren.
- [x] Wind ab Sektor 06 nach Höhe und Sektortyp variieren und die Pegel offline messen.
- [x] Daily Climb und lokale Rangliste für alle drei Modi integrieren.
- [x] Tempoeffekte, Kamerawackeln und Randblitze separat schaltbar machen.
- [x] Live-Vergleich, Base64-Austausch und isolierte Gast-Ghosts für Speedrun bereitstellen.
- [x] Zwei neue Klettermuster und zwei optionale Mutatoren prüfen.
- [x] Freie Fotokamera mit ausblendbarer Bedienleiste in allen drei Umgebungen prüfen.
- [x] Reguläre Rekorde und Mutator-Versuche getrennt anzeigen, Ghost-Fehler erklären und lokale Playtests als JSON exportieren.
- [x] Fotokamera mit Tempo- und FOV-Anzeige, Effektstärken und Hinweis zur externen Radioquelle ergänzen.
- [x] Simulation und Eingabe entkoppeln, Speicherdaten und Playtest-Berichte auf v2 migrieren, Ressourcen freigeben und die [Abschlussmatrix](#abschlussmatrix) prüfen.
- [x] BREACH mit Sektoren 01–10, Endless-Schalter, Pulse-Pistole, Verfolgung, Clear-Bonus und Luftfokus integrieren und prüfen.
- [x] Beide BREACH-Varianten um Waffenwechsel, Schwert mit Fokusimpuls und gepanzerte Stalker erweitern.
- [x] Klinge, Schwungspur, Drohnen und Stalker an alle drei Welten anbinden. Moduswechsel und Bildabstände der vier Modi prüfen.
- [x] Tag, Abendrot und Nacht mit Zeit- oder Höhenkopplung, bewegtem Gras und atmosphärischen Partikeln in allen vier Modi integrieren.
- [ ] Die Freigabe über ein persönliches Premium-Konto und die Wiedergabe einer eigenen Playlist lassen sich erst nach Anmeldung durch den Kontoinhaber prüfen.

## Start

Im Projektordner startet **`npm run dev`** den lokalen Vite-Server. Öffne die im Terminal ausgegebene Adresse, standardmäßig [INVERT // ZERO auf 127.0.0.1](http://127.0.0.1:5173/), im Desktop-Browser und klicke auf **PLAY**. Der Klick aktiviert Mausfang und Ton. Bei einer frischen Kopie installiert `npm ci` zuerst die im Lockfile festgelegten Abhängigkeiten.

Für die Produktionsversion nacheinander `npm run build` und `npm run preview` ausführen. Die npm-Skripte binden an `127.0.0.1`. Bei belegtem Port probiert Vite ab [5173 in der Entwicklung](https://v7.vite.dev/config/server-options#server-port) bzw. [4173 in der Vorschau](https://v7.vite.dev/config/preview-options#preview-port) den nächsten freien Port. Für einen festen Port startet `npm run dev -- --strictPort` nur bei freiem Port 5173. Das Spiel benötigt WebGL 2. Die Oberfläche verwendet englische Spielbegriffe.

## Steuerung

| Eingabe | Aktion |
| --- | --- |
| W A S D | Laufen und Flugbahn korrigieren |
| Maus | Blickrichtung, auch kopfüber bildschirmbezogen |
| Leertaste | Springen, mit 120 ms Kulanz vor der Landung und nach dem Verlassen einer Kante |
| Umschalt | Dash in Bewegungsrichtung, im Stand nach vorn. Nach 0,85 s wieder bereit |
| E | Gravitation umkehren. Die Kamera rollt über 280 ms Weltzeit. Erneut drücken, um den Aufwärtsflip vor der Deckenlandung abzubrechen |
| Linksklick | In Speedrun, Endless Climb und Daily Climb wie E. In BREACH mit der gewählten Waffe angreifen, zum Wiederholen halten |
| Rechtsklick halten | In BREACH mit beiden Waffen in der Luft oder beim Flip den Fokus aktivieren |
| 1 / 2, Q, Mausrad | Nur im laufenden BREACH Pulse oder Sword wählen, mit Q oder dem Rad wechseln. Auch 1 und 2 auf dem Nummernblock wählen den Slot |
| R | Zum letzten Checkpoint zurückkehren. Die Zeit läuft weiter. Mit No checkpoints beginnt ein neuer Lauf |
| F | Sofort einen neuen Lauf starten |
| 1 / 2 / 3 | Neon Brutalism / Urban Park / Solar Atrium wählen, auch auf dem Nummernblock. Während eines BREACH-Laufs sind 1 und 2 für Waffen reserviert. In der Pause sind alle Szenen verfügbar |
| M | Internes Radio ein- oder ausschalten. Einen zuvor geladenen YouTube-Player schließen oder neu laden |
| Esc | Pausieren und Einstellungen öffnen oder weiterspielen |

**Erster Lauf.** Laufe in Pfeilrichtung und springe vor der Kante. Cyan markiert die Oberseite, Magenta die Unterseite. Für einen Flip halte Kurs auf die Raute. Bei `FLIP × 2` steige erst auf und drücke die Flip-Taste erneut, wenn `CANCEL NOW` erscheint. Für die großen Lücken kombiniere Sprung und Dash. Goldene Lichtsäulen markieren die Checkpoints, die in Reihenfolge aktiviert werden müssen.

Eine Landung füllt die Flip-Ladung. Blaue Ringe füllen zusätzlich den Dash und halten die Bewegung fünf Physikschritte lang an. Die Uhr läuft dabei weiter. Sprungfelder lösen beim Aufsetzen automatisch aus. Bruchplatten warnen 1,2 s und kehren nach 3 s zurück.

## Visuelles Feedback und Fotomodus

Unter **Esc → Settings** gibt es drei unabhängig gespeicherte Schalter. **Screen shake** regelt kurze Erschütterungen beim harten Aufsetzen, bei einem Bounce und beim Kollaps naher Bruchplatten. **FOV & lines** steuert die kurze Sichtfelderweiterung und die Geschwindigkeitslinien beim Dash und bei hohem Tempo. **Edge flashes** steuert die Randimpulse einschließlich des blauen Ringblitzes von 220 ms. Die Effekte nutzen die Bildzeit. Hitstop, Spielfigur, Kollisionsberechnung und Ghost-Samples bleiben davon unabhängig.

**Shake strength** und **Ring flash** lassen sich von 0 bis 100 % in Schritten von einem Prozentpunkt einstellen. Bei 0 % entfallen die Erschütterung einschließlich der kurzen vertikalen Kamerabewegung beziehungsweise nur der blaue Ringblitz. Andere Randimpulse bleiben separat über **Edge flashes** steuerbar. Bei ausgeschaltetem Hauptschalter zeigt der zugehörige Regler **Off** und behält seinen Wert für das erneute Einschalten. Die Einstellung wirkt ab dem ersten Bild nach **Resume**.

**Esc → Photo mode** öffnet eine Kopie der Kamera in der aktuellen Szene. Das Spiel bleibt in `PAUSED`. Simulation, Weltzeit, Kameraeffekte und Laufuhr stehen. Die freie Kamera verändert weder die Spielerpose noch den eingestellten FOV-Wert. Das Ziehen greift nur den Mauszeiger während der Bewegung. In der Pause bleibt Pointer Lock gelöst. **Esc** oder **Back to pause** stellt die Pausenansicht wieder her. Erst **Resume** blendet das Spiel-HUD ein und fordert den Mausfang wie gewohnt an.

| Eingabe im Fotomodus | Aktion |
| --- | --- |
| WASD, Q / E, Umschalt | Fliegen, ab- oder aufsteigen. Die Leiste zeigt das Kameratempo von 10 m/s, mit Umschalt 36 m/s. |
| Mit linker Maustaste ziehen oder Pfeiltasten | Umsehen, auch bei umgekehrter Gravitation |
| Mausrad, L | Zoomen mit FOV-Anzeige in Grad, Horizont begradigen |
| Pos1 (Home) oder **Reset camera & FOV** | Ziehen beenden und Position, Blickrichtung, Rollwinkel und Sichtfeld der Pausenkamera wiederherstellen |
| H, Esc | **Toggle HUD** blendet die Bedienleiste aus und wieder ein. Esc kehrt auch bei ausgeblendeter Leiste zur Pause zurück. |

## Tageszeit und Umgebung · 28. Dezember 2026

Unter **Esc → Environment → Day / night** zwischen **Time-based** und **Altitude-based** wählen. Das gilt sofort für den laufenden Versuch, auch in BREACH und Endless Breach. Die Auswahl bleibt bei Weltwechsel, Neustart und Neuladen erhalten. Sie ändert keine Taste und erfordert keinen neuen Lauf. Das Hauptmenü zeigt eine eigene Abendansicht.

| Kopplung | Tag | Sonnenuntergang | Nacht | Weiterer Verlauf |
| --- | --- | --- | --- | --- |
| `time-based` (Standard) | Start | 40 s | 80 s | Morgenrot bei 120 s, wieder Tag bei 160 s. Die Laufuhr beginnt beim Neustart von vorn. |
| `altitude-based` | Start bei 0 m | 65,75 m | APEX bei 131,5 m | Darüber bleibt es Nacht. Beim Abstieg kehrt das Tageslicht zurück. Sprünge, Flips und Stürze werden optisch geglättet. |

Die Zeit kommt aus `Run.timer.time`, in BREACH aus dem zugehörigen `track`. Die Höhe folgt `Run.altitude` relativ zum Start. Rekordhöhe, Vorschausektor, Kamerarolle und Position der Fotokamera haben keinen Einfluss. In Pause und Fotomodus bleiben Tageszeit, Wolken, Wind und Lichtpunkte stehen. Ein Wechsel der Kopplung zeigt direkt die zum aktuellen Lauf passende Phase.

Die Konstanten stehen in [Config.ts](src/world/atmosphere/Config.ts). `defaultMode` ist `time-based`, `cycleSeconds` ist 160, `tuftsPerMetre` ist 8 und `particleCount` ist 768. Die Höhenmarken leiten sich aus Start und Ziel des festen Kurses ab.

- **Himmel und Licht.** [DayCycle.ts](src/world/atmosphere/DayCycle.ts) berechnet gemeinsame Gewichte für Tag, Dämmerung und Nacht. [Sky.ts](src/world/atmosphere/Sky.ts) zeichnet Sonne, Mond, Sterne und Wolken auf der vorhandenen Himmelskugel. Der Shader nutzt die vorhandene Rauschtextur. [Lighting.ts](src/world/Lighting.ts) führt Hemisphärenlicht, zwei gerichtete Lichter, `FogExp2` und das Leuchten der Kanten mit. Auch Stadt, Glas, Wasser und Planet folgen der Tageszeit. Es gibt keinen zusätzlichen Bildpass, keine Schattenkarten und keinen Bloom-Filter.
- **Gras.** [Grass.ts](src/world/atmosphere/Grass.ts) setzt Gruppen aus je vier Büscheln mit sechs Halmen pro Büschel an die seitlichen Ränder aufrechter, fester Stein- und Checkpointdecks. Die Dichte gilt vor dem Aussparen der Laufspur. Markierungen, Außenkanten, Unterseiten, Pendel-, Bruch- und Sprungplatten sowie das Ziel bleiben frei. Ein einziges `InstancedMesh` enthält den festen Kurs und die geladenen Klettersektoren. Bei Sektorwechseln wird nur der variable Teil des Puffers neu belegt. Zwischen 20 und 34 m ziehen sich die Halme in die Oberfläche zurück.
- **Partikel.** [Motes.ts](src/world/atmosphere/Motes.ts) ersetzt das alte Staubfeld mit 4.200 Punkten durch 768 feste Startpositionen. Der Vertexshader versetzt sie außerhalb des sichtbaren Radius in eine neue Zelle. Pollen und nächtliche Lichtpunkte bleiben auch oberhalb von APEX sichtbar. Direkt vor der Kamera und um das Fadenkreuz blenden sie aus. Die separaten 352 Plätze für Ereignisfunken bleiben erhalten.
- **Grenzen.** Himmel, Gras und Partikel liefern keine Three.js-Raycasts. Die Darstellung liest nur die Plattformdaten. Für Bewegung, Bodenmarker, Pulse und Schwert gelten weiterhin ausschließlich die bisherigen Plattformgrenzen. Dekoration nutzt eigene Zufallsfolgen. Im regulären Bildpfad verwenden die neuen Systeme dieselben Farben, Vektoren, Uniforms und Geometriepuffer. Beim Laden von Welten und Klettersektoren werden weiterhin Ressourcen eingerichtet.

## Szenen und Ton

Im Hauptmenü stehen die drei Ziffern oben rechts zur Verfügung, in der Pause die Bildkarten unter **Environment**. Auch mitten im Sprung bleiben Position, Geschwindigkeit, Gravitation, Checkpoint, Plattformzustände, Ringe und Ghost erhalten. Die Pausenuhr bleibt beim Umschalten stehen. Die Oberkanten sind cyan, die Unterkanten magenta mit warmen Flip-Akzenten und die Checkpoints gold. Richtungspfeile und Symbole geben zusätzlich Orientierung.

| Szene | Umgebung | Schritte auf normalen Plattformen |
| --- | --- | --- |
| **1 · Neon Brutalism** | Dunkler Monolithenturm mit Stadtlichtern und gestreifter Abendsonne. Standard beim ersten Start | Kurzer, trockener Betonimpuls |
| **2 · Urban Park** | Rasendecks, gestaffelte Parkterrassen, Baumgruppen, Hecken, Bänke und Laternen über dem Wasser. Dazu Blätterrauschen und Vogelrufe | Weicher Auftritt mit Grasgeräusch |
| **3 · Solar Atrium** | Eisblauer Orbitalhafen mit hellen Metallflächen, Ringträgern, Solarpaneelen und Horizontreflexionen | Metallischer Anschlag mit kurzem Nachklang |

**BREACH in den drei Welten.** In Sektor 01 mit **2** das Schwert ziehen. Unter **Esc → Environment** die Welt wechseln und fortsetzen. Die Wahl der Waffe und ein bereits begonnener Schlag bleiben erhalten. Die weiße Schneide grenzt den farbigen Kern ab. Ein zweiter Bogen zeigt einen Schlag im Luftfokus an. Drohnen schweben mit Ringlinse und zwei Flügeln über dem Kurs. Stalker haben Beine, Bodenschatten, ein schmales Visier und eine breite Schulterpanzerung. Das rote Warnsignal vor einem Nahkampftreffer gilt in allen Welten.

| Welt | Klinge und Schwungspur / Fokusspur | Drohnen | Stalker |
| --- | --- | --- | --- |
| Neon Brutalism | Violett / Cyan | Pink mit rotrosa Leuchtring | Bernstein mit cyanfarbenem Visier |
| Urban Park | Goldorange / Mintgrün | Kupferrot mit warmem Lampenlicht | Sandstein, Bronze und Gold |
| Solar Atrium | Blau / Eisblau | Eissilber mit orangeroter Linse | Warme Panzerplatten mit hellblauem Visier |

Bruchplatten klingen in jeder Szene nach Glas. Bewegliche Plattformen und Sprungfelder behalten ihren metallischen Klang. Schritte variieren mit Geschwindigkeit und Tonhöhe. Der Flip zieht einen breiten Klang von der Mitte zu den Seiten, ein Abbruch dämpft ihn und setzt einen kurzen Gegenimpuls. Dash, Bounce, Ring, Checkpoint, Fall-Out und Ziel haben jeweils einen eigenen Anschlag, Hauptklang und Ausklang.

Alle internen Audiosignale durchlaufen einen gemeinsamen Web-Audio-Mixer mit getrennten Pegeln, kurzen Ein- und Ausblendungen, gefiltertem Stereo-Feedback-Delay, Kompressor und abschließender Pegelbegrenzung. Höhe und Geschwindigkeit beeinflussen den Wind. **Esc** blendet Wind und Umgebung aus und senkt die Effekte ab. Das Radio kann in der Pause weiterlaufen.

Ab Sektor 06 verschiebt `Atmosphere` die Filterfrequenz des Windes sanft zum Klang des aktiven Sektortyps. Über die ersten 400 Höhenmeter oberhalb des APEX-Tors kommen höchstens 90 Hz hinzu. Vorschausektoren beeinflussen den Ton nicht. Die vorhandenen Audioquellen, Pegel und Pausenblenden bleiben erhalten. Der 100-m-Ton läuft über den Effektkanal und verändert laufendes Radio-Ducking nicht.

## Radio

Öffne mit **Esc** das Feld **Radio**. Der Schalter und **M** bedienen dieselbe Einstellung. In Texteingaben sind Spielkürzel gesperrt. Der erste Druck auf Esc verlässt dann das Eingabefeld.

| Quelle | Bedienung und Verhalten |
| --- | --- |
| **Synth** | **Lo-Fi Synth Drift** mit 78 BPM startet bei **PLAY** mit 46 % Radiopegel. **Ambient Tape Pads** mit 62 BPM und **Minimal Pulse** mit 112 BPM stehen direkt zur Wahl. Alle drei Sender sind eigene, instrumentale Web-Audio-Kompositionen mit Akkorden, Bass, Tasten- oder Zupfklängen und gefiltertem Rauschen. |
| **Local** | Eine MP3-, WAV- oder OGG-Datei wählen oder auf das Feld ziehen. Der lokale Player bietet eine Zeitleiste und wiederholt die Datei. Beim Ersetzen gibt er die vorherige Objekt-URL frei. Die Datei wird weder hochgeladen noch dauerhaft gespeichert. |
| **Spotify** | **Open radio player** öffnet den eigenständigen [Premium-Player](http://127.0.0.1:5173/spotify.html) in einem separaten Tab. Eine optionale Playlist und die öffentliche Client ID werden übernommen. Dort stehen Anmeldung, Bibliothek, Mini-Player und Embed zur Verfügung. |
| **YouTube Music** | Eine Playlist-ID oder einen Link von YouTube oder YouTube Music einfügen. **Load player** lädt den sichtbaren [Playlist-Player](https://developers.google.com/youtube/player_parameters). Er bleibt beim Weiterspielen sichtbar. **Open in YouTube Music** öffnet dieselbe Liste extern, etwa bei gesperrter Einbettung. |

Die Lautstärke unter **Radio volume** betrifft Synth und lokale Dateien. Bounce, Ring, Checkpoint, Respawn und Ziel senken beide Quellen kurz ab. Überlappende Ereignisse halten die stärkste Absenkung bis zum letzten geplanten Ende. Danach steigt der Pegel weich an.

Schon die Auswahl von Spotify oder YouTube Music blendet das interne Radio aus und stoppt die interne Wiedergabe. **Internal radio muted** verweist dann auf den jeweiligen Tab oder Player. Der Hinweis folgt ausschließlich der Quellenauswahl. Das Spiel prüft weder die offenen Tabs noch Anmeldung oder Wiedergabestatus. Ein Quellenwechsel entfernt den YouTube-Player. Separate Browser-Tabs haben eine eigene Lautstärke und Wiedergabesteuerung. **M** steuert diese Tabs nicht. Pausiere extern laufende Musik dort, bevor du manuell wieder Synth oder Local auswählst.

## Spotify Premium in drei Schritten

Die [Spotify Developer Policy, Abschnitt III.2](https://developer.spotify.com/policy) schließt Spiele als Spotify-Anwendungen aus. Der Player unter `spotify.html` läuft deshalb eigenständig, auch ohne Spiel oder WebGL. Sein Tab steuert das SDK und zeigt Titel, Interpret, Albumcover und Fortschritt. Der Spielcode liest weder Tokens noch Wiedergabedaten.

1. Öffne im [Spotify Developer Dashboard](https://developer.spotify.com/dashboard) deine **eigenständige Player-App** für Web API und Web Playback SDK. Setze `VITE_SPOTIFY_CLIENT_ID` in der Build-Umgebung oder kopiere [`.env.example`](.env.example) nach `.env.local` und trage dort die öffentliche Client ID ein. Starte Vite danach neu oder erstelle den Build erneut. Ohne diesen Wert bleibt das Feld zunächst leer. Eine eigene ID kannst du auch unter **Connection settings** oder im Radiofeld eingeben. **Reset** löscht die Browserauswahl und stellt den Wert aus dem Build wieder her. Ohne ID bleibt die Anmeldung deaktiviert. **Load embed** funktioniert auch ohne ID. [Vite liefert die verwendeten VITE-Werte im Browser aus](https://vite.dev/guide/env-and-mode). Trage dort und in den Eingabefeldern niemals ein Client Secret oder Token ein.
2. Trage für den lokalen Standard unter **Settings → Redirect URIs** exakt **`http://127.0.0.1:5173/callback`** ein, wähle **Add** und speichere mit **Save**. Bei einem anderen Host gelten die unten beschriebenen [Vorgaben für die Rücksprungadresse](https://developer.spotify.com/documentation/web-api/concepts/redirect_uri). Falls ein anderes Konto die App im Entwicklungsmodus nutzt, prüfe die [Zugriffsliste unter User Management](https://developer.spotify.com/documentation/web-api/concepts/user-management).
3. Starte `npm run dev`, öffne `/spotify.html` am ausgegebenen Ursprung ([Standardadresse](http://127.0.0.1:5173/spotify.html)) und wähle **Connect Spotify**. Melde dich auf der Spotify-Seite mit deinem berechtigten Premium-Konto an und bestätige den Zugriff. Sobald das Gerät tatsächlich bereit ist, wähle eine eigene Playlist oder füge eine Playlist-URL, Spotify-URI oder ID ein und drücke **Play playlist**.

**Bedienung.** Das Gerät heißt **INVERT // ZERO Radio**. Play/Pause, Vor/Zurück, Position, Shuffle und Lautstärke richten sich an dieses Gerät. Der Titel verlinkt auf Spotify. In unterstützten Browsern verschiebt **Mini player** dieselben Bedienelemente in ein [Bild-in-Bild-Fenster](https://developer.chrome.com/docs/web-platform/document-picture-in-picture). Schließen bringt sie in den ursprünglichen Tab zurück. Das unveränderte weiße Spotify-Logo im Player stammt aus den [offiziellen Markenressourcen](https://developer.spotify.com/documentation/design).

**Bei Problemen.** Ohne Anmeldung oder bei deaktivierter geschützter Wiedergabe steht **Load embed** für eine gültige Playlist zur Verfügung. Bei einem SDK-Fehler öffnet der Player die eingebettete Ansicht, sofern eine Liste ausgewählt ist. Spotify entscheidet über den verfügbaren Umfang der Wiedergabe.

### Spotify-Rückkehr und abweichende Adressen

- **Host und Port.** Das Radiofeld und **Connection settings** zeigen dieselbe Adresse, die der Player anfordert. Sie besteht aus dem tatsächlichen `location.origin` und `/callback`, etwa `http://127.0.0.1:5174/callback` oder `http://127.0.0.1:4173/callback`. Für HTTP akzeptiert der Player nur `127.0.0.1` und `[::1]`. Für andere Hosts ist HTTPS erforderlich. Bei `localhost` bleibt die Anmeldung deaktiviert.
- **Dashboard und Sitzung.** Die Rücksprungadresse muss mit der Registrierung übereinstimmen, einschließlich des Pfads `/callback` ohne abschließenden Schrägstrich. [Spotify erlaubt bei Loopback und PKCE einen anderen Port](https://developer.spotify.com/documentation/web-api/concepts/redirect_uri). Die Loopback-Adresse wird im Dashboard mit Port eingetragen. Während einer Anmeldung müssen Tab, Protokoll, Host und Port gleich bleiben. Der Player prüft die vollständige Rücksprungadresse. Bei einem Wechsel den Vorgang am neuen Ursprung erneut starten.
- **Server.** Für eine Browsernavigation auf `/callback` liefern Vite-Dev und Vite-Preview über [`appType: 'spa'`](https://v7.vite.dev/config/shared-options#apptype) intern `index.html` mit HTTP 200. Auf einem eigenen Server die App im Webroot bereitstellen und `/callback` intern auf `/index.html` umschreiben. Adresse und Query müssen im Browser erhalten bleiben. Ein HTTP-Redirect auf `/` würde den Rückweg verändern. `/spotify.html` bleibt ein eigener HTML-Einstieg.
- **Browser.** `src/entry.ts` erkennt `/callback`, außerdem `code` oder die Kombination `error` und `state` in der Query. Vor dem Spielimport bereinigt der Einstieg die Adresse und wechselt mit `location.replace` zu `/spotify.html#oauth=…` am selben Ursprung. Das temporäre Fragment entfällt bei der Serveranfrage. Der Player entfernt es vor der Prüfung. Eine reine Seed-URL startet regulär das Spiel. Bei fehlendem oder ungültigem Statuswert erfolgt kein Tokenabruf.

**Anmeldung und Datenschutz.** Der [Authorization Code Flow mit PKCE](https://developer.spotify.com/documentation/web-api/tutorials/code-pkce-flow) nutzt Web Crypto, S256 und einen einmal gültigen, zufälligen Statuswert mit zehn Minuten Gültigkeit. Ein fehlender, doppelter, abgelaufener oder falscher Wert bricht vor dem Tokenabruf ab. Der Player bereinigt die URL, speichert Zugriffs- und Erneuerungstoken in der Tab-Sitzung und [erneuert sie](https://developer.spotify.com/documentation/web-api/tutorials/refreshing-tokens) bei Bedarf. **Disconnect** löscht die lokale Sitzung. Die Freigabe selbst lässt sich im [Spotify-Konto](https://www.spotify.com/account/apps/) widerrufen. Kein Client Secret und kein eigenes Backend erforderlich.

**Vor einer Veröffentlichung** die Zulässigkeit des Players nach der [Spotify Developer Policy](https://developer.spotify.com/policy) klären. Der separate Tab allein belegt keine Freigabe. HTTPS verwenden und für `/callback` die Query mit Code und Statuswert aus Server-, Proxy- und Analyselogs ausschließen. Skripte desselben Ursprungs können im Player-Tab auf `sessionStorage` zugreifen. Lade dort nur vertrauenswürdige Skripte.

Die sieben angeforderten Berechtigungen sind `streaming`, `user-read-email`, `user-read-private`, `user-read-playback-state`, `user-modify-playback-state`, `playlist-read-private` und `playlist-read-collaborative`.

## Kurs und Meilensteine

| Sektor | Plattformen | Starthöhe | Schwerpunkt |
| --- | ---: | ---: | --- |
| 01 // INITIATION | 14 | 0,00 | Sichere Sprünge, erster Deckenlauf |
| 02 // INVERSION | 16 | 14,25 | Verkettete Flips und Ringe |
| 03 // MOMENTUM | 17 | 36,65 | Beschleunigung, Pendelplattformen und Dash |
| 04 // FRACTURE | 18 | 61,65 | Bruchplatten und gezielte Flip-Cancels |
| 05 // APEX | 18 | 94,90 | Kombinationsfolge und animiertes Zieltor |

- [x] Fester Spieltakt, Eingaben, Zustände und persistente Einstellungen
- [x] Beidseitige Landungen, Kollisionen, Bewegung und Plattformverhalten
- [x] Deterministischer Kurs, Checkpoints, Zeitmessung und Bestlauf-Ghost
- [x] Welt, eigenes Licht- und Partikelsystem, prozeduraler Ton
- [x] Startbild, HUD, Pause, Einstellungen und Zielauswertung
- [x] Produktionsbuild, Physiktests, Smoke-Test und vollständiger Browserlauf

## Architektur

| Bereich | Schnittstelle und Verantwortung |
| --- | --- |
| `src/entry.ts`, `src/main.ts` | `entry` leitet den OAuth-Callback vor dem Laden von Three.js zum separaten Player. `launch(life, failed)` verbindet einmalig Eingabe, Zustandsautomat, Lauf, Welt, HUD und Ton. `StateMachine` steuert MENU, PLAYING, PAUSED und FINISHED. |
| `src/core/Simulation.ts`, `GameLoop.ts`, `InputBuffer.ts`, `InputManager.ts` | `Simulation` definiert 120 Hz, `STEP`, Steuerwerte und Oberflächen. Der DOM-Adapter erfasst Eingaben mit monotoner Zeit. `take(until, frozen)` liefert eine wiederverwendete Ansicht bis zur exklusiven Schrittgrenze. Der Akkumulator verwirft ungültige Deltas und begrenzt das Nachholen auf 250 ms bzw. 30 Schritte. |
| `src/gameplay/` | `Run.tick(controls)` berechnet Gravitation, Kollisionen, Plattformen, Energieringe, Checkpoints, Uhr und Ghost. Kollisionsteilschritte bleiben höchstens 0,14 Einheiten lang. Bei einem Sturz liefert der Tick ein `FallOut` mit Modus, Sektor und der Höhe vor dem Reset. `EventBus` verteilt die Effekte unabhängig von den Sitzungszählern. |
| `src/gameplay/breach/` | `BreachRun` nutzt eine eigene `Run`-Instanz außerhalb von `RunSession`. Nur im aktiven BREACH übergibt `InputManager` die Waffenbefehle an `BreachButtons`. `Inventory` verwaltet `Pulse` und `Sword`. `Combat` bündelt Deckung und Treffereffekte. `GroundStalkers` nutzt die aktuelle Route und lokale Positionen auf den Plattformen. `FocusClock` sammelt skalierte Zeit für unveränderte 120-Hz-Schritte. Während der sechs Echtzeitschritte Schwert-Hitstop bleiben Bewegungsaktionen gepuffert, Mausblick und Waffenwahl direkt steuerbar. |
| `World.ts`, `BreachView.ts`, `BreachEnemies.ts` | `World` erzeugt die Ansicht beim ersten BREACH-Start, trennt sie beim Verlassen vollständig vom Szenenbaum und verwendet sie beim nächsten Start wieder. Die Gegner teilen zehn feste Instanzgruppen für bis zu 36 Drohnen und zwei Stalker. Pro Bild ändern sich Matrizen, Instanzfarben und Anzahl. Projektile, Schussbahnen und Funken haben feste Puffer. Beim Schließen gibt `SceneHost` auch die abgehängten Ressourcen einmalig frei. |
| `Textures.ts`, `Park.ts`, `Solar.ts`, `BreachMaterials.ts`, `SwordView.ts` | Die Umgebungen und die Ausrüstung beziehen gemeinsame Farbwerte aus `Textures.ts`. Die Ansicht nutzt eigene Kopien der Metall- und Lichtmaterialien. Ein Weltwechsel aktualisiert Farben, Eigenleuchten und Shader-Uniforms der bestehenden Modelle. Klinge und Schwungspur teilen sich die Kernfarbe. Die Ausrichtung der Spitze folgt dem Bogen im aktuellen Sichtfeld. Reichweite, Trefferkegel, Schaden und KI sind von dieser Projektion unabhängig. |
| `BreachHud.ts`, `BreachAudio.ts` | Der Fotomodus blendet beide Waffen und die Spur aus. Das HUD zeigt beide Slots, Fokus, Schild, Punkte und die Gegnerzahlen. Der Tiefpass liegt vor dem gemeinsamen Limiter. Beim Verlassen stellt der Audiomixer die direkten Verbindungen wieder her. |
| `src/core/RunSession.ts`, `Playtest.ts` | `start` zählt den verbindlichen Start. `tick` verarbeitet Sturz und Ziel je einmal. `respawn` verarbeitet manuelle Rücksetzungen. `flush` übergibt höhere Ranglistenwerte an `SaveSystem` und Mutator-Versuche an die nur im Speicher geführte Sitzung. |
| `src/core/SaveSystem.ts`, `Leaderboard.ts` | `Leaderboard` sortiert und begrenzt gültige Rekorde. Änderungen lösen einen gemeinsamen Schreibvorgang über `SaveSystem` aus. `Settings`, `Storage`, `ScoreSchema`, `SaveSchema` und `PlaytestSchema` kapseln Eingabeprüfung, Migration und Speicherzugriff. |
| `src/world/` | `ProceduralCourseGenerator`, `EndlessGenerator` und `EndlessClimb` liefern die Kursdaten. Der Generator verwendet `core/Random` unabhängig vom Texturaufbau. `World.draw` erhält die Spielphase, Bildzeit, Interpolation, den aktiven Ghost und optional die Fotokamera. `SceneHost` verschiebt den gemeinsamen Kurs und gibt nur die ersetzte Umgebung frei. |
| `src/ui/` | `Interface` aktualisiert Spielwerte nach Physikschritten und projiziert die Route pro Bild. `ModePicker` hält die Vorauswahl bis zum Start getrennt. `RecordsPanel` prüft und konvertiert lokale Berichte. `GhostPanel`, `SeedShare`, `PhotoMode` und `RadioPanel` verwalten die jeweiligen Ansichten. |
| `src/audio/` | `ProceduralAudioEngine` besitzt einen Audiographen pro Spielseite. `Mixer`, `Voices`, `Effects` und `Atmosphere` erzeugen und beenden die Spielklänge. `Radio` verwaltet Synthese, Dateiwiedergabe und ausblendende Quellen. `Sequencer` plant über die Audiouhr. Der YouTube-Player bleibt ein sichtbarer, entfernbarer Iframe. |
| `src/audio/spotify/` | Nur der separate Player verwendet `Auth`, `Api`, `Sdk`, `PlayerPage` und `MiniPlayer`. Das Spiel teilt lediglich die öffentliche Konfiguration und den Playlist-Parser. Pro Gerät werden SDK-Listener und Zeitlimits freigegeben. Abgebrochene Anfragen dürfen weder Gerät noch Sitzung erneut aktivieren. |

### Grenzen zwischen Läufen und Bildern

- Die Menüvorschau startet keine Sitzungsauswertung. Bei **PLAY**, **START RUN** und **F** legt der Lauf seine Regeln und seinen Seed fest. Neue Läufe verwerfen Restzeit und alte Aktionsflanken. Gehaltene Bewegung bleibt bei **F** im Spiel erhalten. Die fünf Hitstop-Schritte lassen die Uhr weiterlaufen und puffern Aktionen.
- **R** und die Schaltfläche für den Respawn stellen den aktiven Checkpoint mit Blickrichtung, Gravitation und Ladungen wieder her. Reguläre Respawns behalten Uhr, Splits und Spitzenhöhe. Mit **No checkpoints** beginnt ein neuer Versuch. Ortswechsel im Speedrun markieren einen Schnitt in der Ghost-Aufnahme.
- `MotionFeedback`, `FreeCamera` und Partikel verwenden die Bildzeit. Das HUD und die Bodenmarkierung vermeiden doppelte Abfragen zwischen Physikschritten. Der Ghost-Puffer wächst bei Bedarf. Das Format bleibt bei elf Byte je Sample und 20 Hz.
- `core/Lifetime` beendet Listener und gibt abhängige Ressourcen in umgekehrter Reihenfolge frei. Bei `pagehide` mit Seiten-Cache pausieren Schleife und Ton. `pageshow` startet sie einmalig wieder. Der endgültige Seitenwechsel, ein Modulwechsel in der Entwicklung und fatale Bildfehler lösen den Abbau aus.
- `core/Diagnostics` protokolliert Fehlerbereich, Fehlerklasse, Codepositionen und Paketversion. Eine gültige optionale `VITE_COMMIT_SHA` ergänzt bis zu zwölf Hex-Zeichen. Die Protokolle enthalten keine ungefilterten Ausnahmeinhalte oder URL-Parameter. Der vorliegende Arbeitsordner enthält keine Git-Metadaten.


## Speedrun und Ghost-Austausch

Die Uhr zählt Physikschritte. Sektor-Splits sind kumulativ, die Tabelle zeigt zusätzlich die einzelne Sektorzeit. Das Delta vergleicht denselben abgeschlossenen Split mit dem bisherigen Bestlauf. Negative Deltas sind grün, positive rot.

**Ghost & live gap** blendet Ghost und Balken gemeinsam ein oder aus. Der Balken unter der Uhr vergleicht die aktuelle Position mit der Ghost-Position zur gleichen Laufzeit. Dazu werden beide auf den Streckenverlauf projiziert. Die Höhe unterscheidet übereinanderliegende Windungen. Grün rechts bedeutet Vorsprung, Rot links Rückstand. Innerhalb von 25 cm gilt Gleichstand. Der Balken ist eine Näherung zwischen den exakten Splits. **PB** bezeichnet den persönlichen Bestlauf, **Guest** eine eingefügte Aufnahme.

1. In der Pause oder am Ziel **Share ghost → Copy my PB** wählen. Kopiert wird die vollständige Base64-Aufnahme des eigenen Bestlaufs. Falls der Browser das Kopieren blockiert, wird der Text für die manuelle Kopie markiert.
2. Zum Mitfahren den String ins Textfeld einsetzen und **Use guest** wählen. Das aktiviert die Wiedergabe im Speedrun. **Remove guest** wählt wieder den eigenen Ghost. Ein Gast bleibt bis zum Entfernen oder Neuladen im Arbeitsspeicher. Eigene Zeiten, Splits, Ghost und Rangliste bleiben beim Import unberührt.
3. Der Import prüft Größe, Base64-Kodierung, elf Byte je Sample, gültige Flags, Winkel, Positionen, Start, plausible Bewegung und Respawns, Checkpoint-Reihenfolge und Zielnähe. Unvollständige oder unplausible Daten werden abgelehnt. Die Prüfung belegt keine Urheberschaft. Der Recorder erfasst weiterhin 20-mal pro Sekunde Position in Zentimetern, Gier- und Nickwinkel, Gravitation und Respawn-Markierung. Ein Respawn unterbricht die Interpolation.

Bei leerer Eingabe, beschädigtem Base64, zu langen Aufnahmen, unvollständiger Strecke oder einem mit 01–05 inkompatiblen Lauf nennt der Dialog den Grund und gibt einen Hinweis zur Korrektur. Das Feld erhält den Fokus. Ein bereits aktiver Gast bleibt beim fehlgeschlagenen Import ausgewählt.

## Lokale Rangliste und Speicher-Keys

Im Menü öffnet das Pokalfeld **Local records** die Tabelle, in der Pause **Records**. Die schnellsten fünf abgeschlossenen Speedruns stehen in aufsteigender Reihenfolge. Die fünf höchsten Endless-Versuche stehen mit ihrem Seed in absteigender Reihenfolge. Eine Pause, ein höherer Zwischenstand oder ein regulärer Respawn erzeugt keine weitere Zeile desselben Versuchs. Neue Versuche dürfen denselben Seed haben. Daily zeigt den besten Wert für den jeweiligen lokalen Tag. Alle Vergleiche verwenden ungerundete Werte.

**Ranked · No mutators** umfasst die regulären Zeiten und Höhen einschließlich des bisherigen Tagesrekords. Unter **Unranked** stehen die letzten fünf Mutator-Versuche mit positiver Höhe aus dieser Sitzung, neuester zuerst. Jede Zeile nennt den Modus, das Datum oder den Seed, die erreichte Spitzenhöhe und die beim Start aktiven Regeln. Eine geänderte Auswahl in der Pause lässt frühere Einträge unberührt.

| Speicherort | Inhalt |
| --- | --- |
| `localStorage` · `invert-zero.records.v2` | `version: 2` und separat `courseVersion: 1`. `best` enthält Zeit, fünf streng steigende kumulative Splits und den Base64-Ghost oder ist `null`. `heights` enthält Speedrun- und Endless-Höhen. `leaderboard` enthält nur `speedrun`, `endless` und `daily`. |
| `localStorage` · `invert-zero.settings` | Beim nächsten Speichern erhält der bestehende Schlüssel `version: 2`. Maus, FOV, Masterpegel, Kopfwippen, Ghost, Szene, `cycleMode`, Radiowahl und Effektregler werden einzeln validiert. Fehlende oder ungültige Tageszeitkopplung fällt auf `time-based` zurück. Alte Einstellungen ohne Intensitäten erhalten 100 % bei unverändertem Schalterstatus. |
| `localStorage` · `invert-zero.youtube.playlist` und `invert-zero.spotify.client` | Gültige YouTube-ID und abweichende öffentliche Spotify Client ID. |
| `sessionStorage` · `invert-zero.spotify.pkce`, `invert-zero.spotify.session` und `invert-zero.spotify.selection` | Anmeldevorgang, Sitzung und vorübergehende Playlist-Auswahl des eigenständigen Players. |

**Migration.** Beim ersten Laden ohne v2 liest das Spiel `invert-zero.run.v1`, `invert-zero.leaderboard.v1`, `invert-zero.altitude.speedrun` und `invert-zero.altitude.endless` unabhängig voneinander. Eine fehlende persönliche Bestzeit in der Tabelle wird einmal ergänzt. Eine Höhe ohne bekannten Seed bleibt als Höhenrekord erhalten. Unbrauchbare Zeilen werden gemeldet und verworfen. Ein beschädigter Ghost lässt gültige Splits bestehen. Ein gültiger v2-Datensatz hat danach Vorrang. Unbekannte Versionen und unlesbare v2-Daten sind vor automatischem Überschreiben geschützt.

**Schreiben.** Zeit, Ghost, Höhen und Ranglisten werden vorab serialisiert und gemeinsam mit einem `setItem` gespeichert. Schlägt das Schreiben wegen der Speicherquote fehl, darf nur eine neue Bestzeit mit leerem Ghost erneut geschrieben werden. Die volle Aufnahme bleibt in dieser Sitzung verfügbar. Misslingen beide Versuche, bleibt der vorherige Speichereintrag erhalten. Die unabhängigen Einstellungen verwenden einen eigenen Schreibvorgang. Bei gesperrtem Speicher bleiben Spiel und Export verfügbar. Diagnosen nennen nur Schlüssel und Fehlerkategorie.

**Zurücksetzen.** Zwei Klicks auf **Reset times & PB ghost** löschen den Speedrun-Bestlauf samt seinen fünf Ranglistenzeiten. Nach erfolgreicher Speicherung werden auch die alten Zeitfelder bereinigt, damit eine spätere Migration sie nicht wiederherstellt. Einstellungen und Kletterrekorde bleiben bestehen. Gast-Ghost, Fotokamera, lokale Audiodateien, Mutatoren und Sitzungszähler gehören nicht zum Spielstand.

### Lokale Playtest-Berichte in JSON v2

**Esc → Export playtest JSON** lädt `invert-zero-playtest.json` aus dem Arbeitsspeicher. **Local records → Import report** prüft eine v1- oder v2-Datei bis 4 MiB. **Download v2** speichert den geprüften Bericht als `invert-zero-playtest-v2.json`. Die Vorschau verändert weder die aktive Sitzung noch eigene Rekorde. Fehlerhafte Berichte werden abgewiesen. Es gibt keine Übertragung an einen Server.

| Feld | Bedeutung |
| --- | --- |
| `version` | Aktuell `2`. Beispiel für die alte Struktur in [playtest-v1.json](src/core/fixtures/playtest-v1.json). |
| `leaderboard.ranked` | Top fünf Speedruns in Sekunden, Top fünf Endless-Höhen mit uint32-Seed und alle Tagesbestwerte je gültigem `YYYYMMDD`. Auch frühere Sitzungen können dort vertreten sein. |
| `session.modesPlayed` | Eindeutige Modi in der Reihenfolge des ersten Starts. Ein Lauf ohne Fall-Out, Rekord oder positive Höhe zählt. Vorschau, Pause, Fortsetzen und verworfene Auswahl zählen nicht. |
| `session.runsStarted` | Anzahl gestarteter Versuche pro Modus einschließlich Neustarts. Bei einer v1-Konvertierung steht hier `null`, da v1 keine vollständigen Laufzahlen aufgezeichnet hat. |
| `session.respawns` | Manuelle Rücksetzungen und automatische Fall-Outs. **F** ist ausschließlich ein Neustart. Ein Respawn mit **No checkpoints** zählt zusätzlich als neuer Versuch. |
| `session.fallOutCount`, `session.fallOuts` | Gesamtzahl und letzte 100 Stürze mit Modus, Sektor ab 1 und letzter gültiger Höhe vor dem auslösenden Schritt. Negative Höhen sind möglich. Die Ausgabe rundet auf 0,1 m. |
| `session.unranked` | Letzte fünf Mutator-Versuche mit positiver Spitzenhöhe samt Modus, Seed und tatsächlich aktiven Regeln. In v1 standen diese Einträge in `leaderboard.unranked`. |

Bei v1 ergänzt der Import fehlende Modi nur aus dokumentierten Stürzen und Mutator-Versuchen. Ein historischer Ranglistenwert allein belegt keinen Start in der exportierten Sitzung. Vollständig fehlende Versuche sind rückwirkend nicht rekonstruierbar. Ein Neuladen beginnt eine neue Sitzung. Beide Richtungen verwenden dieselbe Positivliste und schließen Ghost-Daten, Geräteeinstellungen, URLs, Kontodaten, Tokens und Dateinamen aus.


## Abschlussmatrix

### Atmosphären-Upgrade · 28. Dezember 2026

Die [Tuning-Konstanten und Bedienung](#tageszeit-und-umgebung--28-dezember-2026) gelten für alle vier Modi und drei Welten. [Config.ts](src/world/atmosphere/Config.ts) legt 160 Sekunden pro Zyklus, 8 Grasbüschel pro Meter vor dem Aussparen der Laufspur und 768 atmosphärische Partikel fest. Standard ist `time-based`. Unter **Esc → Environment → Day / night** lässt sich `altitude-based` wählen.

| Prüfung | Protokolliertes Ergebnis |
| --- | --- |
| Typecheck, Lint, Build | Bestanden. 97 Produktionsmodule ohne Importzyklus und 109 von Vite verarbeitete Module. |
| `npm test` | **335/335 Tests in 29 Dateien** bestanden. Die acht neuen Tests umfassen unter anderem Übergänge, Beleuchtung, unveränderte Plattformgrenzen, Raycast-Ausschluss und Pufferwiederverwendung über 32 Sektorwechsel. |
| `npm run test:atmosphere` | Vollständiger Zeitzyklus, übereinstimmende WebGL-Werte für Himmel, Gras und Partikel in allen drei Welten, Wechsel in der Pause, Speicherung und 320-px-Ansicht bestanden. **Alle vier APEX-Höhenläufe** mit Tag am Start, Sunset in Sektor 04 und Nacht am Ziel bestanden. |
| `npm run test:race` | Vollständiger Referenzlauf in **84,85 s**. Alle **5 Splits** und der komplette Ghost mit **1.698 Samples** stimmten überein. Der zweite Lauf behielt die Bestzeit bei. Bei einer späteren Wiederholung lief die Screenshot-Aufnahme nach Plattform 51 in ein 30-s-Timeout. Diese Wiederholung blieb unvollständig. |
| `npm run test:climb`, `npm run test:breach` | Endless und Daily erreichten Sektor 14 mit Spitzenhöhen von 284,1 m und 287,6 m. BREACH erreichte alle zehn Ausgänge, Endless Breach Sektor 11. Waffen, Fokus, Stalker, Weltwechsel und Rekordtrennung bestanden. |
| Smoke, Hardening, Audio und SDK | Bestanden. Stabile WebGL-Ressourcenzahlen bei wiederholtem Weltwechsel. Keine Änderung an Spielphysik, Eingabe, Seed, Ghost-Format oder Kampfcode. |

**Bildzeiten.** Die Messung mit `npm run test:frames` erfolgte im Produktionsbuild auf einer RTX 5060 Laptop GPU bei 1920 × 1080. Nach 60 Aufwärmintervallen je Modus lagen die Mittelwerte bei rund **199–240 FPS**. Von 4.800 Bildintervallen lagen vier über 16,7 ms und keines über 33,4 ms.

| Modus | Mittlere FPS | 99. Perzentil | Maximum |
| --- | ---: | ---: | ---: |
| Speedrun | 239,8 | 4,3 ms | 8,5 ms |
| Endless Climb | 227,5 | 8,4 ms | 12,5 ms |
| Daily Climb | 213,0 | 8,4 ms | 29,1 ms |
| BREACH | 198,8 | 8,5 ms | 20,8 ms |

Die Messung stammt aus dem Zwischenstand vor der letzten Anpassung der Grasverteilung und der Himmelskörper. Für den Endstand liegt keine separate FPS-Messung vor. Die lokalen Protokolle stehen unter `.cache/qa/atmosphere-*.log`. Die vier Vite-Hilfsserver für die Referenzeingaben überspringen den ungenutzten Client-Scan, der beim Schließen des Servers noch laufen konnte. Die Browserprüfungen verwenden weiterhin den Produktionsbuild.

| Status | Dateien |
| --- | --- |
| Neu | `src/world/atmosphere/` mit `Config.ts`, `DayCycle.ts`, `Sky.ts`, `Grass.ts`, `Motes.ts`, `Atmosphere.test.ts` sowie `scripts/atmosphere.mjs` |
| Geändert · Rendering | `src/world/` mit `World.ts`, `Environment.ts`, `Lighting.ts`, `Shaders.ts`, `Glazing.ts`, `Park.ts`, `Solar.ts`, `CourseView.ts`, `Particles.ts`, `Textures.ts` |
| Geändert · Einstellungen und Oberfläche | `index.html`, `src/core/Settings.ts`, `src/ui/Interface.ts`, `src/ui/radio.css` |
| Geändert · Prüfungen und Dokumentation | `package.json`, `scripts/breach.mjs`, `scripts/climb.mjs`, `scripts/daily.mjs`, `scripts/race.mjs`, `PROJECT_STATE.md` |
| Entfernt | `src/world/DayEnvironment.ts`. Die drei Welten nutzen jetzt den gemeinsamen Himmel in `Sky.ts` und die Szenenverwaltung in `Environment.ts`. |

### BREACH mit Inventar, Stalkern und Weltwechsel · 28. Dezember 2026

| Prüfung | Ergebnis |
| --- | --- |
| `npm run typecheck`, `npm run lint`, `npm run build` | Alle drei bestanden. 93 Produktionsmodule ohne Importzyklus. Vite hat 105 Module verarbeitet. |
| `npm test` | 327 von 327 Tests in 28 Dateien bestanden. Davon 32 in sieben BREACH-Dateien, darunter 15 für Inventar, Schwert und Stalker sowie vier in `src/world/BreachView.test.ts` für Farben, Wiederverwendung, Bodenbindung und Sichtfeld. Beide Schlagrichtungen einschließlich Fokusspur bleiben bei 66° und Seitenverhältnissen von 320 × 880 bis 16∶9 im Bild. |
| `npm run test:breach` | Beide Browserprüfungen bestanden. `scripts/breach.mjs` prüft 1, 2, Q, beide Radrichtungen, HUD, Fokus mit beiden Waffen, zwei Schwerttreffer pro Stalker und Erhalt des Slots am Checkpoint. Rush erreichte ohne Abschuss mit 2.500 Punkten das zehnte Tor, Endless den Sektor 11. Die gespeicherten Rekorde blieben gleich. `scripts/breach-worlds.mjs` vergleicht dieselbe Begegnung mit zwei Drohnen und zwei Stalkern in allen drei Welten, auch während eines Schlags. Zusätzliche Aufnahme bei 320 × 640. |
| `npm run test:race` | Zwei Läufe mit 84,85 s und 85,35 s. Alle fünf Splits und der vollständige Ghost des Bestlaufs mit 1.698 Stichproben entsprachen der Referenz. Die zweite Fahrt behielt die erste Bestzeit bei. Gast-Ghost, Zwischenablage und Rekordtrennung bestanden. |
| `npm run test:climb` | Endless mit Seed 2026 und Daily mit Datum 27.12.2026 erreichten jeweils Sektor 14. Gespeicherte Höhen 284,1 m und 287,6 m. Tageswechsel, Moduswechsel, Mutatoren, Fotokamera und Eingaben bestanden. |
| `npm run smoke`, `npm run test:hardening`, `npm run test:audio`, `npm run test:sdk` | Alle vier bestanden. Stabile WebGL-Ressourcenzahlen nach wiederholten Weltwechseln, Speicher- und Lebenszyklusprüfungen, sieben BREACH-Klänge einschließlich Schwung und Treffer, Fokusfilter und lokale SDK-Fehlerpfade geprüft. |
| Bildvergleich mit dem gesicherten Build vor der Weltanpassung | Beim Sprung mit denselben Eingaben und fester Uhr waren unter SwiftShader alle neun WebGL-Bilder der drei bisherigen Modi in allen drei Welten pixelgleich. Szenentasten, Linksklick-Flip, Uhr und Gravitation stimmten ebenfalls überein. Auf der RTX gab es kleine Pixelabweichungen, auch bei Wiederholungen des Ausgangsstands. |
| `npm run test:frames` | Die Messung im Produktionsbuild und die getrennte Prüfung der Modusgrenzen sind unten dokumentiert. |

`scripts/breach-frames.mjs` verwendet über `scripts/browser.mjs` die lokale Grafikbeschleunigung. Die regulären Browserprüfungen verwenden weiterhin SwiftShader. Der Produktionsbuild lief in Chrome auf einer GeForce RTX 5060 Laptop GPU bei 1920 × 1080. Pro Modus folgt auf 60 Aufwärmintervalle eine Stichprobe von 1.200 echten `requestAnimationFrame`-Abständen mit Blickbewegung und Sprüngen, in BREACH zusätzlich mit Angriffen und Waffenwechseln.

| Modus | Bilder/s im Mittel | 95. Perzentil | 99. Perzentil | Größter Abstand | Über 16,7 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Speedrun | 235,7 | 4,3 ms | 8,3 ms | 12,5 ms | 0 |
| Endless Climb | 220,7 | 8,3 ms | 8,4 ms | 12,6 ms | 0 |
| Daily Climb | 199,4 | 8,4 ms | 8,4 ms | 16,6 ms | 0 |
| BREACH | 219,8 | 8,3 ms | 8,4 ms | 20,9 ms | 1 |

Keines der 4.800 Intervalle überschritt 33,4 ms. Die Werte beschreiben diesen lokalen Lauf. Ein zweiter Test instrumentierte nur die Entwicklungsmodule und spielte jeden ursprünglichen Modus vor und nach BREACH mit je 120 Bildern bei 60 Hz. In allen 720 Bildern blieben die Zähler für BREACH-Schritte, Befehle, Inventar, Gegner, HUD, Darstellung und Matrixdurchlauf auf null. Zeichenbefehle und Dreiecke stimmten pro Bild überein. Beide BREACH-Kontrollläufe erfassten jeweils 240 Simulationsschritte und 120 Bildaktualisierungen. Beim zweiten Start wurde dieselbe Ansicht wiederverwendet.

### BREACH vor der Inventarerweiterung · 28. Dezember 2026

| Prüfung | Ergebnis |
| --- | --- |
| `npm run typecheck`, `npm run lint`, `npm run build`, `npm run dev -- --strictPort` | TypeScript, Lint, Importprüfung und Produktionsbuild bestanden. Vite liefert das Spiel lokal auf Port 5173. |
| `npm test` | 308 Tests in 24 Dateien bestanden. Die 13 neuen Tests prüfen unter anderem Sektorgrenzen, Verfolgung, Deckung, Treffer, Schild, Fokus und gepufferte Eingaben. Im Kampftest mit direkten Wechseln zwischen den Kontrollpunkten ließen sich alle 32 Drohnen in zehn Wellen räumen. Mit den zehn Ausgängen ergibt das 9.700 Punkte. |
| `npm run test:breach` nach dem Build | Chrome mit Mausfang und WebGL. Zwei Abschüsse und Clear in 01, Flip-Aufladung, Fokus bei Sprung und Flip, Sichtfeld, Filter, Pause und Neustart geprüft. Ein Lauf mit normalen Bewegungs- und Blickbefehlen ohne Schüsse endete nach 10 mit 2.500 Punkten. Endless erreichte 11. Die gespeicherten Rekorde blieben gleich. Nach dem Wechsel in Speedrun löste Linksklick wieder einen Flip aus. |
| `npm run test:audio` | Offline-Web-Audio mit 48 kHz. Das 6-kHz-Signal am Radiokanal hatte vor, während und nach dem Fokus die Effektivwerte 0,08943 / 0,00296 / 0,08943. Auch nach Ausbau des Filters lag es bei 0,08943. Die fünf neuen Klangsignale wurden einzeln gemessen. |
| `npm run test:race`, `npm run test:climb`, `npm run smoke`, `npm run test:hardening` | Speedrun in 84,85 Sekunden mit identischen Splits und vollständigem Referenz-Ghost. Endless und Daily erreichten 14. Szenen, Speicher, Radio, Fotomodus, Eingabe und Freigabe der Ressourcen bestanden die bestehenden Prüfungen. |

### Stand vor BREACH · 27. Dezember 2026

Eine Hardening-Runde am 27. Dezember 2026. Die Referenzwerte für Kursgeometrie, Physik, Splits und die vollständige Ghost-Aufnahme sind unverändert. Alle unten aufgeführten Prüfungen sind bestanden.

| Geänderte Dateien (Auswahl) | Ursache und Korrektur | Nachweis | Grenze oder Restrisiko |
| --- | --- | --- | --- |
| `main.ts`, `Simulation.ts`, `EventBus.ts`, `Random.ts`, `World.ts`, `Interface.ts` | Ein Typzyklus verband Plattformen und Ereignisse. Der Generator importierte den Zufallsgenerator aus dem Texturmodul. Gemeinsame Simulationstypen, reine Seed-Funktionen und explizite Argumente für die Darstellung lösen diese Abhängigkeiten. | 77 Produktionsmodule inklusive Typimporten ohne Zyklus. Alle 82 Plattformübergänge geprüft. | Der Importtest deckt die statischen Projektimporte ab. |
| `GameLoop.ts`, `InputBuffer.ts`, `InputManager.ts`, `Run.ts`, `RunSession.ts` | Der aktuelle Tastenstand konnte beim Nachholen für frühere Schritte gelten. Restzeit und Aktionsflanken konnten einen Neustart überdauern. Zeitgestempelte Eingaben, synchronisierte Befehle und eindeutige Startgrenzen trennen die Versuche. | Identische Ereignisse, Uhr, Position und Ghost bei 30, 60, 75, 120, 144 und 240 Hz. Checkpoint, Flip, Hitstop, Seed-Grenzen, Moduswechsel und Mitternacht geprüft. | Bei langen Pausen werden maximal 250 ms nachgeholt. |
| `SaveSystem.ts`, `Storage.ts`, `SaveSchema.ts`, `Settings.ts`, `Leaderboard.ts` | Getrennte Schreibvorgänge konnten Rekorde teilweise aktualisieren. Lesefehler blieben unklar. Ein validierter v2-Datensatz bündelt Rekorde, ein Fehlerstatus schützt unbekannte Versionen. | Alte Schlüssel, beschädigte Daten, blockierter Speicher, Quote, Neuladen und gezieltes Löschen geprüft. | Bei Schreibverbot bleiben neue Werte im RAM. Gleichzeitig schreibende Tabs überschreiben sich weiterhin mit dem jeweils letzten Stand. |
| `Playtest.ts`, `PlaytestSchema.ts`, `RecordsPanel.ts`, `index.html` | Der Zustand PLAYING unterschied Start und Fortsetzen nicht zuverlässig. Die v1-Modusliste konnte wiederholte Starts ohne Sturz oder Rekord nicht abbilden. Die Sitzung zählt jetzt jeden tatsächlichen Start und übernimmt Stürze direkt aus dem Physikschritt. | Vier Starts in drei Modi ohne Sturz, separater Download mit Sturz, v1-Import mit Ranglisten und Fall-Outs sowie erneuter v2-Import geprüft. | Die exakte Zahl alter Versuche fehlt in v1 und bleibt `null`. Der Import ist eine lokale Vorschau mit Konvertierung. |
| `Lifetime.ts`, `Radio.ts`, `Sequencer.ts`, `ProceduralAudioEngine.ts`, `spotify/Sdk.ts`, `PlayerPage.ts` | Listener, abklingende Klänge, Timer und spätere SDK-Antworten konnten ihren Besitzer überleben. Explizite Freigabe und Abbruch verwerfen veraltete Ergebnisse. | Nach Rückkehr aus dem Seiten-Cache je eine Spielschleife und ein Radiointervall. Nach Abbau alle erfassten Ressourcen freigegeben. SDK-Fehler und verspätete Antworten geprüft. | Geprüft bis zur externen Netzwerkgrenze. Persönliche Premium-Wiedergabe und externe Dienste bleiben außerhalb des lokalen Tests. |
| `Ghost.ts`, `PlatformBehaviors.ts`, `CourseView.ts`, `Interface.ts`, `Diagnostics.ts`, `entry.ts` | Wiederholte Allokationen und Abfragen belasteten den Bildpfad. Puffer, vorberechnete Ringwerte und seltener aktualisierte HUD- und Bodendaten reduzieren diese Arbeit. Fehler im Bildaufbau stoppen die Schleife mit bereinigter Diagnose. | Ghost-Wachstum und Neustart, stabile WebGL-Zähler, absichtlich verweigertes Audio und ausgelöster Bildfehler geprüft. | SwiftShader misst keine reale GPU-Auslastung. Für die Buildkennung liegt nur die Paketversion vor. |
| `package.json`, Lockfile, `tsconfig.json`, `vite.config.ts`, `scripts/check-imports.mjs` | Ein Lint-Schritt fehlte und TypeScript erfasste die Hilfsskripte unvollständig. Lint behandelt Warnungen als Fehler. TypeScript prüft auch Rückgabepfade und Überschreibungen. | TypeScript, Lint, Tests und Produktionsbuild ohne Fehler oder neue Warnungen. | Die Browserprüfungen benötigen einen lokalen Chromium-Browser und einen frischen Build. |

<details>
<summary>Vollständige Dateiliste der Runde (81 Dateien einschließlich Dokumentation)</summary>

| Verzeichnis | Geänderte oder neue Dateien |
| --- | --- |
| `./` | `PROJECT_STATE.md`, `index.html`, `package-lock.json`, `package.json`, `tsconfig.json`, `vite.config.ts` |
| `scripts/` | `check-imports.mjs`, `climb.mjs`, `daily.mjs`, `driveCourse.ts`, `hardening.mjs`, `lifecycleProbe.mjs`, `race.mjs`, `replay.mjs`, `smoke.mjs` |
| `src/audio/` | `Atmosphere.ts`, `Effects.ts`, `Mixer.ts`, `ProceduralAudioEngine.ts`, `Radio.test.ts`, `Radio.ts`, `RadioState.ts`, `Sequencer.ts`, `Voices.ts` |
| `src/audio/spotify/` | `Api.ts`, `Auth.ts`, `Lifecycle.test.ts`, `MiniPlayer.ts`, `PlayerPage.ts`, `Sdk.ts` |
| `src/core/` | `Diagnostics.test.ts`, `Diagnostics.ts`, `EventBus.ts`, `GameLoop.test.ts`, `GameLoop.ts`, `InputBuffer.ts`, `InputManager.ts`, `Leaderboard.test.ts`, `Leaderboard.ts`, `Lifetime.ts`, `Playtest.ts`, `PlaytestSchema.test.ts`, `PlaytestSchema.ts`, `Random.ts`, `RunSession.test.ts`, `RunSession.ts`, `SaveSchema.test.ts`, `SaveSchema.ts`, `SaveSystem.ts`, `ScoreSchema.ts`, `Settings.ts`, `Simulation.ts`, `Storage.ts` |
| `src/core/fixtures/` | `playtest-v1.json` |
| `src/` | `entry.ts`, `main.ts` |
| `src/gameplay/` | `Ghost.ts`, `Mutators.test.ts`, `Mutators.ts`, `PlatformBehaviors.ts`, `PlayerController.ts`, `Run.ts`, `SpeedrunTimer.ts`, `climb.test.ts`, `physics.test.ts`, `run.test.ts` |
| `src/ui/` | `GhostPanel.ts`, `Interface.ts`, `ModePicker.ts`, `PhotoMode.ts`, `RadioPanel.ts`, `RecordsPanel.test.ts`, `RecordsPanel.ts` |
| `src/world/` | `CourseView.ts`, `EndlessGenerator.ts`, `MotionFeedback.test.ts`, `MotionFeedback.ts`, `SceneHost.test.ts`, `Textures.ts`, `World.ts`, `courseReachability.test.ts` |

</details>

### Durchgeführte Prüfungen

Windows mit Node.js 26.15.1, npm 11.21.3, TypeScript 5.9.3, Oxlint 1.99.0, Vite 7.3.8, Three.js 0.180.0 und Vitest 4.1.12. Playwright Core 1.66.1 steuerte Chrome mit SwiftShader. Die Browserprüfungen liefen auf dem Produktionsbuild. Die lokalen Protokolle dieser Runde liegen unter `.cache/qa/hardening-*.log`.

| Prüfung | Ergebnis |
| --- | --- |
| `npm run typecheck`, `npm run lint`, `npm run build` | Fehlerfrei und ohne neue Warnungen. Zwei HTML-Einstiege und 87 transformierte Module. |
| `npm test` | **295 von 295 Tests in 21 Dateien** bestanden. Die Tests umfassen die bestehenden Referenzläufe, Eingabe- und Zeitgrenzen, ungültige Seeds, Checkpoint-Restore, Speicher- und Exportmigration, Audio-Lebensdauer und Fehlerdiagnosen. |
| `npm run test:hardening` | Bestandene Migration von Bestzeit, Höhen und Ranglisten. Je ein Speedrun- und Daily-Start, zwei Endless-Starts, ein manueller Respawn und null Fall-Outs. Wiederholte Downloads und v1/v2-Konvertierung ohne Änderung von Sitzung oder Speicher. Seed-Wechsel von 0 auf 4294967295. Nach Seitenabbau kein erfasster Listener, Timer, Observer, Frame, Iframe, keine Blob-URL oder Audioverbindung übrig. Audiokontext geschlossen. |
| `npm run test:climb` | `scripts/climb.mjs` und `scripts/daily.mjs` erreichten jeweils Sektor 14. Endless mit Seed 2026 erreichte 284,1 m und durchlief alle acht Muster. Daily mit lokalem Testdatum 27.12.2026 erreichte 287,6 m trotz `?seed=99`. Geprüft wurden Moduswechsel, Zwischenablage und manuelle Seed-Kopie, je eine Meldung bei 100 und 200 m, Neustart, Datumswechsel, getrennte Ranglisten, verworfene Auswahl, Mutatoren und abgeschaltetes Feedback. Im Fotomodus stimmten die an WebGL gesendeten Sicht- und Projektionsmatrizen nach der Rückkehr in allen drei Szenen exakt überein, auch kopfüber. HUD, Uhr und Pointer Lock wurden mitgeprüft. |
| `npm run smoke` | Der echte JSON-Download aus der Pause enthielt bei zwei Respawns genau einen Fall-Out in Sektor 01 bei −14,8 m. Der Export erfasste vier Starts. In der Pause blieb die Uhr stehen. Alle drei Szenen, vier Umschaltrunden, konstante GPU-Ressourcenzahlen nach dem Aufwärmen, keine GL-Fehler oder Kontextverluste. Geprüft wurden Spielaktionen, Pause, **M**, alle Sender und Quellen, 30 schnelle Senderwechsel, lokale Datei, Drop, Seek, Loop, fehlerhafte Medien, gesperrter Speicher, 320 bis 1280 Pixel breite Radioansichten, Client ID, Embed-Adressen, Bild-in-Bild und ungültige Callbacks. |
| `npm run test:audio` | Offline-Web-Audio in Chrome, 48 kHz, Stereo. 17 einzelne Klangproben und alle drei Sender. Spitzenwert des 100-m-Tons 0,111, im Stresstest bei vollem Masterpegel 0,609 (Grenze 0,94). Radio-Effektivwert vor, während und nach dem Ducking 0,112 / 0,036 / 0,112. Windwechsel von Fracture Stairs zu Apex Spiral und von Moving Fracture zu Boost Chicane geprüft. Beide Pausenmessungen ergaben 0. |
| `npm run test:sdk` | Blockierten SDK-Aufruf, Zusammenfassung paralleler Ladevorgänge, Freigabe nach Fehler und Rückfall auf den Embed-Modus geprüft. |
| `npm run test:race` | Zwei vollständige Browserläufe im Produktionsbuild in **01:24.85** und **01:25.35** Spielzeit. Sechs Szenenwechsel im ersten Lauf, auch bei umgekehrter Schwerkraft. Alle fünf Splits, 1.698 Ghost-Samples, Neustart, Neuladen und Löschen der Zeiten geprüft. Der Test vergleicht den kompletten Base64-String. Persönlicher Rückstand, Vorsprung vor dem Gast, Kopieren, manuelle Auswahl, ungültiger Import und Entfernen des Gasts bestanden. |

### Frühere Prüfungen und Testabläufe

Die folgenden Stichproben und die frühere WebGL-Nachprüfung stammen aus dem bisherigen Projektprotokoll. Die Ergebnisse dieser Runde stehen in der Tabelle darüber.

**Zusätzliche Browserprüfungen.** Ghost-Fehler und Fokus, aktive Mutatoren trotz geänderter Vorauswahl, Radiohinweis, Fototempo, FOV-Reset während des Ziehens und die Anzeige ab 320 px Breite bestanden. Zwei Downloads mit allen drei Modi waren identisch. Der Export löste keine Netzwerkanfrage aus, enthielt keine fremden Werte aus Speicher oder URL und gab die Blob-URLs wieder frei. Nach Neuladen blieben reguläre Rekorde und 0-%-Einstellungen erhalten. Die Sitzungswerte waren zurückgesetzt. Mit blockiertem Speicher und **No checkpoints** stimmten der letzte HUD-Wert von 133,0 m in Sektor 07 und der exportierte Fall-Out überein. In drei Fahrten mit 100 %, 37 % und 0 % Ringhelligkeit blieben übrige Randimpulse, Zeit, Sektor und Höhe gleich.

**Frühere Stichproben am 27. Dezember.** 768 Seeds mit je 96 Sektoren ergaben keine direkte Wiederholung und keine Überlappung der untersuchten Plattformen. Für die neuen Muster wurden 1.594.560 Absprungfenster einschließlich 41 Positionen je beweglichem Übergang geprüft. Das kleinste Fenster war rund 2,03 m breit, die Untergrenze für zwei Physikschritte bei Laufgeschwindigkeit beträgt 0,175 m. 103 Controllerläufe über je 32 generierte Sektoren sowie der Import von 224 vollständigen Speedrun-Aufzeichnungen mit verschiedenen Verzögerungen und Respawns gelangen. Die zusätzlichen Layoutprüfungen umfassten 29 Fenstergrößen.

**WebGL-Nachprüfung.** Bei zwei frühen Smoke-Tests eines Zwischenstands meldete Chrome/SwiftShader `GL_INVALID_OPERATION` bei `glBlitFramebuffer`. Sieben instrumentierte Starts, der vollständige Abschlussdurchgang und vier anschließende Wiederholungen von `node scripts/smoke.mjs` am fertigen Build blieben ohne GL-Fehler und Kontextverlust. Eine eindeutige Ursache ließ sich nicht belegen.

**Frühere Prüfungen vom 26. Dezember.** Vite-Dev auf 5173 und 5174 sowie die Vorschau auf 4173 und einem dynamischen Port lieferten `/callback` mit HTTP 200 ohne HTTP-Redirect am jeweiligen Ursprung. Die manuelle Kopie der Seeds 0 und 4294967295 sowie die gleichzeitige Höhenanzeige und Tonausgabe bei 100 und 200 m wurden damals zusätzlich im Browser geprüft.

`src/world/courseReachability.test.ts` berechnet für alle 82 Plattformpaare ein gültiges Absprungfenster. Der Test verwendet die Laufgeschwindigkeit, Sprung- und Flip-Impulse, Dash-Distanz, Gravitation, Körpergröße und Plattformgeometrie des Controllers. Er berücksichtigt die Höhe der Vorderkante, die Landefläche, die umgekehrte Gravitation und mehrere Positionen der Pendelplattformen. Eine weitere Prüfung untersucht Überschneidungen über den gesamten Schwingungsbereich.

Zehn Fahrten mit variierenden Eingabeintervallen, Startverzögerungen und Absprungpunkten erreichen mit dem echten Controller jede Plattform und alle 21 Ringe ohne Fall-Out. Ein weiterer Lauf startet nach jedem aktivierten Checkpoint aus dem Stand neu. Der Browsertest spielt nur Tastatur- und Mausereignisse ein und gibt die Bildzeit vor. Er setzt weder Spielerpositionen noch Geschwindigkeiten. Die fünf Split-Zeiten des Browserlaufs sind 00:13.98, 00:29.98, 00:47.88, 01:06.88 und 01:24.85.

Im zweiten Lauf lagen die kumulativen Deltas bei +0,60 s, +0,60 s, +0,50 s, +0,50 s und +0,50 s. Der Test hat die Anzeigen während des Laufs und in der Ergebnistabelle mit den berechneten Werten verglichen. Der langsamere Lauf ließ die gespeicherte Bestzeit und die vollständigen Ghost-Daten unverändert.

Die Browserprüfungen benötigen einen aktuellen Build und ein lokal installiertes Chrome, Chromium oder Edge. Für einen abweichenden Installationspfad kann `CHROME_PATH` gesetzt werden. Die Skripte starten lokale Server und verwenden ein temporäres Browserprofil. Standardmäßig erzeugt der Dateitest eine WAV-Datei im Speicher. Mit `FFMPEG_PATH` erzeugt er daraus zusätzlich MP3 und OGG. Alle drei Formate wurden in der früheren Prüfung vom 26. Dezember in Chrome dekodiert und am Master-Ausgang gemessen.

Prüfbilder und die mit `npm run test:audio -- --preview` erzeugte, 57,46 Sekunden lange Stereo-Hörprobe `soundcheck.wav` liegen nach den entsprechenden Tests in `.cache/qa/`. Der 100-m-Ton beginnt bei 13,66 s. Ab 19,46 s folgen je zehn Sekunden Lo-Fi Synth Drift, Ambient Tape Pads und Minimal Pulse. Die Windprobe beginnt bei 49,46 s und wechselt bei 52,46 s den Sektortyp.

## Offene Prüfungen und bekannte Grenzen

- [ ] **Menschliche Langzeittests.** Schwierigkeit in großer Höhe, neue Muster und Mutatoren, Lesbarkeit des Live-Abstands, Verträglichkeit der Kameraimpulse sowie Lautstärke und Hörermüdung über lange Läufe beurteilen. Zwei bis vier Minuten für einen ersten Durchlauf bleiben ein Designziel. Die automatisierten Läufe verwenden präzise, vorberechnete Eingaben.
- [ ] **GPU-Langzeittest.** Die Bildabstände der vier Modi sind lokal auf einer RTX 5060 Laptop GPU gemessen. Die tatsächliche Speicherbelegung über viele Sektorwechsel und Neustarts sowie weitere Grafikkarten und Browser bleiben offen. Die WebGL-Ressourcentests zählen Objekte unter SwiftShader.
- [ ] **Spotify-Kontoautorisierung.** Der Kontoinhaber muss die Dashboard-Einstellung, Anmeldung, den echten Tokenaustausch, die Premium-Geräteregistrierung, Bibliothek und Wiedergabe einer eigenen Playlist prüfen. Die lokalen Tests stoppen externe Anfragen an der Netzwerkgrenze. Sie haben kein persönliches Konto angemeldet und keine Musik von Drittanbietern abgerufen. Es gibt keine simulierten Spotify-Erfolgsmeldungen oder Testtitel im Player.

- Für freie Rundumsicht muss der Browser den Mausfang erlauben. Bei verweigertem Pointer Lock bleiben Tastatur und normale Mausbewegungen verfügbar, die Maus kann aber an den Fensterrand stoßen.
- Bestzeiten sind lokal an Browserprofil und Ursprung gebunden. Bei blockiertem oder vollem Speicher bleibt der Bestlauf im Arbeitsspeicher. Wenn möglich werden zumindest die Zeiten gespeichert. Die Aufzeichnung ist auf 90 Minuten begrenzt.
