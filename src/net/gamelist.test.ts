import { describe, expect, it } from 'vitest';
import { broadcastAddress, GAME_TTL, GameList, parsePacket, type DiscoveryPacket } from './gamelist';

const game = (over = {}): DiscoveryPacket => ({ vp: 1, t: 'game', game: { id: 'a', host: 'Max', players: 2, max: 4, mission: 'm01-lindenhof', running: false, locked: false, build: 'x', port: 8080, ...over } });

describe('Spielsuche', () => {
  it('zeigt fremde Spiele, nie das eigene, und vergisst stumme', () => {
    const l = new GameList('ich');
    l.receive(game(), '192.168.1.5', 0);
    l.receive(game({ id: 'ich' }), '192.168.1.9', 0);
    expect(l.list(100)).toMatchObject([{ host: 'Max', players: 2, address: '192.168.1.5' }]);
    expect(l.list(GAME_TTL + 1)).toEqual([]);
  });

  it('ein Server mit zwei Netzwerkkarten steht nur einmal da, volle und laufende hinten', () => {
    const l = new GameList('ich');
    l.receive(game({ host: 'Anna', id: 'voll', players: 4 }), '192.168.1.4', 0);
    l.receive(game({ host: 'Ben', id: 'läuft', running: true }), '192.168.1.6', 0);
    l.receive(game(), '192.168.1.5', 0);
    l.receive(game(), '10.0.0.5', 1);
    expect(l.list(2).map((g) => g.host)).toEqual(['Max', 'Ben', 'Anna']);
    expect(l.list(2)[0].address).toBe('192.168.1.5');
  });

  it('meldet sich ein Server ab, verschwindet er sofort – aber nur von seiner Adresse', () => {
    const l = new GameList('ich');
    l.receive(game(), '192.168.1.5', 0);
    l.receive({ vp: 1, t: 'gone', id: 'a' }, '192.168.1.66', 1);
    expect(l.list(2)).toHaveLength(1);
    l.receive({ vp: 1, t: 'gone', id: 'a' }, '192.168.1.5', 1);
    expect(l.list(2)).toHaveLength(0);
  });

  it('verwirft Müll und Adressen aus dem Internet', () => {
    for (const s of ['', '{', 'null', '{"vp":2,"t":"ask"}', '{"vp":1,"t":"game","game":{"id":"a","players":-1,"max":4,"port":80}}', 'x'.repeat(2000)]) expect(parsePacket(s)).toBeNull();
    const p = parsePacket(JSON.stringify(game({ host: 'A'.repeat(99) + '\n' })))!;
    expect(p.t === 'game' && p.game.host.length).toBe(20);
    const l = new GameList('ich');
    l.receive(game(), '8.8.8.8', 0);
    expect(l.list(1)).toEqual([]);
  });

  it('berechnet die Rundruf-Adresse', () => {
    expect(broadcastAddress('192.168.1.23', '255.255.255.0')).toBe('192.168.1.255');
    expect(broadcastAddress('10.4.7.9', '255.255.252.0')).toBe('10.4.7.255');
  });
});
