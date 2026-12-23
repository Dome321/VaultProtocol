import type { MissionDefinition } from './mission';

/**
 * Fakten fürs Briefing, direkt aus der Missionsdefinition abgeleitet (statt von Hand gepflegt):
 * Gegner/Sicherheitstechnik, mitzubringende Werkzeuge, Beute und Fluchtwege.
 * Vertrag: docs/vertrag_m5.md §17
 */
export interface BriefingFacts {
  guards: number;
  /** Wachen, die erst später auftauchen (Wachwechsel, Konvoi-Besatzung). */
  lateGuards: number;
  cameras: number;
  civilians: number;
  lasers: number;
  /** Bewegungs-/Druck-Sensoren (Sensorgruppen) und Patrouillen-Drohnen. */
  sensors: number;
  sweepers: number;
  /**
   * Nützlich mitzubringende Werkzeuge: von Interaktionen verlangt und im Level nicht zu finden, plus passiv wirkende
   * (Glasschneider bei Vitrinen, Kartenkloner bei Wachen mit Ausweis). Oft nur ein alternativer Weg – Pflicht ist
   * nur `requiresItems` der Kampagne.
   */
  tools: string[];
  /** Im Level zu findende/abzunehmende Gegenstände (Schlüsselkarten, Ausweise …). */
  findItems: string[];
  /** Gesamtwert aller Beute im Level. */
  maxLoot: number;
  objectives: number;
  optionalObjectives: number;
  /** Fluchtwege: Hauptfluchtpunkt + alternative Routen (Labels). */
  escapes: string[];
  /** Sekunden bis zur Polizei nach Alarm (wenn festgelegt). */
  policeArrival: number | null;
  /** Besonderheiten, die man vorher wissen sollte. */
  features: BriefingFeature[];
}

export type BriefingFeature = 'timelock' | 'powerCut' | 'socialStealth' | 'hack' | 'dualKey' | 'shiftChange' | 'convoy' | 'fragileLoot' | 'glassCases';

export function briefingFacts(m: MissionDefinition): BriefingFacts {
  const effects = m.interactables.map((i) => i.effect);
  const found = new Set<string>();
  for (const e of effects) if (e.give) found.add(e.give);
  for (const g of m.guards) {
    if (g.badge) found.add(g.badge);
    if (g.fingerprint) found.add(g.fingerprint);
  }
  const required = new Set(m.interactables.flatMap((i) => i.requires).filter((r): r is string => !!r));
  const features = new Set<BriefingFeature>();
  for (const e of effects) {
    if (e.timelock) features.add('timelock');
    if (e.cutPower) features.add('powerCut');
    if (e.hack) features.add('hack');
    if (e.dualKey) features.add('dualKey');
    if (e.fragile) features.add('fragileLoot');
    if (e.glassCase) features.add('glassCases');
  }
  if (m.socialZones?.length) features.add('socialStealth');
  if (m.shiftChange) features.add('shiftChange');
  if (m.convoy) features.add('convoy');

  const lateGuards = m.guards.filter((g) => g.spawnOn).length + (m.shiftChange?.arriving.length ?? 0);
  return {
    guards: m.guards.filter((g) => !g.spawnOn).length,
    lateGuards,
    cameras: m.cameras?.length ?? 0,
    civilians: m.civilians?.length ?? 0,
    lasers: m.lasers?.length ?? 0,
    sensors: m.sensors?.length ?? 0,
    sweepers: m.sweepers?.length ?? 0,
    tools: [
      ...new Set([
        ...[...required].filter((r) => !found.has(r)),
        ...(features.has('glassCases') ? ['glasscutter'] : []),
        ...(m.guards.some((g) => g.badge) ? ['cloner'] : []),
      ]),
    ].sort(),
    findItems: [...found].filter((r) => required.has(r)).sort(),
    maxLoot: m.interactables.reduce((s, i) => s + (i.effect.loot ?? 0) + (i.effect.spawnLoot ?? []).reduce((a, l) => a + l.value, 0), 0),
    objectives: m.objectives.filter((o) => !o.optional).length,
    optionalObjectives: m.objectives.filter((o) => o.optional).length,
    escapes: ['Hauptfluchtpunkt', ...(m.escapeRoutes ?? []).map((r) => r.label)],
    policeArrival: m.police?.arrival ?? null,
    features: [...features].sort(),
  };
}

/** Deutsche Kurzbeschreibung einer Besonderheit. */
export const FEATURE_TEXT: Record<BriefingFeature, string> = {
  timelock: 'Zeitschloss am Tresor',
  powerCut: 'Strom lässt sich abschalten',
  socialStealth: 'Als Gast unauffällig bewegen',
  hack: 'Hacken nötig',
  dualKey: 'Zwei Schlüssel gleichzeitig',
  shiftChange: 'Wachwechsel während des Einsatzes',
  convoy: 'Bewegliches Ziel (Konvoi)',
  fragileLoot: 'Zerbrechliche Beute',
  glassCases: 'Vitrinen mit Sensoren',
};
