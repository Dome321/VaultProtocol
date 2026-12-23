import { describe, expect, it } from 'vitest';
import { isLoopback, joinUrlFrom, sortLanAddresses } from './address';

describe('Koop-Adressen', () => {
  it('versteht IP, IP mit Port und ganze Adresse', () => {
    const want = 'http://192.168.1.23:8080/?koop';
    for (const s of ['192.168.1.23', ' 192.168.1.23:8080 ', 'http://192.168.1.23:8080/?koop', '192.168.1.23:8080/?koop']) {
      expect(joinUrlFrom(s)).toBe(want);
    }
    expect(joinUrlFrom('192.168.1.23:9000')).toBe('http://192.168.1.23:9000/?koop');
  });

  it('lehnt Unbrauchbares ab', () => {
    for (const s of ['', '  ', '8080', 'javascript://x', 'https://192.168.1.2', 'a b', 'user:pw@192.168.1.2', '999.1.1.1']) {
      expect(joinUrlFrom(s)).toBeNull();
    }
  });

  it('erkennt den eigenen Rechner', () => {
    expect(isLoopback('localhost')).toBe(true);
    expect(isLoopback('127.0.0.1')).toBe(true);
    expect(isLoopback('192.168.1.6')).toBe(false);
  });

  it('stellt das WLAN vor virtuelle Adapter und lässt 169.254 weg', () => {
    expect(sortLanAddresses([
      { name: 'VMware Network Adapter VMnet8', address: '192.168.40.1' },
      { name: 'Ethernet', address: '169.254.55.35' },
      { name: 'Tailscale', address: '100.64.0.1' },
      { name: 'WLAN', address: '192.168.1.6' },
    ])).toEqual(['192.168.1.6', '192.168.40.1', '100.64.0.1']);
  });
});
