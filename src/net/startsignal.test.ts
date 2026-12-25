import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startHost, type GameHost } from '../../server/host';

describe('Meldungen des Spiels an VaultProtocol.exe', () => {
  let host: GameHost;
  const heard: string[] = [];
  const url = (path: string) => `http://127.0.0.1:${host.port}${path}`;
  beforeAll(async () => {
    const root = mkdtempSync(join(tmpdir(), 'vault-'));
    writeFileSync(join(root, 'index.html'), '<title>Vault</title>');
    host = await startHost({ root, port: 0, bans: join(root, 'gesperrt.json'), signal: (what, value) => heard.push(`${what} ${value}`) });
  });
  afterAll(() => host.close());

  it('nimmt Fortschritt und Beenden von der eigenen Seite an', async () => {
    const mine = { method: 'POST', headers: { Origin: `http://127.0.0.1:${host.port}` } };
    expect((await fetch(url('/start?0.420'), mine)).status).toBe(204);
    expect((await fetch(url('/quit'), mine)).status).toBe(204);
    expect(heard).toEqual(['start 0.420', 'quit ']);
  });

  it('weist fremde Webseiten und Anfragen ohne Herkunft ab', async () => {
    heard.length = 0;
    expect((await fetch(url('/quit'), { method: 'POST', headers: { Origin: 'https://example.com' } })).status).toBe(403);
    expect((await fetch(url('/quit'), { method: 'POST' })).status).toBe(403);
    expect((await fetch(url('/quit'))).status).toBe(200); // Aufruf im Browser: nur die Startseite
    expect(heard).toEqual([]);
  });
});
