/**
 * Koop über das Internet: verpackt die Nachrichten des Koop-Servers in Steam-Pakete. Steam baut die Verbindung selbst auf
 * (kein offener Port, keine Router-Einstellung).
 * Hier steht nur die Leitung, ohne Steam und ohne Sockets – `desktop/` verdrahtet beides.
 */
import { FloodGate } from './flood';

export interface PacketWire {
  /** Verlässlich und in Reihenfolge verschicken. false = Puffer voll, später noch einmal. */
  send(to: string, data: Uint8Array): boolean;
}

const OPEN = 1;
const DATA = 2;
const CLOSE = 3;
const PING = 4;
const PONG = 5;
/** Art (1) + Leitung (4). Eine neue Leitung zum selben Freund darf keine Reste der alten lesen. */
const HEAD = 5;
/** So viel passt in ein Paket; Steam erlaubt 1 MB, kleinere Stücke halten die Leitung geschmeidig. */
const CHUNK = 48 * 1024;
const PING_EVERY = 1000;
export const SILENCE_MS = 8000;
/** Längste Nachricht: Eingaben und Ausrüstung vom Gast sind klein, der Verlauf vom Gastgeber nicht. */
const MAX_FROM_GUEST = 256 * 1024;
const MAX_FROM_HOST = 16 * 1024 * 1024;
/** Kommt ein Freund gar nicht hinterher, ist die Leitung tot, bevor der Speicher vollläuft. */
const MAX_WAITING = 64 * 1024 * 1024;

const enc = new TextEncoder();
const dec = new TextDecoder('utf-8', { fatal: true });

/** Eine Leitung zu einem Freund: Texte hinein, Pakete heraus und umgekehrt. */
export class Link {
  /** Laufzeit hin und zurück in ms, geglättet; 0 = noch nicht gemessen. */
  rtt = 0;
  closed = false;
  onText: (text: string) => void = () => undefined;
  onClose: () => void = () => undefined;
  private out: Uint8Array[] = [];
  private outBytes = 0;
  private rest: Uint8Array = new Uint8Array(0);
  private heard: number;
  private pinged = -Infinity;

  constructor(private readonly wire: PacketWire, readonly remote: string, readonly id: number, private readonly maxText: number, now: number) {
    this.heard = now;
  }

  private packet(kind: number, body: Uint8Array = new Uint8Array(0)): Uint8Array {
    const p = new Uint8Array(HEAD + body.length);
    p[0] = kind;
    new DataView(p.buffer).setUint32(1, this.id);
    p.set(body, HEAD);
    return p;
  }

  /** Eröffnen (Gast). */
  open(): void {
    this.queue(this.packet(OPEN));
  }

  private queue(p: Uint8Array): void {
    this.out.push(p);
    this.outBytes += p.length;
  }

  /** Texte seit dem letzten `flush`, jeder mit seiner Länge davor. */
  private texts: Uint8Array[] = [];

  write(text: string): void {
    if (this.closed) return;
    const body = enc.encode(text);
    const framed = new Uint8Array(4 + body.length);
    new DataView(framed.buffer).setUint32(0, body.length);
    framed.set(body, 4);
    this.texts.push(framed);
  }

  /** Alles Wartende verschicken; was nicht in den Puffer passt, bleibt für das nächste Mal. */
  flush(): void {
    if (this.texts.length) {
      const all = join(this.texts);
      this.texts = [];
      for (let at = 0; at < all.length; at += CHUNK) this.queue(this.packet(DATA, all.subarray(at, at + CHUNK)));
    }
    while (this.out.length && this.wire.send(this.remote, this.out[0])) this.outBytes -= this.out.shift()!.length;
    if (this.outBytes > MAX_WAITING) this.end();
  }

  /** Regelmäßig aufrufen: Lebenszeichen und Laufzeit. */
  tick(now: number): void {
    if (this.closed) return;
    if (now - this.heard > SILENCE_MS) return this.end();
    if (now - this.pinged >= PING_EVERY) {
      this.pinged = now;
      const t = new Uint8Array(8);
      new DataView(t.buffer).setFloat64(0, now);
      this.queue(this.packet(PING, t));
    }
    this.flush();
  }

  receive(kind: number, body: Uint8Array, now: number): void {
    if (this.closed) return;
    this.heard = now;
    if (kind === PING) {
      this.queue(this.packet(PONG, body.slice(0, 8)));
      this.flush();
    } else if (kind === PONG && body.length === 8) {
      const took = now - new DataView(body.buffer, body.byteOffset).getFloat64(0);
      if (took >= 0 && took < 60_000) this.rtt = this.rtt ? this.rtt * 0.7 + took * 0.3 : took;
    } else if (kind === CLOSE) this.end(false);
    else if (kind === DATA) this.unpack(body);
  }

  private unpack(body: Uint8Array): void {
    this.rest = this.rest.length ? join([this.rest, body]) : body.slice();
    let at = 0;
    while (!this.closed && this.rest.length - at >= 4) {
      const n = new DataView(this.rest.buffer, this.rest.byteOffset + at).getUint32(0);
      if (n > this.maxText) return this.end();
      if (this.rest.length - at < 4 + n) break;
      let text: string | null = null;
      try {
        text = dec.decode(this.rest.subarray(at + 4, at + 4 + n));
      } catch {
        // kaputter Text → überspringen
      }
      at += 4 + n;
      if (text !== null) this.onText(text);
    }
    this.rest = this.rest.slice(at);
  }

  /** Auflegen. `tell`: dem anderen Bescheid geben. */
  end(tell = true): void {
    if (this.closed) return;
    if (tell) {
      if (this.outBytes <= MAX_WAITING) this.flushLast();
      this.wire.send(this.remote, this.packet(CLOSE));
    }
    this.closed = true;
    this.onClose();
  }

  /** Letzte Worte (etwa „hinausgeworfen“) sollen noch ankommen. */
  private flushLast(): void {
    const all = this.texts.length ? join(this.texts) : null;
    this.texts = [];
    if (all) for (let at = 0; at < all.length; at += CHUNK) this.queue(this.packet(DATA, all.subarray(at, at + CHUNK)));
    while (this.out.length && this.wire.send(this.remote, this.out[0])) this.outBytes -= this.out.shift()!.length;
  }
}

function join(parts: readonly Uint8Array[]): Uint8Array {
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.length;
  }
  return all;
}

/** Was der Tunnel vom Koop-Server braucht (`RelayHub`). */
export interface TunnelHub {
  connect(send: (m: never) => void, origin: { address: string; local: boolean; invited: boolean; playerId: string; rtt: () => number }, drop: () => void): number | null;
  message(id: number, m: never): void;
  close(id: number): void;
}

/** Alle Leitungen dieses PCs: als Gastgeber nimmt er Freunde an, als Gast ruft er einen an. */
export class Tunnel {
  private readonly links = new Map<string, Link>();
  private readonly calls = new Map<string, Link>();
  private nextId = Math.floor(Math.random() * 2 ** 31);

  constructor(
    private readonly wire: PacketWire,
    private readonly hub: TunnelHub,
    /** Darf dieser Freund herein? (Nur wer in der Steam-Lobby sitzt.) */
    private readonly invited: (remote: string) => boolean,
    private readonly now: () => number = () => performance.now(),
  ) {}

  /** Gast: den Gastgeber anrufen. */
  call(remote: string): Link {
    this.calls.get(remote)?.end();
    const link = new Link(this.wire, remote, this.nextId++ >>> 0, MAX_FROM_HOST, this.now());
    this.calls.set(remote, link);
    link.open();
    link.flush();
    return link;
  }

  receive(remote: string, data: Uint8Array): void {
    if (data.length < HEAD) return;
    const kind = data[0];
    const id = new DataView(data.buffer, data.byteOffset).getUint32(1);
    const body = data.subarray(HEAD);
    const call = this.calls.get(remote);
    if (call?.id === id) return call.receive(kind, body, this.now());
    if (kind === OPEN) return this.accept(remote, id);
    const link = this.links.get(remote);
    if (link?.id === id) return link.receive(kind, body, this.now());
    // Der andere hält eine Leitung für offen, die es hier nicht (mehr) gibt
    if (kind !== CLOSE) new Link(this.wire, remote, id, 0, 0).end();
  }

  private accept(remote: string, id: number): void {
    const old = this.links.get(remote);
    if (old?.id === id) return;
    old?.end(false);
    const link = new Link(this.wire, remote, id, MAX_FROM_GUEST, this.now());
    if (!this.invited(remote)) return link.end();
    this.links.set(remote, link);
    const flood = new FloodGate();
    const peer = this.hub.connect((m) => link.write(JSON.stringify(m)), { address: '', local: false, invited: true, playerId: `steam-${remote}`, rtt: () => link.rtt }, () => link.end());
    if (peer === null) return link.end();
    link.onClose = () => {
      if (this.links.get(remote) === link) this.links.delete(remote);
      this.hub.close(peer);
    };
    link.onText = (text) => {
      if (!flood.pass(this.now())) return link.end();
      try {
        this.hub.message(peer, JSON.parse(text) as never);
      } catch {
        // kaputte Nachricht ignorieren
      }
    };
  }

  /** Alle paar Millisekunden aufrufen. */
  tick(): void {
    const now = this.now();
    for (const l of [...this.links.values(), ...this.calls.values()]) l.tick(now);
    for (const [k, l] of this.calls) if (l.closed) this.calls.delete(k);
  }

  /** Was gerade geschrieben wurde, gleich losschicken (statt bis zum nächsten `tick` zu warten). */
  flush(): void {
    for (const l of this.links.values()) l.flush();
    for (const l of this.calls.values()) l.flush();
  }

  close(): void {
    for (const l of [...this.links.values(), ...this.calls.values()]) l.end();
  }
}
