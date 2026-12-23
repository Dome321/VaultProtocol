import { describe, expect, it } from 'vitest';
import { Convoy, STRIP_MIN_LEAD, type ConvoyDef, type ConvoyEvent } from './convoy';
import { vec3 } from './math';

const DT = 1 / 60;
const DEF: ConvoyDef = {
  route: [vec3(0, 0, -60), vec3(0, 0, 0), vec3(10, 0, 40)],
  vehicles: [
    { id: 'Begleitwagen', kind: 'escort', speed: 14, length: 4.6, blockId: 'escortBlock' },
    { id: 'Transporter', kind: 'truck', speed: 14, length: 6.5, blockId: 'truckBlock' },
  ],
  stripAt: 55,
  gap: 3,
  startDelay: 2,
};

function run(c: Convoy, seconds: number): ConvoyEvent[] {
  const out: ConvoyEvent[] = [];
  for (let t = 0; t < seconds; t += DT) out.push(...c.update(DT));
  return out;
}

describe('Konvoi (M4)', () => {
  it('ohne Nagelband fährt der Konvoi durch und entkommt', () => {
    const c = new Convoy(DEF);
    const ev = run(c, 15).map((e) => e.type);
    expect(ev[0]).toBe('convoyArriving');
    expect(ev).toContain('convoyEscaped');
    expect(ev).not.toContain('convoyStopped');
    expect(c.escaped).toBe(true);
  });

  it('mit Nagelband halten alle Fahrzeuge hintereinander vor dem Band', () => {
    const c = new Convoy(DEF);
    expect(c.deployStrip().map((e) => e.type)).toEqual(['stripDeployed']);
    const ev = run(c, 12).map((e) => e.type);
    expect(ev).toContain('convoyStopped');
    expect(ev.filter((t) => t === 'vehicleStopped')).toHaveLength(2);
    const [lead, truck] = c.vehicles;
    expect(lead.distance).toBeCloseTo(DEF.stripAt - 1, 5);
    expect(truck.distance).toBeCloseTo(DEF.stripAt - 1 - 4.6 - 3, 5);
    // Lücke zwischen Heck des ersten und Front des zweiten Fahrzeugs
    expect(lead.distance - lead.spawn.length - truck.distance).toBeCloseTo(3, 5);
    expect(c.escaped).toBe(false);
  });

  it('Nagelband zu spät: nur mit Vorlauf erlaubt', () => {
    const c = new Convoy(DEF);
    // laufen lassen, bis das erste Fahrzeug knapp vor dem Band ist
    for (let t = 0; t < 30 && c.leadToStrip() >= STRIP_MIN_LEAD; t += DT) c.update(DT);
    expect(c.canDeployStrip()).toBe(false);
    expect(c.deployStrip()).toEqual([]);
  });

  it('Position folgt der Route inkl. Kurve, Ausrichtung zeigt in Fahrtrichtung', () => {
    const c = new Convoy({ ...DEF, stripAt: 200 });
    c.deployStrip();
    run(c, 20);
    // nach dem Knick bei z = 0 fahren die Fahrzeuge Richtung +x/+z
    const lead = c.vehicles[0];
    expect(lead.pos.x).toBeGreaterThan(0);
    expect(lead.yaw).toBeCloseTo(Math.atan2(10, 40), 2);
    const first = c.pointAt(30);
    expect(first.pos).toEqual(vec3(0, 0, -30));
  });
});
