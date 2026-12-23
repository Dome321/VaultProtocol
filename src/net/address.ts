/** Adressen für den Koop-Beitritt: Eingaben der Spieler deuten und LAN-Adressen sortieren. Rein logisch. */

export const KOOP_PORT = 8080;

/**
 * Macht aus dem, was Spieler eintippen („192.168.1.23“, „192.168.1.23:8080“, ganze Adresse), die Beitritts-URL.
 * null = keine brauchbare Adresse.
 */
export function joinUrlFrom(input: string): string | null {
  const text = input.trim();
  if (!text || /\s/.test(text)) return null;
  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text);
  if (hasScheme && !/^http:\/\//i.test(text)) return null;
  try {
    const url = new URL(hasScheme ? text : `http://${text}`);
    if (!url.hostname || url.username || url.password) return null;
    // nackte Zahl („8080“) wäre sonst eine gültige IPv4-Kurzform
    if (!hasScheme && /^\d+$/.test(text)) return null;
    return `http://${url.hostname}:${url.port || KOOP_PORT}/?koop`;
  } catch {
    return null;
  }
}

/** Läuft die Seite auf dem eigenen Rechner? Dann ist sie für Mitspieler so nicht erreichbar. */
export function isLoopback(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '[::1]' || hostname.startsWith('127.');
}

/** Adresse aus dem eigenen Netz oder vom eigenen Rechner (IPv4 und IPv6)? */
export function isPrivateAddress(address: string): boolean {
  const a = address.toLowerCase().replace(/^::ffff:(?=\d+\.)/, '');
  if (/^\d+\.\d+\.\d+\.\d+$/.test(a)) {
    const [x, y] = a.split('.').map(Number);
    return x === 10 || x === 127 || (x === 192 && y === 168) || (x === 172 && y >= 16 && y <= 31) || (x === 169 && y === 254);
  }
  return a === '::1' || /^fe[89ab][0-9a-f]:/.test(a) || /^f[cd][0-9a-f]{2}:/.test(a);
}

const VIRTUAL = /vmware|virtualbox|vethernet|hyper-v|wsl|docker|tailscale|zerotier|vpn|loopback/i;

/** Brauchbare LAN-Adressen, wahrscheinlichste zuerst (virtuelle Adapter hinten, 169.254.x.x entfällt). */
export function sortLanAddresses(list: readonly { name: string; address: string }[]): string[] {
  const rank = (a: { name: string; address: string }): number =>
    (VIRTUAL.test(a.name) ? 10 : 0) + (a.address.startsWith('192.168.') ? 0 : a.address.startsWith('10.') ? 1 : 2);
  return list
    .filter((a) => !a.address.startsWith('169.254.'))
    .map((a, i) => ({ a, i }))
    .sort((x, y) => rank(x.a) - rank(y.a) || x.i - y.i)
    .map((x) => x.a.address);
}
