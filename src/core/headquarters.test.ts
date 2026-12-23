import { describe, expect, it } from 'vitest';
import { GREYBOX_MISSION } from '../levels/greybox';
import { applyDebrief, deserialize, newCampaign, serialize } from './campaign';
import { HeistSession } from './heist';
import {
  activeHq, activeLayout, buyHq, buyVehicle, canPlace, displayed, footprint, FURNITURE, furnitureById, HEADQUARTERS, hqBlocks, hqById, hqPerks, hqSpawn, mergePerks,
  moveItem, newHqState, newLayout, NO_PERKS, paint, placeItem, removeItem, sanitizeHqState, sanitizeLayout, sanitizePerks, selectHq, setDisplay, VEHICLES,
} from './headquarters';

const hq = hqById('hinterhof')!; // 20 × 16 Zellen, Eingang bei x = 9..10 in der Südwand
const rich = () => ({ balance: 1e7 });

describe('Hauptquartier: Baumodus', () => {
  it('aufstellen, verschieben, drehen, verkaufen', () => {
    const w = { balance: 5000 };
    const s = newHqState();
    expect(placeItem(w, s, 'couch', 0, 0, 0)).toBe('ok');
    expect(w.balance).toBe(3200);
    expect(placeItem(w, s, 'billard', 6, 6, 0)).toBe('insufficientFunds');
    expect(placeItem(w, s, 'sessel', 3, 1, 0)).toBe('overlap');
    expect(placeItem(w, s, 'sessel', 19, 0, 0)).toBe('outside');
    expect(placeItem(w, s, 'thron', 5, 5, 0)).toBe('unknown');
    expect(placeItem(w, s, 'sessel', 5.5, 5, 0)).toBe('unknown');
    const uid = activeLayout(s).items[0].uid;
    expect(moveItem(s, uid, 1, 1, 1)).toBe('ok'); // überlappt nur mit sich selbst
    expect(footprint(furnitureById('couch')!, 1, 1, 1)).toEqual({ x: 1, z: 1, w: 2, d: 4 });
    expect(moveItem(s, uid, 0, 13, 1)).toBe('outside');
    expect(removeItem(w, s, uid)).toBe('ok');
    expect(w.balance).toBe(4100);
    expect(removeItem(w, s, uid)).toBe('unknown');
  });

  it('Eingang und benutzbare Möbel bleiben immer erreichbar', () => {
    const s = newHqState();
    const w = rich();
    expect(placeItem(w, s, 'esstisch', 8, 14, 0)).toBe('blocksPath');
    // Raum mit vier Wänden abteilen: erst die letzte Wand schließt das Spielgerät ein
    expect(placeItem(w, s, 'arcade', 0, 0, 0)).toBe('ok');
    expect(placeItem(w, s, 'wand', 0, 4, 0)).toBe('ok');
    expect(placeItem(w, s, 'wand', 4, 1, 1)).toBe('blocksPath'); // 0,5 m Lücke ist zu schmal
    expect(placeItem(w, s, 'wand', 4, 2, 1)).toBe('ok');
    expect(placeItem(w, s, 'wand-kurz', 4, 0, 0)).toBe('blocksPath');
    // eine Tür statt der Wand ist erlaubt, wenn sie breit genug für den Spieler ist
    const s2 = newHqState();
    expect(placeItem(w, s2, 'arcade', 0, 0, 0)).toBe('ok');
    expect(placeItem(w, s2, 'wand', 0, 4, 0)).toBe('ok');
    expect(placeItem(w, s2, 'tuer', 4, 0, 1)).toBe('ok');
    expect(placeItem(w, s2, 'wand-kurz', 4, 2, 0)).toBe('ok');
    expect(placeItem(w, s2, 'wand-kurz', 4, 3, 0)).toBe('ok');
    expect(placeItem(w, s2, 'wand-kurz', 4, 4, 0)).toBe('ok');
  });

  it('Bilder brauchen eine Wand, und eine Wand mit Bild bleibt stehen', () => {
    const s = newHqState();
    const w = rich();
    expect(placeItem(w, s, 'stadtplan', 5, 5, 0)).toBe('needsWall');
    expect(placeItem(w, s, 'stadtplan', 5, 0, 0)).toBe('ok');
    expect(placeItem(w, s, 'stadtplan', 0, 5, 3)).toBe('ok');
    expect(placeItem(w, s, 'stadtplan', 8, 15, 2)).toBe('needsWall'); // Eingang ist keine Wand
    expect(placeItem(w, s, 'couch', 5, 0, 0)).toBe('ok'); // niedriges Möbel unter dem Bild
    expect(placeItem(w, s, 'regal', 5, 0, 0)).toBe('overlap');
    expect(placeItem(w, s, 'wand', 10, 6, 0)).toBe('ok');
    const wall = activeLayout(s).items.at(-1)!.uid;
    expect(placeItem(w, s, 'bild-hafen', 10, 7, 0)).toBe('ok');
    expect(removeItem(w, s, wall)).toBe('needsWall');
    expect(moveItem(s, wall, 10, 9, 0)).toBe('needsWall');
  });

  it('Teppich liegt unter Möbeln, nützliche Möbel gibt es je Gebäude einmal', () => {
    const s = newHqState();
    const w = rich();
    expect(placeItem(w, s, 'teppich', 2, 5, 0)).toBe('ok');
    expect(placeItem(w, s, 'couch', 3, 6, 0)).toBe('ok');
    expect(placeItem(w, s, 'teppich', 4, 6, 0)).toBe('overlap');
    expect(placeItem(w, s, 'werkbank', 0, 0, 0)).toBe('ok');
    expect(placeItem(w, s, 'werkbank', 10, 0, 0)).toBe('limit');
  });

  it('jedes Möbel passt in jedes Gebäude, jeder Eingang führt hinein', () => {
    for (const h of HEADQUARTERS) {
      for (const f of FURNITURE) expect(canPlace(h, newLayout(), f.id, 0, 0, 0), `${h.id}/${f.id}`).toBe('ok');
      const p = hqSpawn(h);
      expect(Math.abs(p.x)).toBeLessThan(1);
      for (const b of hqBlocks(h, newLayout()).filter((x) => x.kind !== 'floor')) {
        const inside = Math.abs(p.x - b.pos.x) < b.size.x / 2 + 0.35 && Math.abs(p.z - b.pos.z) < b.size.z / 2 + 0.35;
        expect(inside, `${h.id}/${b.id}`).toBe(false);
      }
    }
  });

  it('Kollisionsblöcke liegen auf dem Raster', () => {
    const s = newHqState();
    placeItem(rich(), s, 'couch', 0, 0, 0);
    placeItem(rich(), s, 'teppich', 0, 4, 0);
    const items = hqBlocks(activeHq(s), activeLayout(s)).filter((b) => b.id?.startsWith('item:'));
    expect(items).toEqual([{ id: 'item:1', kind: 'prop', pos: { x: -4, y: 0.425, z: -3.5 }, size: { x: 2, y: 0.85, z: 1 } }]);
  });
});

describe('Hauptquartier: Besitz und Vorteile', () => {
  it('Gebäude, Fluchtwagen, Material und Vitrine', () => {
    const s = newHqState();
    const w = { balance: 140000 };
    expect(buyHq(w, s, 'sternwarte')).toBe('insufficientFunds');
    expect(buyHq(w, s, 'druckerei')).toBe('ok');
    expect(s.active).toBe('druckerei');
    expect(selectHq(s, 'frachter')).toBe(false);
    expect(buyVehicle(w, s, 'kombi')).toBe('ok');
    expect(w.balance).toBe(5000);
    expect(hqPerks(s).getawayDelay).toBe(40);
    expect(paint(w, s, 'roof', 'ziegel')).toBe('doesNotFit');
    expect(paint(w, s, 'wall', 'ziegel')).toBe('ok');
    expect(paint(w, s, 'wall', 'beton')).toBe('ok');
    expect(paint(w, s, 'wall', 'ziegel')).toBe('ok'); // nur einmal bezahlt
    expect(w.balance).toBe(2600);
    placeItem(rich(), s, 'vitrine', 0, 0, 0);
    expect(setDisplay(s, 1, 'falke', ['k9'])).toBe(false);
    expect(setDisplay(s, 1, 'k9', ['k9'])).toBe(true);
    expect(activeLayout(s).items[0].content).toBe('k9');
    expect(setDisplay(s, 1, 'k9', ['k9'], 1), 'die Vitrine hat nur einen Platz').toBe(false);
  });

  it('Waffenwand: mehrere Waffen auf eigenen Plätzen, übersteht das Speichern', () => {
    const s = newHqState();
    expect(placeItem(rich(), s, 'waffenwand', 0, 0, 0)).toBe('ok');
    const uid = activeLayout(s).items[0].uid;
    expect(setDisplay(s, uid, 'ak47', ['k9', 'ak47'], 4)).toBe(true);
    expect(setDisplay(s, uid, 'k9', ['k9', 'ak47'], 0)).toBe(true);
    expect(setDisplay(s, uid, 'k9', ['k9'], 6)).toBe(false);
    expect(displayed(activeLayout(s).items[0])).toEqual(['k9', '', '', '', 'ak47', '']);
    expect(displayed(activeLayout(sanitizeHqState(JSON.parse(JSON.stringify(s)))).items[0])).toEqual(['k9', '', '', '', 'ak47', '']);
    setDisplay(s, uid, null, [], 0);
    setDisplay(s, uid, null, [], 4);
    expect(activeLayout(s).items[0].content).toBeUndefined();
  });

  it('Fluchtwagen: 50 s, dann 40, 32, 25; Vorteile gelten nur im aktiven Gebäude', () => {
    expect(VEHICLES.map((v) => v.delay)).toEqual([50, 40, 32, 25]);
    const s = newHqState();
    const w = rich();
    expect(hqPerks(s)).toEqual(NO_PERKS);
    for (const [id, x] of [['planungstafel', 0], ['hackerplatz', 5], ['sanischrank', 10]] as const) expect(placeItem(w, s, id, x, 0, 0)).toBe('ok');
    expect(hqPerks(s)).toMatchObject({ planRoutes: true, cameraBlackout: 20, bonusHealth: 20 });
    buyHq(w, s, 'ubahn');
    expect(hqPerks(s)).toMatchObject({ planRoutes: false, getawayDelay: 44 });
  });

  it('Koop: bester Wert zählt, erfundene Werte werden gekappt', () => {
    const cheat = sanitizePerks({ getawayDelay: 0, cameraBlackout: 1e9, bonusHealth: 'viel', planRoutes: 1, fence: 5 });
    expect(cheat.getawayDelay).toBe(19);
    expect(cheat.cameraBlackout).toBe(30);
    expect(cheat.bonusHealth).toBe(0);
    expect(cheat.planRoutes).toBe(false);
    expect(cheat.fence).toBeLessThan(0.1);
    expect(sanitizePerks(null)).toEqual(NO_PERKS);
    expect(mergePerks([{ ...NO_PERKS, getawayDelay: 40 }, undefined, { ...NO_PERKS, planRoutes: true, fence: 0.05 }])).toEqual({ ...NO_PERKS, getawayDelay: 40, planRoutes: true });
  });

  it('Spielstand: Hin und zurück, Unpassendes fällt weg', () => {
    const s = newHqState();
    const w = rich();
    buyVehicle(w, s, 'rallye');
    placeItem(w, s, 'wand', 10, 6, 0);
    placeItem(w, s, 'bild-hafen', 10, 7, 0);
    placeItem(w, s, 'vitrine', 0, 0, 0);
    setDisplay(s, 3, 'k9', ['k9']);
    paint(w, s, 'floor', 'holz');
    const back = sanitizeHqState(JSON.parse(JSON.stringify(s)));
    expect(back.vehicle).toBe('rallye');
    expect(back.materials).toEqual(['floor:holz']);
    const strip = (x: typeof s) => activeLayout(x).items.map(({ uid: _uid, ...i }) => i).sort((a, b) => a.x - b.x || a.z - b.z);
    expect(strip(back)).toEqual(strip(s));
    expect(sanitizeHqState('kaputt')).toEqual(newHqState());
    const junk = sanitizeLayout(hq, { items: [null, { item: 'couch', x: 0, z: 0, rot: 7 }, { item: 'couch', x: 0, z: 0, rot: 0 }, { item: 'couch', x: 1, z: 0, rot: 0 }, { item: 'esstisch', x: 8, z: 14, rot: 0 }], paint: { roof: 'marmor' } });
    expect(junk.items.length).toBe(1);
    expect(junk.paint.roof).toBe('beton');
  });
});

describe('Hauptquartier im Einsatz', () => {
  const session = (perks?: Partial<typeof NO_PERKS>) => new HeistSession(GREYBOX_MISSION, () => false, undefined, perks ? { perks: { ...NO_PERKS, ...perks } } : {});
  const idle = { pos: { x: -8, y: 1, z: -14 }, lookDir: { x: 0, y: 0, z: 1 }, stance: 'stand' as const, moving: false, holdingInteract: false };

  it('Kameras starten gestört und kommen zurück', () => {
    const s = session({ cameraBlackout: 2 });
    expect(s.cameras.every((c) => c.jammedFor > 0)).toBe(true);
    for (let i = 0; i < 130; i++) s.update(1 / 60, idle);
    expect(s.cameras.every((c) => c.jammedFor === 0 && c.state === 'active')).toBe(true);
  });

  it('Lebenspunkte und spätere Polizei', () => {
    expect(session({ bonusHealth: 20 }).player.maxHealth).toBe(120);
    expect(session({ policeDelay: 6 }).police.cfg.arrival).toBe(session().police.cfg.arrival + 6);
  });

  it('Fluchtwagen: Wartezeit kommt vom eigenen Wagen, ohne Kampagne gilt der Missionswert', () => {
    const call = (s: HeistSession) => {
      (s as unknown as { interactSpecial?: unknown; raiseAlarm: (r: string) => void }).raiseAlarm('Test');
      const at = { ...idle, pos: { ...GREYBOX_MISSION.extraction.pos, y: 1 }, eyePos: { ...GREYBOX_MISSION.extraction.pos, y: 1.6 }, lookDir: { x: 0, y: -1, z: 0.01 } };
      for (let i = 0; i < 90 && s.getawayRemaining === null; i++) s.update(1 / 60, { ...at, holdingInteract: true });
      return s.getawayRemaining;
    };
    expect(call(session())).toBeGreaterThan(28);
    expect(call(session())).toBeLessThanOrEqual(30);
    expect(call(session({}))).toBeGreaterThan(48);
    expect(call(session({ getawayDelay: 25 }))).toBeLessThanOrEqual(25);
  });

  it('Sternwarte: der Hehler zahlt mehr; der Spielstand behält alles', () => {
    const c = newCampaign();
    c.balance = 700000;
    expect(buyHq(c, c.hq, 'sternwarte')).toBe('ok');
    const s = session();
    const p = applyDebrief(c, { ...s.debrief(), missionId: 'm01-lindenhof', loot: 10000, failed: false, failReason: null, takedowns: 1, timeSeconds: 900, ghost: false }, { ziptiesUsed: 0 });
    expect(p.fenceCut).toBe(5500);
    placeItem(c, c.hq, 'couch', 0, 0, 0);
    expect(deserialize(serialize(c))).toEqual(c);
  });
});
