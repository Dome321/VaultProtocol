import { describe, expect, it, vi } from 'vitest';
import { HeistSession } from '../core/heist';
import type { MissionDefinition } from '../core/mission';

vi.mock('../render/models/operative', () => ({ getKoopPlayerName: (i: number) => `Spieler ${i + 1}` }));
const { describeTarget } = await import('./targetLabel');

const mods = import.meta.glob<Record<string, unknown>>('../levels/*.ts', { eager: true });
const missions = Object.values(mods).flatMap((m) => Object.values(m))
  .filter((x): x is MissionDefinition => !!x && typeof x === 'object' && 'blocks' in x && 'interactables' in x);

describe('Zielbezeichnungen im HUD', () => {
  it.each(missions.map((m) => [m.id, m] as const))('%s: kein Ziel zeigt eine interne Kennung', (_id, m) => {
    const s = new HeistSession(m, () => false);
    const raw = [...m.interactables.map((i) => i.id), `drillfix:${m.interactables[0].id}`, 'extract', 'callGetaway', 'revive:crew']
      .filter((id) => describeTarget(id, s).includes(id) || describeTarget(id, s) === 'Objekt');
    expect(raw).toEqual([]);
  });

  it('Bohrer und Funkmast heißen richtig', () => {
    const m4 = missions.find((m) => m.id === 'm04-sektor4')!;
    const s = new HeistSession(m4, () => false);
    expect(describeTarget('drillfix:goldDoor', s)).toBe('Bohrer (verklemmt)');
    expect(describeTarget('jammer', s)).toBe('Funkmast (Störsender)');
  });
});
