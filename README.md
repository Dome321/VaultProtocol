# Vault Protocol

Taktischer Raubüberfall-Simulator aus der Ich-Perspektive: allein oder zu viert im selben WLAN. Leise rein, Beute in den Wagen, raus, bevor die Polizei durch den Haupteingang kommt.

![Hauptmenü](media/menue.jpg)

## Spielen (Windows 10/11, 64 Bit)

1. **[VaultProtocol.exe herunterladen](https://github.com/Dome321/VaultProtocol/releases/latest/download/VaultProtocol.exe)** und doppelklicken. Installiert werden muss nichts.
2. Die Datei ist nicht signiert. Meldet sich Windows SmartScreen: „Weitere Informationen“ > „Trotzdem ausführen“.
3. Fragt die Firewall, den Zugriff für **private** Netzwerke erlauben. Das braucht nur das Spiel mit Freunden.

Die EXE öffnet das Spiel in einem eigenen Fenster (über Edge oder Chrome) und beendet beim Schließen alles wieder. Wer lieber im Browser spielt, nimmt [VaultProtocol.zip](https://github.com/Dome321/VaultProtocol/releases/latest/download/VaultProtocol.zip) und liest die `LIESMICH.txt` darin.

## Was drin ist

- 19 Überfälle, von der Tankstelle über Juwelier, Casino und Hotel bis zur Bundesreserve, dazu jeden Tag und jede Woche ein neuer
- Wachen, Kameras, Laser, Zivilisten und Polizei, leise oder laut lösbar
- 25 Schusswaffen und 5 Messer mit Aufsätzen, Lackierungen und Schießstand
- Eigenes Hauptquartier zum Einrichten, Figur zum Anpassen, Karriere mit Stufen und 30 Erfolgen
- Koop bis 4 Spieler im selben Netzwerk, der Gastgeber-PC ist der Server. Wer rausfliegt, kommt in den laufenden Einsatz zurück

| Bank | Casino | Hotel |
| --- | --- | --- |
| ![Bank](media/bank.jpg) | ![Casino](media/casino.jpg) | ![Hotel](media/hotel.jpg) |

## Tasten

| Taste | Aktion |
| --- | --- |
| W A S D, Maus | laufen, umsehen |
| Umschalt, C, Leertaste | rennen, ducken, springen |
| F | benutzen, halten für längere Aktionen |
| 1 bis 6, Mausrad | Hände, Waffen, Messer |
| R, Q | nachladen, drohen |
| G | Beutetasche ablegen |
| B | Hilfen (Pfeile und Tipps) ein und aus |
| Tab, Esc | Übersicht, Pause |

Alle Tasten lassen sich ändern, ein Controller geht auch. Das Spiel gibt es auf Deutsch und Englisch.

## Mit Freunden

Jeder startet das Spiel auf seinem PC. Einer wählt **Mit Freunden > Eigenes Spiel eröffnen**, die anderen finden es unter **Mit Freunden** in der Liste. Schul- und Gast-WLANs trennen Geräte oft voneinander, dann hilft ein Handy-Hotspot.

## Selbst bauen

Voraussetzung: [Node.js](https://nodejs.org) 22 oder neuer.

```powershell
npm install
npm run dev     # Entwicklungsserver auf http://localhost:5173
npm test        # Tests
npm run paket   # EXE und ZIP nach release/ (nur Windows)
```

TypeScript, Three.js, Rapier und Vite. Die Spiellogik liegt ohne Grafik in `src/core`, die Darstellung in `src/render`, der Koop in `src/net` und `server`.

## Rechte

Eigenständiges Spiel, frei erfundene Orte und Figuren. Die Waffennamen sind ausgedacht, es besteht keine Verbindung zu Herstellern.

Der Quelltext ist einsehbar, steht aber unter keiner freien Lizenz: Alle Rechte vorbehalten. Fremde Bestandteile: Three.js und ws (MIT), Rapier (Apache 2.0), Schrift Barlow (SIL OFL 1.1), Schussaufnahmen aus der [Free Firearm Sound Library](https://opengameart.org/content/the-free-firearm-sound-library) (CC0).
