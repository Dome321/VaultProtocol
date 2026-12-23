import { vec3 } from './math';
import type { Block, MissionDefinition } from './mission';

/** Sekunden nach dem Öffnen, bis das Türblatt den Durchgang freigibt bzw. ganz aufgeschwenkt ist. */
export const LEAF_CLEAR = 2.2;
export const LEAF_OPEN = 3;

/** Schwenkt diese Tresortür auf (statt zu gleiten)? */
export const isSwingVault = (b: Block): boolean => !!b.id && (b.kind === 'vaultDoor' || !!b.vault);
export const leafId = (doorId: string): string => `${doorId}~offen`;

/**
 * Aufgeschwenktes Türblatt als eigener Block, 90° zur Wand. Maße wie die Modelle: runde Tresortür (`createSafe`, Scharnier
 * links, schwenkt in den Raum davor) und Panzertür (`createReserveLayerDoor`, Scharnier am unteren Achsenende).
 */
export function openLeaf(b: Block): Block {
  const base = { id: leafId(b.id!), kind: 'prop' as const, spawnOn: 'vault' as const };
  if (b.kind === 'vaultDoor') {
    const m = b.flip ? -1 : 1;
    return { ...base, pos: vec3(b.pos.x - 0.84 * m, b.pos.y - 0.25, b.pos.z - (b.size.z / 2 + 0.83) * m), size: vec3(0.34, b.size.y - 0.5, 1.56) };
  }
  const alongX = b.size.x >= b.size.z;
  const len = alongX ? b.size.x : b.size.z;
  const thick = alongX ? b.size.z : b.size.x;
  return alongX
    ? { ...base, pos: vec3(b.pos.x - len / 2, b.pos.y, b.pos.z + len / 2), size: vec3(thick, b.size.y, len) }
    : { ...base, pos: vec3(b.pos.x - len / 2, b.pos.y, b.pos.z - len / 2), size: vec3(len, b.size.y, thick) };
}

/** Karte um die offenen Türblätter ergänzen; sie erscheinen erst, wenn die Tür aufgeschwenkt ist. */
export function withVaultLeaves(m: MissionDefinition): MissionDefinition {
  const leaves = m.blocks.filter(isSwingVault).map(openLeaf);
  return leaves.length ? { ...m, blocks: [...m.blocks, ...leaves] } : m;
}
