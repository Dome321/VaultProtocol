import { desktop } from '../desktop';
import { isLoopback } from './address';
import type { FoundGame } from './gamelist';

/** Spielsuche im Browser: fragt den eigenen Server, was im Heimnetz läuft. */
export class GameSearch {
  games: FoundGame[] = [];
  /** null = noch keine Antwort, false = dieser Server kann nicht suchen (Entwicklungsserver, alte Fassung). */
  works: boolean | null = null;
  private build = '';
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(private readonly onChange: () => void) {}

  start(): void {
    if (this.timer !== undefined) return;
    void this.poll();
    this.timer = setInterval(() => void this.poll(), 1500);
  }

  stop(): void {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  private async poll(): Promise<void> {
    const before = JSON.stringify([this.works, this.games]);
    try {
      const r = (await (await fetch('/games.json', { cache: 'no-store' })).json()) as { build: string; games: FoundGame[] };
      this.build = r.build;
      this.games = r.games;
      this.works = true;
    } catch {
      this.games = [];
      this.works = false;
    }
    if (JSON.stringify([this.works, this.games]) !== before) this.onChange();
  }

  sameVersion(g: FoundGame): boolean {
    return g.build === this.build;
  }

  /** Im eigenen Programm gibt es keinen Wechsel auf die Fassung des Gastgebers: dort müssen beide gleich sein. */
  canJoin(g: FoundGame): boolean {
    return !desktop || this.sameVersion(g);
  }

  /**
   * Adresse zum Beitreten. Mit gleicher Fassung bleibt man auf dem eigenen Server (eigener Spielstand, eigene Waffen)
   * und verbindet sich nur mit dem Gastgeber. Sonst kommt das Spiel komplett vom Gastgeber, damit beide dasselbe rechnen.
   */
  joinUrl(g: FoundGame): string {
    const host = `${g.address}:${g.port}`;
    return this.sameVersion(g) && isLoopback(location.hostname) ? `${location.origin}${location.pathname}?koop&server=${host}` : `http://${host}/?koop`;
  }
}
