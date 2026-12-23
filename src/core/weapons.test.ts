import { describe, expect, it } from 'vitest';
import { GREYBOX_MISSION } from '../levels/greybox';
import {
  applyOwned, buyAttachment, buyMutation, buySkin, buyWeapon, cartFor, cartTotal, checkout, equippedBuilds, leaveHome, newArsenal, sanitizeArsenal, selectSkin, takeAlong, toggleAttachment, toggleMutation,
} from './arsenal';
import { PlayerState, SWITCH_TIME } from './combat';
import { HeistSession, type HeistEvent, type PlayerFrameInput } from './heist';
import { normalize, sub, vec3, type Vec3 } from './math';
import {
  ATTACHMENTS, attachmentsFor, isMelee, MAX_GUNS, plainBuild, resolveWeapon, sanitizeBuild, sanitizeBuilds, skinsFor, WEAPONS, weaponRatings, type WeaponBuild, type WeaponId,
} from './weapons';

const DT = 1 / 60;
const build = (id: WeaponId, over: Partial<WeaponBuild> = {}): WeaponBuild => ({ ...plainBuild(id), ...over });
const mutant = (id: WeaponId) => build(id, { mutated: true });

describe('Waffenkatalog', () => {
  it('25 Schusswaffen und fünf Messer mit über 30 Tarnungen, teurer Mutation und passenden Aufsätzen', () => {
    expect(WEAPONS.filter((w) => !isMelee(w.id)).length).toBe(25);
    expect(WEAPONS.filter((w) => isMelee(w.id)).length).toBe(5);
    expect(new Set(WEAPONS.map((w) => w.id)).size).toBe(WEAPONS.length);
    for (const w of WEAPONS) {
      const skins = skinsFor(w.id);
      expect(skins.length, w.id).toBeGreaterThanOrEqual(30);
      expect(new Set(skins.map((s) => s.id)).size, w.id).toBe(skins.length);
      expect(w.mutation.price, w.id).toBeGreaterThanOrEqual(400000);
      for (const slot of w.slots) expect(attachmentsFor(w.id).filter((a) => a.slot === slot).length, `${w.id}/${slot}`).toBeGreaterThanOrEqual(2);
      if (!isMelee(w.id)) for (const slot of ['sight', 'muzzle', 'barrel', 'magazine', 'grip', 'rail'] as const) expect(w.slots, w.id).toContain(slot);
    }
    // jede Mutation wirkt anders oder deutlich anders stark
    for (const melee of [true, false]) {
      const effects = WEAPONS.filter((w) => isMelee(w.id) === melee).map((w) => JSON.stringify(w.mutation.effect));
      expect(new Set(effects).size).toBe(effects.length);
    }
  });

  it('starke Fernrohre passen nie an Pistolen, jeder Aufsatz hat Vor- und Nachteil', () => {
    for (const id of ['k9', 'bruno', 'kolibri'] as const) expect(attachmentsFor(id).some((a) => (a.mods.zoom ?? 1) > 2)).toBe(false);
    expect(attachmentsFor('nadel').map((a) => a.id)).toContain('scope6');
    for (const a of ATTACHMENTS) {
      expect(a.pro.length && a.con.length, a.id).toBeTruthy();
      const m = a.mods;
      const good = [(m.interval ?? 1) < 1, (m.takedown ?? 1) < 1, (m.damage ?? 1) > 1, (m.magazine ?? 1) > 1, (m.reloadTime ?? 1) < 1, (m.spread ?? 1) < 1, (m.aimFactor ?? 1) < 1, (m.range ?? 1) > 1, (m.noiseRadius ?? 1) < 1, (m.mobility ?? 1) > 1];
      const bad = [(m.interval ?? 1) > 1, (m.damage ?? 1) < 1, (m.magazine ?? 1) < 1, (m.reloadTime ?? 1) > 1, (m.spread ?? 1) > 1, (m.aimFactor ?? 1) > 1, (m.range ?? 1) < 1, (m.noiseRadius ?? 1) > 1, (m.mobility ?? 1) < 1];
      expect(good.some(Boolean), `${a.id} Vorteil`).toBe(true);
      expect(bad.some(Boolean), `${a.id} Nachteil`).toBe(true);
    }
  });

  it('Aufsätze verändern die Werte, unpassende zählen nicht', () => {
    const plain = resolveWeapon(build('falke'));
    const quiet = resolveWeapon(build('falke', { attachments: { muzzle: 'suppressor', magazine: 'drum', sight: 'scope3' } }));
    expect(quiet.noiseRadius).toBeLessThan(plain.noiseRadius / 4);
    expect(quiet.damage).toBeLessThan(plain.damage);
    expect(quiet.magazine).toBe(66);
    expect(quiet.zoom).toBe(3);
    expect(quiet.mobility!).toBeLessThan(plain.mobility!);
    expect(resolveWeapon(build('k9', { attachments: { sight: 'scope6' } }))).toEqual(resolveWeapon(build('k9')));
    for (const w of WEAPONS) for (const v of Object.values(weaponRatings(resolveWeapon(build(w.id))))) expect(v >= 0 && v <= 100, w.id).toBe(true);
  });

  it('Daten aus dem Netz werden bereinigt', () => {
    expect(sanitizeBuild({ id: 'raketenwerfer' })).toBeNull();
    expect(sanitizeBuild({ id: 'k9', attachments: { sight: 'scope6', muzzle: 'suppressor', x: 1 }, skin: 'fremd', mutated: 'ja', reticle: { shape: 'herz', color: 1, size: 2 } })).toEqual({ id: 'k9', attachments: { muzzle: 'suppressor' }, skin: null, mutated: false });
    expect(sanitizeBuilds('kaputt').map((b) => b.id)).toEqual(['k9']);
    expect(sanitizeBuild({ ...build('k9'), reticle: { shape: 'x', color: 2, size: 3 } })?.reticle).toEqual({ shape: 'x', color: 2, size: 3 });
    // höchstens vier Schusswaffen und ein Messer, nichts doppelt, Hauptwaffen zuerst
    const many = [build('bruno'), build('butterfly'), build('falke'), build('falke'), build('ambos'), build('kolibri'), build('ak47'), build('karambit')];
    expect(sanitizeBuilds(many).map((b) => b.id)).toEqual(['falke', 'ambos', 'bruno', 'kolibri', 'butterfly']);
  });
});

describe('Waffenkammer', () => {
  it('kaufen, anbauen, Skin und Mutation; ohne Geld oder Besitz passiert nichts', () => {
    const a = newArsenal();
    const w = { balance: 150000 };
    expect(buyWeapon(w, a, 'falke')).toBe('ok');
    expect(w.balance).toBe(30000);
    expect(buyWeapon(w, a, 'falke')).toBe('alreadyOwned');
    expect(buyWeapon(w, a, 'nadel')).toBe('insufficientFunds');
    expect(buyAttachment(w, a, 'nadel', 'scope6')).toBe('notOwned');
    expect(buyAttachment(w, a, 'falke', 'scope6')).toBe('doesNotFit');
    expect(buyAttachment(w, a, 'falke', 'scope3', 0.5)).toBe('ok');
    expect(w.balance).toBe(21000);
    expect(buySkin(w, a, 'falke', 'feldgruen')).toBe('ok');
    expect(buyMutation(w, a, 'falke')).toBe('insufficientFunds');
    expect(w.balance).toBe(17000);
    expect(equippedBuilds(a)).toEqual([{ id: 'falke', attachments: { sight: 'scope3' }, skin: 'feldgruen', mutated: false }, plainBuild('k9')]);
    expect(toggleAttachment(a, 'falke', 'scope3')).toBe(true);
    expect(equippedBuilds(a)[0].attachments).toEqual({});
    expect(selectSkin(a, 'falke', 'supernova')).toBe(false);
    w.balance = 900000;
    expect(buyMutation(w, a, 'falke')).toBe('ok');
    expect(equippedBuilds(a)[0].mutated).toBe(true);
    toggleMutation(a, 'falke');
    expect(equippedBuilds(a)[0].mutated).toBe(false);
  });

  it('Spielstand: Hin und zurück, Müll fällt weg, die K9 bleibt immer', () => {
    const a = newArsenal();
    const w = { balance: 1e7 };
    buyWeapon(w, a, 'wespe');
    buyAttachment(w, a, 'wespe', 'drum');
    buySkin(w, a, 'wespe', 'giftnest');
    buyMutation(w, a, 'wespe');
    buyWeapon(w, a, 'bruno');
    expect(sanitizeArsenal(JSON.parse(JSON.stringify(a)))).toEqual(a);
    expect(sanitizeArsenal(null)).toEqual(newArsenal());
    expect(sanitizeArsenal({ weapons: { laser: {}, falke: 7 }, primary: 'falke', sidearm: 'wespe' })).toEqual(newArsenal());
    expect(takeAlong(a, 'ambos')).toBe('notOwned');
  });

  it('alter Spielstand mit Haupt- und Seitenwaffe wird übernommen, Schalldämpfer sitzt jetzt an der Mündung', () => {
    const a = sanitizeArsenal({
      weapons: { k9: {}, falke: { attachments: ['suppressor', 'laser', 'vertgrip'], fitted: { barrel: 'suppressor', grip: 'laser' }, skins: ['supernova'], skin: 'supernova', mutation: true } },
      primary: 'falke', sidearm: 'k9',
    });
    expect(a.carry).toEqual(['falke', 'k9']);
    expect(a.weapons.falke?.fitted).toEqual({ muzzle: 'suppressor', rail: 'laser' });
    expect(equippedBuilds(a)[0]).toMatchObject({ skin: 'supernova', mutated: true });
  });

  it('bis zu vier Schusswaffen und ein Messer mitnehmen', () => {
    const a = newArsenal();
    const w = { balance: 1e8 };
    for (const id of ['glock17', 'ak47', 'awm', 'mp5', 'butterfly', 'karambit']) expect(buyWeapon(w, a, id)).toBe('ok');
    expect(a.carry).toEqual(['ak47', 'awm', 'k9', 'glock17']);
    expect(a.carry.length).toBe(MAX_GUNS);
    expect(a.melee).toBe('butterfly');
    expect(takeAlong(a, 'mp5')).toBe('full');
    expect(leaveHome(a, 'k9')).toBe(true);
    expect(takeAlong(a, 'mp5')).toBe('ok');
    expect(takeAlong(a, 'karambit')).toBe('ok');
    expect(equippedBuilds(a).map((b) => b.id)).toEqual(['ak47', 'awm', 'mp5', 'glock17', 'karambit']);
    for (const id of ['ak47', 'awm', 'mp5']) expect(leaveHome(a, id)).toBe(true);
    expect(leaveHome(a, 'glock17'), 'eine Schusswaffe bleibt').toBe(false);
    expect(leaveHome(a, 'karambit')).toBe(true);
    expect(a.melee).toBeNull();
  });

  it('Warenkorb: alles Fehlende auf einmal kaufen und anbauen, sonst nichts', () => {
    const a = newArsenal();
    const w = { balance: 100000 };
    const wish = build('ak47', { attachments: { sight: 'scope3', muzzle: 'suppressor' }, skin: 'u-duene', reticle: { shape: 'chevron', color: 1, size: 2 } });
    const pistol = build('k9', { attachments: { sight: 'reflex' } });
    const cart = cartFor(a, [wish, pistol], 0.5);
    expect(cart.map((i) => [i.weapon, i.kind, i.price])).toEqual([
      ['ak47', 'weapon', 105000], ['ak47', 'attachment', 9000], ['ak47', 'attachment', 7000], ['ak47', 'skin', 3000], ['k9', 'attachment', 3000],
    ]);
    expect(cartTotal(cart)).toBe(127000);
    const before = JSON.stringify(a);
    expect(checkout(w, a, [wish, pistol], 0.5)).toBe('insufficientFunds');
    expect(JSON.stringify(a)).toBe(before);
    w.balance = 127000;
    expect(checkout(w, a, [wish, pistol], 0.5)).toBe('ok');
    expect(w.balance).toBe(0);
    expect(equippedBuilds(a)).toEqual([wish, pistol]);
    expect(cartFor(a, [wish, pistol])).toEqual([]);
    // Umbauen mit Eigenem ist frei, Fremdes bleibt weg
    applyOwned(a, build('ak47', { attachments: { muzzle: 'suppressor', magazine: 'drum' }, skin: 'u-magma' }));
    expect(equippedBuilds(a)[0]).toMatchObject({ attachments: { muzzle: 'suppressor' }, skin: 'u-duene' });
    expect(equippedBuilds(a)[0].attachments.magazine).toBeUndefined();
  });
});

describe('Waffen im Einsatz', () => {
  const los = () => true;
  const guardAt = (s: HeistSession, i: number, p: Vec3) => {
    const g = s.guards[i];
    g.pos = { ...p };
    return g;
  };
  const eye = vec3(0, 1.6, 0);
  const at = (p: Vec3, over: Partial<PlayerFrameInput> = {}): PlayerFrameInput => ({
    pos: vec3(0, 1, 0), lookDir: normalize(sub(p, eye)), stance: 'stand', moving: false, holdingInteract: false, eyePos: eye, ...over,
  });
  /** Einsatz mit dieser Waffe; Polizei steht an festen Plätzen. */
  function range(b: WeaponBuild[], units: Vec3[]) {
    const s = new HeistSession({ ...GREYBOX_MISSION, guards: [], cameras: [], civilians: [], lasers: [] }, los, undefined, { weapons: [b], seed: 5 });
    s.police.units.push(...units.map((pos, i) => ({
      id: `P${i}`, role: 'swat', alive: true, health: 120, pos: { ...pos }, facing: vec3(0, 0, 1), state: 'hold', task: 'hold', mover: { stop() {} },
    }) as never));
    // Polizei bewegt sich in diesen Tests nicht
    s.police.update = () => [];
    return s;
  }
  const fire = (s: HeistSession, target: Vec3, over: Partial<PlayerFrameInput> = {}): HeistEvent[] => s.update(DT, at(target, { firing: true, ...over })).events;
  const health = (s: HeistSession) => s.police.units.map((u) => u.health);

  it('Halbautomatik braucht einen neuen Abzug, Automatik nicht', () => {
    const count = (id: WeaponId) => {
      const s = range([build(id)], []);
      let n = 0;
      for (let i = 0; i < 60; i++) n += fire(s, vec3(0, 1.6, -10)).filter((e) => e.type === 'shot').length;
      return n;
    };
    expect(count('k9')).toBe(1);
    expect(count('wespe')).toBeGreaterThan(8);
  });

  it('Waffenwechsel: eigene Munition, kurze Pause, bricht Nachladen ab', () => {
    const p = new PlayerState([resolveWeapon(build('falke')), resolveWeapon(build('k9'))]);
    p.tryFire();
    expect(p.ammo).toBe(29);
    p.startReload();
    expect(p.switchTo(1)).toBe(true);
    expect(p.reloading).toBe(0);
    expect(p.ammo).toBe(12);
    expect(p.tryFire()).toBe(false);
    p.tick(SWITCH_TIME);
    expect(p.tryFire()).toBe(true);
    expect(p.switchTo(5)).toBe(false);
    p.switchTo(0);
    expect(p.ammo).toBe(29);
    const s = range([build('falke'), build('k9')], []);
    s.update(DT, at(vec3(0, 1.6, -5), { switchWeapon: 'next' }));
    expect(s.player.weapon.id).toBe('k9');
  });

  it('schwere Waffen und Zielen bremsen', () => {
    const light = range([build('k9')], []);
    const heavy = range([build('ambos')], []);
    expect(heavy.speedMultiplier()).toBeLessThan(light.speedMultiplier());
    light.update(DT, at(vec3(0, 1.6, -5), { aiming: true }));
    expect(light.speedMultiplier()).toBeCloseTo(0.6);
  });

  it('Flinte: viele Kugeln, ein Schuss Munition', () => {
    const s = range([build('hammer')], [vec3(0, 0, -3)]);
    const shots = fire(s, vec3(0, 1.1, -3)).filter((e) => e.type === 'shot');
    expect(shots.length).toBe(8);
    expect(s.player.ammo).toBe(5);
    expect(health(s)[0]).toBeLessThan(60);
  });

  it('Prisma: fünf Kugeln für eine', () => {
    const s = range([mutant('k9')], []);
    expect(fire(s, vec3(0, 1.6, -10)).filter((e) => e.type === 'shot').length).toBe(5);
    expect(s.player.ammo).toBe(11);
  });

  it('Donnerkeil springt weiter, Durchschlag geht durch, Vulkan und Nova treffen daneben Stehende', () => {
    const chain = range([mutant('bruno')], [vec3(0, 0, -5), vec3(3, 0, -5), vec3(20, 0, -5)]);
    expect(fire(chain, vec3(0, 1.1, -5)).filter((e) => e.type === 'chainArc').length).toBe(1);
    expect(health(chain)[1]).toBeLessThan(120);
    expect(health(chain)[2]).toBe(120);
    const pierce = range([mutant('nadel')], [vec3(0, 0, -5), vec3(0, 0, -9)]);
    fire(pierce, vec3(0, 1.3, -9), { aiming: true });
    expect(health(pierce)).toEqual([0, 0]);
    for (const id of ['hammer', 'falke'] as const) {
      const boom = range([mutant(id)], [vec3(0, 0, -5), vec3(1.4, 0, -5)]);
      expect(fire(boom, vec3(0, 1.1, -5)).some((e) => e.type === 'explosion')).toBe(true);
      expect(health(boom)[1], id).toBeLessThan(120);
    }
  });

  it('Schwarm lenkt nach, Echo gibt Munition zurück, Perpetuum füllt nach', () => {
    const swarm = range([mutant('wespe')], [vec3(0.9, 0, -8)]);
    fire(swarm, vec3(0, 1.1, -8));
    expect(health(swarm)[0]).toBeLessThan(120);
    const miss = range([build('wespe')], [vec3(0.9, 0, -8)]);
    fire(miss, vec3(0, 1.1, -8));
    expect(health(miss)[0]).toBe(120);
    const echo = range([mutant('kolibri')], [vec3(0, 0, -3)]);
    fire(echo, vec3(0, 1.1, -3));
    expect(echo.player.ammo).toBe(20);
    const regen = range([mutant('ambos')], []);
    regen.player.ammo = 10;
    for (let i = 0; i < 60; i++) regen.update(DT, at(vec3(0, 1.6, -5)));
    expect(regen.player.ammo).toBeGreaterThanOrEqual(15);
  });

  it('Explosionen töten Zivilisten nur nahe am Einschlag; Wachen fallen', () => {
    const s = new HeistSession({ ...GREYBOX_MISSION, cameras: [], lasers: [] }, los, undefined, { weapons: [[mutant('falke')]], seed: 2 });
    const g = guardAt(s, 0, vec3(0, 0, -6));
    Object.assign(s.civilians[0].pos, vec3(1.7, 0, -6));
    fire(s, vec3(0, 1.1, -6));
    expect(g.conscious).toBe(false);
    expect(s.civiliansKilled).toBe(0);
  });

  it('Messer: braucht keine Munition, trifft nur in Armlänge, Karambit alle im Bogen', () => {
    const stab = range([build('kampfmesser')], [vec3(0, 0, -1.6), vec3(0.5, 0, -1.7), vec3(0, 0, -6)]);
    expect(fire(stab, vec3(0, 1.2, -5)).filter((e) => e.type === 'melee').length).toBe(1);
    expect(health(stab)).toEqual([50, 120, 120]);
    expect(stab.player.ammo).toBe(1);
    const sweep = range([build('karambit')], [vec3(0, 0, -1.6), vec3(0.5, 0, -1.7), vec3(0, 0, -6)]);
    fire(sweep, vec3(0, 1.2, -5));
    expect(health(sweep)).toEqual([58, 58, 120]);
    // Mutationen: Langer Arm reicht weiter, Adrenalin heilt
    const lunge = range([mutant('kampfmesser')], [vec3(0, 0, -3.9)]);
    fire(lunge, vec3(0, 1.2, -5));
    expect(health(lunge)[0]).toBe(50);
    const leech = range([mutant('karambit')], [vec3(0, 0, -1.6)]);
    leech.player.damage(60);
    fire(leech, vec3(0, 1.2, -5));
    expect(leech.player.health).toBe(65);
    stab.update(DT, at(vec3(0, 1.2, -5), { aiming: true, reload: true }));
    expect([stab.player.aiming, stab.player.reloading]).toEqual([false, 0]);
  });

  it('mit dem Messer in der Hand geht das Überwältigen schneller, „Funkstille“ unterdrückt den Pager', () => {
    const run = (b: WeaponBuild) => {
      const s = new HeistSession({ ...GREYBOX_MISSION, cameras: [], lasers: [], civilians: [] }, los, undefined, { weapons: [[b]], seed: 3 });
      const g = guardAt(s, 0, vec3(0, 0, -1.2));
      let ticks = 0;
      let rang = false;
      for (; ticks < 90 && g.conscious; ticks++) {
        g.pos = vec3(0, 0, -1.2);
        g.facing = vec3(0, 0, -1);
        s.update(DT, at(vec3(0, 1.2, -1.2), { holdingInteract: true, stance: 'crouch' }));
      }
      for (let i = 0; i < 60 * 12; i++) rang ||= s.update(DT, at(vec3(0, 1.2, -9))).events.some((e) => e.type === 'pagerRing' && e.guardId === g.id);
      return { ticks, rang };
    };
    const fist = run(build('k9'));
    const knife = run(build('butterfly'));
    expect(knife.ticks).toBeLessThan(fist.ticks * 0.8);
    expect([fist.rang, knife.rang]).toEqual([true, true]);
    expect(run(mutant('springer')).rang).toBe(false);
  });

  it('mehr als zwei Schusswaffen bremsen, das Messer nicht', () => {
    const speed = (...ids: WeaponId[]) => range([...ids.map((id) => build(id))], []).speedMultiplier();
    expect(speed('k9', 'ak47', 'butterfly')).toBeCloseTo(speed('k9'));
    expect(speed('k9', 'ak47', 'mp5', 'awm')).toBeCloseTo(speed('k9') * 0.97 ** 2);
  });

  it('Koop: jeder hat seine eigenen Waffen, gleiche Eingaben ergeben gleiche Ergebnisse', () => {
    const run = () => {
      const s = new HeistSession(GREYBOX_MISSION, los, undefined, { players: 2, weapons: [[mutant('hammer')], [build('nadel'), build('bruno')]], seed: 9 });
      for (let i = 0; i < 120; i++) s.update(DT, [at(vec3(0, 1.2, -6), { firing: i % 9 < 4 }), at(vec3(2, 1.2, -6), { firing: i % 20 < 3, switchWeapon: i === 50 ? 'next' : undefined })]);
      return JSON.stringify([s.operatives.map((o) => [o.state.weapon.id, o.state.ammo, o.state.health]), s.guards.map((g) => g.conscious), s.civiliansKilled]);
    };
    expect(run()).toBe(run());
    expect(run()).toContain('"bruno"');
  });
});
