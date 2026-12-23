import type { Block } from './mission';

/** Abschnitt einer Außenwand (Weltkoordinaten entlang der langen Wandachse), durch den man nach draußen sieht. */
export interface Opening {
  from: number;
  to: number;
  look?: NonNullable<Block['look']>;
  /** Verschlossene Eingangstür mit dieser Id statt eines Fensters. */
  door?: string;
}

/**
 * Zerlegt eine Außenwand lückenlos in Abschnitte und markiert die Öffnungen mit `look`.
 * Rein optisch: Zusammen füllen die Abschnitte exakt dasselbe Volumen wie die Ausgangswand, daher bleiben
 * Kollision, Wachen-Navigation und Sichtlinien unverändert.
 */
export function withOpenings(wall: Block, ...openings: Opening[]): Block[] {
  const axis = wall.size.x >= wall.size.z ? 'x' : 'z';
  const start = wall.pos[axis] - wall.size[axis] / 2;
  const end = wall.pos[axis] + wall.size[axis] / 2;
  const out: Block[] = [];
  const add = (from: number, to: number, look?: Block['look'], door?: string): void => {
    if (to - from < 1e-6) return;
    const part: Block = {
      ...wall,
      pos: { ...wall.pos, [axis]: (from + to) / 2 },
      size: { ...wall.size, [axis]: to - from },
    };
    if (look) part.look = look;
    if (door) Object.assign(part, { id: door, kind: 'door' });
    out.push(part);
  };
  let at = start;
  for (const o of [...openings].sort((a, b) => a.from - b.from)) {
    if (o.to <= o.from || o.from < at - 1e-6 || o.to > end + 1e-6) {
      throw new Error(`Öffnung ${o.from}…${o.to} passt nicht in die Wand ${start}…${end}`);
    }
    add(at, o.from);
    add(o.from, o.to, o.look, o.door);
    at = o.to;
  }
  add(at, end);
  return out;
}

/** Fensterfront: sichtbare Scheibe mit Rahmen. */
export const glass = (from: number, to: number): Opening => ({ from, to, look: 'glass' });
/** Haupteingang: verschlossen, die Polizei bricht ihn auf. Davor gehört eine `doorstep`-Barriere. */
export const entrance = (from: number, to: number, id = 'mainDoor'): Opening => ({ from, to, door: id });
/** Offener Rand: keine Wand, unsichtbare Barriere, Blick auf die nicht betretbare Umgebung. */
export const open = (from: number, to: number): Opening => ({ from, to, look: 'open' });

/** Unsichtbare Schwelle hinter einer Eingangstür (`out` = Meter nach draußen, Vorzeichen = Richtung), damit niemand in die Kulisse läuft. */
export function doorstep(wall: Block, from: number, to: number, out: number): Block {
  const axis = wall.size.x >= wall.size.z ? 'x' : 'z';
  const cross = axis === 'x' ? 'z' : 'x';
  return {
    id: `roadBoundaryDoor${from}`, kind: 'wall', look: 'open', opaque: false,
    pos: { ...wall.pos, [axis]: (from + to) / 2, [cross]: wall.pos[cross] + out },
    size: { ...wall.size, [axis]: to - from + 0.6 },
  };
}
