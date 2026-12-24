/**
 * Kampagne „Vandenberg“: fünf Kapitel und ein Epilog über den zehn Missionen.
 * Mara hat für den Bankier Vandenberg Bücher geführt und saß für sein fehlendes Geld im Gefängnis;
 * Hauptkommissarin Brandl hat sie damals festgenommen und jagt jetzt beide Seiten.
 * Nur Text und Zeitpunkte: Auf den Ablauf im Einsatz hat die Geschichte keinen Einfluss.
 */
export type Speaker = 'Mara' | 'Brandl' | 'Vandenberg';
/** `start`, `alarm`, `raus` (alle Pflichtziele erledigt) oder `ziel:<id>`. */
export type Cue = 'start' | 'alarm' | 'raus' | `ziel:${string}`;
export interface RadioLine { by: Speaker; text: string }
export interface StoryPart { intro: string; calls: Partial<Record<Cue, RadioLine[]>>; outro: string }
export interface Chapter { title: string; missions: string[] }

export const CHAPTERS: readonly Chapter[] = [
  { title: 'Kapitel 1: Kleines Geld', missions: ['m01-lindenhof', 'm02-konvoi'] },
  { title: 'Kapitel 2: Fremdes Gold', missions: ['m03-kronberg', 'm04-sektor4'] },
  { title: 'Kapitel 3: Das Haus Vandenberg', missions: ['m05-vandenberg', 'm06-coldvault'] },
  { title: 'Kapitel 4: Schöner Schein', missions: ['m07-mirage', 'm08-belvedere'] },
  { title: 'Kapitel 5: Die Akte', missions: ['m09-muenzamt'] },
  { title: 'Epilog: Die Reserve', missions: ['m10-reserve'] },
];

const mara = (text: string): RadioLine => ({ by: 'Mara', text });
const brandl = (text: string): RadioLine => ({ by: 'Brandl', text });
const banker = (text: string): RadioLine => ({ by: 'Vandenberg', text });

export const STORY: Readonly<Record<string, StoryPart>> = {
  'm01-lindenhof': {
    intro: 'Mara hat acht Jahre die Bücher der Privatbank Vandenberg geführt. Dann fehlten vier Millionen, und sie ging dafür ins Gefängnis. Jetzt ist sie draußen und sucht einen Partner. Die Filiale Lindenhof gehört Vandenberg.',
    calls: {
      start: [mara('Lindenhof ist klein, aber es ist seine Bank. Schau dich erst in Ruhe um.')],
      'ziel:vault': [mara('Offen. Ich kannte diese Türen bisher nur von der anderen Seite.')],
      alarm: [mara('Das war der Alarm. Nimm, was du hast, und behalt den Haupteingang im Blick.')],
      raus: [mara('Das reicht für heute. Komm zum Wagen.')],
    },
    outro: 'Zwischen den Scheinen liegt ein Fahrplan: Jede Woche verlässt ein Transporter die Bank mit Geld, das in keinem Buch steht.',
  },
  'm02-konvoi': {
    intro: 'Konvoi 7 fährt ohne Firmenschild durch den Tunnel. So schafft Vandenberg das Geld weg, das er Mara angehängt hat.',
    calls: {
      start: [mara('Der Konvoi kommt gleich. Erst das Nagelband, dann der Störsender.')],
      'ziel:cut': [mara('Da drin liegen meine zwei Jahre Haft, in kleinen Scheinen.')],
      alarm: [brandl('Hier Hauptkommissarin Brandl. Das ist der zweite Überfall auf Vandenberg. Ich will wissen, wer das ist.')],
    },
    outro: 'Ines Brandl übernimmt den Fall. Sie hat vor drei Jahren auch Mara festgenommen.',
  },
  'm03-kronberg': {
    intro: 'Im Auktionshaus Kronberg kauft Vandenberg Schmuck mit schmutzigem Geld und verkauft ihn sauber weiter. Die „Blaue Stunde“ ist sein teuerstes Stück.',
    calls: {
      start: [mara('Unter den Vitrinen sitzen Drucksensoren. Der Technikraum ist den Umweg wert.')],
      'ziel:lot': [mara('Die „Blaue Stunde“. Auf der Rechnung dafür stand meine Unterschrift, gefälscht.')],
      alarm: [brandl('Alle Ausgänge sichern. Die wissen genau, was sie suchen.')],
    },
    outro: 'Am Auktionsstück hängt ein Frachtschein: Zollhafen, Sektor 4.',
  },
  'm04-sektor4': {
    intro: 'Im Zolldepot steht ein Container, den seit Monaten niemand abholt. Auf dem Papier enthält er Maschinenteile.',
    calls: {
      start: [mara('Maschinenteile, von wegen. Mit dem Kran kommst du an den Container.')],
      'ziel:gold': [mara('Das sind Barren mit dem Stempel vom Münzamt. Wie kommt er da dran?')],
      alarm: [brandl('Hafenausfahrt sperren, sofort.')],
    },
    outro: 'Die Barren tragen echte Stempel, aber keine Nummern. Im Münzamt arbeitet jemand für Vandenberg.',
  },
  'm05-vandenberg': {
    intro: 'Jetzt sein eigenes Haus. Im Tresor liegt das Gold, irgendwo im Gebäude müssen die echten Bücher sein. Diesmal kommt Mara mit.',
    calls: {
      start: [mara('Acht Jahre bin ich durch diese Tür zur Arbeit gegangen. Der Tresor braucht zwei Schlüssel gleichzeitig.')],
      'ziel:vault': [mara('Er hat das Schloss nie gewechselt.')],
      alarm: [banker('Nehmen Sie das Gold. Aber lassen Sie die Bücher liegen.')],
    },
    outro: 'Die Bücher sind nicht mehr hier, sie liegen in einem Datenbunker vor der Stadt. Und Brandl hat die Aufnahmen gesehen: Sie weiß jetzt, dass Mara dabei ist.',
  },
  'm06-coldvault': {
    intro: 'ColdVault lagert Daten für Leute, die keine Fragen mögen. Auf einem der Kerne steht, wohin die vier Millionen wirklich gingen.',
    calls: {
      start: [mara('Kopier zuerst den Datenkern. Alles andere ist Zugabe.')],
      'ziel:data': [mara('Ich habe die Bücher. Vier Millionen, überwiesen an ein Casino. Nicht von mir.')],
      alarm: [brandl('Mara, ich weiß, dass du mithörst. Komm raus, dann reden wir.')],
    },
    outro: 'Das Geld ging an das Casino Grand Mirage. Über drei Strohmänner gehört es Vandenberg.',
  },
  'm07-mirage': {
    intro: 'Im Grand Mirage wird aus schmutzigem Geld ein Spielgewinn. Der Zählraum arbeitet jede Nacht, der Haupttresor liegt im Keller.',
    calls: {
      start: [mara('Besorg dir eine Uniform. Auf das Personal achtet hier niemand.')],
      'ziel:count': [mara('Damit fehlt ihm eine ganze Woche.')],
      alarm: [brandl('Der Besitzer will uns nicht ins Haus lassen. Das merke ich mir.')],
    },
    outro: 'Zum ersten Mal ermittelt Brandl nicht nur gegen euch. Vandenberg steckt den Rest seines Geldes in Kunst.',
  },
  'm08-belvedere': {
    intro: 'Der „Mondgarten“ in der Galerie Belvedere ist Vandenbergs Pfand für einen neuen Kredit. Ohne das Bild platzt er.',
    calls: {
      start: [mara('In der Werkstatt steht eine Fälschung. Nimm bitte das richtige Bild.')],
      'ziel:art': [mara('Das war seine letzte Sicherheit. Jetzt macht er Fehler.')],
      alarm: [brandl('Mara, hör auf damit. Ich habe deine Akte noch einmal gelesen.')],
    },
    outro: 'Brandl richtet ihre Sonderkommission im Münzamt ein, eine Etage über Vandenbergs Helfer. Dort liegt die Akte mit allen Beweisen.',
  },
  'm09-muenzamt': {
    intro: 'Im Keller des Münzamts gießt ein Helfer Barren ohne Nummern für Vandenberg. Die Akte im Obergeschoss beweist es, und heute Nacht soll sie verschwinden. Ihr müsst schneller sein.',
    calls: {
      start: [mara('Das Treppenhaus liegt hinter dem Plattenlager. Oben ist Brandls Büro, unten die Schmelze.')],
      'ziel:akte': [mara('Da steht es. Brandl weiß seit zwei Wochen, dass ich es nicht war.'), brandl('Und ich darf es niemandem sagen. Nimm die Akte mit, Mara. Hier ist sie nicht sicher.')],
      alarm: [banker('Wer die Akte verbrennt, bekommt von mir eine halbe Million.')],
      raus: [mara('Wir haben alles. Raus hier, bevor er merkt, was fehlt.')],
    },
    outro: 'Am Morgen liegt die Akte bei drei Zeitungen. Brandl nimmt Vandenberg in seiner eigenen Bank fest, und Maras Urteil wird aufgehoben.',
  },
  'm10-reserve': {
    intro: 'Mara ist frei und könnte aufhören. Aber an der Bundesreserve ist bisher jeder gescheitert.',
    calls: {
      start: [mara('Kein Vandenberg, keine Akte. Heute geht es nur um das Gold.')],
      'ziel:code': [mara('Der Code stimmt. Weiter zum Tresor.')],
      alarm: [brandl('Diesmal lasse ich euch nicht laufen.')],
    },
    outro: 'Auf Brandls Schreibtisch liegt am nächsten Tag ein Goldbarren. Auf dem Zettel steht: „Für die Kaffeekasse“.',
  },
};

export const chapterOf = (missionId: string): Chapter | undefined => CHAPTERS.find((c) => c.missions.includes(missionId));

export interface RadioState { completed: ReadonlySet<string>; loud: boolean; done: boolean; elapsed: number }

/** Spielt die Funksprüche eines Einsatzes der Reihe nach ab, jeden höchstens einmal. */
export class StoryRadio {
  private readonly heard = new Set<Cue>();
  private readonly queue: RadioLine[] = [];
  private pause = 0;

  constructor(private readonly part: StoryPart | undefined) {}

  /** Lesezeit eines Satzes in Sekunden. */
  static seconds = (text: string): number => 1.8 + text.length * 0.055;

  update(dt: number, s: RadioState): RadioLine | null {
    if (!this.part) return null;
    const cue = (c: Cue, on: boolean): void => {
      if (!on || this.heard.has(c)) return;
      this.heard.add(c);
      // Bei Alarm zählt nur noch der Alarm
      if (c === 'alarm') this.queue.length = 0;
      this.queue.push(...(this.part!.calls[c] ?? []));
    };
    cue('start', s.elapsed > 2.5);
    for (const id of s.completed) cue(`ziel:${id}`, true);
    cue('alarm', s.loud);
    cue('raus', s.done);
    this.pause -= dt;
    if (this.pause > 0 || !this.queue.length) return null;
    const line = this.queue.shift()!;
    this.pause = StoryRadio.seconds(line.text) + 0.6;
    return line;
  }
}
