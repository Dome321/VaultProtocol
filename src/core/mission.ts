import type { CartSpawn } from './cart';
import type { Incident } from './living';
import type { StairDef } from './storeys';
import type { ConvoyDef } from './convoy';
import type { Difficulty } from './difficulty';
import type { SweeperSpawn } from './sweepers';
import type { CameraSpawn } from './camera';
import type { CivilianSpawn } from './civilian';
import type { Interactable } from './interaction';
import type { LootKind } from './loot';
import type { Vec3 } from './math';
import type { LaserSpawn } from './security';

/**
 * Datengetriebenes Missionsformat. Renderer und Logik lesen dieselbe Definition.
 * Geometrie (Wände, Böden) steht in `blocks`, damit Level als reine Daten bearbeitbar bleiben.
 */

export interface InteractionEffect {
  /** Gegenstand ins Inventar legen. */
  give?: string;
  /** Beutetasche aufnehmen (Wert in $, zählt erst beim Sichern am Fluchtpunkt). */
  loot?: number;
  /** Art der Beute (Gewicht siehe LOOT_KINDS). Standard: 'cash'. */
  bagKind?: LootKind;
  /** Beute als Taschen vor das Objekt legen (z. B. aufgebohrte Schließfächer). */
  spawnLoot?: { kind: LootKind; value: number; /** Ziel, das beim Sichern erledigt wird. */ objective?: string }[];
  /** Strom abschalten: Kameras, Laser und normale Beleuchtung aus. */
  cutPower?: boolean;
  /** Bohrer ansetzen – die übrigen Effekte greifen erst, wenn er fertig ist. Braucht Gegenstand 'drill'. */
  drill?: { duration: number };
  /**
   * Zeitschloss: nach der Interaktion läuft ein Countdown, erst danach greifen die übrigen Effekte
   * (z. B. Tresor öffnet). Läuft auch bei Alarm weiter.
   */
  timelock?: { duration: number; /** Anzeige statt „Zeitschloss“ (z. B. „Druckauftrag“). */ label?: string };
  /**
   * Thermit-Ladung: brennt sich durch Stahlbeton (verbraucht Gegenstand 'thermite'), verklemmt nie, ist aber
   * laut und hell. Die übrigen Effekte greifen danach.
   */
  thermite?: { duration: number };
  /** Schaltet einen zusätzlichen Fluchtweg (`MissionDefinition.escapeRoutes`) frei. */
  unlockRoute?: string;
  /** Schneidbrenner: wie der Bohrer, aber ohne Verklemmen und lauter. Braucht Gegenstand 'torch'. */
  torch?: { duration: number };
  /**
   * Vitrine: Mit Gegenstand 'glasscutter' leise aufschneiden (langsam), sonst einschlagen (schnell, laut).
   * Ist die Sensorgruppe `sensors` scharf, löst die Entnahme sofort Alarm aus (verdrahtet, kein Funk).
   */
  glassCase?: { sensors?: string };
  /** Sensorgruppe abschalten (Bypass am Schaltkasten). */
  disableSensors?: string;
  /**
   * Alarmkontakt (z. B. Gemälderahmen): Abnehmen bei scharfer Sensorgruppe löst Alarm aus – außer man hat den
   * Gegenstand `swap` (Fälschung) dabei, der dann gegen das Original getauscht (verbraucht) wird.
   */
  alarmContact?: { sensors: string; swap?: string };
  /** Zerbrechliche Beute: jedes Abwerfen kostet 25 % des Werts. */
  fragile?: boolean;
  /**
   * Ablenkung: Wache geht für `duration` Sekunden zu `to` (z. B. VIP-Gast beschwert sich), danach zurück auf ihre Route.
   * `opens`: Tür, die die Wache dafür aufschließt (sonst käme sie aus einem abgeschlossenen Raum nicht heraus); bleibt offen.
   */
  distract?: { guard: string; to: Vec3; duration: number; opens?: string };
  /** Hacking-Terminal: Minispiel wie der Dietrich, `nodes` Treffer nötig; nach `maxMisses` Fehlern (Standard 3) Alarm. */
  hack?: { nodes: number; maxMisses?: number };
  /** Lichtschranken abschalten (Ids aus `lasers`). */
  disableLasers?: string[];
  /** Bestimmte Scheinwerfer/Drohnen/Wärmesensoren abschalten (Ids aus `sweepers`). */
  disableSweepers?: string[];
  /** EMP-Ladung zünden (verbraucht Gegenstand `emp`): Kameras, Laser und Sensoren im Umkreis fallen aus. */
  emp?: { radius: number };
  /**
   * Zwei-Schlüssel-Regel: alle Objekte derselben Gruppe müssen innerhalb von `window` Sekunden betätigt werden.
   * Erst das letzte führt den restlichen Effekt (z. B. `open`) aus; läuft das Fenster ab, werden alle zurückgesetzt.
   */
  dualKey?: { group: string; window: number };
  /** Blöcke mit `spawnOn: 'effect'` erscheinen lassen (z. B. Container, den der Kran absetzt). */
  spawn?: string[];
  /** Nagelband auf die Fahrspur des Konvois legen (nur mit genug Vorlauf). */
  deployStrip?: boolean;
  /** Störsender: Funk-Alarme kommen erst `delay` Sekunden später durch, Pager-Rückfragen bleiben aus. */
  jammer?: { delay: number };
  /** Dietrich-Minispiel statt sofortiger Wirkung. */
  lockpick?: { pins: number };
  /** Alle Überwachungskameras abschalten (Sicherheitsraum). */
  disableCameras?: boolean;
  /** Tür/Block mit dieser ID entfernen bzw. öffnen. */
  open?: string;
  /** Ziel mit dieser ID als erledigt markieren (bei Beute: erst beim Sichern). */
  completes?: string;
  /** Objekt nach Benutzung deaktivieren (Standard: true). */
  consume?: boolean;
}

export interface MissionInteractable extends Omit<Interactable, 'enabled'> {
  effect: InteractionEffect;
  /** Aussehen am Ort: Terminal, Schlüsselschalter, Beute oder nichts (das Möbel zeigt es schon). */
  show?: 'terminal' | 'keyA' | 'keyB' | 'cash' | 'gold' | 'bonds' | 'jewelry' | 'none';
  /** Gibt es erst ab dieser Schwierigkeit. */
  minDifficulty?: Difficulty;
  /** Variation: weitere mögliche Fundorte; pro Einsatz wird einer (oder `pos`) per Seed gewählt. */
  altPositions?: Vec3[];
  /** Erst ab diesem Ereignis verfügbar: 'alarm' (z. B. Rollgitter nach dem Lockdown),
   *  'convoyStopped' (z. B. Hecktür des Transporters – erst wenn er am Nagelband steht). */
  appearsOn?: 'alarm' | 'convoyStopped';
}

export interface Block {
  id?: string;
  /** Mittelpunkt */
  pos: Vec3;
  /** Volle Kantenlängen */
  size: Vec3;
  kind: 'wall' | 'floor' | 'door' | 'prop' | 'vaultDoor';
  /** Blockiert Sicht (Standard: true). */
  opaque?: boolean;
  /**
   * Nur Optik (Kollision, Navigation und Sichtlinien wie eine normale Wand): 'glass' = Fensterfront,
   * 'open' = keine sichtbare Wand, unsichtbare Barriere mit Blick auf die nicht betretbare Umgebung.
   */
  look?: 'glass' | 'open';
  /** Oberfläche: Bodenbelag je Raum oder „security“ für eine Stahltür. */
  surface?: 'security' | 'carpet' | 'carpet-casino' | 'carpet-plum' | 'marble' | 'concrete' | 'tiles';
  /** Aussehen aus `render/models/shopModels.ts` (Regal, Theke, Zapfsäule …). */
  model?: string;
  /** Beschriftung (Modell „schild“). */
  text?: string;
  /** Stufe einer Treppe (`MissionDefinition.stairs`): die Navigation führt darüber. */
  stair?: true;
  /** Vorderseite des Modells (n = +z, s = −z, o/w seitlich). Fehlt: weg von der nächsten Wand. */
  face?: 'n' | 's' | 'e' | 'w';
  /** Gibt es erst ab dieser Schwierigkeit. */
  minDifficulty?: Difficulty;
  /** Block existiert erst ab diesem Ereignis (z. B. 'convoyStopped'); vorher keine Kollision/Sicht. */
  spawnOn?: 'convoyStopped' | 'effect' | 'alarm' | 'vault';
  /** Panzertür: bleibt auch offen als festes Türblatt stehen (siehe `vaultLeaf.ts`). */
  vault?: boolean;
  /** Tresortür mit Blick nach +z statt −z. */
  flip?: boolean;
}

/**
 * Bereich für „Social Stealth“: Hier fällt man nicht auf, solange man aufrecht geht, keine Beute trägt
 * und es noch keinen Alarm gab. 'staff' = Personalbereich, nur mit Gegenstand `uniform`.
 */
/**
 * Lärmzone (z. B. laufende Prägepressen): Werkzeug- und Schrittgeräusche darin tragen nur 40 % so weit,
 * solange die Sensorgruppe `sensors` (Maschinenstrom) aktiv ist.
 */
export interface NoiseMaskZone {
  pos: Vec3;
  size: Vec3;
  sensors: string;
}

/** Hinweis-Bereich (Tutorial): betritt der Spieler ihn, erscheint der Text. */
export interface MissionHint {
  id: string;
  pos: Vec3;
  radius: number;
  text: string;
}

export interface EscapeRoute {
  id: string;
  label: string;
  pos: Vec3;
  radius: number;
}

export interface SocialZone {
  pos: Vec3;
  size: Vec3;
  access: 'public' | 'staff';
}

export interface GuardSpawn {
  id: string;
  pos: Vec3;
  waypoints: Vec3[];
  /** Variation: alternative Patrouillenrouten (Startpunkt = erster Wegpunkt). */
  altRoutes?: Vec3[][];
  /** Gibt es erst ab dieser Schwierigkeit. */
  minDifficulty?: Difficulty;
  /** Wache erscheint erst bei diesem Ereignis (Konvoi-Besatzung), dann sofort misstrauisch. */
  spawnOn?: 'convoyStopped';
  /** Ausweis (Gegenstands-Id), den die Wache trägt: mit Kartenkloner unbemerkt kopieren oder bewusstlos abnehmen. */
  badge?: string;
  /** Fingerabdruck (Gegenstands-Id), den man einer bewusstlosen Wache abnehmen kann (Biometrie-Schleuse). */
  fingerprint?: string;
}

export interface LightZone {
  /** Mittelpunkt und Größe eines Bereichs mit festgelegter Helligkeit. */
  pos: Vec3;
  size: Vec3;
  level: number;
  /** false = Notlicht, bleibt bei Stromausfall an (Standard: true). */
  powered?: boolean;
}

export interface Objective {
  id: string;
  label: string;
  optional?: boolean;
}

export interface MissionDefinition {
  id: string;
  name: string;
  playerStart: Vec3;
  objectives: Objective[];
  blocks: Block[];
  /** Bodenhöhen der Stockwerke, aufsteigend (Standard: nur [0]). */
  storeys?: number[];
  stairs?: StairDef[];
  interactables: MissionInteractable[];
  guards: GuardSpawn[];
  cameras?: CameraSpawn[];
  /** Wie viele Pager-Antworten die Zentrale glaubt (Standard: 2). */
  maxPagers?: number;
  lightZones: LightZone[];
  /** Grundhelligkeit außerhalb von LightZones. */
  ambientLight: number;
  /** Helligkeit ohne Strom (Standard: 0.08). */
  emergencyLight?: number;
  lasers?: LaserSpawn[];
  /** Start-Ausrüstung (bis zum Shop in M3 fest pro Mission), z. B. ['drill', 'zipties']. */
  loadout?: string[];
  /** Zivilisten (Angestellte etc.). */
  civilians?: CivilianSpawn[];
  /** Stille Alarmknöpfe – Zivilisten laufen dorthin, wenn sie den Spieler sehen. */
  alarmButtons?: Vec3[];
  /** Transportwagen (sonst gilt MISSION_CARTS). */
  carts?: readonly CartSpawn[];
  /** Polizei: Zugänge (begehbare Punkte innen an den Türen) und Anrückzeit in Sekunden. */
  police?: { entries: Vec3[]; arrival?: number; ways?: PoliceWay[] };
  /**
   * Fluchtpunkt. Bei Alarm ist der Motor noch aus: der Wagen muss gestartet werden und braucht
   * `loudDelay` Sekunden (Standard 30), die man überstehen muss.
   */
  extraction: { pos: Vec3; radius: number; loudDelay?: number };
  /**
   * Zusätzliche Fluchtwege (Finale): erst aktiv, wenn eine Interaktion mit `unlockRoute: id` sie freischaltet.
   * Kein Fluchtwagen nötig – Beute in der Zone wird gesichert, „Abhauen“ geht sofort, auch bei Alarm.
   */
  escapeRoutes?: EscapeRoute[];
  /** Letzte Mission der Kampagne: erfolgreiche Flucht → Event `campaignComplete`. */
  finale?: boolean;
  /** Übungsmission: wird nicht in der Kampagne verbucht (kein Geld, kein Heat). */
  tutorial?: boolean;
  /** Hinweis-Bereiche (Tutorial). */
  hints?: MissionHint[];
  /** Konvoi (Mission 2): Fahrzeuge, Fahrspur, Nagelband. */
  convoy?: ConvoyDef;
  /** Social-Stealth-Bereiche (Casino-Saal, Personalgänge). */
  socialZones?: SocialZone[];
  /** Ablenkungswürfe (Münzen) pro Einsatz. Standard: 3. */
  throwables?: number;
  /** Lärmzonen, die Geräusche dämpfen (Mission 9). */
  noiseMasks?: NoiseMaskZone[];
  /** Suchscheinwerfer und Patrouillen-Drohnen (wandernde Erfassungskreise). */
  sweepers?: SweeperSpawn[];
  /** Sensorgruppen (z. B. Drucksensoren der Vitrinen). `powered`: fällt mit dem Strom aus (Standard: true). */
  sensors?: { id: string; label: string; powered?: boolean }[];
  /**
   * Wachwechsel: Zum Zeitpunkt `at` gehen die Wachen `leaving` zum Ausgang `exit` und verschwinden,
   * `arriving` erscheinen dort. Fehlt eine abgehende Wache (bewusstlos), fragt die Zentrale per Pager nach.
   */
  shiftChange?: { at: number; exit: Vec3; leaving: string[]; arriving: GuardSpawn[] };
  /** Notruf der Besatzung so viele Sekunden nach dem Halt des Konvois (+ Störsender-Verzögerung). */
  distressCall?: { after: number };
  /** Zwischenfall dieser Partie (siehe `living.ts`). */
  incident?: Incident;
}

/** So kommt die Polizei zu `entries[i]`: vom Streifenwagen auf der Straße durch den Eingang. */
export interface PoliceWay {
  /** Hier steigen sie aus (außerhalb der begehbaren Karte erlaubt). */
  from: Vec3;
  /** Verschlossene Tür (`Block.id`), die sie aufbrechen. */
  door?: string;
  /** Wagen kommt quer zum Eingang (Straße vor dem Haus, Standard) oder geradeaus (Tunnel, Tor, Gasse). */
  drive?: 'across' | 'along';
}

/** Helligkeit an einer Position (höchste passende Zone gewinnt). Ohne Strom nur Notlicht. */
export function lightLevelAt(mission: MissionDefinition, p: Vec3, powerOn = true): number {
  let level = powerOn ? mission.ambientLight : (mission.emergencyLight ?? 0.08);
  for (const z of mission.lightZones) {
    if (!powerOn && z.powered !== false) continue;
    if (
      Math.abs(p.x - z.pos.x) <= z.size.x / 2 &&
      Math.abs(p.z - z.pos.z) <= z.size.z / 2 &&
      Math.abs(p.y - z.pos.y) <= z.size.y / 2
    ) {
      level = Math.max(level, z.level);
    }
  }
  return level;
}
