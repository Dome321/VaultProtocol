import { applyPlan, cleanBoard, cleanOp, planOf, type MissionPlan, type PlanBoard, type PlanOp } from './core/planboard';
import type { KoopConnection } from './net/client';
import { KOOP_COLOR_HEX } from './render/models/operative';

const KEY = 'vaultprotocol.plan';

export interface PlanPointer {
  x: number;
  z: number;
  name: string;
  color: string;
  until: number;
}

/** Tafel dieser Seite: allein im Browser gespeichert, im Koop über den Server mit allen geteilt. */
export class PlanStore {
  board: PlanBoard;
  pointers: PlanPointer[] = [];
  private readonly listeners = new Set<() => void>();

  constructor(private readonly conn: KoopConnection | null, mission: string) {
    let saved: unknown = null;
    try {
      saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    } catch {
      // unlesbar gespeichert: leer anfangen
    }
    this.board = cleanBoard(saved, mission);
    this.board.mission = mission;
    conn?.on((m) => {
      if (m.t === 'board') {
        this.board = cleanBoard(m.board, this.board.mission);
        this.changed();
      } else if (m.t === 'plan') this.apply(m.op, m.index, m.name);
    });
  }

  /** Wer an der Tafel steht (für Rollen und Schritte). */
  get crew(): { index: number; name: string }[] {
    return this.conn ? this.conn.players.map((p) => ({ index: p.index, name: p.name })) : [{ index: 0, name: 'Du' }];
  }

  get me(): number {
    return this.conn ? Math.max(0, this.conn.lobbyIndex) : 0;
  }

  /** Mission bestimmt im Koop der Gastgeber. */
  get leads(): boolean {
    return !this.conn || this.conn.isHost;
  }

  get plan(): MissionPlan {
    return planOf(this.board);
  }

  /** Gastgeber: die eigene gespeicherte Tafel hinlegen (gilt nur, solange keine da ist). */
  share(): void {
    if (this.conn?.isHost) this.conn.send({ t: 'board', board: this.board });
  }

  send(op: PlanOp): void {
    const clean = cleanOp(op);
    if (!clean) return;
    if (this.conn) this.conn.send({ t: 'plan', op: clean });
    else this.apply(clean, 0, 'Du');
  }

  private apply(op: PlanOp, index: number, name: string): void {
    if (op.do === 'point') {
      this.pointers = [...this.pointers.filter((p) => p.name !== name), { x: op.x, z: op.z, name, color: KOOP_COLOR_HEX[index % 4], until: performance.now() + 2600 }];
      this.changed(false);
      return;
    }
    applyPlan(this.board, op, { index, name });
    this.changed();
  }

  private changed(save = true): void {
    if (save && this.leads) localStorage.setItem(KEY, JSON.stringify(this.board));
    for (const f of this.listeners) f();
  }

  on(f: () => void): () => void {
    this.listeners.add(f);
    return () => this.listeners.delete(f);
  }
}
