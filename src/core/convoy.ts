import { vec3, type Vec3 } from './math';

/**
 * Konvoi: Fahrzeuge folgen einer Fahrspur (Polylinie). Liegt das Nagelband, bremsen sie davor und bleiben
 * hintereinander stehen; sonst fahren sie bis zum Routenende und entkommen. Vertrag: docs/vertrag_m4.md
 */

export interface VehicleSpawn {
  id: string;
  kind: 'truck' | 'escort';
  /** Reisegeschwindigkeit in m/s. */
  speed: number;
  /** Fahrzeuglänge in m (für Abstände). */
  length: number;
  /** Kollisionsblock, der beim Halt erscheint (Block.spawnOn = 'convoyStopped'). */
  blockId?: string;
}

export interface ConvoyDef {
  route: Vec3[];
  vehicles: VehicleSpawn[];
  /** Wegstrecke ab Routenbeginn, an der das Nagelband liegt. */
  stripAt: number;
  /** Lücke zwischen zwei Fahrzeugen (Stoßstange zu Stoßstange) in m. */
  gap: number;
  /** Sekunden bis der Konvoi losfährt. */
  startDelay: number;
}

export type VehicleState = 'waiting' | 'driving' | 'braking' | 'stopped' | 'escaped';

export type ConvoyEvent =
  | { type: 'convoyArriving' }
  | { type: 'stripDeployed' }
  | { type: 'vehicleStopped'; id: string }
  | { type: 'convoyStopped' }
  | { type: 'convoyEscaped' };

export const BRAKE_DECEL = 6;
/** Mindestabstand des ersten Fahrzeugs zum Band, damit es noch gelegt werden darf. */
export const STRIP_MIN_LEAD = 8;

export class Vehicle {
  state: VehicleState = 'waiting';
  /** Strecke der Fahrzeugfront ab Routenbeginn (anfangs negativ: noch vor dem Tunnel). */
  distance: number;
  velocity = 0;
  pos: Vec3 = vec3();
  /** Blickrichtung um y (0 = +Z, wie Wachen). */
  yaw = 0;

  constructor(readonly spawn: VehicleSpawn, startDistance: number) {
    this.distance = startDistance;
  }

  get id(): string {
    return this.spawn.id;
  }
}

export class Convoy {
  readonly vehicles: Vehicle[];
  stripDeployed = false;
  private readonly segLen: number[];
  readonly length: number;
  private t = 0;
  private stoppedSent = false;
  private escapedSent = false;

  constructor(readonly def: ConvoyDef) {
    this.segLen = def.route.slice(1).map((p, i) => Math.hypot(p.x - def.route[i].x, p.z - def.route[i].z));
    this.length = this.segLen.reduce((a, b) => a + b, 0);
    let offset = 0;
    this.vehicles = def.vehicles.map((v) => {
      const veh = new Vehicle(v, -offset);
      offset += v.length + def.gap;
      return veh;
    });
    for (const v of this.vehicles) this.place(v);
  }

  get stopped(): boolean {
    return this.stoppedSent;
  }

  get escaped(): boolean {
    return this.escapedSent;
  }

  /** Abstand des ersten Fahrzeugs zum Band (m); negativ = schon drüber. */
  leadToStrip(): number {
    return this.def.stripAt - this.vehicles[0].distance;
  }

  canDeployStrip(): boolean {
    return !this.stripDeployed && this.leadToStrip() >= STRIP_MIN_LEAD;
  }

  deployStrip(): ConvoyEvent[] {
    if (!this.canDeployStrip()) return [];
    this.stripDeployed = true;
    return [{ type: 'stripDeployed' }];
  }

  /** Haltepunkt (Front) des i-ten Fahrzeugs. */
  private stopAt(i: number): number {
    let d = this.def.stripAt - 1;
    for (let k = 0; k < i; k++) d -= this.def.vehicles[k].length + this.def.gap;
    return d;
  }

  update(dt: number): ConvoyEvent[] {
    const events: ConvoyEvent[] = [];
    const prevT = this.t;
    this.t += dt;
    if (prevT < this.def.startDelay && this.t >= this.def.startDelay) events.push({ type: 'convoyArriving' });
    if (this.t < this.def.startDelay) return events;

    this.vehicles.forEach((v, i) => {
      if (v.state === 'stopped' || v.state === 'escaped') return;
      if (v.state === 'waiting') {
        v.state = 'driving';
        v.velocity = v.spawn.speed;
      }
      if (this.stripDeployed) {
        const remaining = this.stopAt(i) - v.distance;
        // Bremsweg v²/2a erreicht → bremsen
        if (remaining <= (v.velocity * v.velocity) / (2 * BRAKE_DECEL) + 0.05) v.state = 'braking';
        if (v.state === 'braking') {
          v.velocity = Math.max(0, v.velocity - BRAKE_DECEL * dt);
          v.distance = Math.min(this.stopAt(i), v.distance + v.velocity * dt);
          if (v.velocity === 0 || v.distance >= this.stopAt(i)) {
            v.distance = this.stopAt(i);
            v.velocity = 0;
            v.state = 'stopped';
            events.push({ type: 'vehicleStopped', id: v.id });
          }
          this.place(v);
          return;
        }
      }
      v.distance += v.velocity * dt;
      if (v.distance - v.spawn.length >= this.length) {
        v.state = 'escaped';
        v.velocity = 0;
      }
      this.place(v);
    });

    if (!this.stoppedSent && this.vehicles.every((v) => v.state === 'stopped')) {
      this.stoppedSent = true;
      events.push({ type: 'convoyStopped' });
    }
    if (!this.escapedSent && this.vehicles[0].state === 'escaped') {
      this.escapedSent = true;
      events.push({ type: 'convoyEscaped' });
    }
    return events;
  }

  /** Position (Fahrzeugmitte) und Ausrichtung aus der Wegstrecke ableiten. */
  private place(v: Vehicle): void {
    const center = v.distance - v.spawn.length / 2;
    const { pos, dir } = this.pointAt(center);
    v.pos = pos;
    v.yaw = Math.atan2(dir.x, dir.z);
  }

  /** Punkt und Richtung bei Wegstrecke d (außerhalb der Route linear verlängert). */
  pointAt(d: number): { pos: Vec3; dir: Vec3 } {
    const r = this.def.route;
    let i = 0;
    let rest = d;
    while (i < this.segLen.length - 1 && rest > this.segLen[i]) {
      rest -= this.segLen[i];
      i++;
    }
    const a = r[i];
    const b = r[i + 1];
    const len = this.segLen[i] || 1;
    const dir = vec3((b.x - a.x) / len, 0, (b.z - a.z) / len);
    return { pos: vec3(a.x + dir.x * rest, 0, a.z + dir.z * rest), dir };
  }
}
