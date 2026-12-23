import { describe, expect, it } from 'vitest';
import { GREYBOX_MISSION } from '../levels/greybox';
import { KONVOI_MISSION } from '../levels/konvoi';
import { KRONBERG_MISSION } from '../levels/kronberg';
import { SEKTOR4_MISSION } from '../levels/sektor4';
import { VANDENBERG_MISSION } from '../levels/vandenberg';
import { COLDVAULT_MISSION } from '../levels/coldvault';
import { MIRAGE_MISSION } from '../levels/mirage';
import { BELVEDERE_MISSION } from '../levels/belvedere';
import { MUENZAMT_MISSION } from '../levels/muenzamt';
import { RESERVE_MISSION } from '../levels/reserve';
import { briefingFacts, FEATURE_TEXT } from './briefing';
import { MISSIONS } from './campaign';
import { HeistSession } from './heist';

const ALL = [GREYBOX_MISSION, KONVOI_MISSION, KRONBERG_MISSION, SEKTOR4_MISSION, VANDENBERG_MISSION, COLDVAULT_MISSION, MIRAGE_MISSION, BELVEDERE_MISSION, MUENZAMT_MISSION, RESERVE_MISSION];

describe('Briefing-Fakten', () => {
  it('Mission 1: Wachen, Kameras, Schlüsselkarte im Level, Bohrer mitbringen, Zeitschloss', () => {
    const f = briefingFacts(GREYBOX_MISSION);
    expect(f).toMatchObject({ guards: 2, cameras: 2, civilians: 2, findItems: ['keycard'], escapes: ['Hauptfluchtpunkt'] });
    expect(f.tools).toContain('drill');
    expect(f.features).toEqual(expect.arrayContaining(['timelock', 'powerCut']));
  });

  it('Beute-Maximum stimmt mit der Session überein', () => {
    for (const m of ALL) expect(briefingFacts(m).maxLoot, m.id).toBe(new HeistSession(m, () => true).maxLoot());
  });

  it('jedes Pflicht-Werkzeug der Kampagne taucht im Briefing auf (Panzerweste wirkt nur im Kampf)', () => {
    for (const m of ALL) {
      const req = (MISSIONS.find((x) => x.id === m.id)?.requiresItems ?? []).filter((i) => i !== 'armor');
      expect(briefingFacts(m).tools, m.id).toEqual(expect.arrayContaining(req));
    }
  });

  it('Sonderfälle: Konvoi-Besatzung kommt später, Finale hat drei Fluchtwege, Kloner bei Ausweis-Wachen', () => {
    const k = briefingFacts(KONVOI_MISSION);
    expect(k.guards).toBe(0);
    expect(k.lateGuards).toBeGreaterThan(0);
    expect(k.features).toContain('convoy');
    expect(briefingFacts(RESERVE_MISSION).escapes).toHaveLength(3);
    expect(briefingFacts(VANDENBERG_MISSION).tools).toContain('cloner');
    expect(briefingFacts(VANDENBERG_MISSION).findItems).toEqual(['badge', 'fingerprint']);
  });

  it('jede Besonderheit hat einen deutschen Text', () => {
    for (const m of ALL) for (const f of briefingFacts(m).features) expect(FEATURE_TEXT[f], f).toBeTruthy();
  });
});
