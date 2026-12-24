import { DEFAULT_GUARD, type GuardConfig } from './guard';
import type { MissionDefinition } from './mission';
import { describe, expect, it } from 'vitest';
import { HeistSession } from './heist';
import { vec3 } from './math';
import { boxLineOfSight, liveLineOfSight, runBot, type BotStep } from './stealthbot';
import { PROBELAUF_MISSION as P } from '../levels/probelauf';
import { GREYBOX_MISSION as L } from '../levels/greybox';
import { KONVOI_MISSION as K } from '../levels/konvoi';
import { KRONBERG_MISSION as KR } from '../levels/kronberg';
import { SEKTOR4_MISSION as S4 } from '../levels/sektor4';
import { VANDENBERG_MISSION as V } from '../levels/vandenberg';
import { COLDVAULT_MISSION as CV } from '../levels/coldvault';
import { MIRAGE_MISSION as MI } from '../levels/mirage';
import { BELVEDERE_MISSION as BV } from '../levels/belvedere';
import { MUENZAMT_MISSION as MA } from '../levels/muenzamt';
import { RESERVE_MISSION as BR } from '../levels/reserve';
import type { HeistSession as Session } from './heist';

/** Wände/Türen/Requisiten als Sichtblocker (Türen zählen zu, solange sie geschlossen sind – hier vereinfacht: immer). */
function losFor(m: typeof P, openDoors: string[] = []) {
  return boxLineOfSight(m.blocks.filter((b) => b.kind !== 'floor' && !(b.id && openDoors.includes(b.id))));
}

/** Die Routen prüfen den Kern der Karte; die Flügel der großen Karten prüft annex.test.ts. */
const without = (m: MissionDefinition, objective: string): MissionDefinition => ({ ...m, objectives: m.objectives.filter((o) => o.id !== objective) });

describe('Schleich-Route: Probelauf ist lautlos schaffbar', () => {
  it('geduckt durch den Schatten, Tür knacken, Beute, an der Torwache vorbei zur Flucht', () => {
    const s = new HeistSession(P, losFor(P, ['lockDoor']), undefined, { seed: 1 });
    const steps: BotStep[] = [
      { kind: 'move', to: vec3(0, 0, -23) },
      { kind: 'move', to: vec3(-3.5, 0, -20) },
      { kind: 'move', to: vec3(-4, 0, -11) },
      { kind: 'move', to: vec3(-4, 0, -8) },
      { kind: 'takedown', guardId: 'Übungswache' },
      { kind: 'answerPager' },
      { kind: 'move', to: vec3(-0.5, 0, -1.6) },
      { kind: 'minigame', at: vec3(0, 1.2, -0.4) },
      { kind: 'move', to: vec3(0, 0, 3) },
      { kind: 'move', to: vec3(2.2, 0, 6) },
      { kind: 'interact', at: vec3(3.5, 1.05, 6), max: 3, until: (x) => !!x.carried },
      { kind: 'move', to: vec3(0, 0, 11) },
      // Torwache blickt Richtung Spieler: Münze nach rechts hinten, dann links an ihr vorbei
      { kind: 'move', to: vec3(-0.6, 0, 12.6) },
      { kind: 'move', to: vec3(-3.6, 0, 13.4) },
      { kind: 'throw', at: vec3(4, 0.3, 22) },
      { kind: 'wait', seconds: 1.5 },
      { kind: 'move', to: vec3(-3.5, 0, 22) },
      { kind: 'move', to: vec3(-0.5, 0, 24) },
      { kind: 'move', to: vec3(0, 0, 28.5) },
      { kind: 'interact', at: vec3(0, 1, 29), max: 3, until: (x) => x.status === 'escaped' },
    ];
    const r = runBot(s, P.playerStart, steps);
    const log = s.guards.map((g) => `${g.id}:${g.state}:${g.detection.toFixed(2)}`).join(' ');
    expect(r.spottedAt, log).toBeNull();
    expect(r.events.some((e) => e.type === 'itemThrown'), log).toBe(true);
    expect(s.status, log).toBe('escaped');
    expect(s.debrief().ghost, log).toBe(true); // unentdeckt (Takedown zählt nicht als Entdeckung)
    expect(s.debrief().loot).toBe(5000);
  });
});

describe('Schleich-Route mit Komplizin: Probelauf', () => {
  it('Mara folgt unentdeckt, übernimmt die Tasche und bringt sie zum Fluchtpunkt', () => {
    const s = new HeistSession(P, losFor(P, ['lockDoor']), undefined, { seed: 1, crew: 'Mara' });
    const steps: BotStep[] = [
      { kind: 'move', to: vec3(0, 0, -23) },
      { kind: 'move', to: vec3(-3.5, 0, -20) },
      { kind: 'move', to: vec3(-4, 0, -11) },
      { kind: 'move', to: vec3(-4, 0, -8) },
      { kind: 'takedown', guardId: 'Übungswache' },
      { kind: 'answerPager' },
      { kind: 'move', to: vec3(-0.5, 0, -1.6) },
      { kind: 'minigame', at: vec3(0, 1.2, -0.4) },
      { kind: 'move', to: vec3(0, 0, 3) },
      { kind: 'move', to: vec3(2.2, 0, 6) },
      { kind: 'interact', at: vec3(3.5, 1.05, 6), max: 3, until: (x) => !!x.carried },
      { kind: 'move', to: vec3(0, 0, 11) },
      { kind: 'drop' },
      // Mara übernimmt die Tasche und läuft mit dem Spieler im Schutz des Münzwurfs hinaus
      { kind: 'crew', command: 'carry' },
      { kind: 'move', to: vec3(-0.6, 0, 12.6) },
      { kind: 'move', to: vec3(-3.6, 0, 13.4) },
      { kind: 'throw', at: vec3(4, 0.3, 22) },
      { kind: 'wait', seconds: 1 },
      { kind: 'move', to: vec3(-3.5, 0, 22) },
      { kind: 'move', to: vec3(-0.5, 0, 24) },
      { kind: 'move', to: vec3(0, 0, 28.5) },
      { kind: 'waitUntil', until: (x) => x.securedLoot > 0, max: 40, look: vec3(0, 1, 20) },
      { kind: 'interact', at: vec3(0, 1, 29), max: 3, until: (x) => x.status === 'escaped' },
    ];
    const r = runBot(s, P.playerStart, steps);
    const log = s.guards.map((g) => `${g.id}:${g.state}`).join(' ') + ` crew=${s.crew!.state}@(${s.crew!.pos.x.toFixed(1)},${s.crew!.pos.z.toFixed(1)}) exp=${s.crew!.exposure.toFixed(2)} ev=${r.events.filter((e) => e.type.startsWith('crew')).map((e) => e.type).join(',')}`;
    const firstAlarm = r.events.filter((e) => ['spotted', 'alarm', 'crewPickedUp', 'crewDelivered', 'itemThrown', 'bodyFound', 'pagerAnswered', 'crewCommand'].includes(e.type)).map((e) => e.type + ('by' in e ? ':' + e.by : '')).join(',');
    expect(r.spottedAt, log + ' | ' + firstAlarm + ' | at ' + JSON.stringify(r.spottedAt)).toBeNull();
    expect(r.events.some((e) => e.type === 'crewSpotted'), log).toBe(false);
    expect(r.events.some((e) => e.type === 'crewDelivered'), log).toBe(true);
    expect(s.status, log).toBe('escaped');
    expect(s.debrief().loot, log).toBe(5000);
    expect(s.debrief().ghost, log).toBe(true);
  });
});

/**
 * Mission 1 „Filiale Lindenhof“ lautlos (C31): Strom kappen (Kameras aus, Halle dunkel), Hallenwache an ihrer
 * Wegpunkt-Pause im Westen überwältigen (außer Sicht der Reinigungskraft), Reinigungskraft einschüchtern und fesseln,
 * solange die Bürowache außer Hörweite ist, Bürowache im Büro überwältigen, Karte, Zeitschloss, Bargeld, Flucht.
 * Zeitpunkte (Sekunden seit Start) stammen aus einer Suche über den deterministischen Ablauf (seed 1).
 */
describe('Schleich-Route: Mission 1 ist lautlos schaffbar', () => {
  it('Strom, zwei Takedowns, Geisel, Tresor, Bargeld – ohne Alarm und unentdeckt', () => {
    const doorsOpen = boxLineOfSight(L.blocks.filter((b) => b.kind !== 'floor' && !['vaultDoor', 'officeDoor'].includes(b.id ?? '')));
    const s = new HeistSession(L, doorsOpen, undefined, { seed: 1 });
    const v = (x: number, z: number) => vec3(x, 0, z);
    const at = (t: number): BotStep => ({ kind: 'waitUntil', until: (x: Session) => x.elapsed >= t, max: 300 });
    const steps: BotStep[] = [
      // 1. Strom: im Hinterhof abwarten, bis Hallenwache und Reinigungskraft weg vom Stromkasten sind
      at(26), { kind: 'move', to: v(-13, -12.6) }, { kind: 'move', to: v(-13, -11.3) }, { kind: 'move', to: v(-1, -11.3) },
      { kind: 'move', to: v(3.4, -9.8) },
      { kind: 'interact', at: vec3(4.75, 1.3, -9.5), max: 3, until: (x) => !x.powerOn },
      { kind: 'move', to: v(-12.8, -11.3) }, { kind: 'move', to: v(-12.8, -13.5) }, { kind: 'move', to: v(-10, -15) },
      // 2. Hallenwache an der Pause (−11, −2) – dort sieht die Reinigungskraft den Körper nicht
      at(63), { kind: 'move', to: v(-12.8, -13.5) }, { kind: 'move', to: v(-12.8, -11.3) }, { kind: 'move', to: v(-12.5, -11) },
      { kind: 'takedown', guardId: 'Wache Halle', max: 12 }, { kind: 'answerPager' },
      // 3. Reinigungskraft fesseln, solange die Bürowache am Südende ihrer Runde ist (> 9 m)
      at(76), { kind: 'move', to: v(-1, -5), stance: 'stand' },
      { kind: 'shout', civilianId: 'Reinigungskraft' }, { kind: 'tie', civilianId: 'Reinigungskraft' },
      // 4. Bürotür öffnen, Bürowache von hinten
      at(84), { kind: 'move', to: v(4.3, -5.25) },
      { kind: 'interact', at: vec3(5, 1.2, -5.25), max: 0.8, until: () => false }, // Haltezeit 0,6 s
      { kind: 'move', to: v(6, -5.25) },
      { kind: 'takedown', guardId: 'Wache Büro', max: 15 }, { kind: 'answerPager' },
      // 5. Karte, Tresor (Zeitschloss), Bargeld, Flucht
      { kind: 'move', to: v(9.5, -6) },
      { kind: 'interact', at: vec3(10.5, 0.9, -6), max: 2, until: (x) => x.completed.has('keycard') },
      { kind: 'move', to: v(6, -5.25) }, { kind: 'move', to: v(3, -3) }, { kind: 'move', to: v(0, 0.6) },
      { kind: 'interact', at: vec3(0, 1.2, 1.7), max: 6, until: (x) => x.timelocks.length > 0 },
      { kind: 'waitUntil', until: (x) => x.timelocks.length === 0, max: 60 },
      { kind: 'move', to: v(0, 3.5) }, { kind: 'move', to: v(-3, 5.5) },
      { kind: 'interact', at: vec3(-3.8, 1, 6), max: 4, until: (x) => !!x.carried },
      { kind: 'move', to: v(0, 3.5) }, { kind: 'move', to: v(0, 0) }, { kind: 'move', to: v(-12.8, -10) },
      { kind: 'move', to: v(-12.8, -13.5) }, { kind: 'move', to: v(-11.4, -16.3) },
      { kind: 'interact', at: vec3(-11.4, 1, -16.8), max: 6, until: (x) => x.status === 'escaped' },
    ];
    const r = runBot(s, L.playerStart, steps, 400);
    const log = s.guards.map((g) => `${g.id}:${g.state}`).join(' ') + ' ' + s.civilians.map((c) => `${c.id}:${c.state}`).join(' ');
    expect(r.spottedAt, log).toBeNull();
    expect(r.events.some((e) => e.type === 'powerCut')).toBe(true);
    expect(s.civilians.find((c) => c.id === 'Reinigungskraft')!.state, log).toBe('tied');
    expect(s.status, log).toBe('escaped');
    const d = s.debrief();
    expect(d.ghost, log).toBe(true);
    expect(d.loot).toBe(25000);
    expect(d.pagersUsed).toBe(2);
  });
});

describe('Schleich-Route: Mission 2 „Konvoi 7“ ist lautlos schaffbar (C51)', () => {
  // Fahrzeuge erscheinen erst beim Halt als Blöcke – für die Sichtlinie zählen sie von Anfang an (vorher ist niemand da)
  const kv = (x: number, z: number) => vec3(x, 0, z);
  const kat = (t: number): BotStep => ({ kind: 'waitUntil', until: (x) => x.elapsed >= t, max: 300 });
  it('Tunnellicht aus, Störsender, Nagelband, vorne verstecken, Besatzung von vorn nach hinten ausschalten, Beute, Flucht', () => {
    const s = new HeistSession(K, boxLineOfSight(K.blocks.filter((b) => b.kind !== 'floor')), undefined, { seed: 1 });
    const steps: BotStep[] = [
      // 1. Vorbereitung: Schaltschrank (nur noch Notbeleuchtung), Störsender, Nagelband
      { kind: 'move', to: kv(-6.6, -30) },
      { kind: 'interact', at: vec3(-6.5, 1.3, -30), max: 4, until: (x) => !x.powerOn },
      { kind: 'move', to: kv(-6.8, -21) },
      { kind: 'interact', at: vec3(-7.7, 1.4, -20), max: 3, until: (x) => x.jamDelay > 0 },
      { kind: 'move', to: kv(-6, 13) }, { kind: 'move', to: kv(-2, 14.5) },
      { kind: 'interact', at: vec3(0, 0.3, 15), max: 3, until: (x) => !!x.convoy?.stripDeployed },
      // 2. Hinter der Nische bei z = 30 warten, bis der Konvoi hält und die Besatzung ausschwärmt
      { kind: 'move', to: kv(-6, 22) }, { kind: 'move', to: kv(-7.4, 32.6) },
      // 3. Besatzung ausschalten, bevor der verzögerte Notruf durchkommt (Halt ≈ t50 + 10 s + 60 s Störsender)
      kat(62.5), { kind: 'move', to: kv(-6.5, 22) }, { kind: 'takedown', guardId: 'Begleiter 1', max: 12 }, { kind: 'wait', seconds: 1.5 },
      kat(75), { kind: 'takedown', guardId: 'Begleiter 2', max: 12 }, { kind: 'wait', seconds: 1.5 },
      kat(80), { kind: 'takedown', guardId: 'Fahrer', max: 12 }, { kind: 'wait', seconds: 1.5 },
      kat(87), { kind: 'takedown', guardId: 'Beifahrer', max: 12 }, { kind: 'wait', seconds: 1.5 },
      // 4. Hecktür aufschneiden, Bargeld zum Fluchtwagen
      { kind: 'move', to: kv(1.8, -2) },
      { kind: 'interact', at: vec3(1.8, 1.3, -0.5), max: 4, until: (x) => x.completed.has('cut') || x.drills.length > 0 },
      { kind: 'waitUntil', until: (x) => x.completed.has('cut'), max: 40 },
      { kind: 'waitUntil', until: (x) => x.bags.length > 0, max: 5 },
      { kind: 'move', to: kv(1.6, -2.6) },
      { kind: 'interact', at: vec3(2.6, 0.25, -0.5), max: 3, until: (x) => !!x.carried },
      { kind: 'move', to: kv(-1, -2.6) }, { kind: 'move', to: kv(-1, 20) }, { kind: 'move', to: kv(-5.5, 59) },
      { kind: 'interact', at: vec3(-5.5, 1, 59.5), max: 4, until: (x) => x.status === 'escaped' },
    ];
    const r = runBot(s, K.playerStart, steps, 400);
    const log = s.guards.map((g) => `${g.id}:${g.state}`).join(' ');
    expect(r.spottedAt, log).toBeNull();
    expect(s.guards.every((g) => !g.conscious), log).toBe(true);
    expect(r.events.some((e) => e.type === 'distressSilenced'), log).toBe(true);
    expect(s.status, log).toBe('escaped');
    const d = s.debrief();
    expect(d.ghost, log).toBe(true);
    expect(d.loot).toBe(30000);
  });
});

describe('Schleich-Route: Mission 3 „Haus Kronberg“ ist lautlos schaffbar (C53)', () => {
  const p = (x: number, z: number) => vec3(x, 0, z);
  const until = (t: number): BotStep => ({ kind: 'waitUntil', until: (x) => x.elapsed >= t, max: 300 });
  it('Hintertür, Strom aus, beide Tagwachen, Karte, Sensoren, Vitrine, Gemälde – raus vor dem Wachwechsel', () => {
    const s = new HeistSession(KR, losFor(KR, ['backDoor', 'techDoor']), undefined, { seed: 1 });
    const toVan: BotStep[] = [
      { kind: 'move', to: p(3, -5.25) }, { kind: 'move', to: p(5.5, -5.25) }, { kind: 'move', to: p(15, -9.25) },
      { kind: 'move', to: p(17.5, -9.25) }, { kind: 'move', to: p(20.5, -9.5) },
    ];
    const steps: BotStep[] = [
      // 1. Hintertür knacken, Hauptschalter (Kameras, Laser, Licht aus), Techniktür
      { kind: 'move', to: p(17, -9.25) }, { kind: 'minigame', at: vec3(16, 1.2, -9.25) },
      { kind: 'move', to: p(15, -9.25) }, { kind: 'move', to: p(15, -7) },
      { kind: 'interact', at: vec3(15.75, 1.3, -6.5), max: 3, until: (x) => !x.powerOn },
      { kind: 'move', to: p(5.5, -5.25) },
      { kind: 'interact', at: vec3(4, 1.2, -5.25), max: 2, until: (x) => !x.interactables.find((i) => i.id === 'techDoor')!.enabled },
      // 2. Beide Tagwachen im Dunkeln ausschalten (2 Pager)
      until(15), { kind: 'takedown', guardId: 'Tagwache Schauraum', max: 12 }, { kind: 'answerPager', max: 6 }, { kind: 'wait', seconds: 1 },
      until(25), { kind: 'takedown', guardId: 'Tagwache Büro', max: 12 }, { kind: 'answerPager', max: 6 }, { kind: 'wait', seconds: 1 },
      // 3. Schlüsselkarte im Büro (Seed 1: Schreibtisch), Drucksensoren im Technikraum überbrücken
      { kind: 'move', to: p(10, 5) }, { kind: 'interact', at: vec3(10, 0.9, 6), max: 2, until: (x) => x.inventory.has('keycard') },
      { kind: 'move', to: p(6, 3.25) }, { kind: 'move', to: p(3, 3.25) }, { kind: 'move', to: p(3, -5.25) },
      { kind: 'move', to: p(5.5, -5.25) }, { kind: 'move', to: p(8, -10) },
      { kind: 'interact', at: vec3(8, 1.3, -10.9), max: 6, until: (x) => x.completed.has('sensors') },
      // 4. Vitrine → Hof, dann das Auktionsstück → Hof, abhauen
      { kind: 'move', to: p(5.5, -5.25) }, { kind: 'move', to: p(3, -5.25) }, { kind: 'move', to: p(-5, -3.2) },
      { kind: 'interact', at: vec3(-5, 1.15, -2), max: 4, until: (x) => !!x.carried },
      ...toVan,
      { kind: 'move', to: p(17.5, -9.25) }, { kind: 'move', to: p(15, -9.25) }, { kind: 'move', to: p(5.5, -5.25) },
      { kind: 'move', to: p(3, -5.25) }, { kind: 'move', to: p(0, 3) }, { kind: 'move', to: p(-1, 9) },
      { kind: 'interact', at: vec3(-1, 1.4, 10.3), max: 5, until: (x) => !!x.carried },
      { kind: 'move', to: p(0, 3) }, ...toVan,
      { kind: 'interact', at: vec3(21, 1, -9.5), max: 4, until: (x) => x.status === 'escaped' },
    ];
    const r = runBot(s, KR.playerStart, steps, 300);
    const log = s.guards.map((g) => `${g.id}:${g.state}`).join(' ') + ` t=${r.time.toFixed(1)}`;
    expect(r.spottedAt, log).toBeNull();
    expect(s.status, log).toBe('escaped');
    // vor dem Wachwechsel (sonst fragt die Zentrale nach den Bewusstlosen – über dem Pager-Limit)
    expect(r.time, log).toBeLessThan(KR.shiftChange!.at);
    const d = s.debrief();
    expect(d.ghost, log).toBe(true);
    expect(d.loot).toBe(85000);
    expect(d.pagersUsed).toBe(2);
  });
});

describe('Schleich-Route: Mission 4 „Sektor 4“ ist lautlos schaffbar (C53)', () => {
  const p = (x: number, z: number) => vec3(x, 0, z);
  const until = (t: number): BotStep => ({ kind: 'waitUntil', until: (x) => x.elapsed >= t, max: 300 });
  it('Bürowache, Flutlicht aus, Kai-Wache, Kran, Siegel bohren, Gold über den Steg', () => {
    const s = new HeistSession(S4, losFor(S4, ['officeDoor']), undefined, { seed: 1 });
    const goldDoor = vec3(-18.8, 1.3, 18);
    const steps: BotStep[] = [
      // 1. Bürotür knacken, Bürowache vor dem Stromausfall ausschalten (sie würde dem Schaltgeräusch nachgehen)
      { kind: 'move', to: p(0, -23) }, { kind: 'move', to: p(14.5, -23) }, { kind: 'move', to: p(14.5, -17.25) },
      { kind: 'minigame', at: vec3(16, 1.2, -17.25) },
      until(10), { kind: 'takedown', guardId: 'Wache Büro', max: 12 }, { kind: 'answerPager', max: 6 },
      // 2. Flutlicht-Hauptschalter: Suchscheinwerfer und Kameras aus, Gelände dunkel
      { kind: 'move', to: p(18, -17.25) }, { kind: 'move', to: p(25.8, -20) },
      { kind: 'interact', at: vec3(26.9, 1.3, -20), max: 3, until: (x) => !x.powerOn }, { kind: 'wait', seconds: 15 },
      // 3. Kai-Wache auf ihrer Runde abfangen (zweiter und letzter Pager); die Depot-Wache bleibt unberührt
      { kind: 'move', to: p(25, -9) }, until(64), { kind: 'takedown', guardId: 'Wache Kai', max: 15 }, { kind: 'answerPager', max: 6 },
      // 4. Kran versetzt den Sperrcontainer, Siegel aufbohren (verklemmten Bohrer neu ansetzen)
      { kind: 'move', to: p(-10, 21) },
      { kind: 'interact', at: vec3(-10, 1.5, 22.5), max: 8, until: (x) => x.completed.has('crane') },
      { kind: 'move', to: p(-14, 18) }, { kind: 'move', to: p(-17.5, 18) },
      { kind: 'interact', at: goldDoor, max: 3, until: (x) => x.drills.length > 0 },
      ...Array.from({ length: 4 }, (): BotStep[] => [
        { kind: 'waitUntil', until: (x) => x.bags.length > 0 || x.drills.some((d) => d.jammed), max: 45 },
        { kind: 'interact', at: goldDoor, max: 4, until: (x) => !x.drills.some((d) => d.jammed) },
      ]).flat(),
      // 5. Ein Goldbarren-Sack über die Kaigasse zum Steg, abhauen
      { kind: 'interact', at: vec3(-18.8, 0.25, 18), max: 3, until: (x) => !!x.carried },
      { kind: 'move', to: p(-14, 18) }, { kind: 'move', to: p(5, 18) }, { kind: 'move', to: p(12, 18) },
      { kind: 'move', to: p(12, 25) }, { kind: 'move', to: p(12, 30.5) },
      { kind: 'interact', at: vec3(12, 1, 31), max: 4, until: (x) => x.status === 'escaped' },
    ];
    const r = runBot(s, S4.playerStart, steps, 400);
    const log = s.guards.map((g) => `${g.id}:${g.state}`).join(' ') + ` t=${r.time.toFixed(1)}`;
    expect(r.spottedAt, log).toBeNull();
    expect(s.status, log).toBe('escaped');
    expect(s.guards.find((g) => g.id === 'Wache Depot')!.conscious, log).toBe(true);
    const d = s.debrief();
    expect(d.ghost, log).toBe(true);
    expect(d.loot).toBe(85000);
    expect(d.pagersUsed).toBe(2);
  });
});

describe('Schleich-Route: Mission 5 „Privatbank Vandenberg“ ist lautlos schaffbar (C53)', () => {
  const p = (x: number, z: number) => vec3(x, 0, z);
  const until = (t: number): BotStep => ({ kind: 'waitUntil', until: (x) => x.elapsed >= t, max: 300 });
  it('Prokurist, Flurwache, Mara stört die Flurkamera, Zentrale aus, Vorraum, Zwei-Schlüssel im Sprint, Gold, Lager', () => {
    // Türen sperren die Sicht, bis sie wirklich geöffnet sind
    let s: HeistSession | undefined;
    s = new HeistSession(V, liveLineOfSight(V.blocks, () => s), undefined, { seed: 1, crew: 'Mara' });
    // Das Drehbuch lockt den Prokuristen über seinen Verdacht an: dafür braucht es aufmerksamere Wachen als auf „Normal“
    for (const g of s.guards) (g as unknown as { cfg: GuardConfig }).cfg = { ...DEFAULT_GUARD, vision: { ...DEFAULT_GUARD.vision, baseRate: 1.6 } };
    const prokurist = vec3(-12.5, 0.4, 4.1);
    const steps: BotStep[] = [
      // Mara wartet am Start, bis der Flur frei ist
      { kind: 'crew', command: 'hold' },
      // 1. Prokurist am Bürodurchgang: Ausweis + Fingerabdruck, Körper in die Büroecke
      until(24), { kind: 'move', to: p(-11.2, -1) }, { kind: 'takedown', guardId: 'Prokurist', max: 15 }, { kind: 'answerPager', max: 6 },
      { kind: 'interact', at: prokurist, max: 2, until: (x) => x.inventory.has('badge') },
      { kind: 'interact', at: prokurist, max: 3, until: (x) => x.inventory.has('fingerprint') },
      { kind: 'carry', guardId: 'Prokurist' }, { kind: 'move', to: p(-12, 8) }, { kind: 'move', to: p(-16.5, 12.5) }, { kind: 'drop' },
      { kind: 'move', to: p(-12, 6) },
      // 2. Flurwache am Durchgang abfangen, ebenfalls ins Büro
      until(64), { kind: 'move', to: p(-11.2, -1) }, { kind: 'takedown', guardId: 'Wache Flur', max: 15 }, { kind: 'answerPager', max: 6 },
      { kind: 'carry', guardId: 'Wache Flur' }, { kind: 'move', to: p(-11.2, 1) }, { kind: 'move', to: p(-16.5, 10.5) }, { kind: 'drop' },
      { kind: 'move', to: p(-11.2, 1) }, { kind: 'move', to: p(-11.2, -2) },
      // 3. Mara holen, Flurkamera stören, Sicherheitszentrale: Operator fesseln, alle Kameras aus
      { kind: 'crew', command: 'follow' }, { kind: 'move', to: p(6, -2) }, { kind: 'wait', seconds: 2 }, { kind: 'crew', command: 'jamCamera' },
      { kind: 'move', to: p(12.75, -2) }, { kind: 'move', to: p(12.75, -1.2) },
      { kind: 'interact', at: vec3(12.75, 1.2, 0), max: 2, until: (x) => !x.nav.blocks('secDoor') },
      { kind: 'move', to: p(12.75, 2) }, { kind: 'move', to: p(12, 9) },
      { kind: 'shout', civilianId: 'Operator' }, { kind: 'tie', civilianId: 'Operator', max: 8 },
      { kind: 'move', to: p(13, 10.8) }, { kind: 'interact', at: vec3(14, 1, 12), max: 5, until: (x) => x.completed.has('cams') },
      { kind: 'crew', command: 'hold' },
      // 4. Biometrie-Tür, Vorraum-Wache (3. Pager), beide Tresorschlüssel binnen 4,5 s (Sprint)
      { kind: 'move', to: p(12.75, 2) }, { kind: 'move', to: p(12.75, -2) }, { kind: 'move', to: p(1.4, -2) },
      { kind: 'interact', at: vec3(1.4, 1.3, -0.3), max: 3, until: (x) => !x.nav.blocks('bioDoor') },
      { kind: 'takedown', guardId: 'Wache Vorraum', max: 15 }, { kind: 'answerPager', max: 6 },
      { kind: 'move', to: p(-6.6, 4) }, { kind: 'interact', at: vec3(-7.6, 1.2, 4), max: 1.6, until: () => false },
      { kind: 'move', to: p(6.6, 4), stance: 'sprint' },
      { kind: 'interact', at: vec3(7.6, 1.2, 4), max: 2, until: (x) => x.completed.has('vault') },
      // 5. Goldreserve, durch die Lagertür zum Lastenaufzug
      { kind: 'move', to: p(0, 6) }, { kind: 'move', to: p(0, 10) }, { kind: 'move', to: p(2.5, 11.4) },
      { kind: 'interact', at: vec3(2.5, 1, 12.5), max: 4, until: (x) => !!x.carried },
      { kind: 'move', to: p(0, 10) }, { kind: 'move', to: p(0, 6) }, { kind: 'move', to: p(0, -2) }, { kind: 'move', to: p(10.75, -2) },
      { kind: 'minigame', at: vec3(10.75, 1.2, -4) },
      { kind: 'move', to: p(10.75, -6) }, { kind: 'move', to: p(16, -11) },
      { kind: 'interact', at: vec3(16, 1, -11.5), max: 4, until: (x) => x.status === 'escaped' },
    ];
    const r = runBot(s, V.playerStart, steps, 400);
    const log = s.guards.map((g) => `${g.id}:${g.state}`).join(' ') + ` t=${r.time.toFixed(1)}`;
    expect(r.spottedAt, log).toBeNull();
    expect(r.events.some((e) => e.type === 'crewJammed'), log).toBe(true);
    expect(s.status, log).toBe('escaped');
    const d = s.debrief();
    expect(d.ghost, log).toBe(true);
    expect(d.loot).toBe(120000);
    expect(d.pagersUsed).toBe(3);
  });
});

describe('Schleich-Route: Mission 6 „ColdVault“ ist lautlos schaffbar (C54)', () => {
  const p = (x: number, z: number) => vec3(x, 0, z);
  const until = (t: number): BotStep => ({ kind: 'waitUntil', until: (x) => x.elapsed >= t, max: 300 });
  it('Strom aus, Eingangswache und Techniker, Klima hacken, Datenkern, Büro, Leitstand an der Ostwache vorbei, Wallets', () => {
    // Stromausfall: Kameras und Laser aus, alles dunkel; die Ostwache bleibt unberührt (nur zwei Pager)
    let s: HeistSession | undefined;
    s = new HeistSession(CV, liveLineOfSight(CV.blocks, () => s), undefined, { seed: 1, loadout: CV.loadout, zipties: 4 });
    const steps: BotStep[] = [
      { kind: 'interact', at: vec3(-20.9, 1.3, -10), max: 3, until: (x) => !x.powerOn },
    until(18), { kind: 'takedown', guardId: 'Wache Eingang', max: 15 }, { kind: 'answerPager', max: 6 },
      { kind: 'move', to: p(-10.6, -2.2) },
      { kind: 'waitUntil', until: (x) => { const g = x.guards.find((g) => g.id === 'Techniker')!; return g.pos.x < -5.5; }, max: 80 },
      { kind: 'waitUntil', until: (x) => { const g = x.guards.find((g) => g.id === 'Techniker')!; return g.pos.x < -4 && g.facing.x > 0.7; }, max: 30 },
      { kind: 'takedown', guardId: 'Techniker', max: 15 }, { kind: 'answerPager', max: 6 },
      { kind: 'carry', guardId: 'Techniker' }, { kind: 'move', to: p(-10.6, 0) }, { kind: 'move', to: p(-11, -6) }, { kind: 'drop' },
      { kind: 'move', to: p(-10.6, 0) }, { kind: 'move', to: p(-4, 2) }, { kind: 'minigame', at: vec3(-4, 1.3, 2.6) },
      { kind: 'move', to: p(0, 2) }, { kind: 'move', to: p(0, 9.5) },
      { kind: 'interact', at: vec3(0, 1.2, 10.6), max: 6, until: (x) => x.completed.has('data') },
      { kind: 'move', to: p(0, 4) }, { kind: 'move', to: p(0, 1) }, { kind: 'move', to: p(-10.6, 0.5) }, { kind: 'move', to: p(-18, 8) }, { kind: 'move', to: p(-19.5, 9.5) },
      { kind: 'move', to: p(-10.6, 0.5) }, { kind: 'move', to: p(8, -2) },
      { kind: 'waitUntil', until: (x) => x.guards.find((g) => g.id === 'Wache Ost')!.pos.z > 6, max: 60 },
      { kind: 'move', to: p(12.6, -4.5) }, { kind: 'minigame', at: vec3(14, 1.2, -5.25) },
      { kind: 'move', to: p(15.5, -5.25) }, { kind: 'move', to: p(17.5, -8) },
      { kind: 'interact', at: vec3(18, 0.9, -9), max: 2, until: (x) => x.inventory.has('keycard') },
      { kind: 'move', to: p(16.5, -3) },
      { kind: 'waitUntil', until: (x) => { const g = x.guards.find((g) => g.id === 'Wache Ost')!; return g.pos.z < -6.5 && g.facing.z < 0; }, max: 60 },
      { kind: 'move', to: p(15.5, -5.25), stance: 'stand' }, { kind: 'move', to: p(13, -5.25), stance: 'stand' }, { kind: 'move', to: p(13, 4.5), stance: 'stand' },
      { kind: 'interact', at: vec3(14, 1.2, 5.25), max: 3, until: (x) => !x.nav.blocks('ctrlDoor') },
      { kind: 'move', to: p(15.5, 5.25) }, { kind: 'move', to: p(19, 9) }, { kind: 'minigame', at: vec3(20, 1.2, 10) },
      { kind: 'move', to: p(15.5, 5.25) }, { kind: 'move', to: p(13, 5.25) }, { kind: 'move', to: p(11, 0) }, { kind: 'move', to: p(0, -1) },
      { kind: 'move', to: p(0, -4) }, { kind: 'move', to: p(-5, -9.5) },
      { kind: 'interact', at: vec3(-6, 1.3, -10.2), max: 5, until: (x) => !!x.carried },
      { kind: 'move', to: p(0, -4) }, { kind: 'move', to: p(0, 0) }, { kind: 'move', to: p(-10.6, 0.5) }, { kind: 'move', to: p(-18, 8) }, { kind: 'move', to: p(-19.5, 9.5) },
      { kind: 'interact', at: vec3(-19.5, 1, 9.5), max: 4, until: (x) => x.status === 'escaped' },
    ];
    const r = runBot(s, CV.playerStart, steps, 400);
    const log = s.guards.map((g) => `${g.id}:${g.state}`).join(' ') + ` t=${r.time.toFixed(1)}`;
    expect(r.spottedAt, log).toBeNull();
    expect(s.status, log).toBe('escaped');
    expect(s.guards.find((g) => g.id === 'Wache Ost')!.conscious, log).toBe(true);
    const d = s.debrief();
    expect(d.ghost, log).toBe(true);
    expect(d.loot).toBe(140000);
    expect(d.pagersUsed).toBe(2);
  });
});

describe('Schleich-Route: Mission 7 „Casino Grand Mirage“ ist lautlos schaffbar (C54)', () => {
  const p = (x: number, z: number) => vec3(x, 0, z);
  it('Uniform, als Personal durch den Gang, Kameras aus, Karte + Telefon im Büro, Zählraum, Rampentor – ohne Takedown', () => {
    let s: HeistSession | undefined;
    s = new HeistSession(without(MI, 'haupttresor'), liveLineOfSight(MI.blocks, () => s), undefined, { seed: 1, loadout: MI.loadout, zipties: 4 });
    const W = 'stand' as const;
    const steps: BotStep[] = [
      { kind: 'move', to: p(-11, -9.75), stance: W }, { kind: 'move', to: p(-16.5, -11.5), stance: W },
      { kind: 'interact', at: vec3(-17, 1, -12.5), max: 3, stance: W, until: (x) => x.inventory.has('uniform') },
      { kind: 'move', to: p(-11, -9.75), stance: W }, { kind: 'move', to: p(6, -5), stance: W }, { kind: 'move', to: p(7, -1.25), stance: W },
      { kind: 'move', to: p(10, -1.25), stance: W },
      { kind: 'move', to: p(10, -11.25), stance: W }, { kind: 'move', to: p(11.2, -11.25), stance: W },
      { kind: 'minigame', at: vec3(12, 1.2, -11.25), stance: W },
      { kind: 'move', to: p(13.5, -11.25) }, { kind: 'move', to: p(15.5, -11.8) },
      { kind: 'interact', at: vec3(16, 1, -12.8), max: 5, until: (x) => x.completed.has('cams') },
      { kind: 'move', to: p(13.5, -11.25) }, { kind: 'move', to: p(11, -11.25), stance: W }, { kind: 'move', to: p(11, -3.25), stance: W },
      { kind: 'waitUntil', stance: W, until: (x) => { const g = x.guards.find((g) => g.id === 'Wache Personalgang')!; return g.pos.z > 5 && g.facing.z > 0; }, max: 60 },
      { kind: 'move', to: p(14, -3.2) }, { kind: 'move', to: p(15.6, -3.1) },
      { kind: 'interact', at: vec3(15.4, 0.9, -2), max: 2, until: (x) => x.inventory.has('keycard') },
      { kind: 'move', to: p(16.6, -3.1) },
      { kind: 'interact', at: vec3(16.8, 0.9, -2), max: 4, until: (x) => !x.nav.blocks('countDoor') },
      { kind: 'move', to: p(14, -3.2) }, { kind: 'move', to: p(11, -3.25), stance: W }, { kind: 'move', to: p(11, 7.75), stance: W },
      { kind: 'waitUntil', stance: W, until: (x) => x.guards.find((g) => g.id === 'Wache Zählraum')!.pos.z < 2, max: 30 },
      { kind: 'move', to: p(13.5, 7.75) }, { kind: 'move', to: p(15, 10.8) },
      { kind: 'interact', at: vec3(15, 1.1, 11.8), max: 4, until: (x) => !!x.carried },
      { kind: 'move', to: p(19, 10.75) }, { kind: 'minigame', at: vec3(19.7, 1.2, 10.75) },
      { kind: 'move', to: p(21, 10.75) }, { kind: 'move', to: p(23.5, 11) },
      { kind: 'interact', at: vec3(23.5, 1, 11), max: 4, until: (x) => x.status === 'escaped' },
    ];
    const r = runBot(s, MI.playerStart, steps, 400);
    const log = s.guards.map((g) => `${g.id}:${g.state}`).join(' ') + ` t=${r.time.toFixed(1)}`;
    expect(r.spottedAt, log).toBeNull();
    expect(s.status, log).toBe('escaped');
    // das Telefon lockt die Zählraum-Wache heraus – sie schließt dafür die Zählraumtür auf (C54-Fix)
    expect(r.events.some((e) => e.type === 'opened' && e.id === 'countDoor'), log).toBe(true);
    expect(s.guards.find((g) => g.id === 'Wache Zählraum')!.pos.x, log).toBeLessThan(12);
    const d = s.debrief();
    expect(d.ghost, log).toBe(true);
    expect(d.takedowns).toBe(0);
    expect(d.loot).toBe(60000);
  });
});

describe('Schleich-Route: Mission 8 „Galerie Belvedere“ ist lautlos schaffbar (C54)', () => {
  const p = (x: number, z: number) => vec3(x, 0, z);
  it('Fälschung, am Bewegungsmelder vorbei zum Gemälde, während die Saalwache in Saal B ist, zurück übers Oberlicht', () => {
    let s: HeistSession | undefined;
    s = new HeistSession(BV, liveLineOfSight(BV.blocks, () => s), undefined, { seed: 1, loadout: BV.loadout, zipties: 4 });
    const steps: BotStep[] = [
      { kind: 'move', to: p(-13.5, 9.6) },
      { kind: 'interact', at: vec3(-13, 1.1, 10.6), max: 3, until: (x) => x.inventory.has('forgery') },
      { kind: 'move', to: p(-9, 5.75) },
      { kind: 'waitUntil', until: (x) => x.guards.find((g) => g.id === 'Nachtwache Säle')!.pos.x > 10, max: 60 },
      { kind: 'move', to: p(-4, 10.5) }, { kind: 'move', to: p(-1.5, 10.8) },
      { kind: 'interact', at: vec3(-1, 1.7, 11.7), max: 6, until: (x) => !!x.carried },
      { kind: 'move', to: p(-4, 10.5) }, { kind: 'move', to: p(-9, 5.75) }, { kind: 'move', to: p(-15.5, 9.5) },
      { kind: 'interact', at: vec3(-15.5, 1, 9.5), max: 4, until: (x) => x.status === 'escaped' },
    ];
    const r = runBot(s, BV.playerStart, steps, 400);
    const log = s.guards.map((g) => `${g.id}:${g.state}`).join(' ') + ` t=${r.time.toFixed(1)}`;
    expect(r.spottedAt, log).toBeNull();
    expect(s.status, log).toBe('escaped');
    expect(r.events.some((e) => e.type === 'alarm'), log).toBe(false);
    const d = s.debrief();
    expect(d.ghost, log).toBe(true);
    expect(d.takedowns).toBe(0);
    expect(d.loot).toBe(140000);
  });
});

describe('Schleich-Route: Mission 9 „Münzamt Nord“ ist lautlos schaffbar (C54)', () => {
  const p = (x: number, z: number) => vec3(x, 0, z);
  it('Kittel, Schlüsselkarte, Plattenlager auf, Thermit im Pressenlärm, Gold durchs Lager, während die Aufsicht im Süden ist', () => {
    let s: HeistSession | undefined;
    s = new HeistSession(without(without(MA, 'druck'), 'akte'), liveLineOfSight(MA.blocks, () => s), undefined, { seed: 1, loadout: MA.loadout, zipties: 4 });
    const W = 'stand' as const;
    const steps: BotStep[] = [
      { kind: 'move', to: p(-18, -11.5), stance: W },
      { kind: 'interact', at: vec3(-18.8, 1.1, -11.5), max: 3, stance: W, until: (x) => x.inventory.has('uniform') },
      { kind: 'move', to: p(-16, 0.8), stance: W },
      { kind: 'interact', at: vec3(-16, 0.85, 2), max: 2, stance: W, until: (x) => x.inventory.has('keycard') },
      { kind: 'move', to: p(-14, -7.25), stance: W }, { kind: 'move', to: p(-11, -7.25), stance: W }, { kind: 'move', to: p(-11, 4.5), stance: W },
      { kind: 'move', to: p(-5, 4.9), stance: W },
      { kind: 'interact', at: vec3(-5, 1.2, 5.6), max: 3, stance: W, until: (x) => !x.nav.blocks('plateDoor') },
      { kind: 'move', to: p(6.8, 4.5), stance: W }, { kind: 'move', to: p(6.8, 2.5), stance: W },
      { kind: 'interact', at: vec3(7.6, 1.2, 2.5), max: 5, stance: W, until: (x) => x.log.some((l) => l.text.startsWith('Thermit-Ladung angesetzt')) },
      { kind: 'waitUntil', stance: W, until: (x) => x.completed.has('vault'), max: 40 },
      { kind: 'move', to: p(9.5, 2.5) }, { kind: 'move', to: p(15, 10) },
      { kind: 'interact', at: vec3(15, 1, 11), max: 4, until: (x) => !!x.carried },
      { kind: 'move', to: p(9.5, 2.5) },
      { kind: 'waitUntil', until: (x) => { const g = x.guards.find((g) => g.id === 'Hallenaufsicht')!; return g.pos.z < -6; }, max: 60 },
      { kind: 'move', to: p(6.8, 4.5) }, { kind: 'move', to: p(-5, 4.9) }, { kind: 'move', to: p(-5, 7.5) },
      { kind: 'move', to: p(-12, 9) }, { kind: 'move', to: p(-17.5, 10) },
      { kind: 'interact', at: vec3(-17.5, 1, 10), max: 4, until: (x) => x.status === 'escaped' },
    ];
    const r = runBot(s, MA.playerStart, steps, 400);
    const log = s.guards.map((g) => `${g.id}:${g.state}`).join(' ') + ` t=${r.time.toFixed(1)}`;
    expect(r.spottedAt, log).toBeNull();
    expect(s.status, log).toBe('escaped');
    expect(r.events.some((e) => e.type === 'alarm'), log).toBe(false);
    const d = s.debrief();
    expect(d.ghost, log).toBe(true);
    expect(d.takedowns).toBe(0);
    expect(d.loot).toBe(90000);
  });
});

describe('Schleich-Route: Mission 10 „Die Bundesreserve“ ist lautlos schaffbar (C54)', () => {
  const p = (x: number, z: number) => vec3(x, 0, z);
  it('Uniform, Code, Lüftung, Dachfluchtweg; Gang- und Zentralwache in Verkleidung ausschalten, Thermit außer Sicht abwarten, Gold übers Dach', () => {
    let s: HeistSession | undefined;
    s = new HeistSession(without(BR, 'devisen'), liveLineOfSight(BR.blocks, () => s), undefined, { seed: 1, loadout: BR.loadout, zipties: 4 });
    const W = 'stand' as const;
    const steps: BotStep[] = [
      { kind: 'move', to: p(-13.25, -1), stance: W }, { kind: 'move', to: p(-13.25, 2), stance: W }, { kind: 'move', to: p(-18, 11.5), stance: W },
      { kind: 'interact', at: vec3(-18, 1, 12.6), max: 3, stance: W, until: (x) => x.inventory.has('uniform') },
      { kind: 'move', to: p(-13.25, 2), stance: W }, { kind: 'move', to: p(-13.25, -2), stance: W },
      { kind: 'move', to: p(-9.5, -5.25), stance: W }, { kind: 'move', to: p(-6, -5.25), stance: W },
      { kind: 'move', to: p(-1.25, 4.5), stance: W }, { kind: 'move', to: p(-1.25, 8), stance: W }, { kind: 'move', to: p(-4, 13.5), stance: W },
      { kind: 'minigame', at: vec3(-4, 1.3, 14.5), stance: W },
      { kind: 'move', to: p(-1.25, 8), stance: W }, { kind: 'move', to: p(-1.25, -4.5), stance: W }, { kind: 'move', to: p(-1.25, -8), stance: W }, { kind: 'move', to: p(-4, -13), stance: W },
      { kind: 'interact', at: vec3(-4, 1.3, -14.1), max: 6, stance: W, until: (x) => x.inventory.has('airflow') },
      { kind: 'move', to: p(-1.25, -5), stance: W }, { kind: 'move', to: p(7, -1), stance: W }, { kind: 'move', to: p(7, 5.5), stance: W }, { kind: 'move', to: p(8.5, 10.75), stance: W },
      { kind: 'minigame', at: vec3(10, 1.2, 10.75), stance: W },
      { kind: 'move', to: p(12, 10.75), stance: W }, { kind: 'move', to: p(21.5, 13.6), stance: W },
      { kind: 'interact', at: vec3(22, 1.5, 14.6), max: 6, stance: W, until: (x) => x.activeRoutes().length > 0 },
      { kind: 'move', to: p(12, 10.75), stance: W }, { kind: 'move', to: p(7, 9), stance: W }, { kind: 'move', to: p(4.5, 5.5), stance: W }, { kind: 'move', to: p(-1.25, 5.6), stance: W },
      { kind: 'waitUntil', stance: W, until: (x) => { const g = x.guards.find((g) => g.id === 'Gangwache')!; return g.pos.z > 3 && g.pos.x < 0.5 && g.pos.x > -3 && g.facing.x < -0.7; }, max: 120 },
      { kind: 'takedown', guardId: 'Gangwache', max: 8, stance: W }, { kind: 'answerPager', stance: W },
      { kind: 'waitUntil', stance: W, until: (x) => { const c = x.civilians.find((c) => c.id === 'Sachbearbeiterin')!; return c.facing.x > 0.7 && c.pos.x > 0; }, max: 30 },
      { kind: 'carry', guardId: 'Gangwache' }, { kind: 'move', to: p(-1.25, 7.5) }, { kind: 'move', to: p(-5, 10) }, { kind: 'drop' },
      { kind: 'move', to: p(-1.25, 7.5), stance: W }, { kind: 'move', to: p(-1.25, 3), stance: W }, { kind: 'move', to: p(7, -5.5), stance: W },
      { kind: 'waitUntil', stance: W, until: (x) => { const g = x.guards.find((g) => g.id === 'Wache Zentrale')!; return g.pos.z < -11 && g.pos.x > 13 && g.facing.x > 0.7; }, max: 60 },
      { kind: 'move', to: p(8.5, -9.25), stance: W }, { kind: 'move', to: p(11, -9.25), stance: W },
      { kind: 'takedown', guardId: 'Wache Zentrale', max: 12 }, { kind: 'answerPager' },
      { kind: 'move', to: p(17, -13.6), stance: W }, { kind: 'interact', at: vec3(17, 1.1, -14.6), max: 5, stance: W, until: (x) => x.log.some((l) => l.text.includes('Kameras abgeschaltet')) },
      { kind: 'move', to: p(11, -9.25), stance: W }, { kind: 'move', to: p(7, -9.25), stance: W }, { kind: 'move', to: p(7, -3), stance: W }, { kind: 'move', to: p(8.5, 1.4), stance: W },
      { kind: 'interact', at: vec3(9.6, 1.2, 1.4), max: 4, stance: W, until: (x) => !x.nav.blocks('codeDoor') },
      { kind: 'move', to: p(11, 0), stance: W }, { kind: 'move', to: p(14.6, 0), stance: W },
      { kind: 'interact', at: vec3(15.6, 1.2, 0), max: 5, stance: W, until: (x) => x.log.some((l) => l.text.includes('angesetzt')) },
      { kind: 'move', to: p(11.5, 5), stance: 'crouch' },
      { kind: 'waitUntil', stance: 'crouch', until: (x) => !x.nav.blocks('thermiteDoor'), max: 40 },
      { kind: 'move', to: p(18.6, 0), stance: W },
      { kind: 'interact', at: vec3(19.6, 1.2, 0), max: 5, stance: W, until: (x) => x.log.some((l) => l.text.includes('Zeitschloss')) },
      { kind: 'waitUntil', stance: W, until: (x) => !x.nav.blocks('vaultGate'), max: 40 },
      { kind: 'move', to: p(21.6, 0) },
      { kind: 'interact', at: vec3(22.6, 1, 0), max: 4, until: (x) => !!x.carried },
      { kind: 'move', to: p(18.6, 0) }, { kind: 'move', to: p(11.5, 4.5) },
      { kind: 'waitUntil', until: (x) => { const c = x.civilians.find((c) => c.id === 'Sachbearbeiterin')!; return c.pos.x > 3 && c.facing.x < -0.7; }, max: 30 },
      { kind: 'move', to: p(11, 0), stance: W }, { kind: 'move', to: p(8.5, 0.5), stance: W }, { kind: 'move', to: p(7, 5), stance: W }, { kind: 'move', to: p(7, 10.75), stance: W }, { kind: 'move', to: p(12, 10.75), stance: W }, { kind: 'move', to: p(20, 12), stance: W },
      { kind: 'interact', at: vec3(20, 1, 12), max: 4, stance: W, until: (x) => x.status === 'escaped' },
    ];
    const r = runBot(s, BR.playerStart, steps, 400);
    const log = s.guards.map((g) => `${g.id}:${g.state}`).join(' ') + ` t=${r.time.toFixed(1)} ` + s.log.slice(-4).map((l) => l.text).join(' | ');
    expect(r.spottedAt, log).toBeNull();
    expect(s.status, log).toBe('escaped');
    expect(r.events.some((e) => e.type === 'alarm'), log).toBe(false);
    const d = s.debrief();
    expect(d.takedowns).toBe(2);
    expect(d.loot).toBe(150000);
  });
});
