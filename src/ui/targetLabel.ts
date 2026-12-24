import { usd } from '../i18n/lang';
import type { HeistSession } from '../core/heist';
import { LOOT_KINDS } from '../core/loot';
import { getKoopPlayerName } from '../render/models/operative';

/** Eindeutiger Objektname für den HUD-Prompt (hilft bei eng beieinanderliegenden Objekten). */
export function describeTarget(id: string, s: HeistSession): string {
  if (id.startsWith('bag:')) {
    const bag = s.bags.find((b) => b.id === id.slice(4));
    if (bag) return `${LOOT_KINDS[bag.kind].label} (${usd(bag.value)})`;
    return 'Beutetasche';
  }
  if (id.startsWith('tie:')) return `Zivilist: ${id.slice(4)}`;
  if (id.startsWith('release:')) return `Geisel: ${id.slice(8)}`;
  if (id.startsWith('revive:op')) {
    const idx = Number(id.slice(9));
    return `Mitspieler wiederbeleben: ${Number.isFinite(idx) ? getKoopPlayerName(idx) : 'Crew'}`;
  }
  if (id.startsWith('takedown:')) return `Wache: ${id.slice(9)}`;
  if (id.startsWith('carry:')) return `Wache schultern: ${id.slice(6)}`;
  if (id.startsWith('clone:')) return `Ausweis klonen: ${id.slice(6)}`;
  if (id.startsWith('badge:')) return `Ausweis abnehmen: ${id.slice(6)}`;
  if (id.startsWith('print:')) return `Fingerabdruck nehmen: ${id.slice(6)}`;
  if (id.startsWith('pager:')) return `Pager (${id.slice(6)})`;
  if (id === 'revive:crew') return 'Komplizin Mara (wiederbeleben)';
  if (id.startsWith('drillfix:')) return 'Bohrer (verklemmt)';
  if (id === 'extract') return 'Fluchtpunkt (Abhauen)';
  if (id.startsWith('extract:')) {
    const rid = id.slice(8);
    const r = s.mission.escapeRoutes?.find((x) => x.id === rid);
    return `Fluchtweg: ${r ? r.label : rid}`;
  }
  if (id === 'callGetaway') return 'Fluchtwagen starten';
  if (id === 'jammer' && s.mission.id === 'm04-sektor4') return 'Funkmast (Störsender)';
  const map: Record<string, string> = {
    officeDoor: 'Bürotür',
    sokoAkte: 'Ermittlungsakte',
    praegung: 'Prägestempel',
    guss: 'Schmelzofen',
    feingold: 'Feingold',
    altgold: 'Altgold',
    secDoor: 'Sicherheitsraum-Tür',
    powerBox: 'Stromkasten',
    lightsBox: 'Schaltschrank (Tunnelbeleuchtung)',
    monitors: 'Monitorpult (Kameras)',
    keycard: 'Schlüsselkarte',
    vaultDoor: 'Tresortür',
    boxes: 'Tresor-Schließfächer',
    painting: 'Gemälde',
    cash: 'Bargeld (Tresor)',
    cash1: 'Geldbündel 1',
    cash2: 'Geldbündel 2',
    chips: 'Münzrollen (Zählraum)',
    cashA: 'Geldkoffer (Regal links)',
    cashB: 'Geldkoffer (Regal rechts)',
    gold: 'Goldbarren-Wagen',
    gold1: 'Goldbarren-Palette 1',
    gold2: 'Goldbarren-Palette 2',
    gold3: 'Goldbarren-Palette 3',
    notes: 'Banknotenbögen',
    plates: 'Druckplatten',
    strip: 'Nagelband-Position (Fahrbahn)',
    jammer: 'Tunnelwand (Störsender)',
    rearDoor: 'Geldtransporter-Hecktür',
    uniform: 'Uniform / Arbeitskittel',
    vip: 'VIP-Gast an der Bar',
    phone: 'Bürotelefon (Ablenkung)',
    countDoor: 'Zählraum-Tür',
    shutterDrill: 'Lockdown-Rollgitter',
    dockDoor: 'Rampentor (Laderampe)',
    forgery: 'Staffelei (Fälschung „Mondgarten“)',
    statuette: 'Sockel (Statuette)',
    vase: 'Sockel (Vase)',
    irPanel: 'IR-Bewegungsmelder-Schaltschrank',
    cellarDoor: 'Kellertür (Schließfachkeller)',
    ctrlDoor: 'Leitstand-Tür',
    plateDoor: 'Plattenlager-Tür',
    server: 'Server-Terminal (Tresorcode)',
    airflow: 'Lüftungsanlage (Tresor-Spülung)',
    codeDoor: 'Tresor Schicht 1 (Code-Tür)',
    thermiteDoor: 'Tresor Schicht 2 (Stahlbeton)',
    vaultGate: 'Tresor Schicht 3 (Zeitschloss-Gitter)',
    sewer: 'Kanaldeckel (Fluchtweg)',
    roofDoor: 'Dachtreppe',
    roofHatch: 'Dachluke (Helikopter)',
    backDoor: 'Hintertür (Hof)',
    techDoor: 'Technikraum-Tür',
    bypass: 'Schaltschrank (Drucksensoren-Bypass)',
    case1: 'Glasvitrine 1',
    case2: 'Glasvitrine 2',
    case3: 'Glasvitrine 3',
    case4: 'Glasvitrine 4',
    case5: 'Glasvitrine 5',
    lot: 'Auktionsstück „Blaue Stunde“',
    safe: 'Lagertresor',
    crane: 'Container-Kran (Steuerung)',
    goldDoor: 'Goldcontainer (Zollsiegel)',
    contraband1: 'Schmuggelware-Kiste 1',
    contraband2: 'Schmuggelware-Kiste 2',
    storeDoor: 'Lagertür',
    bioDoor: 'Biometrie-Schleuse',
    keyA: 'Tresorschlüssel-Terminal A',
    keyB: 'Tresorschlüssel-Terminal B',
    empSpot: 'Gangverteiler (EMP-Ziel)',
    serverTerminal: 'Server-Terminal (Klimasteuerung)',
    dataCore: 'Kryo-Datenkern',
    vaultTerminal: 'Tresor-Terminal (Hacking)',
    vaultDrill: 'Wallet-Tresortür (Bohrer)',
    wallets: 'Hardware-Wallet-Rack',
    lockDoor: 'Übungstür (Dietrich)',
    loot: 'Übungsbeute (Bargeld)',
  };
  // Nie eine interne Kennung zeigen: zur Not der Aktionstext der Mission
  return map[id] ?? s.interactables.find((i) => i.id === id)?.label ?? 'Objekt';
}
