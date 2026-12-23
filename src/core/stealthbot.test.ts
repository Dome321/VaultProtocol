import { describe, expect, it } from 'vitest';
import { HeistSession } from './heist';
import { vec3 } from './math';
import type { MissionDefinition } from './mission';
import { liveLineOfSight } from './stealthbot';
import { GREYBOX_MISSION } from '../levels/greybox';

describe('liveLineOfSight (Test-Bot)', () => {
  it('Tür sperrt die Sicht, bis sie geöffnet ist; erscheinende Blöcke erst ab dem Erscheinen', () => {
    const m: MissionDefinition = {
      ...GREYBOX_MISSION,
      blocks: [
        { pos: vec3(0, -0.1, 0), size: vec3(40, 0.2, 40), kind: 'floor' },
        { id: 'tuer', pos: vec3(0, 1.5, 0), size: vec3(2, 3, 0.2), kind: 'door' },
        { id: 'kiste', pos: vec3(5, 1, 0), size: vec3(1, 2, 1), kind: 'prop', spawnOn: 'effect' },
      ],
    };
    let session: HeistSession | undefined;
    const los = liveLineOfSight(m.blocks, () => session);
    session = new HeistSession(m, los);
    const a = vec3(0, 1, -3);
    const b = vec3(0, 1, 3);
    expect(los(a, b)).toBe(false);
    session.nav.open('tuer');
    expect(los(a, b)).toBe(true);
    const c = vec3(5, 1, -3);
    const d = vec3(5, 1, 3);
    expect(los(c, d)).toBe(true);
    session.nav.spawn('kiste');
    expect(los(c, d)).toBe(false);
  });
});
