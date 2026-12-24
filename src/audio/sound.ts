import { WEB } from '../edition';
import type { HeistEvent, HeistSession } from '../core/heist';
import type { Vec3 } from '../core/math';
import type { Block } from '../core/mission';
import type { Stance } from '../core/perception';
import { channelVolume } from '../core/settings';
import { callLine, speak, speakRadio, warmVoices } from './calls';
import { getUserSettings, onUserSettingsChange } from '../ui/settings';
import { loadShots, shotSample, SHOT_VOICE } from './shotSamples';
import type { GunId, KnifeId } from '../core/weaponCatalog';
import { alarmLoop, LOOP_RATE, loadingLoop, loudLoop, menuLoop, renderShot, renderStun, sirenLoop, stealthLoop } from './loops';

export type KnownWeaponSoundId = GunId;
export type KnifeSoundId = KnifeId;

export interface WeaponSoundSpec {
  /** Schicht 1 (Knall): Anstieg in ms (2..6), exponentieller Abfall in ms (40..90), Bandpass in Hz (900..3500). */
  attackMs: number;
  decayMs: number;
  bandHz: number;
  bangGain: number;
  /** Schicht 2 (Druck): Sinus-Sweep 160→45 Hz über 60..120 ms. */
  pressStartHz: number;
  pressEndHz: number;
  pressMs: number;
  pressGain: number;
  /** Schicht 3 (Mechanik): Bandpass 2500..6000 Hz, Klickart. */
  mechHz: number;
  mechGain: number;
  mechKind: 'slide' | 'revolver' | 'bolt' | 'heavyBolt';
  /** Schicht 4 / Nachwirkung: Hülsenmaterial & Nachlade-Takt. */
  casing: 'brass' | 'plastic';
  reloadType: 'mag' | 'revolver' | 'shotgun' | 'belt';
}

export interface KnifeSoundSpec {
  drawKind: 'scrape' | 'spring' | 'butterfly' | 'ring';
  whooshStartHz: number;
  whooshEndHz: number;
  heavy: boolean;
}

/**
 * Charakteristische Klangparameter aller 25 Schusswaffen (8 aktuelle + 17 angekündigte Kennungen).
 * Jede Waffe kombiniert 4 Schichten: Knall (Bandpass-Rauschen), Druck (Tiefton-Sweep), Mechanik & Hall.
 */
export const WEAPON_SOUND: Record<KnownWeaponSoundId, WeaponSoundSpec> = {
  // Pistolen & Revolver
  ppk: {
    attackMs: 2.0, decayMs: 40, bandHz: 3350, bangGain: 0.25,
    pressStartHz: 158, pressEndHz: 58, pressMs: 60, pressGain: 0.06,
    mechHz: 5200, mechGain: 0.14, mechKind: 'slide', casing: 'brass', reloadType: 'mag',
  },
  k9: {
    attackMs: 3.0, decayMs: 48, bandHz: 2150, bangGain: 0.34,
    pressStartHz: 155, pressEndHz: 52, pressMs: 65, pressGain: 0.09,
    mechHz: 4200, mechGain: 0.15, mechKind: 'slide', casing: 'brass', reloadType: 'mag',
  },
  glock17: {
    attackMs: 2.4, decayMs: 45, bandHz: 2300, bangGain: 0.33,
    pressStartHz: 156, pressEndHz: 50, pressMs: 64, pressGain: 0.10,
    mechHz: 4800, mechGain: 0.16, mechKind: 'slide', casing: 'brass', reloadType: 'mag',
  },
  m92: {
    attackMs: 3.2, decayMs: 50, bandHz: 2050, bangGain: 0.36,
    pressStartHz: 154, pressEndHz: 50, pressMs: 68, pressGain: 0.11,
    mechHz: 4000, mechGain: 0.15, mechKind: 'slide', casing: 'brass', reloadType: 'mag',
  },
  p226: {
    attackMs: 2.8, decayMs: 52, bandHz: 1920, bangGain: 0.38,
    pressStartHz: 152, pressEndHz: 48, pressMs: 72, pressGain: 0.13,
    mechHz: 3900, mechGain: 0.16, mechKind: 'slide', casing: 'brass', reloadType: 'mag',
  },
  m1911: {
    attackMs: 3.5, decayMs: 58, bandHz: 1580, bangGain: 0.43,
    pressStartHz: 150, pressEndHz: 46, pressMs: 82, pressGain: 0.18,
    mechHz: 3400, mechGain: 0.17, mechKind: 'slide', casing: 'brass', reloadType: 'mag',
  },
  bruno: {
    attackMs: 3.5, decayMs: 78, bandHz: 1250, bangGain: 0.56,
    pressStartHz: 150, pressEndHz: 45, pressMs: 105, pressGain: 0.28,
    mechHz: 3100, mechGain: 0.16, mechKind: 'revolver', casing: 'brass', reloadType: 'revolver',
  },
  deagle: {
    attackMs: 4.2, decayMs: 86, bandHz: 980, bangGain: 0.62,
    pressStartHz: 152, pressEndHz: 45, pressMs: 114, pressGain: 0.36,
    mechHz: 2950, mechGain: 0.20, mechKind: 'slide', casing: 'brass', reloadType: 'mag',
  },
  // Reihenfeuerpistole & Maschinenpistolen
  kolibri: {
    attackMs: 2.0, decayMs: 40, bandHz: 2950, bangGain: 0.28,
    pressStartHz: 160, pressEndHz: 56, pressMs: 60, pressGain: 0.07,
    mechHz: 5500, mechGain: 0.15, mechKind: 'slide', casing: 'brass', reloadType: 'mag',
  },
  uzi: {
    attackMs: 2.2, decayMs: 43, bandHz: 2680, bangGain: 0.31,
    pressStartHz: 158, pressEndHz: 54, pressMs: 62, pressGain: 0.09,
    mechHz: 5100, mechGain: 0.17, mechKind: 'slide', casing: 'brass', reloadType: 'mag',
  },
  wespe: {
    attackMs: 2.5, decayMs: 46, bandHz: 2350, bangGain: 0.33,
    pressStartHz: 156, pressEndHz: 52, pressMs: 68, pressGain: 0.11,
    mechHz: 4600, mechGain: 0.16, mechKind: 'slide', casing: 'brass', reloadType: 'mag',
  },
  mp5: {
    attackMs: 2.6, decayMs: 48, bandHz: 2150, bangGain: 0.35,
    pressStartHz: 154, pressEndHz: 50, pressMs: 70, pressGain: 0.12,
    mechHz: 4400, mechGain: 0.15, mechKind: 'slide', casing: 'brass', reloadType: 'mag',
  },
  p90: {
    attackMs: 2.0, decayMs: 44, bandHz: 3150, bangGain: 0.33,
    pressStartHz: 160, pressEndHz: 55, pressMs: 64, pressGain: 0.10,
    mechHz: 5800, mechGain: 0.16, mechKind: 'slide', casing: 'brass', reloadType: 'mag',
  },
  // Schrotflinten
  hammer: {
    attackMs: 5.0, decayMs: 88, bandHz: 960, bangGain: 0.62,
    pressStartHz: 145, pressEndHz: 45, pressMs: 115, pressGain: 0.36,
    mechHz: 2700, mechGain: 0.18, mechKind: 'heavyBolt', casing: 'plastic', reloadType: 'shotgun',
  },
  spas12: {
    attackMs: 4.8, decayMs: 85, bandHz: 920, bangGain: 0.60,
    pressStartHz: 148, pressEndHz: 45, pressMs: 112, pressGain: 0.35,
    mechHz: 2850, mechGain: 0.19, mechKind: 'slide', casing: 'plastic', reloadType: 'shotgun',
  },
  // Sturmgewehre & leichte MGs
  falke: {
    attackMs: 3.0, decayMs: 62, bandHz: 1750, bangGain: 0.45,
    pressStartHz: 158, pressEndHz: 48, pressMs: 82, pressGain: 0.20,
    mechHz: 3800, mechGain: 0.16, mechKind: 'slide', casing: 'brass', reloadType: 'mag',
  },
  m4a1: {
    attackMs: 2.6, decayMs: 56, bandHz: 1880, bangGain: 0.42,
    pressStartHz: 158, pressEndHz: 50, pressMs: 78, pressGain: 0.18,
    mechHz: 4100, mechGain: 0.16, mechKind: 'slide', casing: 'brass', reloadType: 'mag',
  },
  aug: {
    attackMs: 2.8, decayMs: 54, bandHz: 2020, bangGain: 0.41,
    pressStartHz: 158, pressEndHz: 49, pressMs: 76, pressGain: 0.17,
    mechHz: 4650, mechGain: 0.18, mechKind: 'slide', casing: 'brass', reloadType: 'mag',
  },
  ak47: {
    attackMs: 3.6, decayMs: 68, bandHz: 1520, bangGain: 0.49,
    pressStartHz: 152, pressEndHz: 46, pressMs: 92, pressGain: 0.25,
    mechHz: 3450, mechGain: 0.19, mechKind: 'slide', casing: 'brass', reloadType: 'mag',
  },
  m249: {
    attackMs: 3.0, decayMs: 60, bandHz: 1680, bangGain: 0.48,
    pressStartHz: 156, pressEndHz: 47, pressMs: 86, pressGain: 0.22,
    mechHz: 3600, mechGain: 0.19, mechKind: 'slide', casing: 'brass', reloadType: 'belt',
  },
  ambos: {
    attackMs: 3.8, decayMs: 70, bandHz: 1420, bangGain: 0.52,
    pressStartHz: 155, pressEndHz: 46, pressMs: 94, pressGain: 0.26,
    mechHz: 3200, mechGain: 0.20, mechKind: 'slide', casing: 'brass', reloadType: 'belt',
  },
  // Präzisionsgewehre
  svd: {
    attackMs: 4.0, decayMs: 80, bandHz: 1180, bangGain: 0.56,
    pressStartHz: 152, pressEndHz: 45, pressMs: 106, pressGain: 0.30,
    mechHz: 3350, mechGain: 0.18, mechKind: 'slide', casing: 'brass', reloadType: 'mag',
  },
  nadel: {
    attackMs: 4.5, decayMs: 90, bandHz: 1080, bangGain: 0.64,
    pressStartHz: 150, pressEndHz: 45, pressMs: 118, pressGain: 0.34,
    mechHz: 3300, mechGain: 0.20, mechKind: 'bolt', casing: 'brass', reloadType: 'mag',
  },
  awm: {
    attackMs: 5.0, decayMs: 90, bandHz: 950, bangGain: 0.66,
    pressStartHz: 148, pressEndHz: 45, pressMs: 120, pressGain: 0.38,
    mechHz: 3100, mechGain: 0.21, mechKind: 'bolt', casing: 'brass', reloadType: 'mag',
  },
  m82: {
    attackMs: 6.0, decayMs: 90, bandHz: 900, bangGain: 0.68,
    pressStartHz: 145, pressEndHz: 45, pressMs: 120, pressGain: 0.42,
    mechHz: 2650, mechGain: 0.22, mechKind: 'heavyBolt', casing: 'brass', reloadType: 'mag',
  },
};

export const KNIFE_SOUND: Record<KnifeSoundId, KnifeSoundSpec> = {
  kampfmesser: { drawKind: 'scrape', whooshStartHz: 600, whooshEndHz: 2400, heavy: false },
  springer: { drawKind: 'spring', whooshStartHz: 750, whooshEndHz: 2600, heavy: false },
  butterfly: { drawKind: 'butterfly', whooshStartHz: 800, whooshEndHz: 2750, heavy: false },
  karambit: { drawKind: 'ring', whooshStartHz: 700, whooshEndHz: 2550, heavy: false },
  machete: { drawKind: 'scrape', whooshStartHz: 460, whooshEndHz: 1850, heavy: true },
};

export const MAX_ACTIVE_VOICES = 24;
export const SUPPRESSOR_GAIN_DB = -14;
export const SUPPRESSOR_LOWPASS_HZ = 1100;
export const DISTANT_LOWPASS_DISTANCE = 25;
export const DISTANT_LOWPASS_HZ = 2000;
export const INDOOR_IR_SECONDS = 0.5;
export const OUTDOOR_IR_SECONDS = 1.6;
export const OUTDOOR_ECHO_DELAYS_MS = [180, 410] as const;

export function dbToLinear(db: number): number {
  return Math.pow(10, db / 20);
}

/** Berechnet die Entfernungsdämpfung (1,0 direkt beim Schützen, abnehmend mit Distanz). */
export function computeDistanceAttenuation(dist: number, isLocal: boolean): number {
  if (isLocal || dist <= 1.5) return 1.0;
  return Math.max(0.035, 1 / (1 + Math.pow((dist - 1.5) / 8.5, 1.35)));
}

/** Zufällige Variation je Schuss: ±4 % Tonhöhe und ±1,5 dB Lautstärke. */
export function sampleShotVariation(rng: () => number = Math.random): { pitchFactor: number; gainFactor: number } {
  const pitchFactor = 1 + (rng() * 2 - 1) * 0.04;
  const gainDb = (rng() * 2 - 1) * 1.5;
  return { pitchFactor, gainFactor: dbToLinear(gainDb) };
}

/** Prüft, ob über `pos` eine geschlossene Decke oder ein Innenraum-Dach liegt. */
export function isPositionIndoors(missionId: string, blocks: readonly Block[], pos: Vec3): boolean {
  // 1) Explizite Überkopf-Blöcke (z. B. Tunnelgalerie M2 oder Brücken/Dächer)
  for (const b of blocks) {
    if (b.look === 'open') continue;
    const minY = b.pos.y - b.size.y / 2;
    if (minY < pos.y + 1.8 || minY > pos.y + 12) continue;
    if (
      Math.abs(pos.x - b.pos.x) <= b.size.x / 2 &&
      Math.abs(pos.z - b.pos.z) <= b.size.z / 2
    ) {
      return true;
    }
  }
  // 2) M2-Tunnel hat Betondach über der Tunnelröhre (-8..8, -78..78); Pannenbucht & Portale liegen frei
  if (missionId === 'm02-konvoi') {
    return Math.abs(pos.x) <= 8 && Math.abs(pos.z) <= 78;
  }
  if (missionId === 'm04-sektor4') {
    return pos.x >= 15.7 && pos.x <= 28.3 && pos.z >= -22.3 && pos.z <= -11.7;
  }
  // 3) Übrige Gebäude-Missionen: Innenräume stehen auf Bodenblöcken ohne roadFloor*-Prefix (Hof M0 Nord bleibt frei)
  for (const b of blocks) {
    if (b.kind !== 'floor' || b.spawnOn) continue;
    if (b.id?.startsWith('roadFloor')) continue;
    if (missionId === 'm00-probelauf' && pos.z > 31.8) return false;
    if (
      Math.abs(pos.x - b.pos.x) <= b.size.x / 2 &&
      Math.abs(pos.z - b.pos.z) <= b.size.z / 2
    ) {
      return true;
    }
  }
  return false;
}

const CARPET_OVERLAY_ZONES: Record<string, readonly [number, number, number, number][]> = {
  'm01-lindenhof': [[5.16, 14.84, -11.84, 1.84]],
  'm05-vandenberg': [[-17.8, -8.2, -13.8, 13.8]],
  'm07-mirage': [[12.18, 19.82, -7.8, 3.8]],
  'm10-reserve': [[-23.8, -8.2, 0.2, 15.8]],
};

/** Prüft, ob unter `pos` Teppich liegt (dumpfer Hülsenklang statt hartem Boden-Klirren). */
export function isCarpetUnder(missionId: string, blocks: readonly Block[], pos: Vec3): boolean {
  const zones = CARPET_OVERLAY_ZONES[missionId];
  if (zones) {
    for (const [x1, x2, z1, z2] of zones) {
      if (pos.x >= x1 && pos.x <= x2 && pos.z >= z1 && pos.z <= z2) return true;
    }
  }
  for (const b of blocks) {
    if (b.kind !== 'floor' || (b.look as string | undefined) !== 'carpet') continue;
    if (Math.abs(pos.x - b.pos.x) <= b.size.x / 2 && Math.abs(pos.z - b.pos.z) <= b.size.z / 2) {
      return true;
    }
  }
  return false;
}

/** Generiert synthetische Impulsantwort-Samples für Innen-Hall (0,5 s) und Außen-Hall (1,6 s mit Echos bei 180 & 410 ms). */
export function buildImpulseSamples(sampleRate: number, indoor: boolean, rng: () => number = Math.random): Float32Array {
  const sec = indoor ? INDOOR_IR_SECONDS : OUTDOOR_IR_SECONDS;
  const len = Math.max(1, Math.round(sec * sampleRate));
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    const env = indoor ? Math.exp(-t * 9.5) * 0.42 : Math.exp(-t * 3.1) * 0.24;
    out[i] = (rng() * 2 - 1) * env;
  }
  if (!indoor) {
    for (const echoMs of OUTDOOR_ECHO_DELAYS_MS) {
      const center = Math.round((echoMs / 1000) * sampleRate);
      const width = Math.round(0.022 * sampleRate);
      const amp = echoMs === 180 ? 0.58 : 0.42;
      for (let k = -width; k <= width; k++) {
        const idx = center + k;
        if (idx < 0 || idx >= len) continue;
        const win = 1 - Math.abs(k) / (width + 1);
        out[idx] += (rng() * 2 - 1) * amp * win * win;
      }
    }
  }
  return out;
}

export interface ActiveVoice {
  gain: number;
  endTime: number;
  stop: () => void;
}

/** Stimmen-Begrenzer: max. 24 gleichzeitige Stimmen; wird voll, fällt die leiseste Stimme weg. */
export class VoicePool {
  readonly voices: ActiveVoice[] = [];

  add(voice: ActiveVoice, nowTime: number, maxVoices = MAX_ACTIVE_VOICES): void {
    for (let i = this.voices.length - 1; i >= 0; i--) {
      if (this.voices[i].endTime <= nowTime) this.voices.splice(i, 1);
    }
    while (this.voices.length >= maxVoices) {
      let quietIdx = 0;
      for (let i = 1; i < this.voices.length; i++) {
        if (this.voices[i].gain < this.voices[quietIdx].gain) quietIdx = i;
      }
      const [dropped] = this.voices.splice(quietIdx, 1);
      try {
        dropped.stop();
      } catch {
        // bereits gestoppt
      }
    }
    this.voices.push(voice);
  }

  clear(): void {
    while (this.voices.length > 0) {
      const v = this.voices.pop()!;
      try {
        v.stop();
      } catch {
        // ignoriert
      }
    }
  }
}

export function isKnifeSoundId(id: string | undefined): id is KnifeSoundId {
  return !!id && id in KNIFE_SOUND;
}

export function resolveWeaponSoundSpec(id: string | undefined): WeaponSoundSpec {
  if (id && id in WEAPON_SOUND) return WEAPON_SOUND[id as KnownWeaponSoundId];
  return WEAPON_SOUND.k9;
}

/**
 * Prozedurales Web-Audio-System für Vault Protocol (Meilenstein 1 + 2, keine externen Dateien).
 * Synthetisiert alle Events aus `docs/vertrag_m1.md` & `docs/vertrag_m2.md` sowie Schritte & Bohrer-Loop.
 */

type LoopName = 'menu' | 'loading' | 'stealth' | 'loud' | 'alarm' | 'siren';
const LOOPS: Record<LoopName, () => Float32Array> = { menu: menuLoop, loading: loadingLoop, stealth: stealthLoop, loud: loudLoop, alarm: alarmLoop, siren: sirenLoop };
const MUSIC: readonly LoopName[] = ['menu', 'loading', 'stealth', 'loud'];
export type UiSound = 'move' | 'ok' | 'back' | 'adjust' | 'buy' | 'deny' | 'start';


/** Was ein Klangereignis von der Welt wissen muss. Der Waffentest hat keinen Einsatz und liefert nur das hier. */
export type SoundWorld = Pick<HeistSession, 'operatives' | 'viewIndex' | 'carried' | 'police' | 'player' | 'mission'>;
export class HeistAudio {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  /** Von außen stumm geschaltet (CrazyGames: Toneinstellung der Seite oder laufende Werbung). */
  private hushed = false;
  private master: GainNode | null = null;
  private effectsVolume = channelVolume(getUserSettings(), 'effects');
  private musicVolume = channelVolume(getUserSettings(), 'music');

  private stepAccum = 0;
  private stepParity = false;
  private pagerBeepTimer = 0;
  private drillLoopTimer = 0;
  private timelockTickTimer = 0;
  private getawayTickTimer = 0;
  private pressLoopTimer = 0;
  /** Alles läuft über einen Begrenzer: viele Schüsse zugleich übersteuern nicht. */
  private out: DynamicsCompressorNode | null = null;
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly loops = new Map<LoopName, { gain: GainNode; src: AudioBufferSourceNode; level: number }>();
  /** Gewünschte Hintergrundmusik außerhalb des Einsatzes; startet, sobald der Browser Ton erlaubt. */
  private wanted: 'menu' | 'loading' | null = null;
  private lastTick = -10;
  private alarmFor = 0;
  private lastUi = 0;
  private indoorConvolver: ConvolverNode | null = null;
  private outdoorConvolver: ConvolverNode | null = null;
  private readonly voicePool = new VoicePool();
  private lastReloadSeqTime = -10;

  constructor() {
    onUserSettingsChange((s) => {
      this.effectsVolume = channelVolume(s, 'effects');
      this.musicVolume = channelVolume(s, 'music');
      this.syncWanted();
    });
  }

  setEffectsVolume(v: number): void {
    this.effectsVolume = Math.max(0, Math.min(1, v));
  }

  setMusicVolume(v: number): void {
    this.musicVolume = Math.max(0, Math.min(1, v));
  }

  get isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    this.applySilence();
    this.syncWanted();
    return this.muted;
  }

  /** Ton von außen aus- und einschalten, die eigene Einstellung (M) bleibt davon unberührt. */
  hush(on: boolean): void {
    if (on === this.hushed) return;
    this.hushed = on;
    if (on && typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
    this.applySilence();
    this.syncWanted();
  }

  /** Schleifen und Nachhall verstummen sofort, nicht erst nach dem Ausklingen. */
  private applySilence(): void {
    if (this.silent) for (const n of [...this.loops.keys()]) this.loop(n, 0, 0.1);
    if (this.ctx) this.master?.gain.setTargetAtTime(this.silent ? 0 : 1, this.ctx.currentTime, 0.02);
  }

  private get silent(): boolean {
    return this.muted || this.hushed;
  }

  /** Ruhige Musik im Hauptmenü. */
  startTitleMusic(): void {
    this.wanted = 'menu';
    this.syncWanted();
  }

  stopTitleMusic(): void {
    if (this.wanted === 'menu') this.wanted = null;
    this.syncWanted();
  }

  startLoadingMusic(): void {
    this.wanted = 'loading';
    this.unlock();
    this.syncWanted();
  }

  stopLoadingMusic(): void {
    if (this.wanted === 'loading') this.wanted = null;
    this.syncWanted();
  }

  private syncWanted(): void {
    for (const name of ['menu', 'loading'] as const) this.loop(name, this.wanted === name ? (name === 'menu' ? 0.5 : 0.3) : 0, name === 'loading' ? 0.45 : 1.2);
  }

  /** Schleife auf eine Lautstärke blenden; sie entsteht beim ersten Mal und endet bei 0. */
  private loop(name: LoopName, level: number, fade = 0.6): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const volume = this.silent ? 0 : MUSIC.includes(name) ? this.musicVolume : this.effectsVolume;
    const goal = level * volume;
    let l = this.loops.get(name);
    if (!l) {
      if (goal <= 0.0005) return;
      const src = ctx.createBufferSource();
      src.buffer = this.buffer(name, LOOP_RATE, LOOPS[name]);
      src.loop = true;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      if (name === 'alarm' || name === 'siren') {
        // Gedämpft und mit Raum: Die Anlage hängt irgendwo im Haus, die Sirene ist Straßen entfernt
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = name === 'alarm' ? 4200 : 850;
        src.connect(lp).connect(gain);
        const room = name === 'alarm' ? this.indoorConvolver : this.outdoorConvolver;
        const wet = ctx.createGain();
        wet.gain.value = name === 'alarm' ? 0.22 : 0.5;
        if (room) gain.connect(wet).connect(room);
      } else src.connect(gain);
      // Musik und Alarm am Begrenzer vorbei, sonst drücken sie jeden Schuss flach
      gain.connect(this.master ?? ctx.destination);
      src.start();
      l = { gain, src, level: 0 };
      this.loops.set(name, l);
    }
    if (Math.abs(l.level - goal) < 0.0005) return;
    l.level = goal;
    l.gain.gain.cancelScheduledValues(ctx.currentTime);
    l.gain.gain.setTargetAtTime(goal, ctx.currentTime, fade / 3);
    if (goal === 0) {
      l.src.stop(ctx.currentTime + fade * 2);
      this.loops.delete(name);
    }
  }

  private buffer(key: string, rate: number, make: () => Float32Array): AudioBuffer {
    let b = this.buffers.get(key);
    if (!b) {
      const data = make();
      b = this.ctx!.createBuffer(1, data.length, rate);
      b.getChannelData(0).set(data);
      this.buffers.set(key, b);
    }
    return b;
  }

  /** Klänge des Einsatzes vorab berechnen (im Ladebild), damit nichts beim ersten Mal hakt. */
  async preload(weapons: readonly string[]): Promise<void> {
    // Bei zäher Leitung nicht ewig im Ladebild stehen: der Rest kommt nach
    await Promise.race([loadShots(weapons), new Promise((r) => setTimeout(r, 4000))]);
    if (!this.ctx) return;
    for (const name of ['stealth', 'loud', 'alarm', 'siren'] as const) this.buffer(name, LOOP_RATE, LOOPS[name]);
    for (const id of weapons) this.shotBuffer(id, false, 0);
    // Die übrigen Fassungen nach und nach zwischen zwei Bildern
    const rest = weapons.flatMap((id) => [[id, true, 0], [id, false, 1], [id, false, 2], [id, true, 1], [id, true, 2]] as [string, boolean, number][]);
    const next = () => {
      const job = rest.shift();
      if (!job) return;
      this.shotBuffer(...job);
      window.setTimeout(next, 90);
    };
    window.setTimeout(next, 500);
  }

  private shotBuffer(weaponId: string | undefined, suppressed: boolean, take: number): AudioBuffer {
    const id = weaponId && weaponId in WEAPON_SOUND ? weaponId : 'k9';
    const rate = this.ctx!.sampleRate;
    if (WEB) return this.buffer(`stun:${id}`, rate, () => renderStun(resolveWeaponSoundSpec(id).pressGain, rate));
    return this.buffer(`shot:${id}:${suppressed}:${take}`, rate, () => renderShot(resolveWeaponSoundSpec(id), suppressed, rate));
  }

  /** Klänge der Oberfläche: kurze mechanische Rastungen, passend zum Tresor. */
  ui(kind: UiSound): void {
    const ctx = this.ctx;
    if (this.silent || !ctx || ctx.state !== 'running') return;
    if (kind === 'move' && ctx.currentTime - this.lastUi < 0.035) return;
    this.lastUi = ctx.currentTime;
    switch (kind) {
      case 'move':
        this.scheduleFilteredNoise(0, 0.001, 0.014, 0.07, 2600, 'bandpass', 5);
        this.playTone(310, 240, 0.028, 0.022, 'sine');
        break;
      case 'adjust':
        this.scheduleFilteredNoise(0, 0.001, 0.016, 0.1, 3300, 'bandpass', 6);
        this.playTone(520, 440, 0.03, 0.03, 'sine');
        break;
      case 'ok':
        this.scheduleFilteredNoise(0, 0.001, 0.02, 0.16, 1900, 'bandpass', 3);
        this.playTone(180, 92, 0.09, 0.13, 'sine');
        this.scheduleFilteredNoise(0.055, 0.001, 0.016, 0.1, 3000, 'bandpass', 5);
        break;
      case 'back':
        this.scheduleFilteredNoise(0, 0.001, 0.018, 0.11, 1300, 'bandpass', 3);
        this.playTone(150, 78, 0.07, 0.09, 'sine');
        break;
      case 'buy':
        this.scheduleFilteredNoise(0, 0.001, 0.02, 0.14, 2100, 'bandpass', 3);
        this.playTone(987.8, 987.8, 0.16, 0.05, 'sine', 0.05);
        this.playTone(1318.5, 1318.5, 0.3, 0.055, 'sine', 0.12);
        break;
      case 'deny':
        this.playTone(170, 150, 0.09, 0.12, 'triangle');
        this.playTone(140, 122, 0.13, 0.12, 'triangle', 0.1);
        break;
      case 'start':
        // Riegel fährt zurück, schwere Tür löst sich
        this.scheduleFilteredNoise(0, 0.001, 0.03, 0.2, 1500, 'bandpass', 2.4);
        this.playTone(120, 44, 0.42, 0.3, 'sine', 0.04);
        this.scheduleFilteredNoise(0.05, 0.05, 0.4, 0.11, 420, 'lowpass', 1);
        break;
    }
  }

  unlock(): void {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
        this.out = this.ctx.createDynamicsCompressor();
        this.out.threshold.value = -7;
        this.out.ratio.value = 6;
        this.out.attack.value = 0.004;
        this.out.release.value = 0.16;
        this.master = this.ctx.createGain();
        this.master.gain.value = this.silent ? 0 : 1;
        this.out.connect(this.master);
        this.master.connect(this.ctx.destination);
        this.ctx.onstatechange = () => this.syncWanted();
        // Pausiert das Spiel, kommen keine Takte mehr: Alarm, Sirene und Musik blenden dann aus
        window.setInterval(() => {
          if (this.ctx && this.ctx.currentTime - this.lastTick > 0.35) for (const n of ['stealth', 'loud', 'alarm', 'siren'] as const) this.loop(n, 0, 0.4);
        }, 200);
        this.noiseBuffer = this.buildNoiseBuffer(this.ctx);
        this.indoorConvolver = this.buildConvolver(this.ctx, true);
        this.outdoorConvolver = this.buildConvolver(this.ctx, false);
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    } catch {
      // Headless-Browser oder blockiertes Audio: leise ignorieren
    }
  }

  processEvents(events: readonly HeistEvent[], session: SoundWorld): void {
    if (this.silent || !this.ctx || this.ctx.state !== 'running') return;
    const shotPlayed = new Set<string>();
    const shieldPlayed = new Set<string>();
    const listenerPos =
      session.operatives.find((o) => o.index === session.viewIndex)?.pos ??
      session.operatives[0]?.pos ??
      { x: 0, y: 0, z: 0 };
    for (const e of events) {
      switch (e.type) {
        case 'opened':
          if (e.id === 'vaultDoor') this.playVaultOpen();
          else this.playDoorOpen();
          break;
        case 'takedown':
          this.playTakedown();
          break;
        case 'pagerRing':
          this.pagerBeepTimer = 1.3;
          this.playPagerChirp();
          break;
        case 'pagerAnswered':
          this.playPagerAnswered();
          break;
        case 'pagerFailed':
          this.playPagerFailed();
          break;
        case 'bagPickup':
          this.playBagRustle(session.carried?.kind === 'gold' ? 0.85 : 1.15);
          break;
        case 'bagDrop':
          this.playBagDrop();
          break;
        case 'bodyPickup':
          this.playBodyPickup();
          break;
        case 'bodyDrop':
          this.playBodyDrop();
          break;
        case 'bagSecured':
          this.playBagSecured();
          break;
        case 'camerasDisabled':
          this.playCamerasDisabled();
          break;
        case 'powerCut':
          this.playPowerCut();
          break;
        case 'laserTripped':
          this.playLaserTripped();
          break;
        case 'timelockStarted':
          this.timelockTickTimer = 1;
          this.playTimelockStart();
          break;
        case 'timelockDone':
          this.playTimelockDone();
          break;
        case 'getawayCalled':
          this.getawayTickTimer = 1;
          this.playGetawayCalled();
          break;
        case 'getawayReady':
          this.playGetawayReady();
          break;
        case 'drillStarted':
          if (e.tool === 'thermite') this.playThermiteStart();
          else if (e.tool === 'torch') this.playTorchStart();
          else this.playDrillStart();
          break;
        case 'drillJammed':
          this.playDrillJammed();
          break;
        case 'drillFixed':
          this.playDrillFixed();
          break;
        case 'drillDone':
          if (e.tool === 'thermite' || e.tool === 'torch') this.playTorchDone();
          else this.playDrillDone();
          break;
        case 'convoyArriving':
          this.playConvoyArriving();
          break;
        case 'stripDeployed':
          this.playStripDeployed();
          break;
        case 'convoyStopped':
          this.playConvoyStopped();
          break;
        case 'convoyEscaped':
          this.playPlayerDown();
          break;
        case 'scouted':
          this.playTone(1320, 1760, 0.06, 0.05, 'sine', 0);
          break;
        case 'challenged':
          this.playTone(330, 220, 0.22, 0.12, 'triangle', 0);
          this.playTone(165, 110, 0.35, 0.12, 'sine', 0.05);
          break;
        case 'camerasJammed':
          if (e.cameras.length) this.playJammerPulse();
          else this.playTone(300, 240, 0.09, 0.06, 'triangle', 0);
          break;
        case 'jammerActive':
          this.playJammerActive();
          break;
        case 'distressCall':
          this.playDistressCall();
          break;
        case 'distressSilenced':
          this.playDistressSilenced();
          break;
        case 'lockdown':
          this.playLockdown();
          break;
        case 'guardDistracted':
          this.playPagerAnswered();
          break;
        case 'forgerySwapped':
          this.playLockpickDone();
          break;
        case 'bagDamaged':
        case 'glassBroken':
          this.playGlassBreak();
          break;
        case 'glassCut':
          this.playGlassCut();
          break;
        case 'sensorTripped':
        case 'sweeperSpotted':
        case 'hackTraced':
          this.playLaserTripped();
          break;
        case 'sensorsDisabled':
        case 'sweeperDisabled':
          this.playCamerasDisabled();
          break;
        case 'hackStarted':
          this.playTimelockStart();
          break;
        case 'empDetonated':
          this.playEmpBlast();
          break;
        case 'shiftChange':
          this.playTone(440, 580, 0.14, 0.08, 'sine', 0);
          break;
        case 'itemCloned':
        case 'itemTaken':
          this.playTone(720, 1080, 0.1, 0.09, 'sine', 0);
          this.playTone(1080, 1320, 0.12, 0.08, 'triangle', 0.08);
          break;
        case 'dualKeyTurned':
          this.playTone(540, 880, 0.12, 0.12, 'triangle', 0);
          this.playTone(880, 1180, 0.14, 0.1, 'sine', 0.1);
          break;
        case 'dualKeyExpired':
          this.playTone(480, 220, 0.22, 0.12, 'sawtooth', 0);
          break;
        case 'routeUnlocked':
          this.playRouteUnlocked(e.id);
          break;
        case 'campaignComplete':
          this.playCampaignComplete();
          break;
        case 'itemThrown':
          this.playCoinClink();
          break;
        case 'searchParty':
          if (!session.police.active) this.playSearchParty();
          break;
        case 'policeIntel':
          this.playPoliceIntel();
          break;
        case 'crewCommand':
          this.playCrewRadio('ack');
          break;
        case 'crewPickedUp':
          this.playBagRustle(1.1);
          this.playCrewRadio('ack');
          break;
        case 'crewDelivered':
          this.playBagSecured();
          this.playCrewRadio('good');
          break;
        case 'crewNoBag':
        case 'crewUnreachable':
        case 'crewJamFailed':
          this.playCrewRadio('warn');
          break;
        case 'crewSpotted':
          this.playSpottedStinger();
          this.playCrewRadio('alert');
          break;
        case 'crewHit':
          this.playTone(130, 58, 0.12, 0.14, 'sine', 0);
          break;
        case 'crewDowned':
        case 'operativeDown':
          this.playCrewRadio('alert');
          this.playTone(440, 220, 0.3, 0.12, 'sawtooth', 0.08);
          break;
        case 'crewRevived':
        case 'operativeRevived':
          this.playCrewRadio('good');
          break;
        case 'waitingForCrew':
          this.playCrewRadio('warn');
          break;
        case 'crewJammed':
          this.playCamerasDisabled();
          this.playCrewRadio('good');
          break;
        case 'hint':
          this.playHintChime();
          break;
        case 'lockpickPin':
          this.playLockpickPin(e.pinsSet);
          break;
        case 'lockpickFail':
          this.playLockpickFail();
          break;
        case 'lockpickDone':
          this.playLockpickDone();
          break;
        case 'shot': {
          const shooterKey = `${e.by}:${e.operative ?? 'solo'}`;
          const isPlayer = e.by === 'player';
          const isLocal = isPlayer && (e.operative === undefined || e.operative === session.viewIndex);
          if (!shotPlayed.has(shooterKey)) {
            shotPlayed.add(shooterKey);
            let suppressed = false;
            if (isLocal) {
              suppressed = session.player.weapon.noiseRadius <= 14;
            } else if (isPlayer && e.operative !== undefined) {
              const op = session.operatives.find((o) => o.index === e.operative);
              suppressed = (op?.state.weapon.noiseRadius ?? 99) <= 14;
            }
            const dist = isLocal
              ? 0
              : Math.hypot(
                  e.from.x - listenerPos.x,
                  e.from.y - listenerPos.y,
                  e.from.z - listenerPos.z,
                );
            const indoor = isPositionIndoors(session.mission.id, session.mission.blocks, e.from);
            const carpet = isCarpetUnder(session.mission.id, session.mission.blocks, e.from);
            // Von welcher Seite kommt der Schuss? Rechts vom Blick ist (cos, −sin) der Drehung
            const yaw = session.operatives.find((o) => o.index === session.viewIndex)?.yaw ?? 0;
            const side = dist > 0.5 ? ((e.from.x - listenerPos.x) * Math.cos(yaw) - (e.from.z - listenerPos.z) * Math.sin(yaw)) / dist : 0;
            // Polizei meldet keine Waffe: Streife führt die Dienstpistole, der Zugriffstrupp ein Gewehr
            const gun = e.weapon ?? (session.police?.units.find((u) => u.id === e.by)?.role === 'swat' ? 'm4a1' : 'k9');
            this.playShot(gun, { isPlayer, isLocal, suppressed, mutation: e.mutation, dist, indoor, carpet, pan: side * 0.7 });
          }
          if (e.hit === 'shield' && !shieldPlayed.has(shooterKey)) {
            shieldPlayed.add(shooterKey);
            this.playTone(1850, 1120, 0.14, 0.11, 'triangle', 0.03);
          }
          break;
        }
        case 'explosion':
          this.playExplosion();
          break;
        case 'chainArc':
          this.playChainArc();
          break;
        case 'weaponSwitched':
          if (e.operative === session.viewIndex) {
            const activeId = (session.player.weapon as { id?: string }).id;
            this.playWeaponSwitch(activeId);
          }
          break;
        case 'playerHit':
          this.playPlayerHit();
          break;
        case 'reload': {
          const w = session.player.weapon as { id?: string; reloadTime?: number };
          this.playReload(e.done, w.id, w.reloadTime);
          break;
        }
        case 'dryFire':
          this.playDryFire();
          break;
        case 'flashbangThrown':
          this.playFlashbangClink();
          break;
        case 'flashbang':
          this.playFlashbangBlast(e.strength);
          break;
        case 'policeStage':
          this.playPoliceStage(e.stage);
          warmVoices();
          break;
        case 'cartRoll':
          this.playCartRoll(Math.hypot(e.pos.x - listenerPos.x, e.pos.z - listenerPos.z), e.load, e.loud);
          break;
        case 'cartLoad':
          this.playBagRustle(0.8);
          break;
        case 'cartGrab':
          this.scheduleFilteredNoise(0, 0.001, 0.03, 0.09, 1500, 'bandpass', 4);
          break;
        case 'policeCall':
          this.playCall(callLine(e.call, e.by), e.by, Math.hypot(e.pos.x - listenerPos.x, e.pos.z - listenerPos.z));
          break;
        case 'hostageTaken':
          this.playZiptie();
          break;
        case 'hostageReleased':
          this.playPagerAnswered();
          break;
        case 'silentAlarm':
          this.playLaserTripped();
          break;
        case 'playerDown':
          this.playPlayerDown();
          break;
        case 'spotted':
        case 'bodyFound':
          this.playSpottedStinger();
          break;
        case 'alarm':
          this.alarmFor = 0;
          this.playAlarmHit();
          break;
        case 'escaped':
          this.playEscaped();
          break;
        case 'melee': {
          const isLocal = e.operative === session.viewIndex;
          const dist = isLocal
            ? 0
            : Math.hypot(
                e.from.x - listenerPos.x,
                e.from.y - listenerPos.y,
                e.from.z - listenerPos.z,
              );
          this.playMelee(e.weapon, e.hit ?? null, dist, isLocal);
          break;
        }
      }
    }
  }

  tick(dt: number, session: HeistSession): void {
    if (this.silent || !this.ctx || this.ctx.state !== 'running') return;

    if (session.pager && !session.pager.answered && session.status !== 'escaped' && session.status !== 'failed') {
      this.pagerBeepTimer -= dt;
      if (this.pagerBeepTimer <= 0) {
        this.pagerBeepTimer = session.pager.timeLeft < 3 ? 0.65 : 1.3;
        this.playPagerChirp();
      }
    } else {
      this.pagerBeepTimer = 0;
    }

    // Alarm: kurz deutlich, dann weit im Hintergrund. Sirenen kommen mit der Polizei näher und bleiben draußen.
    this.lastTick = this.ctx.currentTime;
    const running = session.status !== 'escaped' && session.status !== 'failed';
    const loud = session.status === 'loud';
    this.alarmFor = loud ? this.alarmFor + dt : 0;
    this.loop('alarm', loud ? (this.alarmFor < 12 ? 0.34 : 0.13) : 0, this.alarmFor < 12 ? 0.12 : 5);
    const arrival = session.police.stage === 0 ? session.police.secondsToNextStage : null;
    const near = session.police.units.length ? 0.05 : arrival !== null ? 0.02 + 0.09 * Math.max(0, 1 - arrival / 35) : 0;
    this.loop('siren', loud ? near : 0, 3);
    this.loop('stealth', running && !loud ? 0.2 : 0, 2);
    this.loop('loud', running && loud ? 0.26 : 0, 1.2);

    // Dezenter Bohrer-, Schneidbrenner- oder Thermit-Loop
    const runningDrill = session.drills.find((d) => d.running);
    if (runningDrill && session.status !== 'escaped' && session.status !== 'failed') {
      this.drillLoopTimer -= dt;
      if (this.drillLoopTimer <= 0) {
        this.drillLoopTimer = 0.28;
        if (runningDrill.cfg.noiseRadius >= 14) this.playThermitePulse();
        else if (runningDrill.cfg.jamMin > 1000) this.playTorchPulse();
        else this.playDrillPulse();
      }
    } else {
      this.drillLoopTimer = 0;
    }

    // Münzamt Nord: stampfende Prägepressen-Schläge solange aktiv
    const pressesRunning =
      session.mission.id === 'm09-muenzamt' &&
      session.sensorsActive.has('pressen') &&
      session.powerOn &&
      session.status !== 'escaped' &&
      session.status !== 'failed';
    if (pressesRunning) {
      this.pressLoopTimer -= dt;
      if (this.pressLoopTimer <= 0) {
        this.pressLoopTimer = 0.68;
        this.playPressStamp();
      }
    } else {
      this.pressLoopTimer = 0;
    }

    // Zeitschloss-Ticken (beschleunigt in den letzten 5 Sekunden)
    if (session.timelocks.length > 0 && session.status !== 'escaped' && session.status !== 'failed') {
      const minRem = Math.min(...session.timelocks.map((t) => t.remaining));
      this.timelockTickTimer -= dt;
      if (this.timelockTickTimer <= 0) {
        const urgent = minRem <= 5;
        this.timelockTickTimer = urgent ? 0.5 : 1.0;
        this.playTimelockTick(urgent);
      }
    } else {
      this.timelockTickTimer = 0;
    }

    // Fluchtwagen-Countdown-Impuls in den letzten 5 Sekunden vor Ankunft
    if (
      session.getawayRemaining !== null &&
      session.getawayRemaining > 0 &&
      session.getawayRemaining <= 5 &&
      session.status === 'loud'
    ) {
      this.getawayTickTimer -= dt;
      if (this.getawayTickTimer <= 0) {
        this.getawayTickTimer = 1.0;
        this.playTone(620, 740, 0.06, 0.06, 'sine', 0);
      }
    } else {
      this.getawayTickTimer = 0;
    }
  }

  updateMovement(moveDist: number, stance: Stance, carryingBody = false): void {
    if (this.silent || !this.ctx || this.ctx.state !== 'running') return;
    if (moveDist < 0.001) return;

    const stride = carryingBody ? 1.06 : stance === 'sprint' ? 1.15 : stance === 'crouch' ? 0.72 : 0.92;
    this.stepAccum += moveDist;
    if (this.stepAccum >= stride) {
      this.stepAccum -= stride;
      this.stepParity = !this.stepParity;
      this.playFootstep(stance, this.stepParity, carryingBody);
    }
  }

  // ── Synthese-Bausteine ───────────────────────────────────────────────────

  private buildNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const len = ctx.sampleRate;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  private buildConvolver(ctx: AudioContext, indoor: boolean): ConvolverNode | null {
    try {
      const samples = buildImpulseSamples(ctx.sampleRate, indoor);
      const buf = ctx.createBuffer(1, samples.length, ctx.sampleRate);
      buf.getChannelData(0).set(samples);
      const conv = ctx.createConvolver();
      conv.buffer = buf;
      conv.connect(this.out ?? ctx.destination);
      return conv;
    } catch {
      return null;
    }
  }

  private scheduleFilteredNoise(
    delay: number,
    attackSec: number,
    decaySec: number,
    peakGain: number,
    filterHz: number,
    filterType: BiquadFilterType,
    qValue: number,
    opts?: { lowpassHz?: number; reverbIndoor?: boolean | null; reverbGain?: number; sweepEndHz?: number },
  ): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const peak = peakGain * this.effectsVolume;
    if (peak <= 0.0002) return;
    const ctx = this.ctx;
    const start = ctx.currentTime + delay;
    const total = Math.max(0.01, attackSec + decaySec);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterHz, start);
    if (opts?.sweepEndHz && opts.sweepEndHz !== filterHz) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, opts.sweepEndHz), start + total);
    }
    filter.Q.setValueAtTime(qValue, start);

    let lastNode: AudioNode = filter;
    if (opts?.lowpassHz) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(opts.lowpassHz, start);
      lp.Q.setValueAtTime(0.7, start);
      filter.connect(lp);
      lastNode = lp;
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peak, start + Math.max(0.001, attackSec));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + total);

    src.connect(filter);
    lastNode.connect(gain);
    gain.connect(this.out ?? ctx.destination);

    if (opts?.reverbGain && opts.reverbIndoor !== null && opts.reverbIndoor !== undefined) {
      const conv = opts.reverbIndoor ? this.indoorConvolver : this.outdoorConvolver;
      if (conv) {
        const wet = ctx.createGain();
        wet.gain.setValueAtTime(opts.reverbGain, start);
        gain.connect(wet);
        wet.connect(conv);
      }
    }

    let stopped = false;
    src.start(start);
    src.stop(start + total + 0.02);
    this.voicePool.add(
      {
        gain: peak,
        endTime: start + total + 0.02,
        stop: () => {
          if (stopped) return;
          stopped = true;
          gain.gain.cancelScheduledValues(ctx.currentTime);
          gain.gain.setValueAtTime(0.0001, ctx.currentTime);
          src.stop();
          gain.disconnect();
        },
      },
      ctx.currentTime,
    );
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    gainPeak: number,
    type: OscillatorType = 'sine',
    delay = 0,
    channel: 'sfx' | 'music' = 'sfx',
  ): void {
    if (!this.ctx) return;
    const vol = channel === 'music' ? this.musicVolume : this.effectsVolume;
    const peak = gainPeak * vol;
    if (peak <= 0.0002) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + Math.min(0.02, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    if (type === 'sawtooth' || type === 'square') {
      // Zackige Wellen ohne die schneidenden Höhen
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = Math.min(2400, Math.max(500, Math.max(freqStart, freqEnd) * 1.6));
      osc.connect(lp).connect(gain);
    } else osc.connect(gain);
    gain.connect(this.out ?? this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoise(
    duration: number,
    gainPeak: number,
    filterFreq: number,
    filterType: BiquadFilterType = 'bandpass',
    delay = 0,
    channel: 'sfx' | 'music' = 'sfx',
  ): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const vol = channel === 'music' ? this.musicVolume : this.effectsVolume;
    const peak = gainPeak * vol;
    if (peak <= 0.0002) return;
    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.setValueAtTime(1.2, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + Math.min(0.015, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.out ?? this.ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  private playFootstep(stance: Stance, parity: boolean, heavy = false): void {
    const vol = (stance === 'crouch' ? 0.025 : stance === 'sprint' ? 0.14 : 0.075) * (heavy ? 1.25 : 1);
    const baseFreq = (parity ? 95 : 82) * (stance === 'sprint' ? 1.15 : 1) * (heavy ? 0.72 : 1);
    this.playTone(baseFreq, heavy ? 32 : 42, heavy ? 0.095 : 0.07, vol, 'triangle');
    this.playNoise(0.055, vol * 0.65, stance === 'crouch' ? 450 : heavy ? 620 : 950, 'bandpass');
  }

  private playDoorOpen(): void {
    this.playTone(320, 140, 0.09, 0.12, 'square');
    this.playNoise(0.18, 0.08, 650, 'bandpass', 0.05);
  }

  private playVaultOpen(): void {
    this.playTone(210, 90, 0.16, 0.18, 'sawtooth', 0);
    this.playTone(170, 75, 0.16, 0.16, 'sawtooth', 0.14);
    this.playTone(95, 48, 0.65, 0.18, 'triangle', 0.25);
    this.playNoise(0.55, 0.12, 320, 'lowpass', 0.24);
  }

  private playTakedown(): void {
    this.playTone(125, 42, 0.16, 0.22, 'sine');
    this.playNoise(0.18, 0.16, 520, 'lowpass', 0.02);
  }

  private playPagerChirp(): void {
    this.playTone(1480, 1480, 0.08, 0.09, 'square', 0);
    this.playTone(1960, 1960, 0.1, 0.09, 'square', 0.1);
  }

  private playPagerAnswered(): void {
    this.playNoise(0.07, 0.08, 1800, 'highpass', 0);
    this.playTone(620, 930, 0.14, 0.1, 'sine', 0.06);
  }

  private playPagerFailed(): void {
    this.playNoise(0.28, 0.14, 1500, 'bandpass', 0);
    this.playTone(540, 210, 0.3, 0.12, 'sawtooth', 0.04);
  }

  private playBagRustle(pitchScale: number): void {
    this.playNoise(0.18, 0.12, 1100 * pitchScale, 'bandpass');
    this.playTone(220 * pitchScale, 310 * pitchScale, 0.1, 0.07, 'triangle', 0.03);
  }

  private playBagDrop(): void {
    this.playTone(105, 45, 0.14, 0.18, 'sine');
    this.playNoise(0.12, 0.1, 420, 'lowpass');
  }

  private playBodyPickup(): void {
    this.playNoise(0.24, 0.16, 480, 'lowpass', 0);
    this.playTone(92, 132, 0.16, 0.14, 'triangle', 0.02);
  }

  private playBodyDrop(): void {
    this.playTone(88, 34, 0.24, 0.24, 'sine', 0);
    this.playNoise(0.18, 0.18, 360, 'lowpass', 0.02);
  }

  private playBagSecured(): void {
    this.playTone(523.25, 523.25, 0.12, 0.1, 'triangle', 0);
    this.playTone(659.25, 659.25, 0.12, 0.1, 'triangle', 0.09);
    this.playTone(783.99, 783.99, 0.22, 0.12, 'triangle', 0.18);
  }

  private playCamerasDisabled(): void {
    this.playTone(760, 140, 0.42, 0.12, 'sawtooth');
    this.playTone(440, 220, 0.25, 0.08, 'sine', 0.15);
  }

  // ── Neue M2-Sounds ───────────────────────────────────────────────────────

  private playPowerCut(): void {
    this.playTone(140, 50, 0.12, 0.2, 'square', 0);
    this.playTone(280, 42, 0.85, 0.16, 'sawtooth', 0.08);
    this.playNoise(0.25, 0.12, 360, 'lowpass', 0.05);
  }

  private playLaserTripped(): void {
    this.playTone(2350, 1720, 0.12, 0.11, 'square', 0);
    this.playTone(2350, 1720, 0.14, 0.11, 'square', 0.14);
  }

  private playDrillStart(): void {
    this.playTone(120, 340, 0.35, 0.12, 'sawtooth', 0);
    this.playNoise(0.3, 0.08, 1200, 'bandpass', 0.05);
  }

  private playDrillPulse(): void {
    this.playTone(240, 265, 0.22, 0.032, 'sawtooth', 0);
    this.playNoise(0.2, 0.025, 1600, 'bandpass', 0);
  }

  private playDrillJammed(): void {
    this.playTone(320, 68, 0.28, 0.18, 'sawtooth', 0);
    this.playNoise(0.22, 0.14, 700, 'bandpass', 0.02);
  }

  private playDrillFixed(): void {
    this.playTone(460, 640, 0.1, 0.11, 'triangle', 0);
    this.playTone(150, 320, 0.25, 0.1, 'sawtooth', 0.12);
  }

  private playDrillDone(): void {
    this.playTone(380, 580, 0.15, 0.12, 'triangle', 0);
    this.playTone(760, 760, 0.25, 0.13, 'sine', 0.12);
  }

  private playLockpickPin(pinsSet: number): void {
    const f = 920 + pinsSet * 180;
    this.playTone(f, f * 1.12, 0.075, 0.11, 'triangle', 0);
  }

  private playLockpickFail(): void {
    this.playNoise(0.14, 0.1, 2100, 'bandpass', 0);
    this.playTone(240, 150, 0.14, 0.1, 'sawtooth', 0);
  }

  private playLockpickDone(): void {
    this.playTone(640, 960, 0.1, 0.11, 'triangle', 0);
    this.playTone(960, 1280, 0.16, 0.12, 'sine', 0.09);
  }

  private playShot(
    weaponId: string | undefined,
    opts: { isPlayer: boolean; isLocal: boolean; suppressed: boolean; mutation?: string; dist: number; indoor: boolean; carpet: boolean; pan?: number },
  ): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const distAtt = computeDistanceAttenuation(opts.dist, opts.isLocal);
    if (distAtt * this.effectsVolume <= 0.001) return;

    if (WEB) return this.playStun(weaponId, opts, distAtt);

    if (weaponId === 'falke' && opts.mutation === 'explosive') {
      // Nova-Laser: scharfer Energie-Impuls mit Entfernungsdämpfung
      const scale = distAtt * (opts.isLocal ? 1 : 0.85);
      this.playTone(1240, 260, 0.14, 0.17 * scale, 'sawtooth', 0);
      this.playTone(2200, 680, 0.1, 0.09 * scale, 'sine', 0);
      return;
    }

    const spec = resolveWeaponSoundSpec(weaponId);
    const { pitchFactor, gainFactor } = sampleShotVariation();
    const roleScale = opts.isPlayer ? 1.0 : 0.82;
    const distantLp = !opts.isLocal && opts.dist >= DISTANT_LOWPASS_DISTANCE ? DISTANT_LOWPASS_HZ : undefined;

    const suppressed = opts.suppressed || opts.mutation === 'silent';
    // 1) Echte Aufnahme, drei Fassungen im Wechsel. Mit Schalldämpfer (oder solange nichts geladen ist) der berechnete Schuss
    const real = suppressed ? null : shotSample(weaponId);
    if (!real && !suppressed) void loadShots([weaponId ?? 'k9']); // aufgehobene Waffe: ab dem nächsten Schuss echt
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = real?.buffer ?? this.shotBuffer(weaponId, suppressed, Math.floor(Math.random() * 3));
    src.playbackRate.value = pitchFactor * (real?.rate ?? 1);
    const gain = ctx.createGain();
    // Schwere Waffen bleiben lauter als leichte, der Begrenzer hält die Spitzen
    const peak = (0.42 + spec.bangGain * 0.75) * distAtt * gainFactor * roleScale * (suppressed ? 0.42 : 1) * this.effectsVolume;
    gain.gain.value = peak;
    let node: AudioNode = src;
    if (distantLp) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = distantLp;
      node = node.connect(lp);
    }
    // Jede Waffe hat ihre eigene Stimme: Druck, Knallfarbe und Biss getrennt eingestellt
    const v = real ? SHOT_VOICE[weaponId as GunId] : undefined;
    if (v) for (const [type, hz, db] of [['lowshelf', 160, v[0]], ['peaking', v[1], v[2]], ['highshelf', 3800, v[3]]] as const) {
      const eq = ctx.createBiquadFilter();
      eq.type = type;
      eq.frequency.value = hz;
      eq.Q.value = 1.1;
      eq.gain.value = db;
      node = node.connect(eq);
    }
    if (v) gain.gain.value = peak * 10 ** (-(Math.max(0, v[0]) * 0.45 + v[2] * 0.4) / 20);
    node = node.connect(gain);
    if (opts.pan) {
      const p = ctx.createStereoPanner();
      p.pan.value = opts.pan;
      node = node.connect(p);
    }
    node.connect(this.out ?? ctx.destination);
    const room = opts.indoor ? this.indoorConvolver : this.outdoorConvolver;
    if (room) {
      const wet = ctx.createGain();
      // Die Aufnahmen bringen ihren Nachhall aus dem Freien schon mit
      wet.gain.value = suppressed ? 0.12 : opts.indoor ? (real ? 0.3 : 0.5) : real ? 0.12 : 0.62;
      gain.connect(wet).connect(room);
    }
    src.start();
    // Freifeld-Aufnahmen fehlt der Druck im Bauch: tiefer Schlag je nach Kaliber
    if (real && !distantLp) this.playTone(spec.pressStartHz * 0.75, spec.pressEndHz, spec.pressMs / 1000, (0.05 + spec.pressGain * 0.28) * distAtt * roleScale, 'sine', 0);
    this.voicePool.add({ gain: peak, endTime: ctx.currentTime + src.buffer.duration, stop: () => { src.stop(); gain.disconnect(); } }, ctx.currentTime);

    // 3) Mechanik (Verschluss-Klicks 2,5–6 kHz, auch mit Schalldämpfer voll hörbar; Repetierer 0,35 s später)
    const mechBase = spec.mechGain * distAtt * gainFactor * (opts.isLocal ? 1.0 : 0.65);
    if (spec.mechKind === 'bolt' || spec.mechKind === 'heavyBolt') {
      const offsets: readonly [number, number][] = [
        [0.35, 1.0],   // Kammerstängel hoch
        [0.43, 0.88],  // zurückziehen
        [0.56, 0.94],  // vorschieben
        [0.64, 1.12],  // verriegeln
      ];
      for (const [dt, pf] of offsets) {
        this.scheduleFilteredNoise(dt, 0.001, 0.008, mechBase * 0.95, spec.mechHz * pf * pitchFactor, 'bandpass', 5.2, {
          lowpassHz: distantLp,
        });
      }
    } else if (spec.mechKind === 'revolver') {
      this.scheduleFilteredNoise(0.018, 0.001, 0.009, mechBase, spec.mechHz * 1.15 * pitchFactor, 'bandpass', 5.0, {
        lowpassHz: distantLp,
      });
    } else if (spec.mechKind !== 'slide' && !real) {
      // Schlitten zurück (25 ms) & vor (60 ms); bei Selbstladern steckt er schon im berechneten Schuss
      this.scheduleFilteredNoise(0.025, 0.001, 0.008, mechBase, spec.mechHz * pitchFactor, 'bandpass', 4.8, {
        lowpassHz: distantLp,
      });
      this.scheduleFilteredNoise(0.06, 0.001, 0.008, mechBase * 0.9, spec.mechHz * 1.16 * pitchFactor, 'bandpass', 4.8, {
        lowpassHz: distantLp,
      });
    }

    // 4) Leises Hülsenklirren 0,45–0,70 s später (2–3 Abpraller, Teppich dumpf, Schrot Kunststoff)
    if (spec.mechKind !== 'revolver' && (opts.isLocal || opts.dist < 14)) {
      const firstAt = 0.45 + Math.random() * 0.25;
      const bounceCount = Math.random() < 0.5 ? 2 : 3;
      this.playCasingBounces(firstAt, bounceCount, spec.casing, opts.carpet, distAtt * gainFactor);
    }
  }

  /** Betäubungswaffe: Stromstoß mit kurzem Knistern. Große Waffen klingen tiefer und länger. */
  private playStun(weaponId: string | undefined, opts: { isLocal: boolean; suppressed: boolean; mutation?: string; dist: number; indoor: boolean; pan?: number }, distAtt: number): void {
    const ctx = this.ctx!;
    const id = weaponId && weaponId in WEAPON_SOUND ? weaponId : 'k9';
    const quiet = opts.suppressed || opts.mutation === 'silent';
    const rate = ctx.sampleRate;
    const src = ctx.createBufferSource();
    src.buffer = this.buffer(`stun:${id}`, rate, () => renderStun(resolveWeaponSoundSpec(id).pressGain, rate));
    src.playbackRate.value = 0.95 + Math.random() * 0.1;
    const gain = ctx.createGain();
    const peak = (quiet ? 0.12 : 0.34) * distAtt * this.effectsVolume;
    gain.gain.value = peak;
    let node: AudioNode = src;
    if (quiet || (!opts.isLocal && opts.dist >= DISTANT_LOWPASS_DISTANCE)) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = quiet ? 2200 : DISTANT_LOWPASS_HZ;
      node = node.connect(lp);
    }
    node = node.connect(gain);
    if (opts.pan) {
      const p = ctx.createStereoPanner();
      p.pan.value = opts.pan;
      node = node.connect(p);
    }
    node.connect(this.out ?? ctx.destination);
    const room = opts.indoor ? this.indoorConvolver : this.outdoorConvolver;
    if (room) {
      const wet = ctx.createGain();
      wet.gain.value = 0.25;
      gain.connect(wet).connect(room);
    }
    src.start();
    this.voicePool.add({ gain: peak, endTime: ctx.currentTime + src.buffer.duration, stop: () => { src.stop(); gain.disconnect(); } }, ctx.currentTime);
  }

  private playCasingBounces(
    firstAt: number,
    bounces: number,
    material: 'brass' | 'plastic',
    carpet: boolean,
    scale: number,
  ): void {
    const baseGain = (carpet ? 0.028 : material === 'plastic' ? 0.036 : 0.048) * scale;
    let delay = firstAt;
    for (let i = 0; i < bounces; i++) {
      const amp = baseGain * Math.pow(0.58, i);
      if (carpet) {
        this.scheduleFilteredNoise(delay, 0.002, 0.022, amp, 520 - i * 45, 'lowpass', 1.1);
      } else if (material === 'plastic') {
        this.scheduleFilteredNoise(delay, 0.0015, 0.018, amp, 1080 + i * 140, 'bandpass', 2.4);
      } else {
        const ringHz = 4800 + Math.random() * 1400 + i * 260;
        this.scheduleFilteredNoise(delay, 0.001, 0.014, amp, ringHz, 'bandpass', 6.5);
        this.playTone(ringHz * 0.92, ringHz * 0.88, 0.024, amp * 0.45, 'sine', delay);
      }
      delay += 0.11 - i * 0.03;
    }
  }

  private playExplosion(): void {
    this.playNoise(0.45, 0.28, 420, 'lowpass', 0);
    this.playTone(125, 32, 0.42, 0.26, 'sawtooth', 0);
    this.playTone(76, 26, 0.5, 0.22, 'sine', 0.02);
  }

  private playChainArc(): void {
    this.playTone(1950, 740, 0.09, 0.12, 'sawtooth', 0);
    this.playNoise(0.08, 0.09, 4200, 'highpass', 0.01);
  }

  private playWeaponSwitch(weaponId?: string): void {
    if (isKnifeSoundId(weaponId)) {
      const spec = KNIFE_SOUND[weaponId];
      if (spec.drawKind === 'spring') {
        this.scheduleFilteredNoise(0, 0.001, 0.014, 0.14, 3400, 'highpass', 2.5);
        this.playTone(1850, 1280, 0.035, 0.11, 'triangle', 0.005);
      } else if (spec.drawKind === 'butterfly') {
        for (let i = 0; i < 4; i++) {
          this.scheduleFilteredNoise(i * 0.11, 0.001, 0.01, 0.09, 4200 + i * 320, 'bandpass', 5.0);
          this.playTone(2100 + i * 180, 1600, 0.022, 0.05, 'triangle', i * 0.11);
        }
      } else if (spec.drawKind === 'ring') {
        this.scheduleFilteredNoise(0, 0.002, 0.09, 0.09, 2600, 'bandpass', 3.2, { sweepEndHz: 4100 });
        this.playTone(2200, 1950, 0.07, 0.06, 'sine', 0.04);
      } else {
        this.scheduleFilteredNoise(0, 0.008, 0.28, spec.heavy ? 0.13 : 0.10, 1100, 'bandpass', 3.6, {
          sweepEndHz: spec.heavy ? 2100 : 2900,
        });
      }
      return;
    }
    this.playNoise(0.055, 0.08, 1800, 'bandpass', 0);
    this.playTone(460, 620, 0.06, 0.07, 'triangle', 0.03);
  }

  private playMelee(weaponId: string | undefined, hit: string | null, dist: number, isLocal: boolean): void {
    const att = computeDistanceAttenuation(dist, isLocal);
    if (att * this.effectsVolume <= 0.001) return;
    const spec = isKnifeSoundId(weaponId) ? KNIFE_SOUND[weaponId] : KNIFE_SOUND.kampfmesser;
    const lp = !isLocal && dist >= DISTANT_LOWPASS_DISTANCE ? DISTANT_LOWPASS_HZ : undefined;
    // Luftzug: Rauschen, Bandpass wandert 600 → 2400 Hz in 90 ms
    this.scheduleFilteredNoise(0, 0.008, 0.082, 0.13 * att, spec.whooshStartHz, 'bandpass', 2.4, {
      sweepEndHz: spec.whooshEndHz,
      lowpassHz: lp,
    });
    if (hit === 'shield' || hit === 'wall' || hit === 'metal') {
      // Metallischer Kling-Aufprall
      this.scheduleFilteredNoise(0.045, 0.001, 0.05, 0.16 * att, 3100, 'bandpass', 6.0, { lowpassHz: lp });
      this.playTone(2350, 1320, 0.11, 0.12 * att, 'triangle', 0.045);
    } else if (hit && WEB) {
      this.playChainArc();
    } else if (hit) {
      // Dumpfer Körper-Treffer
      this.scheduleFilteredNoise(0.045, 0.003, 0.075, 0.18 * att, 420, 'lowpass', 1.2);
      this.playTone(125, 48, 0.095, 0.18 * att, 'sine', 0.045);
    }
  }

  /** Dezenter akustischer Hitmarker-Tick bei eigenem Treffer oder Kill. */
  playHitmarker(kind: 'hit' | 'kill' | 'head'): void {
    if (kind === 'head') {
      // Kopftreffer: heller Doppelklang, sofort vom normalen Treffer zu unterscheiden
      this.playTone(2100, 2050, 0.09, 0.09, 'triangle', 0);
      this.playTone(3150, 3080, 0.13, 0.05, 'sine', 0.012);
      return;
    }
    if (kind === 'kill') {
      this.playTone(1180, 1520, 0.055, 0.09, 'triangle', 0);
      this.playTone(1520, 1880, 0.06, 0.08, 'triangle', 0.045);
    } else {
      this.playTone(1240, 920, 0.04, 0.075, 'triangle', 0);
    }
  }

  // ── A2-Sounds: Zeitschloss & Fluchtwagen ─────────────────────────────────

  private playTimelockStart(): void {
    this.playTone(540, 820, 0.09, 0.11, 'triangle', 0);
    this.playTone(820, 1080, 0.12, 0.1, 'sine', 0.09);
    this.playNoise(0.08, 0.07, 900, 'bandpass', 0.16);
  }

  private playTimelockTick(urgent: boolean): void {
    this.playTone(urgent ? 1280 : 880, urgent ? 960 : 680, 0.045, urgent ? 0.08 : 0.05, 'triangle', 0);
  }

  private playTimelockDone(): void {
    // Schwerer hydraulischer Riegel-Entriegelungsschlag + Freigabe-Ton
    this.playNoise(0.24, 0.2, 460, 'lowpass', 0);
    this.playTone(150, 52, 0.36, 0.22, 'sawtooth', 0);
    this.playTone(523.25, 783.99, 0.16, 0.12, 'triangle', 0.24);
    this.playTone(783.99, 1046.5, 0.24, 0.12, 'sine', 0.38);
  }

  private playGetawayCalled(): void {
    // Funkspruch-Bestätigung + gedämpftes Motor-Anlassen
    this.playNoise(0.07, 0.09, 2400, 'bandpass', 0);
    this.playTone(980, 1260, 0.08, 0.09, 'sine', 0.04);
    this.playTone(68, 125, 0.45, 0.12, 'sawtooth', 0.18);
  }

  private playGetawayReady(): void {
    // Anrollender Motor, Reifen-Quietscher & kurze Doppel-Hupe
    this.playTone(85, 190, 0.38, 0.16, 'sawtooth', 0);
    this.playTone(190, 92, 0.32, 0.12, 'sawtooth', 0.34);
    this.playNoise(0.28, 0.11, 2100, 'bandpass', 0.24);
    this.playTone(440, 440, 0.12, 0.14, 'square', 0.56);
    this.playTone(554.37, 554.37, 0.12, 0.14, 'square', 0.56);
    this.playTone(440, 440, 0.16, 0.14, 'square', 0.74);
    this.playTone(554.37, 554.37, 0.16, 0.14, 'square', 0.74);
  }

  // ── A7-Sounds: Konvoi 7, Nagelband, Störsender & Schneidbrenner ──────────

  private playConvoyArriving(): void {
    // Schweres Diesel-Grollen & dunkle LKW-Hupe im Tunnel
    this.playTone(54, 88, 0.9, 0.18, 'sawtooth', 0);
    this.playNoise(0.7, 0.08, 320, 'lowpass', 0.05);
    this.playTone(196, 196, 0.35, 0.12, 'sawtooth', 0.3);
    this.playTone(246.94, 246.94, 0.35, 0.1, 'sawtooth', 0.3);
  }

  private playStripDeployed(): void {
    // Metallisches Ausklappen auf Asphalt
    this.playNoise(0.14, 0.12, 2600, 'highpass', 0);
    this.playTone(1450, 780, 0.09, 0.1, 'triangle', 0.02);
    this.playTone(1120, 640, 0.1, 0.09, 'triangle', 0.11);
  }

  private playConvoyStopped(): void {
    // Reifenplatzer + langes Bremsenquietschen + schwerer Stopp-Ruck
    this.playNoise(0.16, 0.24, 900, 'bandpass', 0);
    this.playTone(120, 42, 0.22, 0.22, 'sawtooth', 0);
    this.playNoise(0.55, 0.14, 2800, 'bandpass', 0.1);
    this.playTone(2150, 1420, 0.45, 0.09, 'sine', 0.12);
  }

  private playJammerActive(): void {
    // Elektronisches Einschalten + gedämpftes Störrauschen
    this.playTone(420, 1180, 0.22, 0.11, 'sine', 0);
    this.playNoise(0.18, 0.08, 3200, 'bandpass', 0.18);
    this.playTone(960, 1440, 0.14, 0.1, 'triangle', 0.32);
  }

  /** Handstörsender: Schalter, dann ein tiefes Brummen mit Bildrauschen, das wegdriftet. */
  private playJammerPulse(): void {
    this.scheduleFilteredNoise(0, 0.001, 0.012, 0.12, 2600, 'bandpass', 4);
    this.playTone(118, 86, 0.9, 0.12, 'triangle', 0.03);
    this.scheduleFilteredNoise(0.04, 0.05, 0.7, 0.05, 5200, 'bandpass', 1.2, { sweepEndHz: 1800 });
    this.playTone(1480, 1480, 0.05, 0.04, 'sine', 0.08);
  }

  private playDistressCall(): void {
    this.playTone(1320, 1320, 0.09, 0.13, 'square', 0);
    this.playTone(1760, 1760, 0.12, 0.13, 'square', 0.12);
    this.playTone(1320, 1320, 0.09, 0.13, 'square', 0.28);
  }

  private playDistressSilenced(): void {
    this.playNoise(0.08, 0.07, 1900, 'highpass', 0);
    this.playTone(680, 520, 0.11, 0.09, 'triangle', 0.04);
    this.playTone(520, 390, 0.18, 0.08, 'sine', 0.13);
  }

  private playTorchStart(): void {
    this.playNoise(0.35, 0.14, 3400, 'highpass', 0);
    this.playTone(320, 520, 0.22, 0.07, 'sawtooth', 0.04);
  }

  private playTorchPulse(): void {
    this.playNoise(0.24, 0.045, 3800, 'bandpass', 0);
  }

  private playTorchDone(): void {
    this.playNoise(0.22, 0.16, 520, 'lowpass', 0);
    this.playTone(180, 64, 0.28, 0.18, 'sawtooth', 0);
    this.playTone(620, 920, 0.18, 0.12, 'triangle', 0.18);
  }

  private playLockdown(): void {
    // Schweres metallisches Rollgitter-Krachen
    this.playNoise(0.45, 0.22, 620, 'bandpass', 0);
    this.playTone(140, 44, 0.42, 0.22, 'sawtooth', 0);
    this.playNoise(0.18, 0.24, 340, 'lowpass', 0.36);
  }

  private playGlassBreak(): void {
    // Klirrendes Glas-/Porzellan-Splittern
    this.playNoise(0.22, 0.22, 4200, 'highpass', 0);
    this.playTone(2800, 1400, 0.08, 0.12, 'triangle', 0.01);
    this.playTone(3600, 1900, 0.09, 0.1, 'triangle', 0.05);
    this.playTone(2200, 1100, 0.1, 0.09, 'sine', 0.09);
  }

  /** Kugel trifft Panzerglas: harter Knack mit kurzem Klirren. */
  playGlassHit(dist: number): void {
    const att = computeDistanceAttenuation(dist, false);
    if (att * this.effectsVolume <= 0.001) return;
    this.scheduleFilteredNoise(0, 0.001, 0.05, 0.2 * att, 5200, 'highpass', 0.8);
    this.playTone(2900, 1500, 0.07, 0.09 * att, 'triangle', 0.012);
    this.playTone(4100, 2600, 0.11, 0.05 * att, 'sine', 0.03);
  }

  private playGlassCut(): void {
    this.playNoise(0.28, 0.07, 4600, 'bandpass', 0);
    this.playTone(1950, 2250, 0.12, 0.06, 'sine', 0.04);
  }

  private playEmpBlast(): void {
    this.playTone(980, 48, 0.52, 0.24, 'sawtooth', 0);
    this.playNoise(0.32, 0.18, 1200, 'bandpass', 0.02);
  }

  private playThermiteStart(): void {
    this.playNoise(0.45, 0.18, 2200, 'bandpass', 0);
    this.playTone(180, 440, 0.3, 0.1, 'sawtooth', 0.05);
  }

  private playThermitePulse(): void {
    this.playNoise(0.26, 0.065, 2600, 'bandpass', 0);
  }

  private playPressStamp(): void {
    this.playTone(72, 34, 0.14, 0.09, 'sine', 0);
    this.playNoise(0.09, 0.045, 380, 'lowpass', 0);
  }

  private playRouteUnlocked(routeId: string): void {
    if (routeId === 'roof') {
      // Helikopter-Rotor-Anflug + Bestätigung
      this.playNoise(0.6, 0.13, 340, 'lowpass', 0);
      this.playTone(92, 130, 0.5, 0.12, 'sawtooth', 0.05);
    } else {
      this.playNoise(0.22, 0.14, 720, 'bandpass', 0);
    }
    this.playTone(587.33, 880, 0.2, 0.12, 'triangle', 0.22);
  }

  private playCampaignComplete(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => this.playTone(n, n, 0.35, 0.14, 'triangle', idx * 0.14));
  }

  private playCoinClink(): void {
    // Metallischer Münz-Aufschlag nach kurzer Flugzeit
    this.playTone(3200, 2950, 0.09, 0.11, 'sine', 0.32);
    this.playTone(4650, 4200, 0.07, 0.08, 'triangle', 0.38);
    this.playTone(3550, 3300, 0.06, 0.06, 'sine', 0.45);
  }

  private playSearchParty(): void {
    this.playNoise(0.06, 0.07, 2200, 'bandpass', 0);
    this.playTone(1040, 880, 0.07, 0.08, 'square', 0.04);
    this.playTone(880, 1040, 0.08, 0.08, 'square', 0.13);
  }

  private playPoliceIntel(): void {
    this.playNoise(0.09, 0.08, 2500, 'bandpass', 0);
    this.playTone(1180, 940, 0.07, 0.09, 'square', 0.04);
    this.playTone(940, 1180, 0.09, 0.09, 'square', 0.13);
    this.playTone(1320, 1320, 0.08, 0.07, 'sine', 0.24);
  }

  private playCrewRadio(kind: 'ack' | 'good' | 'warn' | 'alert'): void {
    this.playNoise(0.045, 0.055, 2300, 'bandpass', 0);
    if (kind === 'ack') {
      this.playTone(860, 1080, 0.06, 0.07, 'sine', 0.03);
    } else if (kind === 'good') {
      this.playTone(780, 1040, 0.07, 0.08, 'triangle', 0.03);
      this.playTone(1040, 1320, 0.09, 0.08, 'triangle', 0.11);
    } else if (kind === 'warn') {
      this.playTone(540, 420, 0.08, 0.08, 'triangle', 0.03);
      this.playTone(460, 360, 0.09, 0.07, 'triangle', 0.13);
    } else {
      this.playTone(980, 620, 0.11, 0.1, 'sawtooth', 0.02);
      this.playTone(760, 480, 0.14, 0.1, 'sawtooth', 0.14);
    }
  }

  /** Rollen auf hartem Boden: dumpfes Rumpeln, Quietschen, mit Ladung Klappern. Berechnet, keine Aufnahme. */
  private playCartRoll(dist: number, load: number, loud: number): void {
    const g = Math.max(0, 1 - dist / 22) * (0.25 + 0.75 * loud);
    if (g <= 0.02) return;
    this.scheduleFilteredNoise(0, 0.05, 0.34, 0.13 * g, 170 + load * 25, 'lowpass', 1.1);
    this.scheduleFilteredNoise(0.02, 0.03, 0.2, 0.045 * g, 1250, 'bandpass', 1.6);
    if (load) for (let i = 0; i < 2; i++) this.scheduleFilteredNoise(0.05 + Math.random() * 0.22, 0.001, 0.018, 0.06 * g, 2300 + Math.random() * 1400, 'bandpass', 6);
    if (Math.random() < 0.3) this.playTone(1500 + Math.random() * 300, 1750, 0.09, 0.018 * g, 'sine', 0.08);
  }

  /** Funkspruch: Knacken der Sprechtaste, dann die Stimme; ohne deutsche Stimme bleibt es beim Knacken. */
  radio(text: string, by: string): void {
    if (!this.ctx || this.silent) return;
    this.playNoise(0.05, 0.05, 1900, 'bandpass', 0);
    this.playNoise(0.03, 0.035, 2600, 'bandpass', 0.09);
    speakRadio(text, by, this.effectsVolume * 0.9);
  }

  /** Zuruf: gesprochen, wenn der Rechner eine deutsche Stimme hat, sonst ein gebellter Ruf im gleichen Rhythmus. */
  private playCall(text: string, by: string, dist: number): void {
    const near = Math.max(0, 1 - dist / 34);
    if (near <= 0 || !this.ctx || this.silent) return;
    this.playNoise(0.03, 0.03 * near, 2400, 'bandpass', 0);
    if (speak(text, this.effectsVolume * (0.35 + 0.65 * near), by)) return;
    const base = 118 + (by.length % 4) * 14;
    const words = text.split(' ').slice(0, 5);
    let t = 0.03;
    words.forEach((w, i) => {
      const len = 0.07 + Math.min(0.14, w.length * 0.012);
      const top = base * (i === words.length - 1 ? 0.86 : 1.12 - i * 0.04);
      this.playTone(top * 1.25, top, len, 0.085 * near, 'sawtooth', t);
      this.playNoise(len * 0.8, 0.05 * near, 700 + (w.charCodeAt(0) % 5) * 260, 'bandpass', t);
      t += len + 0.045;
    });
  }

  private playHintChime(): void {
    this.playTone(660, 880, 0.14, 0.06, 'sine', 0);
    this.playTone(880, 1100, 0.16, 0.05, 'triangle', 0.08);
  }

  private playPlayerHit(): void {
    this.playTone(110, 42, 0.18, 0.24, 'sine', 0);
    this.playNoise(0.14, 0.16, 480, 'lowpass', 0);
  }

  private playReload(done: boolean, weaponId?: string, reloadTimeSec?: number): void {
    if (!this.ctx) return;
    const spec = resolveWeaponSoundSpec(weaponId);
    const total = Math.max(0.9, reloadTimeSec ?? 2.0);
    if (!done) {
      this.lastReloadSeqTime = this.ctx.currentTime + total * 0.9;
      if (spec.reloadType === 'revolver') {
        // Trommel raus (0,14), sechs Hülsen fallen (0,24..0,44), Schnelllader (0,68), Trommel zu (0,88)
        this.scheduleFilteredNoise(total * 0.14, 0.002, 0.024, 0.11, 2600, 'bandpass', 4.5);
        for (let i = 0; i < 6; i++) {
          this.scheduleFilteredNoise(total * (0.24 + i * 0.034), 0.001, 0.015, 0.05, 4400 + i * 180, 'bandpass', 6.0);
        }
        this.playTone(320, 480, 0.08, 0.09, 'triangle', total * 0.68);
        this.scheduleFilteredNoise(total * 0.88, 0.002, 0.022, 0.12, 3200, 'bandpass', 5.0);
      } else if (spec.reloadType === 'shotgun') {
        // Flinte: je Patrone ein Schieben, im selben Takt wie die Hand (fünf Patronen), am Ende durchladen
        for (let i = 0; i < 5; i++) {
          const dt = total * (0.08 + (0.72 * (i + 0.7)) / 5);
          this.scheduleFilteredNoise(dt, 0.002, 0.032, 0.09, 1750, 'bandpass', 3.2, { sweepEndHz: 2350 });
          this.playTone(380, 520, 0.035, 0.06, 'triangle', dt + 0.015);
        }
        this.scheduleFilteredNoise(total * 0.89, 0.002, 0.025, 0.12, 2400, 'bandpass', 4.0);
        this.scheduleFilteredNoise(total * 0.95, 0.002, 0.022, 0.12, 2900, 'bandpass', 4.5);
      } else if (spec.reloadType === 'belt') {
        // m249 / ambos: Kasten ab (0,16), neuer Kasten samt Gurt (0,58), rastet ein (0,64), Spannhebel (0,86)
        this.scheduleFilteredNoise(total * 0.16, 0.003, 0.045, 0.12, 1650, 'bandpass', 3.5);
        for (let k = 0; k < 3; k++) {
          this.scheduleFilteredNoise(total * (0.52 + k * 0.035), 0.001, 0.016, 0.075, 4200 + k * 240, 'bandpass', 5.5);
        }
        this.playTone(210, 120, 0.065, 0.12, 'square', total * 0.64);
        this.scheduleFilteredNoise(total * 0.86, 0.002, 0.03, 0.13, 2800, 'bandpass', 4.2);
      } else {
        // Magazin raus (0,16), neues Magazin rein (0,62), Verschluss (0,84)
        this.scheduleFilteredNoise(total * 0.16, 0.002, 0.04, 0.09, 1900, 'bandpass', 3.2);
        this.playTone(420, 260, 0.055, 0.08, 'square', total * 0.16);
        this.playTone(360, 560, 0.055, 0.10, 'triangle', total * 0.62);
        this.scheduleFilteredNoise(total * 0.62, 0.002, 0.03, 0.10, 2400, 'bandpass', 3.8);
        this.scheduleFilteredNoise(total * 0.84, 0.001, 0.014, 0.12, spec.mechHz, 'bandpass', 5.0);
        this.scheduleFilteredNoise(total * 0.84 + 0.038, 0.001, 0.014, 0.12, spec.mechHz * 1.15, 'bandpass', 5.0);
      }
      return;
    }
    if (this.ctx.currentTime > this.lastReloadSeqTime + 0.2) {
      this.playTone(540, 820, 0.08, 0.1, 'square', 0);
      this.playNoise(0.06, 0.08, 2200, 'highpass', 0.05);
    }
  }

  /** Handgriffe an der Waffe: Anlegen, Absetzen, Betrachten. Schwere Waffen klingen tiefer. */
  weaponFoley(kind: 'aimIn' | 'aimOut' | 'inspect', weaponId: string): void {
    if (!this.ctx || this.silent) return;
    const hz = isKnifeSoundId(weaponId) ? 3600 : resolveWeaponSoundSpec(weaponId).mechHz;
    if (kind === 'inspect') {
      this.scheduleFilteredNoise(0, 0.02, 0.11, 0.05, 900, 'bandpass', 1.2, { sweepEndHz: 1500 });
      this.scheduleFilteredNoise(0.42, 0.001, 0.016, 0.07, hz, 'bandpass', 5);
      this.scheduleFilteredNoise(1.35, 0.02, 0.1, 0.045, 1300, 'bandpass', 1.2, { sweepEndHz: 800 });
      this.scheduleFilteredNoise(1.8, 0.001, 0.014, 0.06, hz * 0.85, 'bandpass', 5);
      return;
    }
    const up = kind === 'aimIn';
    this.scheduleFilteredNoise(0, 0.015, 0.075, 0.05, up ? 700 : 1100, 'bandpass', 1.4, { sweepEndHz: up ? 1300 : 650 });
    this.scheduleFilteredNoise(up ? 0.08 : 0.03, 0.001, 0.01, 0.04, hz * (up ? 1 : 0.8), 'bandpass', 5);
  }

  private playDryFire(): void {
    // Schlagbolzen trifft ins Leere: harter Klick, dann der Abzug zurück
    this.scheduleFilteredNoise(0, 0.001, 0.011, 0.16, 3100, 'bandpass', 4);
    this.scheduleFilteredNoise(0.07, 0.001, 0.009, 0.07, 2100, 'bandpass', 4);
    this.playTone(1150, 820, 0.03, 0.06, 'square', 0);
  }

  private playFlashbangClink(): void {
    this.playTone(1650, 1480, 0.07, 0.1, 'sine', 0);
    this.playTone(1820, 1600, 0.06, 0.07, 'sine', 0.11);
  }

  private playFlashbangBlast(strength: number): void {
    this.playNoise(0.32, 0.26, 950, 'lowpass', 0);
    this.playTone(160, 38, 0.28, 0.25, 'sine', 0);
    if (strength > 0.15) {
      // Dezentes Ohrenklingeln skaliert mit Blendstärke
      this.playTone(3400, 3200, 0.9 + strength * 1.1, 0.045 * strength, 'sine', 0.05);
    }
  }

  private playPoliceStage(stage: number): void {
    // Zwei tiefe Trommelschläge, mit jeder Stufe etwas schwerer
    for (const [t, g] of [[0, 0.34], [0.24, 0.24]]) {
      this.playTone(96 - stage * 5, 38, 0.5, g, 'sine', t);
      this.playNoise(0.16, g * 0.4, 260, 'lowpass', t);
    }
  }

  private playZiptie(): void {
    for (let i = 0; i < 4; i++) {
      this.playNoise(0.025, 0.09, 2800 + i * 250, 'bandpass', i * 0.035);
    }
  }

  private playPlayerDown(): void {
    this.playTone(180, 52, 0.75, 0.2, 'sawtooth', 0);
    this.playTone(92, 36, 0.9, 0.18, 'sine', 0.15);
  }

  private playSpottedStinger(): void {
    this.playTone(98, 92, 0.7, 0.2, 'triangle');
    this.playTone(146.8, 139, 0.6, 0.09, 'triangle', 0.02);
    this.playNoise(0.2, 0.1, 340, 'lowpass');
  }

  /** Der Moment des Alarms: ein tiefer Schlag, danach übernimmt die Anlage. */
  private playAlarmHit(): void {
    this.playTone(72, 34, 1.1, 0.42, 'sine');
    this.playTone(110, 104, 0.9, 0.12, 'triangle', 0.02);
    this.playNoise(0.5, 0.16, 280, 'lowpass');
  }

  private playEscaped(): void {
    this.playTone(90, 190, 0.4, 0.14, 'sawtooth', 0);
    this.playTone(523.25, 523.25, 0.18, 0.1, 'triangle', 0.15);
    this.playTone(783.99, 783.99, 0.35, 0.12, 'triangle', 0.28);
  }
}

export const heistAudio = new HeistAudio();
