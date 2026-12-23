import { describe, expect, it } from 'vitest';
import { GREYBOX_MISSION } from '../levels/greybox';
import { HeistSession, type PlayerFrameInput } from './heist';
import { LOOT_KINDS } from './loot';
import { normalize, sub, vec3, type Vec3 } from './math';
import { NavGrid } from './navgrid';

const DT = 1 / 60;

function standAt(pos: Vec3, lookAt: Vec3, extra: Partial<PlayerFrameInput> = {}): PlayerFrameInput {
  return { pos, lookDir: normalize(sub(lookAt, pos)), stance: 'crouch', moving: false, holdingInteract: false, ...extra };
}

function tick(s: HeistSession, input: PlayerFrameInput, seconds: number) {
  for (let t = 0; t < seconds; t += DT) s.update(DT, input);
}

/** Hält F vor einem Missionsobjekt, bis es abgeschlossen ist (max. 10 s). */
function useObject(s: HeistSession, id: string) {
  const it = s.mission.interactables.find((i) => i.id === id)!;
  const from = vec3(it.pos.x - 1, 1, it.pos.z - 1);
  for (let t = 0; t < 10 && s.interactables.find((i) => i.id === id)!.enabled; t += DT) {
    s.update(DT, standAt(from, it.pos, { holdingInteract: true }));
  }
  s.update(DT, standAt(from, it.pos)); // loslassen
  // Zeitschloss: Countdown abwarten
  for (let t = 0; t < 120 && s.timelocks.some((x) => x.id === id); t += DT) s.update(DT, standAt(from, it.pos));
}

/** Dietrich ansetzen und jeden Stift genau im grünen Fenster setzen. */
function pickLock(s: HeistSession, id: string) {
  const it = s.mission.interactables.find((i) => i.id === id)!;
  const from = vec3(it.pos.x - 1, 1, it.pos.z - 1);
  for (let t = 0; t < 3 && !s.minigame; t += DT) s.update(DT, standAt(from, it.pos, { holdingInteract: true }));
  let prev = false;
  for (let t = 0; t < 20 && s.minigame; t += DT) {
    const g = s.minigame;
    const mid = (g.window[0] + g.window[1]) / 2;
    // nur einmal pro Annäherung drücken (wie ein echter Tastendruck)
    const press: boolean = Math.abs(g.indicator - mid) < 0.03 && !prev;
    prev = press;
    s.update(DT, standAt(from, it.pos, { actionPressed: press }));
  }
}

const EXIT_POS = GREYBOX_MISSION.extraction.pos;
const EXIT = vec3(EXIT_POS.x, 1, EXIT_POS.z);

/** Am Fluchtpunkt F halten (Blick auf die Markierung). */
function extract(s: HeistSession) {
  tick(s, standAt(vec3(EXIT.x - 0.5, 1, EXIT.z + 0.5), EXIT, { holdingInteract: true }), 1.5);
}

describe('HeistSession (Greybox)', () => {
  it('Ghost-Durchlauf: Karte → Tresor → Tasche sichern → Abhauen', () => {
    const s = new HeistSession(GREYBOX_MISSION, () => false);
    useObject(s, 'officeDoor');
    useObject(s, 'keycard');
    expect(s.inventory.has('keycard')).toBe(true);
    useObject(s, 'vaultDoor');
    useObject(s, 'cashA');
    expect(s.carried?.value).toBe(25000);
    expect(s.securedLoot).toBe(0); // zählt erst beim Sichern
    s.update(DT, standAt(EXIT, vec3(0, 1, 0)));
    expect(s.carried).toBeNull();
    expect(s.securedLoot).toBe(25000);
    expect(s.completed.has('loot')).toBe(true);
    expect(s.status).toBe('stealth'); // kein Auto-Ende mehr
    extract(s);
    expect(s.status).toBe('escaped');
    const d = s.debrief();
    expect(d.ghost).toBe(true);
    expect(d.loot).toBe(25000);
  });

  it('Tresor bleibt ohne Schlüsselkarte zu', () => {
    const s = new HeistSession(GREYBOX_MISSION, () => false);
    const frame = s.update(DT, standAt(vec3(0, 1, 0), vec3(0, 1, 2), { holdingInteract: true }));
    expect(frame.focus).toMatchObject({ kind: 'locked', missing: 'keycard' });
  });

  it('Abhauen ist erst nach den Pflichtzielen möglich', () => {
    const s = new HeistSession(GREYBOX_MISSION, () => false);
    extract(s);
    expect(s.status).toBe('stealth');
  });

  it('Hände voll: zweite Tasche gesperrt, nach Ablegen (G) wieder aufnehmbar', () => {
    const s = new HeistSession(GREYBOX_MISSION, () => false);
    useObject(s, 'officeDoor');
    useObject(s, 'keycard');
    useObject(s, 'vaultDoor');
    useObject(s, 'cashA');
    const cashB = s.mission.interactables.find((i) => i.id === 'cashB')!;
    const f = s.update(DT, standAt(vec3(cashB.pos.x - 1, 1, cashB.pos.z - 1), cashB.pos));
    expect(f.focus).toMatchObject({ kind: 'locked', missing: 'freeHands' });

    const here = vec3(0, 1, 6);
    const drop = s.update(DT, standAt(here, vec3(0, 1, 9), { dropBag: true }));
    expect(drop.events).toContainEqual({ type: 'bagDrop', bagId: 'cashA' });
    expect(s.carried).toBeNull();
    expect(s.bags).toHaveLength(1);

    const bag = s.bags[0];
    tick(s, standAt(here, bag.pos, { holdingInteract: true }), 0.8);
    expect(s.carried?.id).toBe('cashA');
  });

  it('Gold ist schwer: langsamer und kein Sprint', () => {
    const s = new HeistSession(GREYBOX_MISSION, () => false);
    useObject(s, 'officeDoor');
    useObject(s, 'keycard');
    useObject(s, 'vaultDoor');
    expect(s.speedMultiplier()).toBe(1);
    useObject(s, 'gold');
    expect(s.carried?.kind).toBe('gold');
    expect(s.speedMultiplier()).toBeLessThan(0.7);
    expect(s.canSprint()).toBe(false);
  });

  it('Kameras im Sicherheitsraum abschalten', () => {
    const s = new HeistSession(GREYBOX_MISSION, () => false);
    expect(s.cameras.length).toBeGreaterThan(0);
    useObject(s, 'officeDoor');
    pickLock(s, 'secDoor');
    useObject(s, 'monitors');
    expect(s.cameras.every((c) => c.state === 'off')).toBe(true);
    expect(s.completed.has('cams')).toBe(true);
  });

  it('Entdeckung bei freier Sicht führt zu lautem Alarm', () => {
    const s = new HeistSession(GREYBOX_MISSION, () => true);
    const p: PlayerFrameInput = { pos: vec3(-8, 1, -2), lookDir: vec3(-1, 0, 0), stance: 'stand', moving: false, holdingInteract: false };
    tick(s, p, 12);
    expect(s.timesSpotted).toBeGreaterThan(0);
    expect(s.status).toBe('loud');
    expect(s.debrief().ghost).toBe(false);
  });
});

describe('Takedown & Pager', () => {
  // Hallen-Wache steht anfangs bei (-11, 0, -2), Blick +Z, und wartet 2 s am ersten Wegpunkt.
  const behind = vec3(-11, 1, -3.3);
  const guardAt = vec3(-11, 1.2, -2);

  function takedown(s: HeistSession) {
    tick(s, standAt(behind, guardAt, { holdingInteract: true }), 1.15);
    s.update(DT, standAt(behind, guardAt));
  }

  it('von hinten überwältigen, Pager klingelt, beantworten hält Stealth', () => {
    const s = new HeistSession(GREYBOX_MISSION, () => false);
    takedown(s);
    const g = s.guards.find((x) => x.id === 'Wache Halle')!;
    expect(g.state).toBe('down');
    expect(s.takedowns).toBe(1);

    tick(s, standAt(behind, guardAt), 2.6);
    expect(s.pager?.guardId).toBe('Wache Halle');

    const body = vec3(g.pos.x, 0.4, g.pos.z);
    tick(s, standAt(vec3(body.x, 1, body.z - 1.2), body, { holdingInteract: true }), 3.2);
    expect(s.pager).toBeNull();
    expect(s.pagersUsed).toBe(1);
    expect(s.status).toBe('stealth');
  });

  it('nicht beantworteter Pager löst Alarm aus', () => {
    const s = new HeistSession(GREYBOX_MISSION, () => false);
    takedown(s);
    tick(s, standAt(EXIT, vec3(0, 1, 0)), 2.6 + 8.5);
    expect(s.status).toBe('loud');
  });

  it('Pager über dem Limit wird nicht geglaubt', () => {
    const s = new HeistSession(GREYBOX_MISSION, () => false);
    s.pagersUsed = s.maxPagers;
    takedown(s);
    tick(s, standAt(behind, guardAt), 2.6);
    const g = s.guards.find((x) => x.id === 'Wache Halle')!;
    const body = vec3(g.pos.x, 0.4, g.pos.z);
    tick(s, standAt(vec3(body.x, 1, body.z - 1.2), body, { holdingInteract: true }), 3.2);
    expect(s.status).toBe('loud');
  });

  it('von vorne ist kein Takedown möglich', () => {
    const s = new HeistSession(GREYBOX_MISSION, () => false);
    const front = vec3(-11, 1, -0.8);
    const f = s.update(DT, standAt(front, guardAt, { holdingInteract: true }));
    expect(f.focus.kind === 'ready' && f.focus.target.id.startsWith('takedown:')).toBe(false);
  });
});

describe('Bewusstlose & Licht', () => {
  it('Bewusstloser im Dunkeln wird von einer entfernten Kamera nicht bemerkt', () => {
    const s = new HeistSession(
      {
        ...GREYBOX_MISSION,
        guards: [{ id: 'A', pos: vec3(0, 0, 10), waypoints: [] }],
        cameras: [{ id: 'cam', pos: vec3(0, 2.7, 0), yaw: 0, pitch: 0.1, sweep: 0, sweepSpeed: 0 }],
        lightZones: [],
        ambientLight: 0.1,
        blocks: [{ pos: vec3(0, -0.1, 0), size: vec3(40, 0.2, 40), kind: 'floor' }],
      },
      () => true,
    );
    s.guards[0].knockOut();
    tick(s, standAt(vec3(0, 1, -15), vec3(0, 1, -20)), 1);
    expect(s.cameras[0].state).toBe('active');
  });
});

describe('Zeitschloss (M3)', () => {
  it('Tresor öffnet erst nach 45 s Countdown, mit Start- und Ende-Event', () => {
    const s = new HeistSession({ ...GREYBOX_MISSION, guards: [] }, () => false);
    useObject(s, 'officeDoor');
    useObject(s, 'keycard');
    const it = s.mission.interactables.find((i) => i.id === 'vaultDoor')!;
    const from = vec3(it.pos.x - 1, 1, it.pos.z - 1);
    const events: string[] = [];
    let opened = false;
    for (let t = 0; t < 4.2; t += DT) {
      const f = s.update(DT, standAt(from, it.pos, { holdingInteract: true }));
      events.push(...f.events.map((e) => e.type));
    }
    expect(events).toContain('timelockStarted');
    expect(s.timelocks[0].remaining).toBeGreaterThan(44);
    expect(s.completed.has('vault')).toBe(false);
    for (let t = 0; t < 44; t += DT) {
      const f = s.update(DT, standAt(from, it.pos));
      opened ||= f.opened.includes('vaultDoor');
    }
    expect(opened).toBe(false);
    for (let t = 0; t < 1.5 && !opened; t += DT) {
      const f = s.update(DT, standAt(from, it.pos));
      opened ||= f.opened.includes('vaultDoor');
      if (f.events.some((e) => e.type === 'timelockDone')) events.push('timelockDone');
    }
    expect(opened).toBe(true);
    expect(events).toContain('timelockDone');
    expect(s.completed.has('vault')).toBe(true);
    expect(s.timelocks).toHaveLength(0);
  });
});

describe('Fluchtphase (M3)', () => {
  it('Laut: Fluchtwagen muss angefordert werden und braucht 30 s', () => {
    const s = new HeistSession({ ...GREYBOX_MISSION, guards: [], civilians: [] }, () => false);
    useObject(s, 'officeDoor');
    useObject(s, 'keycard');
    useObject(s, 'vaultDoor');
    useObject(s, 'cashA');
    (s as unknown as { raiseAlarm(r: string): void }).raiseAlarm('Test');
    s.player.health = 1e9;
    expect(s.status).toBe('loud');
    expect(s.getawayReady).toBe(false);
    // F am Fluchtpunkt: zuerst nur anfordern, nicht abhauen
    extract(s);
    expect(s.status).toBe('loud');
    expect(s.getawayRemaining).toBeGreaterThan(27);
    expect(s.securedLoot).toBe(25000); // Tasche ist im Fluchtbereich trotzdem gesichert
    tick(s, standAt(EXIT, vec3(-13, 1, -10)), 29);
    expect(s.getawayReady).toBe(false);
    tick(s, standAt(EXIT, vec3(-13, 1, -10)), 1.5);
    expect(s.getawayReady).toBe(true);
    extract(s);
    expect(s.status).toBe('escaped');
  });

  it('Lautlos: Fluchtwagen sofort bereit', () => {
    const s = new HeistSession(GREYBOX_MISSION, () => false);
    expect(s.getawayReady).toBe(true);
    expect(s.getawayRemaining).toBeNull();
  });
});

describe('Level-Balance (Greybox)', () => {
  it('Hinterhof: Start, Hinterausgang, Halle und Fluchtwagen sind verbunden; Fluchtpunkt liegt außen', () => {
    const nav = NavGrid.fromMission(GREYBOX_MISSION);
    const start = GREYBOX_MISSION.playerStart;
    const exit = GREYBOX_MISSION.extraction.pos;
    expect(start.z).toBeLessThan(-12);
    expect(exit.z).toBeLessThan(-12);
    expect(nav.findPath(start, vec3(-9, 0, -3))).not.toBeNull(); // Schalterhalle
    expect(nav.findPath(vec3(-9, 0, -3), exit)).not.toBeNull();
    // Polizei kommt vom Haupteingang auch in den Hof
    for (const e of GREYBOX_MISSION.police!.entries) expect(nav.findPath(e, start)).not.toBeNull();
    // Geöffnete Türen sind für Wachen/Polizei begehbar (Regression: Raster schloss 1,5-m-Türen)
    expect(nav.findPath(vec3(-9, 0, -3), vec3(8, 0, -2))).toBeNull();
    nav.open('officeDoor');
    expect(nav.findPath(vec3(-9, 0, -3), vec3(8, 0, -2))).not.toBeNull();
    nav.open('vaultDoor');
    nav.open('secDoor');
    expect(nav.findPath(vec3(-9, 0, -3), vec3(0, 0, 8))).not.toBeNull();
    expect(nav.findPath(vec3(8, 0, -2), vec3(12, 0, 8))).not.toBeNull();
    // Start nicht direkt im Fluchtpunkt
    expect(Math.hypot(start.x - exit.x, start.z - exit.z)).toBeGreaterThan(GREYBOX_MISSION.extraction.radius);
  });

  it('Kamera Halle erfasst den Spieler am Startpunkt nicht (Orientierung ohne Verdacht)', () => {
    const s = new HeistSession({ ...GREYBOX_MISSION, guards: [] }, () => true);
    const start = vec3(GREYBOX_MISSION.playerStart.x, 1, GREYBOX_MISSION.playerStart.z);
    let max = 0;
    for (let t = 0; t < 30; t += DT) {
      s.update(DT, standAt(start, vec3(0, 1, 0), { stance: 'stand' }));
      max = Math.max(max, s.cameras[0].detection);
    }
    expect(max).toBe(0);
  });
});

describe('Sicherheitssysteme & Werkzeuge (M2a)', () => {
  it('Stromkasten: Kameras und Laser aus, Licht fällt auf Notlicht, Wachen sehen nach', () => {
    const s = new HeistSession(GREYBOX_MISSION, () => false);
    const vaultLight = s.lightAt(vec3(0, 1.5, 7));
    useObject(s, 'powerBox');
    expect(s.powerOn).toBe(false);
    expect(s.cameras.every((c) => c.state === 'off')).toBe(true);
    expect(s.lasers.every((l) => !l.active)).toBe(true);
    expect(s.lightAt(vec3(0, 1.5, 7))).toBeLessThan(vaultLight);
    expect(s.guards.some((g) => g.state === 'suspicious')).toBe(true);
    expect(s.status).toBe('stealth');
  });

  it('Laser: stehend löst Alarm aus, geduckt passt man darunter durch', () => {
    const crouch = new HeistSession(GREYBOX_MISSION, () => false);
    tick(crouch, { pos: vec3(0, 0.55, 3.5), lookDir: vec3(0, 0, 1), stance: 'crouch', moving: true, holdingInteract: false }, 0.5);
    expect(crouch.status).toBe('stealth');

    const stand = new HeistSession(GREYBOX_MISSION, () => false);
    tick(stand, { pos: vec3(0, 1, 3.5), lookDir: vec3(0, 0, 1), stance: 'stand', moving: true, holdingInteract: false }, 0.1);
    expect(stand.status).toBe('loud');
  });

  it('Blinkender Laser löst nur in der An-Phase aus', () => {
    const s = new HeistSession(GREYBOX_MISSION, () => false);
    const away = standAt(vec3(0, 0.55, 8), vec3(0, 1, 11));
    tick(s, away, 2.2); // An-Phase (0–2 s) abwarten → jetzt aus
    expect(s.lasers.find((l) => l.id === 'laserGold')!.active).toBe(false);
    tick(s, { ...away, pos: vec3(0, 0.55, 9.5) }, 0.5);
    expect(s.status).toBe('stealth');
    tick(s, { ...away, pos: vec3(0, 0.55, 9.5) }, 1.5); // Laser geht wieder an
    expect(s.status).toBe('loud');
  });

  it('Bohrer: läuft, verklemmt, wird repariert und legt Beute frei', () => {
    const s = new HeistSession(GREYBOX_MISSION, () => false);
    const before = s.maxLoot();
    expect(before).toBe(25000 * 2 + 60000 + 15000 + 20000 + 30000);
    useObject(s, 'boxes');
    expect(s.drills.length).toBe(1);
    const d = s.drills[0];
    const near = standAt(vec3(2.9, 1, 4.2), d.pos);
    let jams = 0;
    for (let t = 0; t < 120 && !d.done; t += DT) {
      s.update(DT, near);
      if (d.jammed) {
        jams++;
        // dynamisches Objekt „Bohrer reparieren“: F halten
        for (let k = 0; k < 2.2 / DT; k++) s.update(DT, standAt(vec3(2.9, 1, 4.2), d.pos, { holdingInteract: true }));
        s.update(DT, near);
      }
    }
    expect(jams).toBeGreaterThan(0);
    expect(d.done).toBe(true);
    expect(s.completed.has('boxes')).toBe(true);
    expect(s.bags.map((b) => b.kind).sort()).toEqual(['bonds', 'jewelry']);
  });

  it('Bohrer ohne Ausrüstung gesperrt', () => {
    const s = new HeistSession(GREYBOX_MISSION, () => false, undefined, { loadout: [] });
    useObject(s, 'boxes');
    expect(s.drills.length).toBe(0);
  });

  it('Gemälde ist schwer: langsamer und kein Sprint', () => {
    const s = new HeistSession(GREYBOX_MISSION, () => false);
    useObject(s, 'officeDoor');
    useObject(s, 'painting');
    expect(s.carried?.kind).toBe('painting');
    expect(s.speedMultiplier()).toBe(LOOT_KINDS.painting.speed);
    expect(s.canSprint()).toBe(false);
  });

  it('Dietrich: daneben drücken wirft einen Stift zurück, Weggehen bricht ab', () => {
    const s = new HeistSession(GREYBOX_MISSION, () => false);
    const it = s.mission.interactables.find((i) => i.id === 'secDoor')!;
    const from = vec3(it.pos.x - 1, 1, it.pos.z - 1);
    for (let t = 0; t < 1 && !s.minigame; t += DT) s.update(DT, standAt(from, it.pos, { holdingInteract: true }));
    const g = s.minigame!;
    expect(g).not.toBeNull();
    // einen Stift richtig setzen
    for (let t = 0; t < 5 && g.pinsSet === 0; t += DT) {
      const mid = (g.window[0] + g.window[1]) / 2;
      s.update(DT, standAt(from, it.pos, { actionPressed: Math.abs(g.indicator - mid) < 0.03 }));
    }
    expect(g.pinsSet).toBe(1);
    // daneben drücken
    for (let t = 0; t < 5; t += DT) {
      const out = g.indicator < g.window[0] - 0.1 || g.indicator > g.window[1] + 0.1;
      s.update(DT, standAt(from, it.pos, { actionPressed: out }));
      if (out) break;
    }
    expect(g.pinsSet).toBe(0);
    s.update(DT, standAt(vec3(it.pos.x - 5, 1, it.pos.z - 5), it.pos));
    expect(s.minigame).toBeNull();
    expect(s.interactables.find((i) => i.id === 'secDoor')!.enabled).toBe(true);
  });
});
