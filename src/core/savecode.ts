import { deserialize, isLegacySave, serialize, type CampaignState } from './campaign';
import { hashSeed } from './math';

/**
 * Spielstand als Text zum Sichern/Übertragen: `VP1.<Base64-JSON>.<Prüfsumme>`.
 * Die Prüfsumme erkennt Tippfehler und abgeschnittene Codes (kein Schutz gegen absichtliches Ändern).
 */
const PREFIX = 'VP1';

export type ImportResult =
  | { ok: true; state: CampaignState }
  | { ok: false; reason: 'format' | 'checksum' | 'data' | 'legacy' };

export function exportCode(s: CampaignState): string {
  const json = serialize(s);
  return `${PREFIX}.${toBase64(json)}.${checksum(json)}`;
}

export function importCode(code: string): ImportResult {
  const parts = code.trim().replace(/\s+/g, '').split('.');
  if (parts.length !== 3 || parts[0] !== PREFIX || !parts[1] || !parts[2]) return { ok: false, reason: 'format' };
  let json: string;
  try {
    json = fromBase64(parts[1]);
  } catch {
    return { ok: false, reason: 'format' };
  }
  if (checksum(json) !== parts[2]) return { ok: false, reason: 'checksum' };
  try {
    const raw = JSON.parse(json) as unknown;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || typeof (raw as { balance?: unknown }).balance !== 'number')
      return { ok: false, reason: 'data' };
  } catch {
    return { ok: false, reason: 'data' };
  }
  if (isLegacySave(json)) return { ok: false, reason: 'legacy' };
  return { ok: true, state: deserialize(json) };
}

/** Deutsche Fehlermeldung für die UI. */
export function importErrorText(reason: 'format' | 'checksum' | 'data' | 'legacy'): string {
  return {
    format: 'Das ist kein gültiger Spielstand-Code.',
    checksum: 'Der Code ist beschädigt oder unvollständig – bitte vollständig kopieren.',
    legacy: 'Dieser Spielstand stammt aus der Zeit vor dem neuen Geldsystem und kann nicht mehr geladen werden.',
    data: 'Der Code enthält keinen lesbaren Spielstand.',
  }[reason];
}

const checksum = (json: string) => (hashSeed(json) >>> 0).toString(36);

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function fromBase64(b64: string): string {
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}
