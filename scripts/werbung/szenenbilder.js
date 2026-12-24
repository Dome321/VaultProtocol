/** Bildschirmfotos aus echten Einsätzen, 1920×1080, mit HUD. SPR=en|de wählt die Sprache, NUR filtert nach Namen. */
async (page) => {
  const { mkdirSync } = process.getBuiltinModule('fs');
  const out = process.env.ZIEL, errs = [], info = {};
  mkdirSync(out, { recursive: true });
  const p = await (await page.context().browser().newContext({ viewport: { width: 1920, height: 1080 }, locale: process.env.SPR === 'en' ? 'en-US' : 'de-DE' })).newPage();
  p.setDefaultTimeout(40000);
  p.on('pageerror', (e) => errs.push(String(e.stack).slice(0, 300)));
  await p.addInitScript(() => {
    localStorage.setItem('vaultprotocol.firstRun', 'done');
    localStorage.setItem('vaultprotocol.helpAsked', '1');
    localStorage.setItem('vp.quality', 'high');
  });
  const SHOTS = [
    ['1_ueberwaeltigen', 'm01-lindenhof', 'nadel', (v, H) => { const g = v.session.guards[0]; v.step(240); H.behind(g, 1.5); }],
    ['2_casino', 'm07-mirage', 'm1911', (v, H) => { v.player.pickSlot(1); H.from(3.5, 0, 6.5, { x: -7, z: -2.5 }); }],
    ['3_gold', 'm10-reserve', 'mp5', (v, H) => { v.player.pickSlot(1); H.from(20.9, 0, -1.6, { x: 23, z: 2.6 }); }],
    ['4_polizei', 's07-stadtbank', 'ak47', (v, H) => {
      const s = v.session;
      s.raiseAlarm('Test');
      H.from(3.6, 0, 11, { x: 3.6, z: 0 });
      v.player.pickSlot(2);
      const close = () => s.police.units.filter((u) => H.near(u.pos, { x: 3.6, z: 11 }, 9)).length > 1;
      for (let i = 0; i < 14000 && !close(); i++) { s.player.health = 100; v.step(1); }
      const u = s.police.units.find((x) => H.near(x.pos, { x: 3.6, z: 11 }, 9)) ?? s.police.units[0];
      H.at(u, 6);
      v.player.hold('__fire', true);
      return s.police.units.length;
    }, 200],
    ['5_haende_hoch', 's03-juwelier', 'hammer', (v, H) => { v.player.pickSlot(2); H.at(v.session.civilians[0], 3.2); v.player.press?.('KeyQ'); v.player.hold('KeyQ', true); }, 900],
    ['6_tankstelle', 's01-tankstelle', 'uzi', (v, H) => { v.player.pickSlot(2); v.step(5); }],
    ['7_hotel', 's09-hotel', 'nadel', (v, H) => { v.player.pickSlot(2); H.at(v.session.guards[0], 5); }],
  ].filter(([n]) => !process.env.NUR || new RegExp(process.env.NUR).test(n));
  for (const [name, mission, weapon, act, wait] of SHOTS) {
    await p.goto(`http://localhost:5199/?test&seed=3&mission=${mission}&weapons=${weapon}`);
    await p.waitForFunction(() => window.__vault && document.querySelector('#loader.gone'));
    // Hinweise der Testansicht gehören nicht ins Bild
    await p.addStyleTag({ content: '.fps,.click-hint,[data-k="lockHint"],[data-k="fps"],[data-k="stats"]{display:none!important}' });
    info[name] = await p.evaluate((src) => {
      const v = window.__vault, s = v.session, n = s.nav;
      const face = (x, y, z, t) => { v.physics.playerCollider.setTranslation({ x, y: y + 1, z }); v.player.yaw = Math.atan2(-(t.x - x), -(t.z - z)); v.player.pitch = -0.06; v.step(2); };
      const H = {
        from: (x, y, z, t) => face(x, y, z, t),
        near: (a, b, r) => Math.hypot(a.x - b.x, a.z - b.z) < r,
        at: (who, r) => {
          const t = who.pos; let best = null;
          const f = who.facing ?? who.dir ?? null;
          for (let a = 0; a < 6.28; a += 0.2) for (const d of [r, r * 0.8, r * 0.6]) {
            const q = { x: t.x + Math.sin(a) * d, y: t.y, z: t.z + Math.cos(a) * d };
            if (!n.isWalkable(q) || !n.walkableLine(q, t)) continue;
            const score = d + (f ? 2 * ((q.x - t.x) * f.x + (q.z - t.z) * f.z) / d : 0);
            if (!best || score > best.score) best = { q, score };
          }
          if (!best) return 'kein Platz';
          face(best.q.x, n.groundY?.(best.q) ?? 0, best.q.z, t); return 'ok';
        },
        behind: (g, r) => { const f = g.facing ?? g.dir ?? { x: 0, z: 1 }; const x = g.pos.x - f.x * r, z = g.pos.z - f.z * r; face(x, n.groundY?.({ x, y: g.pos.y, z }) ?? 0, z, g.pos); },
      };
      return String((0, eval)(`(${src})`)(v, H));
    }, String(act));
    await p.waitForTimeout(wait ?? 500);
    await p.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 92 });
  }
  return { info, errs };
}
