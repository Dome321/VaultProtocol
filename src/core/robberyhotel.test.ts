import { describe, expect, it } from 'vitest';
import type { MissionDefinition } from './mission';
import { rob } from './robberbot';
import * as hotel from '../levels/hotel';

const HOTEL = Object.values(hotel).filter((v): v is MissionDefinition => !!v && typeof v === 'object' && 'blocks' in v && 'guards' in v);

describe('Überfälle von Anfang bis Ende', () => {
  it.each(HOTEL.map((m) => [m.name, m] as const))('%s: ausräumen und entkommen', (_n, m) => {
    const r = rob(m, 1);
    expect(r.missing, JSON.stringify(r)).toEqual([]);
    expect(r.status, JSON.stringify(r)).toBe('escaped');
  }, 120_000);
});
