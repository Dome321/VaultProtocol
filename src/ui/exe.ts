/**
 * Verbindung zu VaultProtocol.exe (`scripts/start/Starter.cs`). Das Startprogramm öffnet das Spiel mit `?exe` und deckt den Bildschirm
 * mit dem Titelbild ab, bis hier alles geladen ist. Der Weg führt über den eigenen Server auf diesem PC.
 */
const KEY = 'vp.exe';

function detect(): boolean {
  if (typeof location === 'undefined' || typeof sessionStorage === 'undefined') return false;
  const query = new URLSearchParams(location.search);
  if (query.has('exe')) {
    sessionStorage.setItem(KEY, '1');
    query.delete('exe');
    history.replaceState(null, '', location.pathname + (query.size ? `?${query}` : ''));
  }
  return sessionStorage.getItem(KEY) !== null;
}

/** Läuft das Spiel im Fenster der EXE? */
export const inExe = detect();
let finished = !inExe || sessionStorage.getItem(KEY) === 'bereit';

const tell = (path: string) => void fetch(path, { method: 'post', keepalive: true }).catch(() => undefined);

/** Fortschritt des allerersten Ladens (0 bis 1). Bei 1 blendet das Startprogramm sein Bild aus. */
export function reportStart(part: number): void {
  if (finished) return;
  if (part >= 1) {
    finished = true;
    sessionStorage.setItem(KEY, 'bereit');
  }
  tell(`/start?${part.toFixed(3)}`);
}

/** Spiel und Server beenden. */
export const quitExe = (): void => tell('/quit');
