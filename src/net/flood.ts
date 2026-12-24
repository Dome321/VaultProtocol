/** Nachrichten je Sekunde und Vorrat, bevor eine Verbindung als Flut getrennt wird. */
const MESSAGE_RATE = 400;
const MESSAGE_BURST = 4000;

/** Normal sind rund 70 Nachrichten je Sekunde; der Vorrat reicht für einen aufgestauten WLAN-Aussetzer. */
export class FloodGate {
  private budget = MESSAGE_BURST;
  private last: number | null = null;

  /** false = zu viel, Verbindung trennen. */
  pass(now: number): boolean {
    this.budget = Math.min(MESSAGE_BURST, this.budget + ((now - (this.last ?? now)) / 1000) * MESSAGE_RATE);
    this.last = now;
    return --this.budget >= 0;
  }
}
