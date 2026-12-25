/** Eine Zeile einer Wandtafel: Bezeichnung und Wert. */
export type BoardRow = readonly [label: string, value: string];

export interface BoardText {
  sector: readonly BoardRow[];
  info: readonly BoardRow[];
  /** Fett gesetzte Regel, darunter zwei Zeilen. */
  rule: readonly [head: string, first: string, second: string];
}

/** Was auf den Tafeln unter der Überschrift steht (Überschriften: `MISSION_PALETTES` in `wallDetails.ts`). */
export const BOARD_TEXTS: Record<string, BoardText> = {
  'm00-probelauf': {
    sector: [['Gang', 'offen'], ['Trainingsraum', 'belegt'], ['Tresorattrappe', 'bereit'], ['Ausgang', 'frei']],
    info: [['Station 1', 'Schleichen'], ['Station 2', 'Ablenkung'], ['Station 3', 'Öffnen'], ['Station 4', 'Tragen']],
    rule: ['NUR ZUR ÜBUNG', 'Anweisungen beachten', 'Wege freihalten'],
  },
  'm01-lindenhof': {
    sector: [['Schalterhalle', 'links'], ['Beratung', 'rechts'], ['Schließfächer', 'hinten'], ['Notausgang', 'Hof']],
    info: [['Montag bis Freitag', '9 bis 16'], ['Donnerstag', '9 bis 18'], ['Samstag', 'geschlossen'], ['Beratung', 'mit Termin']],
    rule: ['NUR PERSONAL', 'Karte sichtbar tragen', 'Türen geschlossen halten'],
  },
  'm02-konvoi': {
    sector: [['Notausgang links', '250 m'], ['Notausgang rechts', '410 m'], ['Notrufsäule', '80 m'], ['Pannenbucht', '300 m']],
    info: [['Lüftung', 'Stufe 2'], ['Beleuchtung', 'an'], ['Tempolimit', '80'], ['Wartung', 'Sonntag']],
    rule: ['BEI STAU ODER BRAND', 'Motor aus, Warnblinker an', 'Zum Notausgang gehen'],
  },
  'm03-kronberg': {
    sector: [['Porträts', 'Raum 1'], ['Uhren', 'Raum 2'], ['Schmuck', 'Raum 3'], ['Bibliothek', 'privat']],
    info: [['Ölbilder', '64'], ['Uhren', '21'], ['Leihgaben', '5'], ['Letzte Prüfung', 'März']],
    rule: ['ALARMGESICHERT', 'Vitrinen nicht berühren', 'Abstand halten'],
  },
  'm04-sektor4': {
    sector: [['Halle C1', 'Stückgut'], ['Halle C2', 'Kühlware'], ['Rampe 3', 'gesperrt'], ['Kranbahn', 'frei']],
    info: [['Eingang heute', '38'], ['Freigegeben', '31'], ['In Prüfung', '7'], ['Beschlagnahmt', '2']],
    rule: ['SCHUTZHELM TRAGEN', 'Auf Stapler achten', 'Nicht unter Lasten stehen'],
  },
  'm05-vandenberg': {
    sector: [['Empfang', 'Erdgeschoss'], ['Vorstand', 'Flur links'], ['Archiv', 'Flur rechts'], ['Tresor', 'nur zu zweit']],
    info: [['Empfang ab', '8 Uhr'], ['Besucher', 'anmelden'], ['Telefone', 'leise'], ['Rauchen', 'untersagt']],
    rule: ['NUR MIT AUSWEIS', 'Besucher werden begleitet', 'Verlust sofort melden'],
  },
  'm06-coldvault': {
    sector: [['Reihe A', '-12 °C'], ['Reihe B', '-11 °C'], ['Reihe C', 'Wartung'], ['Kernspeicher', 'verriegelt']],
    info: [['Pumpe 1', 'läuft'], ['Pumpe 2', 'läuft'], ['Vorlauf', '-18 °C'], ['Rücklauf', '-9 °C']],
    rule: ['ERST ERDEN, DANN ARBEITEN', 'Armband anlegen', 'Keine Getränke'],
  },
  'm07-mirage': {
    sector: [['Roulette', '4 Tische'], ['Blackjack', '6 Tische'], ['Kassa', 'hinten links'], ['Bar', 'bis 4 Uhr']],
    info: [['Jazz im Salon', '20 Uhr'], ['Zaubershow', '22 Uhr'], ['Pokerfinale', '23 Uhr'], ['Feuerwerk', '0 Uhr']],
    rule: ['AB 18 JAHREN', 'Ausweis bereithalten', 'Keine Fotos an den Tischen'],
  },
  'm08-belvedere': {
    sector: [['Farbe und Form', 'Saal A'], ['Skulpturen', 'Saal B'], ['Leihgaben', 'Saal C'], ['Museumsladen', 'Foyer']],
    info: [['Führung', '11 Uhr'], ['Führung', '15 Uhr'], ['Audioguide', 'am Eingang'], ['Montag', 'geschlossen']],
    rule: ['BITTE ABSTAND HALTEN', 'Ohne Blitz fotografieren', 'Taschen vorne tragen'],
  },
  'm09-muenzamt': {
    sector: [['Presse 1', '1 Dollar'], ['Presse 2', '50 Cent'], ['Presse 3', 'Rüstzeit'], ['Prüfwaage', 'bereit']],
    info: [['Früh', '6 bis 14'], ['Spät', '14 bis 22'], ['Nacht', 'Wachdienst'], ['Wartung', 'Freitag']],
    rule: ['GEHÖRSCHUTZ TRAGEN', 'Schmuck ablegen', 'Taschen werden kontrolliert'],
  },
  'm10-reserve': {
    sector: [['Leitstelle', 'Ebene 1'], ['Zählsaal', 'Ebene 1'], ['Goldkammer', 'Ebene -1'], ['Schleuse', 'besetzt']],
    info: [['Übergabe', '22 Uhr'], ['Schlüssel', 'quittieren'], ['Rundgang', 'alle 30 min'], ['Funkprobe', 'stündlich']],
    rule: ['NIEMALS ALLEIN', 'Beide Schlüssel zugleich drehen', 'Abweichung sofort melden'],
  },
  's01-tankstelle': {
    sector: [['Super', '1.89'], ['Super E10', '1.83'], ['Diesel', '1.74'], ['Luft und Wasser', 'gratis']],
    info: [['Schnellwäsche', '6 $'], ['Glanzwäsche', '9 $'], ['Unterboden', '4 $'], ['Sauger', '1 $']],
    rule: ['KEIN OFFENES FEUER', 'Motor abstellen', 'Handy im Wagen lassen'],
  },
  's02-supermarkt': {
    sector: [['Äpfel, 1 kg', '2 $'], ['Kaffee, 500 g', '5 $'], ['Nudeln, 3 Packungen', '3 $'], ['Waschmittel', '7 $']],
    info: [['Je Einkauf', '1 Punkt'], ['Ab 50 Punkten', '5 $'], ['Geburtstag', 'doppelt'], ['Anmeldung', 'Kasse']],
    rule: ['DOSEN UND FLASCHEN', 'Bitte ganz leeren', 'Bon an der Kasse einlösen'],
  },
  's03-juwelier': {
    sector: [['Gelbgold', 'ab 420 $'], ['Weißgold', 'ab 480 $'], ['Platin', 'ab 890 $'], ['Gravur', 'gratis']],
    info: [['Ringe', 'sofort Bargeld'], ['Ketten', 'sofort Bargeld'], ['Münzen', 'nach Gewicht'], ['Schätzung', 'gratis']],
    rule: ['KAMERA LÄUFT', 'Bitte am Eingang klingeln', 'Helm und Kapuze abnehmen'],
  },
  's04-pfandhaus': {
    sector: [['Armbanduhren', 'bis 80 %'], ['Schmuck', 'bis 90 %'], ['Elektronik', 'bis 50 %'], ['Pfandzeit', '3 Monate']],
    info: [['Gold 333', '18 $/g'], ['Gold 585', '32 $/g'], ['Gold 750', '41 $/g'], ['Silber', '1 $/g']],
    rule: ['KEIN PFAND OHNE AUSWEIS', 'Pfandschein aufbewahren', 'Abholung bis 18 Uhr'],
  },
  's05-elektromarkt': {
    sector: [['Fernseher, 65 Zoll', '799 $'], ['Kopfhörer', '149 $'], ['Spielkonsole', '449 $'], ['Digitalkamera', '599 $']],
    info: [['Bildschirm', 'ab 49 $'], ['Akku', 'ab 29 $'], ['Datenrettung', 'ab 99 $'], ['Dauer', '2 Tage']],
    rule: ['KAMERA LÄUFT', 'Ware ist gesichert', 'Diebstahl wird angezeigt'],
  },
  's06-postamt': {
    sector: [['Standardbrief', '1 $'], ['Großbrief', '2 $'], ['Einschreiben', '5 $'], ['Sammlermarken', 'Schalter 2']],
    info: [['S', 'bis 2 kg'], ['M', 'bis 5 kg'], ['L', 'bis 10 kg'], ['XL', 'bis 30 kg']],
    rule: ['EINER NACH DEM ANDEREN', 'Hinter der Linie warten', 'Ausweis bereithalten'],
  },
  's07-stadtbank': {
    sector: [['Sparbuch', '1 %'], ['Festgeld, 1 Jahr', '3 %'], ['Hauskredit', '4 %'], ['Ratenkredit', '7 %']],
    info: [['Montag bis Freitag', '9 bis 16'], ['Mittwoch', '9 bis 13'], ['Samstag', 'geschlossen'], ['Geldautomat', 'rund um die Uhr']],
    rule: ['HINTER DER LINIE WARTEN', 'PIN verdeckt eingeben', 'Niemand fragt nach Ihrer PIN'],
  },
  's08-depot': {
    sector: [['Tour 1, Altstadt', '6 Uhr'], ['Tour 2, Hafen', '7 Uhr'], ['Tour 3, Flughafen', '9 Uhr'], ['Tour 4', 'Reserve']],
    info: [['Früh', '5 bis 13'], ['Spät', '13 bis 21'], ['Nacht', '2 Wachen'], ['Fahrzeuge', 'vollgetankt']],
    rule: ['WAFFEN INS FACH', 'Übergabe unterschreiben', 'Tor sofort schließen'],
  },
  's09-hotel': {
    sector: [['Klavier in der Bar', '19 Uhr'], ['Abendessen', 'bis 22 Uhr'], ['Dachterrasse', 'offen'], ['Ballsaal', 'geschlossen']],
    info: [['Frühstück', '7 bis 11'], ['Küche', 'rund um die Uhr'], ['Wäsche', 'bis 9 Uhr'], ['Rezeption', 'Taste 9']],
    rule: ['RUHE AB 22 UHR', 'Schlüssel am Empfang abgeben', 'Handtücher bleiben im Haus'],
  },
};
