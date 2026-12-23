import { describe, expect, it } from 'vitest';
import { HeistSession, type PlayerFrameInput } from './heist';
import { vec3 } from './math';
import { GREYBOX_MISSION } from '../levels/greybox';
import { mountAlarmButton } from './alarmMount';
import type { MissionDefinition } from './mission';

const BANKS = Object.values(import.meta.glob<Record<string, unknown>>('../levels/**/*.ts', { eager: true }))
  .flatMap((m) => Object.values(m)).filter((x): x is MissionDefinition => !!x && typeof x === 'object' && 'blocks' in x && 'playerStart' in x);

const DT = 1 / 60;
const at = vec3(-13, 1, -10);
const input = (over: Partial<PlayerFrameInput> = {}): PlayerFrameInput => ({ pos: at, lookDir: vec3(0, 0, 1), stance: 'stand', moving: false, holdingInteract: false, ...over });
const session = (o = {}) => new HeistSession({ ...GREYBOX_MISSION, guards: [], cameras: [], civilians: [] }, () => false, undefined, { handSlot: true, ...o });

describe('Hand im Inventar', () => {
  it('beginnt mit leeren Händen; der erste Schuss zieht nur die Waffe', () => {
    const s = session();
    expect(s.player.unarmed).toBe(true);
    const ammo = s.player.ammo;
    s.update(DT, input({ firing: true }));
    expect(s.player.unarmed).toBe(false);
    s.update(DT, input());
    expect(s.player.ammo).toBe(ammo);
    for (let i = 0; i < 60; i++) s.update(DT, input());
    s.update(DT, input({ firing: true }));
    expect(s.player.ammo).toBe(ammo - 1);
  });

  it('Mausrad läuft über die Hand, Taste 1 steckt weg', () => {
    const s = session();
    s.update(DT, input({ switchWeapon: 'next' }));
    expect(s.player.unarmed).toBe(false);
    s.update(DT, input({ switchWeapon: 'next' }));
    expect(s.player.unarmed).toBe(true); // nur eine Waffe dabei
    s.update(DT, input({ switchWeapon: 0 }));
    expect(s.player.unarmed).toBe(false);
    s.update(DT, input({ switchWeapon: 'hand' }));
    expect(s.player.unarmed).toBe(true);
  });

  it('im Sturm hat man die Waffe schon in der Hand, ohne Hand-Platz bleibt alles wie früher', () => {
    expect(session({ mode: 'sturm' }).player.unarmed).toBe(false);
    const s = session({ handSlot: false });
    s.update(DT, input({ switchWeapon: 'hand' }));
    expect(s.player.unarmed).toBe(false);
  });
});

describe('Alarmtaster', () => {
  it('hängen an Wand oder Möbel; nur ein Platz mitten im Raum braucht eine Standsäule', () => {
    const loose = BANKS.flatMap((m) => (m.alarmButtons ?? []).map((b) => `${m.id} ${b.x}/${b.z}: ${mountAlarmButton(b, m.blocks).kind}`)).filter((t) => t.endsWith('post'));
    expect(BANKS.length).toBeGreaterThan(15);
    expect(loose).toEqual(['m09-muenzamt 37.4/-8.4: post']);
  });
});
