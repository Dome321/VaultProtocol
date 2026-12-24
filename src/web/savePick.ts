/** Welcher Spielstand gilt beim Start: der von diesem PC oder der aus der Steam-Cloud? Rein logisch, benutzt von `desktop/main.ts`. */
interface Facts { at: number; xp: number; valid: boolean }

function read(json: string | null): Facts {
  try {
    const s = JSON.parse(json ?? 'null') as { at?: unknown; items?: Record<string, string> } | null;
    if (!s || typeof s.at !== 'number' || !s.items) return { at: 0, xp: 0, valid: false };
    let xp = 0;
    try {
      xp = Number((JSON.parse(s.items['vaultprotocol.campaign'] ?? '{}') as { xp?: number }).xp) || 0;
    } catch { /* unlesbare Kampagne zählt als leer */ }
    return { at: s.at, xp, valid: true };
  } catch {
    return { at: 0, xp: 0, valid: false };
  }
}

export const savedAt = (json: string | null): number => read(json).at;

/**
 * `seen` = Zeitstempel des Cloud-Stands, den dieser PC zuletzt gelesen oder geschrieben hat.
 * Hat sich nur eine Seite geändert, gilt sie. Wurde auf beiden weitergespielt (etwa hier ohne Steam), gilt der weiter fortgeschrittene Stand,
 * nicht der jüngere: Ein frisch begonnenes Spiel darf keine 40 Stunden überschreiben. `lost` ist der verworfene Stand zum Aufheben.
 */
export function pickSave(local: string | null, cloud: string | null, seen: number, now: number): { save: string | null; lost: string | null } {
  const [l, c] = [read(local), read(cloud)];
  if (!c.valid) return { save: l.valid ? local : null, lost: null };
  if (!l.valid) return { save: cloud, lost: null };
  if (c.at === l.at || c.at === seen) return { save: local, lost: null };
  const both = l.at !== seen;
  if (both && (l.xp > c.xp || (l.xp === c.xp && l.at > c.at))) return { save: local, lost: cloud };
  // Der Stand muss auch gegen den im Fenster gespeicherten gewinnen: dort zählt der jüngere
  const save = c.at > l.at ? cloud : JSON.stringify({ ...(JSON.parse(cloud!) as object), at: now });
  return { save, lost: both ? local : null };
}
