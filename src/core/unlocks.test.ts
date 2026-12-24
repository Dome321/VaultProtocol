import { describe, expect, it } from 'vitest';
import { buyWeapon, checkout, newArsenal } from './arsenal';
import { buy, CONTRACTS, isMissionUnlocked, MISSIONS, newCampaign, SHOP_ITEMS, unlockHint } from './campaign';
import { buyPart, CHARACTER_ITEMS } from './character';
import { xpAt } from './level';
import { CONTRACT_LEVEL, LEVEL_GATE } from './levelgate';
import { nextGoal, unlockLevels, unlockNames, unlocksAt } from './unlocks';
import { plainBuild, WEAPONS } from './weapons';

const at = (level: number) => ({ ...newCampaign(), balance: 1e7, xp: xpAt(level) });

describe('Freischaltungen je Stufe', () => {
  it('jeder Eintrag gehört zu genau einem Gegenstand', () => {
    const ids = [...WEAPONS, ...SHOP_ITEMS, ...CHARACTER_ITEMS].map((x) => x.id as string);
    for (const id of Object.keys(LEVEL_GATE)) expect(ids.filter((x) => x === id), id).toHaveLength(1);
    for (const id of Object.keys(CONTRACT_LEVEL)) expect(CONTRACTS.some((m) => m.id === id), id).toBe(true);
    const listed = unlockLevels().flatMap((l) => unlocksAt(l));
    expect(listed).toHaveLength(Object.keys(LEVEL_GATE).length + Object.keys(CONTRACT_LEVEL).length);
  });

  it('Pflichtwerkzeug der Kampagne ist nie an eine Stufe gebunden', () => {
    for (const m of MISSIONS) for (const i of m.requiresItems ?? []) expect(LEVEL_GATE[i], `${m.id}: ${i}`).toBeUndefined();
  });

  it('die ersten 18 Stufen bringen alle etwas Neues', () => {
    for (let l = 2; l <= 18; l++) expect(unlocksAt(l).length, `Stufe ${l}`).toBeGreaterThan(0);
  });

  it('Kaufen geht erst ab der Stufe, das Geld bleibt vorher unangetastet', () => {
    const low = at(5);
    expect(buyWeapon(low, low.arsenal, 'wespe')).toBe('locked');
    expect(checkout(low, low.arsenal, [plainBuild('wespe')])).toBe('locked');
    expect(buyPart(low, low.character, 'gold')).toBe('locked');
    expect(buy({ ...low, xp: 0 }, 'emp')).toBe('locked');
    expect(low.balance).toBe(1e7);
    const high = at(6);
    expect(buyWeapon(high, high.arsenal, 'wespe')).toBe('ok');
  });

  it('Gekauftes bleibt auch ohne Stufe nutzbar', () => {
    const s = at(1);
    s.arsenal = { ...newArsenal(), weapons: { ...newArsenal().weapons, wespe: { ...newArsenal().weapons.k9! } } };
    expect(checkout(s, s.arsenal, [{ ...plainBuild('wespe'), attachments: { muzzle: 'suppressor' } }])).toBe('ok');
  });

  it('Sonderaufträge öffnen sich über Stufe oder Mission', () => {
    expect(isMissionUnlocked(at(3), 's07-stadtbank')).toBe(false);
    expect(unlockHint(at(3), 's07-stadtbank')).toContain('Stufe 4');
    expect(isMissionUnlocked(at(4), 's07-stadtbank')).toBe(true);
    const s = at(1);
    s.missions['m01-lindenhof'] = { completed: true, bestRank: 'B', bestLoot: 1, ghost: false, attempts: 1, bestTime: 1 };
    expect(isMissionUnlocked(s, 's07-stadtbank')).toBe(true);
  });

  it('nennt das nächste Ziel', () => {
    expect(nextGoal(100)).toMatchObject({ level: 2, missing: 50 });
    expect(unlockNames(nextGoal(100)!.unlocks)).toContain('Kante 17');
    expect(nextGoal(xpAt(50))).toBeNull();
  });
});
