import type { MissionDefinition } from './mission';

/**
 * Geldsystem (Ausbau E1): Die ganze Kampagne soll rund 40 Spielstunden bis zur ersten Mutationswaffe dauern.
 * Drei Stellschrauben, alle hier: Beutewerte, Anteil des Hehlers und Abschlag für wiederholte Missionen.
 * `economy.test.ts` spielt eine typische Laufbahn durch und wacht über die 40 Stunden.
 */

/** Beutewerte im Spiel gegenüber den Grunddaten der Missionen. */
export const LOOT_SCALE = 0.12;

/** Mission mit angepassten Beutewerten (auf 50 $ gerundet). Anzeige, Ziele und Abrechnung sehen dieselben Zahlen. */
export function scaleLoot(m: MissionDefinition, factor = LOOT_SCALE): MissionDefinition {
  const v = (n: number) => Math.max(50, Math.round((n * factor) / 50) * 50);
  return {
    ...m,
    interactables: m.interactables.map((i) => ({
      ...i,
      effect: {
        ...i.effect,
        ...(i.effect.loot ? { loot: v(i.effect.loot) } : {}),
        ...(i.effect.spawnLoot ? { spawnLoot: i.effect.spawnLoot.map((l) => ({ ...l, value: v(l.value) })) } : {}),
      },
    })),
  };
}

/** Anteil der Beute, den der Hehler auszahlt: große Coups lohnen sich etwas mehr. */
export function fenceShare(missionNum: number): number {
  return Math.min(0.65, 0.4 + 0.02 * Math.max(0, missionNum - 1));
}

/** Dieselbe Mission direkt hintereinander: die Bank rüstet nach, es ist weniger zu holen. */
const REPEAT = [1, 0.8, 0.65, 0.5];

/** Faktor für den `streak`-ten Erfolg in Folge auf derselben Mission (0 = erstes Mal). */
export const repeatFactor = (streak: number): number => REPEAT[Math.min(REPEAT.length - 1, Math.max(0, Math.floor(streak)))];

/** Beuteanteil im Koop: zusammen verdient jeder weniger als allein, aber nicht nur den reinen Bruchteil. */
export const koopShare = (players: number): number => Math.round(100 / Math.sqrt(Math.max(1, players))) / 100;
