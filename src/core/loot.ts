/**
 * Beutearten und ihre Eigenschaften (Gewicht → Tempo, Sprint erlaubt?).
 * Renderer/HUD lesen Label und Werte von hier.
 */

export type LootKind = 'cash' | 'gold' | 'bonds' | 'jewelry' | 'painting';

export interface LootKindInfo {
  label: string;
  /** Tempo-Multiplikator beim Tragen. */
  speed: number;
  canSprint: boolean;
}

export const LOOT_KINDS: Record<LootKind, LootKindInfo> = {
  cash: { label: 'Geldtasche', speed: 0.85, canSprint: true },
  gold: { label: 'Goldtasche', speed: 0.6, canSprint: false },
  bonds: { label: 'Wertpapiere', speed: 0.95, canSprint: true },
  jewelry: { label: 'Schmuckschatulle', speed: 0.9, canSprint: true },
  painting: { label: 'Gemälde', speed: 0.75, canSprint: false },
};
