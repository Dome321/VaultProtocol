import { describe, expect, it } from 'vitest';
import { HeistSession, type HeistEvent, type PlayerFrameInput } from './heist';
import { normalize, sub, vec3, type Vec3 } from './math';
import type { MissionDefinition } from './mission';

const DT = 1 / 60;

function bank(extra: Partial<MissionDefinition> = {}): MissionDefinition {
  return {
    id: 'test-bank', name: 'Bank', playerStart: vec3(0, 1, -8), objectives: [{ id: 'vault', label: 'Tresor' }],
    blocks: [
      { pos: vec3(0, -0.1, 0), size: vec3(30, 0.2, 30), kind: 'floor' },
      { id: 'bioDoor', pos: vec3(0, 1.5, 8), size: vec3(2, 3, 0.3), kind: 'door' },
      { id: 'vaultDoor', pos: vec3(0, 1.5, 12), size: vec3(2, 3, 0.4), kind: 'vaultDoor' },
    ],
    interactables: [
      { id: 'bio', label: 'Biometrie-Scanner', pos: vec3(1.5, 1.3, 7.8), radius: 2, holdTime: 1, requires: 'fingerprint', effect: { open: 'bioDoor' } },
      { id: 'keyA', label: 'Schlüssel A', pos: vec3(-6, 1.2, 0), radius: 2, holdTime: 1, requires: 'badge', effect: { dualKey: { group: 'tresor', window: 5 }, open: 'vaultDoor', completes: 'vault' } },
      { id: 'keyB', label: 'Schlüssel B', pos: vec3(6, 1.2, 0), radius: 2, holdTime: 1, requires: 'badge', effect: { dualKey: { group: 'tresor', window: 5 }, open: 'vaultDoor', completes: 'vault' } },
    ],
    guards: [
      // steht still mit Blick nach +z, trägt Ausweis und Fingerabdruck
      { id: 'Direktionswache', pos: vec3(0, 0, 0), waypoints: [vec3(0, 0, 0)], badge: 'badge', fingerprint: 'fingerprint' },
    ],
    lightZones: [], ambientLight: 0.1,
    extraction: { pos: vec3(0, 0, -12), radius: 1.5 },
    ...extra,
  };
}

function at(pos: Vec3, look: Vec3, extra: Partial<PlayerFrameInput> = {}): PlayerFrameInput {
  return { pos, lookDir: normalize(sub(look, pos)), stance: 'crouch', moving: false, holdingInteract: false, ...extra };
}

function hold(s: HeistSession, input: PlayerFrameInput, seconds: number): HeistEvent[] {
  const out: HeistEvent[] = [...s.update(DT, { ...input, holdingInteract: false }).events];
  for (let t = 0; t < seconds; t += DT) out.push(...s.update(DT, { ...input, holdingInteract: true }).events);
  out.push(...s.update(DT, { ...input, holdingInteract: false }).events);
  return out;
}

const BEHIND = vec3(0, 1, -1.3);
const GUARD = vec3(0, 0.9, 0);

describe('Kartenkloner', () => {
  it('geduckt von hinten: Ausweis kopieren, Wache bleibt wach und ahnungslos', () => {
    const s = new HeistSession(bank(), () => false, undefined, { loadout: ['cloner'] });
    s.update(DT, at(BEHIND, GUARD));
    expect(s.update(DT, at(BEHIND, GUARD)).focus).toMatchObject({ kind: 'ready', target: { id: 'clone:Direktionswache' } });
    const ev = hold(s, at(BEHIND, GUARD), 2.6);
    expect(ev).toContainEqual({ type: 'itemCloned', guardId: 'Direktionswache', item: 'badge' });
    expect(s.inventory.has('badge')).toBe(true);
    expect(s.guards[0].conscious).toBe(true);
    expect(s.status).toBe('stealth');
    // nur einmal: danach wieder Überwältigen im Fokus
    expect(s.update(DT, at(BEHIND, GUARD)).focus).toMatchObject({ target: { id: 'takedown:Direktionswache' } });
  });

  it('stehend oder ohne Kloner: normales Überwältigen', () => {
    const a = new HeistSession(bank(), () => false, undefined, { loadout: ['cloner'] });
    expect(a.update(DT, at(BEHIND, GUARD, { stance: 'stand' })).focus).toMatchObject({ target: { id: 'takedown:Direktionswache' } });
    const b = new HeistSession(bank(), () => false, undefined, { loadout: [] });
    expect(b.update(DT, at(BEHIND, GUARD)).focus).toMatchObject({ target: { id: 'takedown:Direktionswache' } });
  });

  it('von vorne geht Klonen nicht', () => {
    const s = new HeistSession(bank(), () => false, undefined, { loadout: ['cloner'] });
    const front = vec3(0, 1, 1.3);
    const f = s.update(DT, at(front, GUARD)).focus;
    expect(f.kind === 'none' || !f.target.id.startsWith('clone:')).toBe(true);
  });
});

describe('Bewusstlose Wache: Ausweis und Fingerabdruck', () => {
  it('nach dem Überwältigen beides abnehmen, Biometrie-Schleuse öffnet', () => {
    const s = new HeistSession(bank(), () => false, undefined, { loadout: [] });
    const tk = s.update(DT, at(BEHIND, vec3(0, 1.2, 0), { stance: 'stand' })).focus;
    expect(tk, JSON.stringify(tk)).toMatchObject({ target: { id: 'takedown:Direktionswache' } });
    hold(s, at(BEHIND, vec3(0, 1.2, 0), { stance: 'stand' }), 3);
    expect(s.guards[0].conscious, JSON.stringify([s.guards[0].state, s.guards[0].pos, s.log.slice(-3)])).toBe(false);
    const g = s.guards[0].pos;
    const over = vec3(g.x - 0.9, 1, g.z - 0.9);
    const body = vec3(g.x, 0.4, g.z);
    const labels = (): string[] => {
      const f = s.update(DT, at(over, body));
      return f.focus.kind === 'none' ? [] : [f.focus.target.id];
    };
    expect(labels()[0]).toMatch(/^(badge|print):/);
    // Pager der Wache kann dazwischenkommen (gleiche Stelle) – dann zuerst beantworten
    for (let k = 0; k < 4 && !(s.inventory.has('badge') && s.inventory.has('fingerprint')); k++) hold(s, at(over, body), 3.2);
    expect(s.inventory.has('badge')).toBe(true);
    expect(s.inventory.has('fingerprint')).toBe(true);
    const ev = hold(s, at(vec3(1.5, 1, 6.6), vec3(1.5, 1.3, 7.8)), 1.2);
    expect(ev).toContainEqual({ type: 'opened', id: 'bioDoor' });
  });
});

describe('Zwei-Schlüssel-Regel', () => {
  it('beide Schlüssel im Zeitfenster → Tresor offen', () => {
    const s = new HeistSession(bank({ guards: [] }), () => false, undefined, { loadout: ['badge'] });
    const ev1 = hold(s, at(vec3(-5, 1, -1), vec3(-6, 1.2, 0)), 1.1);
    expect(ev1.map((e) => e.type)).toContain('dualKeyTurned');
    expect(ev1.map((e) => e.type)).not.toContain('opened');
    // 12 m in ~3 s hinüber (Sprint)
    for (let t = 0; t < 2.5; t += DT) s.update(DT, at(vec3(0, 1, -1), vec3(6, 1.2, 0)));
    const ev2 = hold(s, at(vec3(5, 1, -1), vec3(6, 1.2, 0)), 1.1);
    expect(ev2).toContainEqual({ type: 'opened', id: 'vaultDoor' });
    expect(s.completed.has('vault')).toBe(true);
  });

  it('wer beim zweiten Schlüssel ankommt, darf ihn in Ruhe drehen; loslassen lässt die Uhr weiterlaufen', () => {
    const run = (letGo: boolean) => {
      const s = new HeistSession(bank({ guards: [] }), () => false, undefined, { loadout: ['badge'] });
      hold(s, at(vec3(-5, 1, -1), vec3(-6, 1.2, 0)), 1.1);
      for (let t = 0; t < 4.6; t += DT) s.update(DT, at(vec3(0, 1, -1), vec3(6, 1.2, 0)));
      const ev = hold(s, at(vec3(5, 1, -1), vec3(6, 1.2, 0)), letGo ? 0.3 : 1.1);
      if (letGo) for (let t = 0; t < 1; t += DT) ev.push(...s.update(DT, at(vec3(5, 1, -1), vec3(6, 1.2, 0))).events);
      return ev.map((e) => e.type);
    };
    expect(run(false)).toContain('opened');
    expect(run(true)).toContain('dualKeyExpired');
  });

  it('zu langsam → beide springen zurück und sind wieder benutzbar', () => {
    const s = new HeistSession(bank({ guards: [] }), () => false, undefined, { loadout: ['badge'] });
    hold(s, at(vec3(-5, 1, -1), vec3(-6, 1.2, 0)), 1.1);
    const ev: HeistEvent[] = [];
    for (let t = 0; t < 6; t += DT) ev.push(...s.update(DT, at(vec3(0, 1, -1), vec3(6, 1.2, 0))).events);
    expect(ev).toContainEqual({ type: 'dualKeyExpired', group: 'tresor' });
    expect(s.interactables.find((i) => i.id === 'keyA')!.enabled).toBe(true);
    const ev2 = hold(s, at(vec3(5, 1, -1), vec3(6, 1.2, 0)), 1.1);
    expect(ev2.map((e) => e.type)).not.toContain('opened');
  });
});

describe('Level „Privatbank Vandenberg“ (Greybox)', async () => {
  const { VANDENBERG_MISSION: M } = await import('../levels/vandenberg');
  const { NavGrid } = await import('./navgrid');
  const { resolveVariants, variantPositions } = await import('./variants');

  function standFor(nav: InstanceType<typeof NavGrid>, pos: Vec3): Vec3 | undefined {
    for (const r of [0.6, 0.9, 1.2, 1.5]) {
      for (let k = 0; k < 12; k++) {
        const p = vec3(pos.x + r * Math.cos((k * Math.PI) / 6), 0, pos.z + r * Math.sin((k * Math.PI) / 6));
        if (nav.isWalkable(p) && nav.findPath(M.playerStart, p)) return vec3(p.x, 1, p.z);
      }
    }
    return undefined;
  }

  it('alle Objekte und Wachrouten sind erreichbar (Türen offen)', () => {
    const nav = NavGrid.fromMission(M);
    for (const id of ['storeDoor', 'secDoor', 'bioDoor', 'vaultDoor']) nav.open(id);
    for (const it of M.interactables) {
      for (const p of variantPositions(M, it.id)) expect(standFor(nav, p), `${it.id} @ ${p.x},${p.z}`).toBeDefined();
    }
    expect(nav.findPath(M.playerStart, M.extraction.pos)).not.toBeNull();
    for (const g of M.guards) {
      for (const route of [g.waypoints, ...(g.altRoutes ?? [])]) {
        for (let i = 0; i < route.length; i++) expect(nav.findPath(route[i], route[(i + 1) % route.length]), `${g.id} ${i}`).not.toBeNull();
      }
    }
  });

  it('Tresorschlüssel liegen weit genug auseinander, aber im Zeitfenster erreichbar', () => {
    const nav = NavGrid.fromMission(M);
    nav.open('bioDoor');
    const a = M.interactables.find((i) => i.id === 'keyA')!;
    const b = M.interactables.find((i) => i.id === 'keyB')!;
    const from = standFor(nav, a.pos)!;
    const path = [from, ...nav.findPath(from, standFor(nav, b.pos)!)!];
    let len = 0;
    for (let i = 1; i < path.length; i++) len += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
    expect(len).toBeGreaterThan(10);
    // Beim Drehen steht die Uhr, es zählt nur der Weg plus halbe Sekunde zum Umdrehen:
    // Sprint (5,6 m/s, render/player.ts) reicht auch mit schwerer Waffe, Gehen (3,3 m/s) nicht
    expect(len / (5.6 * 0.7) + 0.5, `Weg ${len.toFixed(1)} m`).toBeLessThan(a.effect.dualKey!.window);
    expect(len / 3.3 + 0.5, `Weg ${len.toFixed(1)} m`).toBeGreaterThan(a.effect.dualKey!.window);
  });

  it('lautloser Durchlauf: Prokurist ausschalten, Schleuse, beide Schlüssel, Gold zum Aufzug', () => {
    const m = resolveVariants(M, 2);
    const prok = { ...M.guards[0], pos: vec3(-10, 0, -2), waypoints: [vec3(-10, 0, -2)] };
    const s = new HeistSession({ ...m, guards: [prok], cameras: [], civilians: [] }, () => false, undefined, { loadout: [] });
    // Überwältigen von hinten (Wache blickt nach +z)
    hold(s, at(vec3(-10, 1, -3.3), vec3(-10, 1.2, -2), { stance: 'stand' }), 3);
    expect(s.guards[0].conscious).toBe(false);
    const body = vec3(s.guards[0].pos.x, 0.4, s.guards[0].pos.z);
    const over = vec3(body.x - 0.9, 1, body.z - 0.9);
    for (let k = 0; k < 4 && !(s.inventory.has('badge') && s.inventory.has('fingerprint')); k++) hold(s, at(over, body), 3.2);
    expect(s.inventory.has('fingerprint')).toBe(true);
    const doUse = (id: string, secs = 4) => {
      const it = s.interactables.find((i) => i.id === id)!;
      const from = standFor(s.nav, it.pos)!;
      expect(from, id).toBeDefined();
      hold(s, at(from, it.pos), secs);
    };
    doUse('bioDoor');
    doUse('keyA', 1.1);
    doUse('keyB', 1.1);
    expect(s.completed.has('vault')).toBe(true);
    doUse('gold');
    expect(s.carried).not.toBeNull();
    doUse('storeDoor', 0.1);
    // Dietrich-Minispiel
    for (let t = 0, prev = false; t < 20 && s.minigame; t += DT) {
      const g = s.minigame;
      const press: boolean = Math.abs(g.indicator - (g.window[0] + g.window[1]) / 2) < 0.03 && !prev;
      prev = press;
      s.update(DT, at(vec3(10.75, 1, -5), vec3(10.75, 1.2, -4), { actionPressed: press }));
    }
    const exit = vec3(M.extraction.pos.x, 1, M.extraction.pos.z);
    s.update(DT, at(exit, vec3(exit.x - 3, 1, exit.z)));
    expect(s.carried).toBeNull();
    expect(s.requiredDone()).toBe(true);
    hold(s, at(vec3(exit.x - 0.5, 1, exit.z), exit), 1.5);
    expect(s.status).toBe('escaped');
    expect(s.securedLoot).toBe(120000);
  });
});
