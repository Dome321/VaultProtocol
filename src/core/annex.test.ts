import { describe, expect, it } from 'vitest';
import { MIRAGE_MISSION } from '../levels/mirage';
import { MUENZAMT_MISSION } from '../levels/muenzamt';
import { RESERVE_MISSION } from '../levels/reserve';
import { forDifficulty, withAnnex } from './annex';
import { HeistSession, type PlayerFrameInput } from './heist';
import { normalize, sub, vec3, type Vec3 } from './math';
import type { MissionDefinition } from './mission';
import { NavGrid } from './navgrid';

const DT = 1 / 60;
const BIG = [MIRAGE_MISSION, MUENZAMT_MISSION, RESERVE_MISSION];

function standFor(nav: NavGrid, p: Vec3): Vec3 | undefined {
  for (let r = 0.3; r <= 1.7; r += 0.2) for (let a = 0; a < 16; a++) {
    const q = vec3(p.x + Math.sin((a * Math.PI) / 8) * r, nav.groundY(p) + 1, p.z + Math.cos((a * Math.PI) / 8) * r);
    if (nav.isWalkable(q)) return q;
  }
  return undefined;
}

/** Spielt einen Flügel ohne Wachen: benutzt Objekte der Reihe nach und prüft, dass jedes vom Spieler zu Fuß erreichbar ist. */
function driver(m: MissionDefinition, items: string[]) {
  const s = new HeistSession({ ...m, guards: [], cameras: [], civilians: [], lasers: [], sweepers: [] }, () => true, undefined, { seed: 1, loadout: items as never[] });
  let pos = vec3(m.playerStart.x, 1, m.playerStart.z);
  const at = (look: Vec3, extra: Partial<PlayerFrameInput> = {}): PlayerFrameInput => ({ pos, lookDir: normalize(sub(look, pos)), stance: 'stand', moving: false, holdingInteract: false, ...extra });
  const wait = (seconds: number) => { for (let t = 0; t < seconds; t += DT) s.update(DT, at(vec3(pos.x, pos.y, pos.z + 1))); };
  const use = (id: string) => {
    const it = s.interactables.find((i) => i.id === id)!;
    const all: Vec3[] = [];
    for (let r = 0.3; r <= 1.7; r += 0.2) for (let a = 0; a < 16; a++) {
      const q = vec3(it.pos.x + Math.sin((a * Math.PI) / 8) * r, s.nav.groundY(it.pos) + 1, it.pos.z + Math.cos((a * Math.PI) / 8) * r);
      if (s.nav.isWalkable(q)) all.push(q);
    }
    const from = all.find((q) => s.nav.findPath(pos, q));
    expect(from, `${id} zu Fuß erreichbar`).toBeDefined();
    pos = from!;
    s.update(DT, at(it.pos));
    for (let t = 0; t < 12 && it.enabled && !s.minigame; t += DT) {
      s.update(DT, at(it.pos, { holdingInteract: true }));
      if (it.effect.dualKey && t > 1) break;
    }
    let prev = false;
    for (let t = 0; t < 40 && s.minigame; t += DT) {
      const g = s.minigame;
      const press: boolean = Math.abs(g.indicator - (g.window[0] + g.window[1]) / 2) < 0.03 && !prev;
      prev = press;
      s.update(DT, at(it.pos, { actionPressed: press }));
    }
    s.update(DT, at(it.pos));
  };
  const closed = (door: string) => s.nav.blocks(door);
  return { s, use, wait, closed };
}

describe('Anbauten der großen Karten', () => {
  it('hängt Teile an und stellt Pflichtziele vor optionale', () => {
    const base = { ...MIRAGE_MISSION, objectives: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B', optional: true }] };
    const m = withAnnex(base, { objectives: [{ id: 'c', label: 'C' }] });
    expect(m.objectives.map((o) => o.id)).toEqual(['a', 'c', 'b']);
    expect(base.objectives).toHaveLength(2);
  });

  it.each(BIG)('$name wird je Schwierigkeit voller', (m) => {
    const count = (d: 'normal' | 'hard' | 'pro') => { const x = forDifficulty(m, d); return x.guards.length + (x.cameras?.length ?? 0) + (x.lasers?.length ?? 0) + (x.sweepers?.length ?? 0); };
    expect(count('hard')).toBeGreaterThan(count('normal'));
    expect(count('pro')).toBeGreaterThan(count('hard'));
  });

  it.each(BIG)('$name: jede Id nur einmal, jede Tür mit Schloss', (m) => {
    for (const ids of [m.blocks.flatMap((b) => b.id ?? []), m.interactables.map((i) => i.id), m.guards.map((g) => g.id), (m.cameras ?? []).map((c) => c.id)]) expect(new Set(ids).size, ids.join()).toBe(ids.length);
    const doors = m.blocks.filter((b) => b.id && b.kind === 'door').map((b) => b.id!);
    const opened = new Set(m.interactables.map((i) => i.effect.open));
    const police = new Set((m.police?.ways ?? []).map((w) => w.door));
    for (const d of doors) expect(opened.has(d) || police.has(d), d).toBe(true);
  });

  it('Casino: nach dem Alarm lässt sich das Gitter zum Personalgang von Hand öffnen', () => {
    const { s, use, closed } = driver(MIRAGE_MISSION, []);
    (s as unknown as { raiseAlarm(r: string): void }).raiseAlarm('Test');
    s.update(DT, { pos: vec3(0, 1, 0), lookDir: vec3(0, 0, 1), stance: 'stand', moving: false, holdingInteract: false });
    expect(closed('shutterStaff')).toBe(true);
    use('shutterHand');
    expect(closed('shutterStaff')).toBe(false);
  });

  it('Casino: Direktion, Tresorcode, Schlüsselschalter, Zeitschloss, Beute', () => {
    const { s, use, wait, closed } = driver(MIRAGE_MISSION, []);
    expect(s.nav.findPath(MIRAGE_MISSION.playerStart, vec3(5, -4.2, 6))).toBeNull();
    use('direktionDoor'); use('direktionPc');
    expect(s.inventory.has('tresorcode')).toBe(true);
    use('kellerDoor'); use('vorraumDoor'); use('casinoKeyA');
    expect(closed('tresorGitter')).toBe(true);
    use('casinoKeyB');
    expect(closed('tresorGitter')).toBe(false);
    use('hauptTresor'); wait(30);
    expect(closed('hauptTresor')).toBe(true);
    wait(12);
    expect(closed('hauptTresor')).toBe(false);
    use('tresorBar1');
    expect(s.carried?.value).toBe(55000);
  });

  it('Münzamt: erst mit Platte, Papier und Seriennummern druckt die Maschine', () => {
    const { s, use, wait } = driver(MUENZAMT_MISSION, []);
    use('keycard'); use('ctrlDoor'); use('druckDoor'); use('atelierDoor'); use('gravurplatte'); use('papierDoor'); use('sicherheitspapier'); use('plateEin'); use('papierEin');
    use('druckstart');
    expect(s.timelocks).toHaveLength(0);
    use('seriennummern'); use('druckstart');
    expect(s.timelocks[0]?.label).toBe('Druckauftrag');
    expect(s.bags).toHaveLength(0);
    wait(61);
    expect(s.bags.map((b) => b.objective)).toEqual(['druck', 'druck']);
    expect(s.completed.has('druck')).toBe(false);
  });

  it('Münzamt: Akte oben, Schmelzkarte und Gussform, dann unten eigene Barren gießen', () => {
    const { s, use, wait, closed } = driver(MUENZAMT_MISSION, []);
    expect(s.nav.findPath(MUENZAMT_MISSION.playerStart, vec3(7, 6, 0))).toBeNull();
    use('keycard'); use('plateDoor'); use('treppenDoor'); use('sokoDoor'); use('sokoAkte'); use('schmelzkarte');
    expect(s.completed.has('akte')).toBe(true);
    use('stempelDoor'); use('gussform'); use('kabinettDoor'); use('schmelzeDoor'); use('barrenDoor');
    expect(closed('barrenDoor')).toBe(false);
    use('formEin'); use('guss');
    expect(s.timelocks).toHaveLength(0);
    use('altgold'); use('guss');
    expect(s.timelocks[0]?.label).toBe('Guss');
    wait(51);
    expect(s.bags.map((b) => b.objective)).toEqual(['guss', 'guss']);
    for (const b of s.bags) expect(s.nav.groundY(b.pos)).toBeCloseTo(-4.2);
  });

  it('Bundesreserve: Schließplan, Direktionsschlüssel, beide Schalter, Tresorelektronik, Beute', () => {
    const { s, use, closed } = driver(RESERVE_MISSION, []);
    use('nordDoor'); use('archivDoor'); use('schliessplan'); use('direktorDoor'); use('siegel');
    expect(s.inventory.has('siegel')).toBe(true);
    use('reserveKeyA'); use('reserveKeyB');
    expect(closed('schleuse')).toBe(false);
    use('kellerDoor');
    use('devisenTresor');
    expect(closed('devisenTresor')).toBe(false);
    use('devisenGold');
    expect(s.carried?.value).toBe(90000);
  });

  it('abgeschaltete Lichtschranken lösen nicht mehr aus', () => {
    const m = forDifficulty(RESERVE_MISSION, 'normal');
    for (const off of [false, true]) {
      const s = new HeistSession({ ...m, guards: [], cameras: [], civilians: [], sweepers: [], lasers: m.lasers!.filter((l) => l.id === 'Schleuse 1').map((l) => ({ ...l, onTime: undefined, offTime: undefined })) }, () => true, undefined, { seed: 1, loadout: [] });
      if (off) (s as unknown as { friedLasers: Set<string> }).friedLasers.add('Schleuse 1');
      for (let x = 10.5; x < 12.5; x += 0.05) s.update(DT, { pos: vec3(x, -3.2, 8), lookDir: vec3(1, 0, 0), stance: 'stand', moving: true, holdingInteract: false });
      expect(s.status === 'stealth').toBe(off);
    }
  });

  it('jedes neue Objekt hat Platz zum Davorstehen', () => {
    for (const m of BIG) {
      const nav = NavGrid.fromMission(m);
      for (const b of m.blocks) if (b.id && !b.spawnOn) nav.open(b.id);
      for (const i of m.interactables) expect(standFor(nav, i.pos), `${m.id} ${i.id}`).toBeDefined();
    }
  });
});
