/**
 * Steam-Ersatz für Prüfungen: zwei Programme auf einem PC sprechen über lokale Anschlüsse miteinander, mit einstellbarer Laufzeit.
 * Kommt nicht ins ausgelieferte Paket (`scripts/steam.mjs` lässt ihn weg).
 * VAULT_FAKE_STEAM=„21001,Mara,60“: Anschluss (zugleich Kennung), Name, Laufzeit einfach in ms.
 */
import { connect, createServer, type Socket } from 'node:net';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SteamLayer } from './steamLayer';

export function fakeSteam(spec: string, dir: string): SteamLayer {
  const [port, name, delay] = spec.split(',');
  const inbox: [string, Uint8Array][] = [];
  // Rahmen: Länge (4), Kennung des Absenders (4), Inhalt. TCP, weil auch Steam verlässlich und in Reihenfolge liefert
  createServer((c) => {
    let rest = Buffer.alloc(0);
    c.on('error', () => undefined);
    c.on('data', (d) => {
      rest = Buffer.concat([rest, d as Buffer]);
      while (rest.length >= 8 && rest.length >= 8 + rest.readUInt32BE(0)) {
        const n = rest.readUInt32BE(0);
        inbox.push([String(rest.readUInt32BE(4)), new Uint8Array(rest.subarray(8, 8 + n))]);
        rest = rest.subarray(8 + n);
      }
    });
  }).listen(Number(port), '127.0.0.1');
  const lines = new Map<string, Socket>();
  const line = (to: string): Socket => {
    const old = lines.get(to);
    if (old && !old.destroyed) return old;
    const c = connect(Number(to), '127.0.0.1');
    c.on('error', () => c.destroy());
    lines.set(to, c);
    return c;
  };
  let lobby: string | null = null;
  const file = (id: string): string => join(dir, `lobby-${id}.json`);
  const read = (id: string): { build: string; members: string[]; joinable: boolean } => JSON.parse(readFileSync(file(id), 'utf8'));
  const log: string[] = [];
  const note = (t: string): void => {
    log.push(t);
    writeFileSync(join(dir, `log-${port}.json`), JSON.stringify(log));
  };
  let last = 0;
  const layer: SteamLayer = {
    id: port, name, language: process.env.VAULT_FAKE_LANG ?? 'german',
    unlock: (ids) => note(`erfolge ${ids.join(',')}`),
    readCloud: () => (existsSync(join(dir, `cloud-${port}`)) ? readFileSync(join(dir, `cloud-${port}`), 'utf8') : null),
    writeCloud: (t) => (t === null ? rmSync(join(dir, `cloud-${port}`), { force: true }) : writeFileSync(join(dir, `cloud-${port}`), t)),
    openLobby: async (build) => {
      lobby = port;
      writeFileSync(file(port), JSON.stringify({ build, members: [port], joinable: true }));
      note('lobby auf');
    },
    setJoinable: (on) => lobby === port && writeFileSync(file(port), JSON.stringify({ ...read(port), joinable: on })),
    joinLobby: async (id) => {
      const l = read(id);
      if (!l.joinable) throw new Error('voll');
      if (!l.members.includes(port)) l.members.push(port);
      writeFileSync(file(id), JSON.stringify(l));
      lobby = id;
      return { owner: id, build: l.build };
    },
    leaveLobby: () => {
      if (lobby === null) return;
      if (lobby === port) rmSync(file(port), { force: true });
      else if (existsSync(file(lobby))) writeFileSync(file(lobby), JSON.stringify({ ...read(lobby), members: read(lobby).members.filter((m) => m !== port) }));
      lobby = null;
      note('lobby zu');
    },
    member: (id) => lobby !== null && existsSync(file(lobby)) && read(lobby).members.includes(id),
    onJoin: () => undefined,
    send: (to, data) => {
      const at = Math.max(last, performance.now() + Number(delay ?? 0) + Math.random() * 8);
      last = at;
      const frame = Buffer.alloc(8 + data.length);
      frame.writeUInt32BE(data.length, 0);
      frame.writeUInt32BE(Number(port), 4);
      frame.set(data, 8);
      setTimeout(() => line(to).write(frame), at - performance.now());
      return true;
    },
    poll: (fn) => {
      for (const [from, d] of inbox.splice(0)) fn(from, d);
    },
  };
  return layer;
}
