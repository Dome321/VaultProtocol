import type { HeistEvent, HeistSession } from '../core/heist';
import { distanceXZ, type Vec3 } from '../core/math';

/** Tipps im richtigen Moment: jeder kommt zweimal (in zwei verschiedenen Einsätzen), danach kennt man ihn. */
const KEY = 'vaultprotocol.tips';
const REPEAT = 2;

interface Tip {
  id: string;
  keys: string;
  text: string;
  when: (s: HeistSession, pos: Vec3, events: readonly HeistEvent[]) => boolean;
}

const near = (pos: Vec3, list: readonly { pos: Vec3 }[], d: number) => list.some((x) => distanceXZ(x.pos, pos) < d && Math.abs(x.pos.y + 1 - pos.y) < 2);

/** Reihenfolge = Wichtigkeit. */
const TIPS: readonly Tip[] = [
  { id: 'alarm', keys: '2', text: 'Alarm! Waffe ziehen, Beute greifen und zum Wagen. Hinter Deckung erholst du dich.', when: (s) => s.status === 'loud' },
  { id: 'camera', keys: 'H', text: 'Eine Kamera hat dich gesehen: raus aus ihrem Bild, dann passiert nichts. Der Störsender blendet sie kurz.', when: (s) => s.cameras.some((c) => c.detection > 0.35) },
  { id: 'challenge', keys: 'Q', text: 'Die Wache spricht dich an: geh weg, oder drohe ihr, bevor sie funkt.', when: (_s, _p, ev) => ev.some((e) => e.type === 'challenged') },
  { id: 'carry', keys: 'G', text: 'Die Beute muss in den Fluchtwagen, folge den Pfeilen. Diese Taste legt sie ab.', when: (s) => !!s.carried },
  { id: 'lockpick', keys: 'F', text: 'Drücken, wenn der Zeiger im farbigen Feld steht.', when: (s) => !!s.minigame },
  { id: 'start', keys: 'W A S D', text: 'Laufen und umsehen. Die gelben Pfeile zeigen den Weg.', when: (s) => s.elapsed > 0.5 && s.elapsed < 8 },
  { id: 'hands', keys: '1', text: 'Mit leeren Händen hält man dich hier für einen Kunden. Schau dich in Ruhe um.', when: (s) => s.blendedIn && s.player.unarmed && s.elapsed > 8 },
  { id: 'guard', keys: 'C', text: 'Eine Wache. Geduckt bist du leise: von hinten heran und überwältigen.', when: (s, p) => s.status === 'stealth' && near(p, s.guards.filter((g) => g.conscious), 11) },
  { id: 'people', keys: 'Q', text: 'Drohe den Leuten, dann bleiben sie liegen und lassen sich fesseln.', when: (s, p) => !s.blendedIn && near(p, s.civilians.filter((c) => c.alive && !c.gone && c.state === 'idle'), 6) },
  { id: 'use', keys: 'F', text: 'Halten, um etwas zu benutzen oder einzupacken.', when: (s, p) => s.interactables.some((i) => i.enabled && distanceXZ(i.pos, p) < 2.4 && Math.abs(i.pos.y - p.y) < 1.6) },
  { id: 'sprint', keys: 'Shift', text: 'Rennen geht schnell, ist aber laut.', when: (s) => s.elapsed > 25 && s.elapsed < 40 },
  { id: 'more', keys: 'Tab', text: 'Du kannst abhauen oder für mehr Geld bleiben. Die Übersicht zeigt, was noch da ist.', when: (s) => s.requiredDone() },
];

export class Coach {
  private readonly seen: Record<string, number>;
  private readonly now = new Set<string>();
  private tip: Tip | null = null;
  private until = 0;
  private nextAt = 0;

  constructor() {
    let raw: unknown = null;
    try {
      raw = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    } catch {
      // kaputter Eintrag: von vorn
    }
    this.seen = raw && typeof raw === 'object' ? (raw as Record<string, number>) : {};
  }

  static reset(): void {
    localStorage.removeItem(KEY);
  }

  update(s: HeistSession, pos: Vec3, events: readonly HeistEvent[]): { keys: string; text: string } | null {
    const t = s.elapsed;
    const urgent = this.pick(s, pos, events);
    // Wichtigeres verdrängt den laufenden Tipp, sonst gibt es Atempausen
    if (urgent && (!this.tip ? t >= this.nextAt || TIPS.indexOf(urgent) < 4 : TIPS.indexOf(urgent) < Math.min(4, TIPS.indexOf(this.tip)))) {
      this.tip = urgent;
      this.until = t + 7;
      this.now.add(urgent.id);
      this.seen[urgent.id] = (this.seen[urgent.id] ?? 0) + 1;
      try {
        localStorage.setItem(KEY, JSON.stringify(this.seen));
      } catch {
        // Speicher nicht verfügbar
      }
    }
    // Schleich-Tipps passen nach dem Alarm nicht mehr
    if (this.tip && (t > this.until || (s.status === 'loud' && ['camera', 'challenge', 'hands', 'guard'].includes(this.tip.id)))) {
      this.tip = null;
      this.nextAt = t + 3;
    }
    return this.tip;
  }

  private pick(s: HeistSession, pos: Vec3, events: readonly HeistEvent[]): Tip | null {
    return TIPS.find((x) => !this.now.has(x.id) && (this.seen[x.id] ?? 0) < REPEAT && x.when(s, pos, events)) ?? null;
  }
}
