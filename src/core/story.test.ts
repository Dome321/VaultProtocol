import { describe, expect, it } from 'vitest';
import { MISSIONS } from './campaign';
import { CHAPTERS, STORY, StoryRadio, type RadioLine } from './story';
import type { MissionDefinition } from './mission';

const mods = import.meta.glob<Record<string, unknown>>('../levels/*.ts', { eager: true });
const levels = Object.values(mods).flatMap((m) => Object.values(m)).filter((x): x is MissionDefinition => !!x && typeof x === 'object' && 'blocks' in x && 'objectives' in x);

describe('Kampagne „Vandenberg“', () => {
  it('jede Mission gehört in der richtigen Reihenfolge zu genau einem Kapitel und hat Text', () => {
    expect(CHAPTERS.flatMap((c) => c.missions)).toEqual(MISSIONS.map((m) => m.id));
    for (const m of MISSIONS) expect(STORY[m.id].calls.start?.length, m.id).toBeGreaterThan(0);
  });

  it('jeder Funkspruch hängt an einem Ziel, das es gibt, und passt in die Untertitel', () => {
    for (const [id, part] of Object.entries(STORY)) {
      const m = levels.find((l) => l.id === id)!;
      for (const [cue, lines] of Object.entries(part.calls)) {
        if (cue.startsWith('ziel:')) expect(m.objectives.map((o) => `ziel:${o.id}`), id).toContain(cue);
        for (const l of lines ?? []) expect(l.text.length, l.text).toBeLessThan(125);
      }
    }
  });

  it('spielt jeden Spruch einmal, nacheinander, und der Alarm verdrängt Wartendes', () => {
    const r = new StoryRadio(STORY['m09-muenzamt']);
    const heard: [number, RadioLine][] = [];
    const completed = new Set<string>();
    for (let t = 0; t < 90; t += 0.1) {
      if (t > 20) completed.add('akte');
      const l = r.update(0.1, { completed, loud: t > 24, done: t > 60, elapsed: t });
      if (l) heard.push([t, l]);
    }
    expect(heard.map(([, l]) => l.by)).toEqual(['Mara', 'Mara', 'Vandenberg', 'Mara']);
    for (let i = 1; i < heard.length; i++) expect(heard[i][0] - heard[i - 1][0]).toBeGreaterThan(StoryRadio.seconds(heard[i - 1][1].text));
  });
});
