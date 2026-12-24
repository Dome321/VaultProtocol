import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS } from './achievements';

describe('Erfolge bei Steam', () => {
  it('jeder hat beide Symbole und steht mit seiner Kennung in der Liste zum Eintragen', () => {
    const list = readFileSync('media/steam/ERFOLGE.md', 'utf8');
    for (const { id, name } of ACHIEVEMENTS) {
      expect(existsSync(`media/steam/erfolge/${id}.jpg`) && existsSync(`media/steam/erfolge/${id}_offen.jpg`), id).toBe(true);
      expect(list).toContain(`| \`${id.toUpperCase().replace(/[^A-Z0-9]/g, '_')}\` | \`${id}\` | ${name} |`);
    }
  });
});
