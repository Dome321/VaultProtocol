import { describe, expect, it } from 'vitest';
import { alarmLoop, loadingLoop, loudLoop, menuLoop, renderShot, sirenLoop, stealthLoop } from './loops';
import { WEAPON_SOUND } from './sound';

const peak = (d: Float32Array) => d.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
const energy = (d: Float32Array) => d.reduce((s, x) => s + x * x, 0);

describe('Schleifen und Schüsse', () => {
  it('Schleifen übersteuern nicht und haben keine hörbare Naht', () => {
    for (const make of [loadingLoop, menuLoop, stealthLoop, loudLoop, alarmLoop, sirenLoop]) {
      const d = make();
      expect(d.every(Number.isFinite), make.name).toBe(true);
      expect(peak(d), make.name).toBeLessThanOrEqual(0.86);
      expect(peak(d), make.name).toBeGreaterThan(0.5);
      // Der Sprung vom letzten zum ersten Wert ist nicht größer als sonst irgendwo in der Schleife
      let step = 0;
      for (let i = 1; i < d.length; i++) step = Math.max(step, Math.abs(d[i] - d[i - 1]));
      expect(Math.abs(d[0] - d[d.length - 1]), make.name).toBeLessThanOrEqual(step);
    }
  });

  it('schwere Waffen klingen länger, Schalldämpfer nimmt Energie weg', () => {
    const r = () => {
      let s = 7;
      return () => (s = (s * 16807) % 2147483647) / 2147483647;
    };
    const small = renderShot(WEAPON_SOUND.ppk, false, 48000, r());
    const big = renderShot(WEAPON_SOUND.m82, false, 48000, r());
    const quiet = renderShot(WEAPON_SOUND.ppk, true, 48000, r());
    expect(big.length).toBeGreaterThan(small.length);
    expect(energy(big)).toBeGreaterThan(energy(small));
    expect(energy(quiet)).toBeLessThan(energy(small) * 0.6);
    for (const d of [small, big, quiet]) expect(peak(d)).toBeLessThanOrEqual(1);
  });

  /** Anteil der Energie zwischen zwei Frequenzen (grobe Fourier-Abtastung). */
  const band = (d: Float32Array, rate: number, lo: number, hi: number): number => {
    const n = Math.min(d.length, 24000);
    let sum = 0;
    for (let f = lo; f < hi; f *= 1.06) {
      let re = 0;
      let im = 0;
      for (let i = 0; i < n; i++) {
        const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
        re += d[i] * w * Math.cos((2 * Math.PI * f * i) / rate);
        im += d[i] * w * Math.sin((2 * Math.PI * f * i) / rate);
      }
      sum += (re * re + im * im) / 1e4;
    }
    return sum;
  };

  it('Alarm sitzt in den gut hörbaren Mitten, heult durchgehend und pfeift nicht', () => {
    const d = alarmLoop();
    const mid = band(d, 24000, 500, 2400);
    expect(mid).toBeGreaterThan(band(d, 24000, 60, 400) * 5);
    expect(mid).toBeGreaterThan(band(d, 24000, 3500, 9000) * 5);
    const loudness = (a: number, b: number) => Math.sqrt(energy(d.slice(a * 24000, b * 24000)) / ((b - a) * 24000));
    for (let t = 0; t < 5.5; t += 0.5) expect(loudness(t, t + 0.5)).toBeGreaterThan(0.1);
  });

  it('Schuss: der Anschlag ist sofort da, danach klingt er lange und dumpf aus', () => {
    let s = 11;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (const id of ['k9', 'ak47', 'm82'] as const) {
      const spec = WEAPON_SOUND[id];
      const d = renderShot(spec, false, 48000, r);
      const at = d.findIndex((x) => Math.abs(x) > 0.6);
      expect(at / 48000, id).toBeLessThan(0.004);
      const rms = (a: number, b: number) => Math.sqrt(energy(d.slice(a * 48000, b * 48000)) / ((b - a) * 48000));
      expect(rms(0, 0.03), id).toBeGreaterThan(rms(0.3, 0.4) * 4);
      expect(rms(0.3, 0.4), id).toBeGreaterThan(0.003);
    }
  });
});
