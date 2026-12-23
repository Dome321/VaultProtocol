import type { Rng } from './math';

/** Funkaufträge: kleine Bonusaufgaben mitten im Überfall. Wer sich traut, verdient extra. */
export interface Contract {
  kind: 'tempo' | 'geiseln' | 'leise' | 'gier';
  label: string;
  goal: number;
  progress: number;
  /** Sekunden übrig. */
  remaining: number;
  reward: number;
}

export interface ContractFacts {
  loud: boolean;
  /** Pflichtziele erledigt. */
  requiredDone: boolean;
  /** Bisher gesicherte Beutestücke. */
  secured: number;
  /** Beutestücke, die noch zu holen sind. */
  left: number;
  /** Bisher Gefesselte. */
  tied: number;
  /** Leute, die man noch fesseln könnte. */
  free: number;
  maxLoot: number;
}

const FIRST_AFTER = 35;
const PAUSE = 30;
const SHARE = 0.06;

export class ContractDesk {
  active: Contract | null = null;
  done = 0;
  earned = 0;
  private wait = FIRST_AFTER;
  private last: Contract['kind'] | null = null;
  private base = 0;

  constructor(private readonly rng: Rng) {}

  update(dt: number, f: ContractFacts): 'offer' | 'done' | 'failed' | null {
    const c = this.active;
    if (!c) {
      this.wait -= dt;
      if (this.wait > 0) return null;
      this.active = this.pick(f);
      this.wait = this.active ? PAUSE : 5;
      return this.active ? 'offer' : null;
    }
    c.remaining -= dt;
    if (c.kind === 'leise') {
      if (f.loud) return this.finish(false);
      c.progress = Math.min(c.goal, c.goal - Math.ceil(c.remaining));
      return c.remaining <= 0 ? this.finish(true) : null;
    }
    c.progress = (c.kind === 'geiseln' ? f.tied : f.secured) - this.base;
    if (c.progress >= c.goal) return this.finish(true);
    return c.remaining <= 0 ? this.finish(false) : null;
  }

  private finish(ok: boolean): 'done' | 'failed' {
    if (ok) {
      this.done++;
      this.earned += this.active!.reward;
    }
    this.active = null;
    return ok ? 'done' : 'failed';
  }

  private pick(f: ContractFacts): Contract | null {
    const reward = Math.max(1500, Math.round((f.maxLoot * SHARE) / 500) * 500);
    const all: Contract[] = [];
    const add = (kind: Contract['kind'], label: string, goal: number, remaining: number, k = 1) => {
      if (kind !== this.last) all.push({ kind, label, goal, progress: 0, remaining, reward: Math.round(reward * k) });
    };
    if (f.requiredDone) {
      if (f.left >= 1) add('gier', 'Gierig bleiben: noch 1 Beutestück', 1, 80, 1.5);
    } else {
      if (f.left >= 2) add('tempo', 'Eilauftrag: 2 Beutestücke sichern', 2, 110);
      if (f.free >= 2) add('geiseln', '2 Leute fesseln', 2, 60);
      if (!f.loud) add('leise', '60 Sekunden ohne Alarm', 60, 60, 0.7);
    }
    if (!all.length) return null;
    const c = all[Math.min(all.length - 1, Math.floor(this.rng.range(0, all.length)))];
    this.last = c.kind;
    this.base = c.kind === 'geiseln' ? f.tied : f.secured;
    return c;
  }
}
