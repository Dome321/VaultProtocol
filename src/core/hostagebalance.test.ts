import { describe, expect, it } from 'vitest';
import { GREYBOX_MISSION as M } from '../levels/greybox';
import { NavGrid } from './navgrid';
import { DEFAULT_POLICE, PoliceDirector, type PoliceContext } from './police';
import { Rng, vec3 } from './math';

const DT = 1 / 10;

/** Zeit (s) bis zum Zugriff (Stufe 3) mit `hostages` Geiseln; `releases` werden während der Absperrung freigelassen. */
function assaultTime(hostages: number, releases = 0): number {
  const nav = NavGrid.fromMission(M);
  const police = new PoliceDirector(M.police!.entries, (a, b) => nav.findPath(a, b));
  police.start(vec3(0, 0, 0));
  const ctx: PoliceContext = {
    dt: DT, playerPos: vec3(500, 1, 500), playerStance: 'crouch', playerMoving: false,
    los: () => false, nav, rng: new Rng(1), hostages, civiliansKilled: 0,
  };
  let released = 0;
  for (let t = 0; t < 600; t += DT) {
    if (police.stage === 2 && released < releases) {
      police.hostageReleased();
      released++;
      ctx.hostages = hostages - released;
    }
    police.update(ctx);
    if (police.stage >= 3) return t;
  }
  return Infinity;
}

describe('Geisel-Balance', () => {
  it('ohne Geiseln Zugriff nach ~75 s', () => {
    expect(assaultTime(0)).toBeCloseTo(DEFAULT_POLICE.assaultAt, 0);
  });

  it('jede Geisel verschiebt spürbar (≥ 10 s mehr), aber gedeckelt', () => {
    const times = [0, 1, 2, 3, 4].map((n) => assaultTime(n));
    for (let i = 1; i < 3; i++) expect(times[i] - times[i - 1], `${i} Geiseln`).toBeGreaterThanOrEqual(10);
    for (const t of times) expect(t).toBeLessThanOrEqual(DEFAULT_POLICE.assaultAt + DEFAULT_POLICE.negotiationMax + 1);
  });

  it('Freilassen bringt Zeit, aber insgesamt höchstens maxAssaultDelay', () => {
    expect(assaultTime(2, 1)).toBeGreaterThan(assaultTime(2));
    const worst = assaultTime(4, 4);
    expect(worst).toBeLessThanOrEqual(DEFAULT_POLICE.assaultAt + DEFAULT_POLICE.maxAssaultDelay + 1);
    expect(worst).toBeGreaterThan(DEFAULT_POLICE.assaultAt + DEFAULT_POLICE.negotiationMax);
  });
});
