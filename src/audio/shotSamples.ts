import type { GunId } from '../core/weaponCatalog';

/** Echte Schussaufnahmen (CC0, siehe shots/QUELLE.md). Fehlt eine Datei, spielt sound.ts den berechneten Schuss. */
export type ShotSource =
  | 'ar15' | 'ak47' | 'm1911' | 'ppq' | 'bersa' | 'smith' | 'smg45' | 'ppsh' | 'pump' | 'nova' | 'sks' | 'mosin' | 'arisaka' | 'tikka' | 'springfield';

export const SHOT_TAKES = 3;

/** Aufnahme und Abspieltempo je Waffe: gleiches Modell oder Kaliber, größere Kaliber langsamer und damit tiefer. */
export const SHOT_SAMPLE: Record<GunId, { source: ShotSource; rate: number }> = {
  ppk: { source: 'bersa', rate: 1.05 },
  k9: { source: 'ppq', rate: 1 },
  glock17: { source: 'ppq', rate: 1.05 },
  p226: { source: 'ppq', rate: 0.95 },
  m92: { source: 'ppq', rate: 0.91 },
  m1911: { source: 'm1911', rate: 1 },
  bruno: { source: 'smith', rate: 0.88 },
  deagle: { source: 'm1911', rate: 0.8 },
  kolibri: { source: 'bersa', rate: 1.16 },
  uzi: { source: 'smg45', rate: 0.96 },
  wespe: { source: 'ppsh', rate: 1 },
  mp5: { source: 'smg45', rate: 1.07 },
  p90: { source: 'ar15', rate: 1.2 },
  hammer: { source: 'pump', rate: 1 },
  spas12: { source: 'nova', rate: 0.96 },
  falke: { source: 'sks', rate: 1.05 },
  m4a1: { source: 'ar15', rate: 1 },
  aug: { source: 'ar15', rate: 1.07 },
  ak47: { source: 'ak47', rate: 1 },
  m249: { source: 'ar15', rate: 0.9 },
  ambos: { source: 'sks', rate: 0.92 },
  svd: { source: 'mosin', rate: 1 },
  nadel: { source: 'arisaka', rate: 1 },
  awm: { source: 'tikka', rate: 0.9 },
  m82: { source: 'springfield', rate: 0.74 },
};

/**
 * Klangfarbe je Waffe: [Druck unter 160 Hz in dB, Mitte in Hz, Mitte in dB, Biss über 3,8 kHz in dB].
 * Kurzer Lauf = heller Knall, großes Kaliber = viel Druck, 5,7 und 5,56 mm = scharfer Überschallknall.
 */
export const SHOT_VOICE: Record<GunId, readonly [number, number, number, number]> = {
  ppk: [-5, 1500, 3, 2], k9: [0, 900, 1, 0], glock17: [-1, 1250, 3, 1.5], p226: [2, 720, 3, -1], m92: [1, 1050, 2.5, 2.5], m1911: [4, 480, 3, -2.5],
  bruno: [5, 620, 4, 1], deagle: [8, 380, 4, 2], kolibri: [-4, 1900, 4, 3], uzi: [2, 560, 4, -3], wespe: [-2, 1400, 4, 1], mp5: [0, 830, 4, -2], p90: [-4, 2300, 5, 3],
  hammer: [6, 420, 3, -1], spas12: [7, 300, 4, 1.5], falke: [2, 980, 3, 1], m4a1: [0, 1700, 3, 2], aug: [1, 1150, 4, 0], ak47: [5, 520, 4, 0.5],
  m249: [3, 900, 3, 3], ambos: [7, 440, 4, 1], svd: [4, 760, 3, 3], nadel: [1, 1300, 4, 3.5], awm: [7, 560, 3, 3], m82: [11, 260, 5, 1],
};

const FILES = import.meta.glob<string>('./shots/*.mp3', { eager: true, query: '?url', import: 'default' });

/** Adresse einer Aufnahme, `take` 0…2. */
export const shotUrl = (source: ShotSource, take: number): string | undefined => FILES[`./shots/${source}_${take + 1}.mp3`];

const decoded = new Map<string, AudioBuffer>();
const loading = new Map<string, Promise<void>>();

/** Lädt und entpackt die Aufnahmen dieser Waffen. Braucht keinen laufenden Ton, geht also schon im Ladebild. */
export async function loadShots(weapons: readonly string[]): Promise<void> {
  if (typeof OfflineAudioContext === 'undefined') return;
  const jobs: Promise<void>[] = [];
  for (const source of new Set(weapons.filter((w): w is GunId => w in SHOT_SAMPLE).map((w) => SHOT_SAMPLE[w].source))) {
    for (let take = 0; take < SHOT_TAKES; take++) {
      const url = shotUrl(source, take);
      if (!url) continue;
      let job = loading.get(url);
      if (!job) {
        job = fetch(url)
          .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status}`))))
          .then((data) => new OfflineAudioContext(1, 1, 44100).decodeAudioData(data))
          .then((b) => void decoded.set(url, trimStart(b)))
          .catch(() => void loading.delete(url)); // später erneut versuchen, bis dahin der berechnete Schuss
        loading.set(url, job);
      }
      jobs.push(job);
    }
  }
  await Promise.all(jobs);
}

/** MP3 hat vorn bis zu 50 ms Stille: weg damit, sonst hinkt der Knall dem Abzug hinterher. */
function trimStart(b: AudioBuffer): AudioBuffer {
  const from = leadIn(b.getChannelData(0));
  if (from === 0) return b;
  const out = new AudioBuffer({ length: b.length - from, sampleRate: b.sampleRate, numberOfChannels: 1 });
  out.copyToChannel(b.getChannelData(0).subarray(from), 0);
  return out;
}

export function leadIn(d: Float32Array): number {
  let i = 0;
  while (i < d.length && Math.abs(d[i]) < 0.06) i++;
  return i === d.length ? 0 : Math.max(0, i - 20);
}

/** Zufällige Aufnahme für diese Waffe; null = noch nicht geladen. */
export function shotSample(weapon: string | undefined, pick = Math.random()): { buffer: AudioBuffer; rate: number } | null {
  const s = SHOT_SAMPLE[weapon as GunId] ?? SHOT_SAMPLE.k9;
  const url = shotUrl(s.source, Math.min(SHOT_TAKES - 1, Math.floor(pick * SHOT_TAKES)));
  const buffer = url ? decoded.get(url) : undefined;
  return buffer ? { buffer, rate: s.rate } : null;
}
