import type { WeaponSoundSpec } from './sound';

/**
 * Vorberechnete Klänge: Musikschleifen, Alarm, Sirene, Schüsse. Reine Mathematik ohne Web-Audio.
 * Die Schleifen laufen danach im Audioprozess und stocken auch dann nicht, wenn das Spiel gerade lädt.
 */
export const LOOP_RATE = 24000;
const TAU = Math.PI * 2;
/** Ton zu einer Halbtonzahl über A1 (55 Hz). */
const hz = (semi: number) => 55 * 2 ** (semi / 12);

/** Fester Zufall: gleiche Musik auf jedem Rechner, keine Überraschungen im Test. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9) >>> 0;
    return ((s ^ (s >>> 12)) >>> 0) / 2 ** 32;
  };
}

/** Schleife, in die Klänge über das Ende hinaus wieder vorne hineinklingen: ohne hörbare Naht. */
class Loop {
  readonly data: Float32Array;
  constructor(readonly seconds: number) {
    this.data = new Float32Array(Math.round(seconds * LOOP_RATE));
  }

  add(at: number, dur: number, f: (t: number) => number): void {
    const n = this.data.length;
    const from = Math.round(at * LOOP_RATE);
    const len = Math.min(n, Math.round(dur * LOOP_RATE));
    for (let i = 0; i < len; i++) this.data[(from + i) % n] += f(i / LOOP_RATE);
  }

  /** Weicher Flächenklang mit leicht verstimmten Stimmen. */
  pad(at: number, dur: number, semi: number, gain: number): void {
    const f = hz(semi);
    this.add(at, dur, (t) => {
      const env = Math.min(1, t / 1.2) * Math.min(1, (dur - t) / 1.4);
      const x = Math.sin(TAU * f * t) + 0.6 * Math.sin(TAU * f * 1.004 * t + 1) + 0.28 * Math.sin(TAU * f * 2.003 * t) + 0.1 * Math.sin(TAU * f * 3.001 * t);
      return x * env * gain;
    });
  }

  /** Gezupfter Ton: Obertöne klingen schneller ab. */
  pluck(at: number, semi: number, gain: number, length = 1.1): void {
    const f = hz(semi);
    this.add(at, length * 2.2, (t) => {
      let x = 0;
      for (let k = 1; k <= 5; k++) x += (Math.sin(TAU * f * k * t) / (k * k)) * Math.exp((-t * (1.6 + k * 1.1)) / length);
      return x * Math.min(1, t / 0.004) * gain;
    });
  }

  bass(at: number, semi: number, gain: number, dur: number): void {
    const f = hz(semi);
    this.add(at, dur + 0.08, (t) => {
      const env = Math.min(1, t / 0.008) * (t < dur ? 1 : Math.max(0, 1 - (t - dur) / 0.08)) * (0.55 + 0.45 * Math.exp(-t * 7));
      return Math.tanh(1.8 * (Math.sin(TAU * f * t) + 0.35 * Math.sin(TAU * f * 2 * t) * Math.exp(-t * 9))) * env * gain;
    });
  }

  kick(at: number, gain: number): void {
    this.add(at, 0.34, (t) => Math.sin(TAU * (46 * t + 5.2 * (1 - Math.exp(-t * 28)))) * Math.exp(-t * 11) * gain);
  }

  hat(at: number, gain: number, r: () => number, decay = 70): void {
    let last = 0;
    this.add(at, 0.12, (t) => {
      const n = r() * 2 - 1;
      const x = n - last;
      last = n;
      return x * Math.exp(-t * decay) * gain;
    });
  }

  /** Einrastendes Zahlenschloss. */
  click(at: number, gain: number, tone = 1): void {
    this.add(at, 0.07, (t) => (Math.sin(TAU * 1450 * tone * t) * Math.exp(-t * 210) + 0.7 * Math.sin(TAU * 420 * tone * t) * Math.exp(-t * 95)) * gain);
  }

  /** Auf gleiche Spitze bringen; weich begrenzt. */
  finish(peak: number): Float32Array {
    let max = 0;
    for (const x of this.data) max = Math.max(max, Math.abs(x));
    const k = max > 0 ? peak / max : 0;
    for (let i = 0; i < this.data.length; i++) this.data[i] *= k;
    return this.data;
  }
}

/** Laden: Zahlenschloss als Takt, darunter Bass und eine kleine Zupffigur (96 BPM, 4 Takte). */
export function loadingLoop(): Float32Array {
  const beat = 60 / 96;
  const l = new Loop(beat * 16);
  const r = rng(11);
  const roots = [0, -4, 3, -2];
  roots.forEach((root, bar) => {
    const t0 = bar * 4 * beat;
    l.pad(t0, 4 * beat + 1.2, 24 + root, 0.05);
    l.pad(t0, 4 * beat + 1.2, 31 + root, 0.035);
    for (const [b, d] of [[0, 0.55], [1.5, 0.3], [2.5, 0.5]]) l.bass(t0 + b * beat, root, 0.22, d * beat);
    [24, 31, 36, 39, 36, 31].forEach((s, i) => l.pluck(t0 + i * beat * 0.5 + beat, s + root, 0.09 - i * 0.006, 0.7));
    for (let i = 0; i < 16; i++) l.click(t0 + (i * beat) / 4, i % 4 === 0 ? 0.07 : i % 2 ? 0.018 : 0.034, i % 8 === 6 ? 1.25 : 1);
    for (let i = 0; i < 4; i++) l.kick(t0 + i * beat, i % 2 ? 0.1 : 0.2);
    for (let i = 0; i < 8; i++) l.hat(t0 + (i + 0.5) * beat * 0.5, 0.012, r);
  });
  return l.finish(0.85);
}

/** Hauptmenü: lässiges Gauner-Thema mit laufendem Bass, Besen und Zupfmelodie (104 BPM, 16 Takte). */
export function menuLoop(): Float32Array {
  const beat = 60 / 104;
  const l = new Loop(beat * 64);
  const r = rng(5);
  const snare = (at: number, gain: number) => {
    let low = 0;
    l.add(at, 0.2, (t) => {
      low += 0.5 * (r() * 2 - 1 - low);
      return (low * Math.exp(-t * 22) + 0.5 * Math.sin(TAU * 185 * t) * Math.exp(-t * 34)) * gain;
    });
  };
  const roots = [0, 0, 5, 0, -4, -2, 0, 0, 0, 0, 5, 5, -4, -2, 3, -5];
  // Melodie je Viertaktgruppe: [Schlag, Halbton]
  const riff: [number, number][][] = [
    [[0, 36], [0.75, 39], [1.5, 41], [2, 42], [2.5, 41], [3, 39], [4.5, 36], [5.25, 34], [6, 36]],
    [[0, 41], [0.75, 44], [1.5, 46], [2.5, 44], [3, 41], [4.5, 39], [5, 41], [5.5, 39], [6, 36]],
    [[0, 32], [0.75, 36], [1.5, 39], [2, 41], [3, 39], [4, 34], [4.75, 38], [5.5, 41], [6.5, 43]],
    [[0, 48], [0.5, 46], [1, 43], [1.75, 41], [2.5, 39], [3.5, 36], [5, 34], [5.5, 35], [6, 36]],
  ];
  roots.forEach((root, bar) => {
    const t0 = bar * 4 * beat;
    const walk = [0, 7, 10, bar % 2 ? 11 : 7];
    walk.forEach((s, i) => l.bass(t0 + i * beat, root + s, 0.2, beat * 0.72));
    if (bar % 4 === 3) l.bass(t0 + 3.5 * beat, root + 1, 0.15, beat * 0.3);
    for (const s of [24, 27, 31]) l.pad(t0, 4 * beat + 0.9, s + root, 0.026);
    for (const [b, g] of [[0, 0.3], [2, 0.26], [2.5, 0.14]]) l.kick(t0 + b * beat, g);
    snare(t0 + beat, 0.12);
    snare(t0 + 3 * beat, 0.14);
    for (let i = 0; i < 4; i++) {
      l.hat(t0 + i * beat, 0.03, r);
      l.hat(t0 + (i + 0.66) * beat, 0.018, r);
    }
    // Gegenschlag wie eine gedämpfte Gitarre
    if (bar >= 4) for (const b of [1.5, 3.5]) for (const s of [36, 39, 43]) l.pluck(t0 + b * beat, s + root, 0.028, 0.16);
  });
  for (let g = 0; g < 8; g++) for (const [b, s] of riff[[0, 1, 2, 0, 0, 1, 2, 3][g]]) l.pluck((g * 8 + b) * beat, s, g % 4 === 3 ? 0.13 : 0.11, 0.75);
  return l.finish(0.82);
}

/** Schleichen: tiefe Fläche, einzelne Töne, kaum Takt (16 s). */
export function stealthLoop(): Float32Array {
  const l = new Loop(20);
  const r = rng(23);
  for (const [t, s] of [[0, 0], [5, -2], [10, -4], [15, -5]] as const) {
    l.pad(t, 6.4, 12 + s, 0.11);
    l.pad(t, 6.4, 19 + s, 0.05);
    l.kick(t, 0.16);
    l.kick(t + 0.42, 0.09);
  }
  for (const [t, s] of [[1.6, 36], [2.2, 39], [6.9, 34], [11.4, 32], [12, 36], [16.8, 31], [18.3, 35]]) l.pluck(t, s, 0.07, 1.8);
  for (let i = 0; i < 20; i++) l.hat(i + 0.5, 0.005, r, 30);
  return l.finish(0.7);
}

/** Laut: treibender Bass und Schlagwerk (124 BPM, 4 Takte). */
export function loudLoop(): Float32Array {
  const beat = 60 / 124;
  const l = new Loop(beat * 16);
  const r = rng(41);
  [0, 0, -4, -2].forEach((root, bar) => {
    const t0 = bar * 4 * beat;
    for (let i = 0; i < 8; i++) l.bass(t0 + i * beat * 0.5, root + (i === 6 ? 3 : i === 7 ? 2 : 0), 0.2, beat * 0.34);
    for (let i = 0; i < 4; i++) l.kick(t0 + i * beat, 0.36);
    for (const b of [1, 3]) {
      let low = 0;
      l.add(t0 + b * beat, 0.24, (t) => {
        low += 0.45 * (r() * 2 - 1 - low);
        return (low * Math.exp(-t * 17) + 0.5 * Math.sin(TAU * 185 * t) * Math.exp(-t * 26)) * 0.24;
      });
    }
    for (let i = 0; i < 16; i++) l.hat(t0 + (i * beat) / 4, i % 4 === 2 ? 0.035 : 0.014, r);
    l.pad(t0, 4 * beat + 0.8, 24 + root, 0.04);
    l.pad(t0, 4 * beat + 0.8, 27 + root, 0.03);
    [36, 39, 43].forEach((s, i) => l.pluck(t0 + (2.5 + i * 0.5) * beat, s + root, 0.05, 0.5));
  });
  return l.finish(0.8);
}

/**
 * Einbruchalarm wie an echten Banken: Außen- und Innensirenen heulen im Sekundentakt von 620 auf 1550 Hz hoch und fallen schnell zurück
 * (übliche Werte aus Tontabellen für Signalgeber: 500 bis 1600 Hz, 1 s hoch, 0,5 s runter). Eine zweite Sirene weiter hinten im Haus läuft
 * leicht versetzt, dazu rasselt die mechanische Glocke. Kein Pfeifton: der Trichter betont die Mitten.
 */
export function alarmLoop(): Float32Array {
  const l = new Loop(6);
  const siren = (from: number, to: number, cycle: number, shift: number, gain: number, drive: number) => {
    let p = 0;
    let lp = 0;
    let hp = 0;
    l.add(0, 6, (t) => {
      const u = ((t + shift) % cycle) / cycle;
      const k = u < 0.68 ? u / 0.68 : 1 - (u - 0.68) / 0.32;
      p += (from * (to / from) ** k) / LOOP_RATE;
      const x = Math.tanh(drive * (Math.sin(TAU * p) + 0.35 * Math.sin(TAU * 2 * p + 0.4)));
      lp += 0.42 * (x - lp);
      hp += 0.03 * (lp - hp);
      // An der Naht kurz absenken, die Schwingung geht dort nicht auf
      return (lp - hp) * gain * Math.min(1, t / 0.012, (6 - t) / 0.012);
    });
  };
  siren(620, 1550, 1.5, 0, 0.5, 2.6);
  siren(585, 1460, 1.5, 0.11, 0.2, 1.4);
  // Glocke: 11 Schläge je Sekunde auf Metall
  for (let i = 0; i < 66; i++) {
    l.add(i / 11, 0.35, (t) => (Math.sin(TAU * 742 * t) * 0.5 + Math.sin(TAU * 1187 * t) * 0.35 + Math.sin(TAU * 1983 * t) * 0.22 + Math.sin(TAU * 2890 * t) * 0.1) * Math.exp(-t * 13) * Math.min(1, t / 0.001) * (i % 2 ? 0.1 : 0.13));
  }
  return l.finish(0.82);
}

/** Martinshorn in der Ferne: langsames Auf und Ab, das Spiel macht es mit der Nähe lauter. */
export function sirenLoop(): Float32Array {
  const l = new Loop(7.2);
  let phase = 0;
  l.add(0, 7.2, (t) => {
    // Zwei volle Wellen, damit Anfang und Ende gleich hoch sind
    const f = 610 + 190 * Math.sin((TAU * t * 2) / 7.2 - Math.PI / 2);
    phase += (TAU * f) / LOOP_RATE;
    return Math.sin(phase) + 0.22 * Math.sin(phase * 2) + 0.08 * Math.sin(phase * 3);
  });
  // Phase am Ende angleichen: kurze Überblendung gegen ein Knacken
  const n = Math.round(0.05 * LOOP_RATE);
  for (let i = 0; i < n; i++) {
    l.data[i] *= i / n;
    l.data[l.data.length - 1 - i] *= i / n;
  }
  return l.finish(0.7);
}

/** Was eine Waffe außer dem Knall auszeichnet: Art, Überschallgeschoss, Repetierweg des Verschlusses in Sekunden. */
interface ShotKind {
  /** 0 = kleine Pistole, 1 = schweres Gewehr. */
  size: number;
  /** Geschossknall schneller als der Schall. */
  sonic: boolean;
  /** Verschluss hinten und wieder vorn (0 = von Hand oder Trommel). */
  bolt: [number, number] | null;
}

function shotKind(spec: ShotSpec): ShotKind {
  const size = Math.min(1, Math.max(0, (spec.bangGain - 0.25) / 0.43));
  const auto = spec.mechKind === 'slide';
  return { size, sonic: size > 0.45 && spec.casing !== 'plastic', bolt: auto ? [0.022 + size * 0.012, 0.058 + size * 0.03] : null };
}

export type ShotSpec = Pick<WeaponSoundSpec, 'bandHz' | 'bangGain' | 'decayMs' | 'pressGain' | 'pressStartHz' | 'pressEndHz' | 'pressMs' | 'mechHz' | 'mechGain' | 'mechKind' | 'casing'>;

/**
 * Schuss nach dem Vorbild echter Aufnahmen, von vorn nach hinten:
 * 1. Druckwelle der Mündung (Friedlander: harter Anstieg, kurzer Unterdruck) mit Bodenrückwurf nach 6 ms,
 * 2. bei Gewehren davor der Überschallknall (N-Welle),
 * 3. Gasstrahl: breites Rauschen, dessen Höhen zuerst verschwinden,
 * 4. Verschluss, der im Gehäuse anschlägt,
 * 5. Rückwürfe von Wänden und ein langer, dumpfer Ausklang.
 * Schalldämpfer: Druckwelle fast weg, übrig bleiben Gas, Verschluss und das leise Schieben.
 */
export function renderShot(spec: ShotSpec, suppressed: boolean, rate: number, random: () => number = Math.random): Float32Array {
  const { size, sonic, bolt } = shotKind(spec);
  const seconds = suppressed ? 0.34 : 0.85 + size * 0.85;
  const n = Math.round(seconds * rate);
  const dry = new Float32Array(n);
  const low = (hz: number) => 1 - Math.exp((-TAU * Math.min(hz, rate * 0.42)) / rate);
  /** Mündungsknall: Dauer des Überdrucks, schwere Kaliber drücken länger. */
  const push = 0.00042 + size * 0.0009;
  const jet = (spec.decayMs / 1000) * (suppressed ? 0.3 : 0.42);
  const bright = suppressed ? 2600 : spec.bandHz * 3.2;
  let a = 0;
  let b = 0;
  let rumble = 0;
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const noise = random() * 2 - 1;
    let x = 0;
    // 1. Druckwelle
    if (t < push * 14) x += (1 - t / push) * Math.exp(-t / (push * 1.35)) * (suppressed ? 0.12 : 2.6);
    // 2. Geschossknall 1,5 ms vor dem vollen Mündungsgas
    if (sonic && !suppressed && t < 0.0016) x += (1 - (2 * t) / 0.0016) * 1.3;
    // 3. Gasstrahl
    const cut = 420 + (bright - 420) * Math.exp(-t / (jet * 0.9));
    const k = low(cut);
    a += k * (noise - a);
    b += k * (a - b);
    x += (noise * 0.35 * Math.exp(-t / 0.0035) + b * 2.7) * Math.exp(-t / jet) * (suppressed ? 0.75 : 1.35 + size * 1.5);
    // Tiefer Schlag im Brustkorb
    const f = spec.pressEndHz + (spec.pressStartHz - spec.pressEndHz) * Math.exp(-t / (spec.pressMs / 3500));
    phase += (TAU * f) / rate;
    x += Math.sin(phase) * Math.exp(-t / (spec.pressMs / 1000)) * (0.3 + spec.pressGain * 0.9) * (suppressed ? 0.3 : 1);
    // 5. Ausklang: Grollen, das langsam verschwindet
    rumble += low(300 + 1100 * Math.exp(-t / 0.2)) * (noise - rumble);
    if (!suppressed) x += rumble * (0.42 + size * 0.5) * Math.min(1, t / 0.03) * Math.exp(-t / (0.16 + size * 0.2));
    dry[i] = x;
  }
  // 4. Verschluss: Metall schlägt an, zwei unharmonische Eigentöne plus kurzes Rauschen
  if (bolt) {
    bolt.forEach((at, hit) => {
      const from = Math.round(at * rate);
      const f1 = spec.mechHz * (hit ? 0.62 : 0.5);
      for (let i = from; i < Math.min(n, from + Math.round(0.05 * rate)); i++) {
        const t = (i - from) / rate;
        const ring = Math.sin(TAU * f1 * t) * Math.exp(-t / 0.006) + 0.6 * Math.sin(TAU * f1 * 1.71 * t) * Math.exp(-t / 0.0035);
        const thud = Math.sin(TAU * 310 * t) * Math.exp(-t / 0.011);
        dry[i] += (ring + thud * 0.8 + (random() * 2 - 1) * 0.9 * Math.exp(-t / 0.0022)) * spec.mechGain * (suppressed ? 1.25 : 1.6);
      }
    });
  }
  // Rückwürfe: Boden sofort, dann Wände, jeder dumpfer als der vorige
  const out = dry.slice();
  const taps: [number, number, number][] = suppressed ? [[0.0062, 0.22, 2400]] : [[0.0062, 0.5, 5200], [0.019, 0.3, 3200], [0.037, 0.24, 2300], [0.071, 0.2, 1500], [0.128, 0.15, 1000], [0.214, 0.1, 750]];
  for (const [at, gain, hz] of taps) {
    const d = Math.round(at * (0.94 + random() * 0.12) * rate);
    const k = low(hz);
    let y = 0;
    for (let i = d; i < n; i++) {
      y += k * (dry[i - d] - y);
      out[i] += y * gain;
    }
  }
  // Sättigung wie bei einem Mikrofon am Limit: kräftig, ohne zu klirren
  const drive = suppressed ? 0.9 : 1.05 + size * 0.75;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    out[i] = Math.tanh(out[i] * drive) * Math.min(1, (seconds - t) / 0.08);
  }
  return out;
}

/**
 * Stromstoß der Betäubungswaffen (Web-Fassung): fallendes Surren, darüber ein Knistern im Takt der Funken. `power` 0,06…0,42 wie `pressGain`.
 */
export function renderStun(power: number, rate: number, random: () => number = Math.random): Float32Array {
  const size = Math.min(1, Math.max(0, (power - 0.06) / 0.36));
  const n = Math.round((0.16 + size * 0.2) * rate);
  const d = new Float32Array(n);
  const base = 1500 - size * 900;
  let phase = 0;
  let last = 0;
  let high = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const f = 130 + base * Math.exp(-t / (0.03 + size * 0.025));
    phase += (TAU * f) / rate;
    const hum = Math.sin(phase) + 0.45 * Math.sin(phase * 2.01) + 0.25 * Math.sin(phase * 3.02);
    const noise = random() * 2 - 1;
    high = 0.72 * (high + noise - last);
    last = noise;
    const spark = Math.max(0, Math.sin(TAU * (62 - size * 20) * t)) ** 6;
    const fade = Math.min(1, t / 0.0015) * Math.exp(-t / (0.055 + size * 0.07)) * Math.min(1, (n - i) / (0.02 * rate));
    d[i] = (hum * 0.55 + high * (0.35 + spark * 1.5)) * fade;
  }
  const top = d.reduce((m, x) => Math.max(m, Math.abs(x)), 0) || 1;
  for (let i = 0; i < n; i++) d[i] = (d[i] / top) * 0.9;
  return d;
}
