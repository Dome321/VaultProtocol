import { describe, expect, it } from 'vitest';
import type { MissionDefinition } from '../../core/mission';
import { BOARD_TEXTS } from './boardTexts';

const mods = import.meta.glob<Record<string, unknown>>('../../levels/*.ts', { eager: true });
const ids = new Set(Object.values(mods).flatMap((m) => Object.values(m))
  .filter((x): x is MissionDefinition => !!x && typeof x === 'object' && 'blocks' in x && 'interactables' in x && 'id' in x).map((m) => m.id));

describe('Wandtafeln', () => {
  it('jede Karte hat eigene Zeilen, keine borgt sich die einer anderen', () => {
    for (const id of ids) expect(BOARD_TEXTS[id], id).toBeDefined();
    const seen = Object.values(BOARD_TEXTS).map((t) => JSON.stringify(t.info));
    expect(new Set(seen).size).toBe(seen.length);
  });
});
