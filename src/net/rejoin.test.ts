import { describe, expect, it } from 'vitest';
import { HeistSession, type PlayerFrameInput } from '../core/heist';
import { vec3 } from '../core/math';
import { GREYBOX_MISSION as LINDENHOF } from '../levels/greybox';
import { exact, packInput, unpackInput } from './history';
import { LockstepClient, stateChecksum, type ServerMessage } from './lockstep';
import { RelayHub } from './relayhub';

const start = LINDENHOF.playerStart;
/** Läuft im Kreis und drückt dabei wechselnde Tasten. */
const move = (slot: number, k: number): PlayerFrameInput => ({
  pos: vec3(start.x + Math.sin(k / 90 + slot) * 1.3, start.y + 1.0000123, start.z + Math.cos(k / 70) * 0.9),
  lookDir: vec3(Math.sin(k / 50), 0.123456789, Math.cos(k / 50)), stance: k % 300 < 150 ? 'crouch' : 'stand', moving: true,
  holdingInteract: k % 200 < 60, shout: k % 97 === 0, throwItem: k % 211 === 0, ...(k % 131 === 0 ? { switchWeapon: 'next' as const } : {}),
});

/** Spieler mit eigener Sitzung am selben Server. */
class Bot {
  readonly inbox: ServerMessage[] = [];
  id = -1;
  lock!: LockstepClient;
  session!: HeistSession;
  k = 0;
  constructor(readonly hub: RelayHub, readonly name: string, readonly key: string) {}
  connect(from?: number): void {
    this.inbox.length = 0;
    const id = this.hub.connect((m) => this.inbox.push(structuredClone(m)))!;
    this.id = id;
    this.hub.message(id, { t: 'hello', name: this.name, playerId: this.key, from });
  }
  fresh(): void {
    const m = this.inbox.find((x) => x.t === 'match')!;
    this.lock = new LockstepClient(m.index, m.config);
    this.session = new HeistSession(LINDENHOF, () => true, undefined, { seed: m.config.seed, players: m.config.players });
    this.session.viewIndex = m.index;
  }
  read(): void {
    for (const m of this.inbox.splice(0)) this.lock.receive(m);
  }
  frame(burst?: number): void {
    this.read();
    for (const m of this.lock.sendInput(move(this.lock.index, this.k++))) this.hub.message(this.id, m);
    this.read();
    const due = burst ?? this.lock.stepsDue();
    for (let n = 0; n < due && this.lock.canStep(); n++) {
      const { send } = this.lock.step(this.session);
      if (send) this.hub.message(this.id, send);
    }
  }
}

describe('Wiedereinstieg in einen laufenden Einsatz', () => {
  const crew = () => {
    let now = 0;
    const hub = new RelayHub(() => 77, () => now);
    const a = new Bot(hub, 'Eins', 'aaaaaaaaaaaa');
    const b = new Bot(hub, 'Zwei', 'bbbbbbbbbbbb');
    a.connect();
    b.connect();
    hub.message(a.id, { t: 'start', missionId: LINDENHOF.id });
    a.fresh();
    b.fresh();
    const run = (frames: number, ...who: Bot[]) => {
      for (let i = 0; i < frames; i++) {
        now += 17;
        for (const w of who) w.frame();
        hub.poll();
      }
    };
    /** Beide auf denselben Tick bringen und vergleichen. */
    const level = () => {
      for (let i = 0; i < 40 && a.lock.tick !== b.lock.tick; i++) (a.lock.tick < b.lock.tick ? a : b).frame(1);
      expect(a.lock.tick).toBe(b.lock.tick);
      expect(stateChecksum(a.session)).toBe(stateChecksum(b.session));
      expect(a.lock.desynced ?? b.lock.desynced).toBeNull();
    };
    return { hub, a, b, run, level };
  };

  it('Eingaben überstehen das Packen unverändert', () => {
    for (let k = 0; k < 700; k++) {
      const x = exact(move(1, k));
      expect(unpackInput(packInput(x))).toEqual(x);
    }
    expect(unpackInput(packInput(null))).toBeNull();
    const x = exact({ ...move(0, 3), eyePos: vec3(1.23456789, 2, 3), switchWeapon: 0, crewCommand: 'hold' });
    expect(x).toMatchObject({ switchWeapon: 0, crewCommand: 'hold', eyePos: { x: 1.2346, y: 2, z: 3 } });
  });

  it('läuft genau im Takt der Uhr, zu zweit wie allein', () => {
    const { hub, a, b, run } = crew();
    run(600, a, b);
    expect(Math.abs(a.lock.tick - 600)).toBeLessThan(12);
    expect(Math.abs(b.lock.tick - 600)).toBeLessThan(12);
    hub.close(b.id);
    run(600, a);
    expect(Math.abs(a.lock.tick - 1200)).toBeLessThan(15);
  });

  it('Verbindung weg und wieder da: gleicher Platz, gleicher Stand', () => {
    const { hub, a, b, run, level } = crew();
    run(300, a, b);
    hub.close(b.id);
    run(200, a);
    b.connect(b.lock.tick);
    expect(b.inbox[0]).toMatchObject({ t: 'match', index: 1, resume: true });
    run(400, a, b);
    expect(b.lock.returning).toBe(false);
    expect(a.session.operatives[1].gone).toBe(false);
    level();
  });

  it('Seite neu geladen: rechnet alles von vorn nach', () => {
    const { hub, a, b, run, level } = crew();
    run(900, a, b);
    hub.close(b.id);
    run(300, a);
    b.connect();
    const inbox = [...b.inbox];
    b.fresh();
    b.inbox.splice(0, b.inbox.length, ...inbox);
    run(500, a, b);
    expect(b.lock.returning).toBe(false);
    level();
  });

  it('Fremde kommen nicht auf den freien Platz', () => {
    const { hub, a, b, run } = crew();
    run(60, a, b);
    hub.close(b.id);
    const c = new Bot(hub, 'Drei', 'cccccccccccc');
    c.connect();
    expect(c.inbox).toEqual([{ t: 'full', reason: 'match' }]);
    // Der Alte darf weiterhin zurück
    b.connect();
    expect(b.inbox[0]).toMatchObject({ t: 'match', index: 1 });
  });

  it('Einsatz vorbei, während jemand noch vor der Tür steht: er landet in der Lobby', () => {
    const { hub, a, b, run } = crew();
    run(60, a, b);
    hub.close(b.id);
    const inbox: ServerMessage[] = [];
    hub.connect((m) => inbox.push(m));
    expect(inbox).toEqual([]);
    hub.message(a.id, { t: 'end' });
    expect(inbox[0]).toEqual({ t: 'welcome', index: 1 });
  });
});
