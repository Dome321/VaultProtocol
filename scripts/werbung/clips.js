/** Filmszenen für den Trailer: 1080p mit 60 Bildern und Spielton, ohne HUD. NUR filtert nach Namen. */
async (page) => {
  const { mkdirSync, writeFileSync } = process.getBuiltinModule('fs');
  const out = process.env.ZIEL, errs = [], info = {};
  mkdirSync(out, { recursive: true });
  const p = await (await page.context().browser().newContext({ viewport: { width: 1920, height: 1080 }, locale: 'en-US' })).newPage();
  p.setDefaultTimeout(40000);
  p.on('pageerror', (e) => errs.push(String(e.stack).slice(0, 300)));
  await p.addInitScript(() => {
    localStorage.setItem('vaultprotocol.firstRun', 'done');
    localStorage.setItem('vaultprotocol.helpAsked', '1');
    localStorage.setItem('vp.quality', 'high');
    // Spielton zusätzlich in den Mitschnitt leiten
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (to, ...rest) {
      if (to === this.context.destination && !(this.context instanceof OfflineAudioContext)) {
        const c = this.context;
        c.__tap ??= c.createMediaStreamDestination();
        (window.__taps ??= new Set()).add(c.__tap);
        connect.call(this, c.__tap);
      }
      return connect.call(this, to, ...rest);
    };
  });
  const CLIPS = [
    ['1_anschleichen', 'm01-lindenhof', 'nadel', 5, (v, H) => { v.step(240); const g = v.session.guards[0]; H.behind(g, 2.6); v.player.hold('KeyC', true); return (dt, t) => { v.player.hold('KeyW', H.gap(v.session.guards[0].pos) > 1.9); H.turnTo(v.session.guards[0].pos, dt); }; }],
    ['2_casino', 'm07-mirage', 'm1911', 5, (v, H) => { v.player.pickSlot(1); H.from(5, 0, 8.5, { x: -7, z: -2.5 }); v.player.hold('KeyW', true); return (dt) => { v.player.yaw += dt * 0.07; }; }],
    ['3_haende_hoch', 's03-juwelier', 'hammer', 5, (v, H) => { v.player.pickSlot(2); H.at(v.session.civilians[0], 3.4); v.player.hold('KeyQ', true); return (dt, t) => { v.player.yaw += Math.sin(t * 0.8) * dt * 0.12; }; }],
    ['4_tresor', 'm10-reserve', 'mp5', 5, (v, H) => { v.player.pickSlot(1); H.from(20.7, 0, 4.6, { x: 22.4, z: -2 }); return (dt, t) => { v.player.hold('KeyW', t % 1 < 0.45); v.player.yaw -= dt * 0.09; }; }],
    ['5_polizei', 's07-stadtbank', 'ak47', 7, async (v, H) => {
      const s = v.session, home = { x: 3.6, z: 11 };
      s.raiseAlarm('Test');
      H.from(home.x, 0, home.z, { x: 3.6, z: 0 });
      v.player.pickSlot(2);
      for (let i = 0; i < 14000 && s.police.units.filter((u) => H.near(u.pos, home, 9)).length < 2; i++) { s.player.health = 100; v.step(1); if (i % 40 === 0) await new Promise((ok) => setTimeout(ok)); } // Pausen, sonst hält der Browser den Tab für abgestürzt
      H.at(s.police.units.find((x) => H.near(x.pos, home, 9)) ?? s.police.units[0], 6);
      return (dt, t) => {
        s.player.health = 100;
        const u = s.police.units.filter((x) => (x.health ?? 1) > 0 && H.gap(x.pos) < 14 && Math.abs(H.off(x.pos)) < 1).sort((a, b) => H.gap(a.pos) - H.gap(b.pos))[0];
        if (u) H.turnTo(u.pos, dt * 1.6);
        v.player.hold('__fire', !!u && t > 0.5 && t % 1.3 < 0.8);
      };
    }],
    ['6_tankstelle', 's01-tankstelle', 'uzi', 5, (v) => { v.player.pickSlot(2); v.player.hold('KeyW', true); v.player.hold('ShiftLeft', true); return (dt) => { v.player.yaw -= dt * 0.05; }; }],
  ].filter(([n]) => !process.env.NUR || new RegExp(process.env.NUR).test(n));
  for (const [name, mission, weapon, sec, act] of CLIPS) {
    await p.goto(`http://localhost:5199/?test&seed=3&mission=${mission}&weapons=${weapon}`);
    await p.waitForFunction(() => window.__vault && document.querySelector('#loader.gone'));
    await p.mouse.click(400, 400);
    const r = await p.evaluate(async ({ src, sec }) => {
      const v = window.__vault, n = v.session.nav, P = v.player;
      const me = () => v.physics.playerCollider.translation();
      const aim = (x, z, t) => Math.atan2(-(t.x - x), -(t.z - z));
      const face = (x, y, z, t) => { v.physics.playerCollider.setTranslation({ x, y: y + 1, z }); P.yaw = aim(x, z, t); P.pitch = -0.05; v.step(2); };
      const H = {
        from: face,
        near: (a, b, q) => Math.hypot(a.x - b.x, a.z - b.z) < q,
        off: (a) => { const d = aim(me().x, me().z, a) - P.yaw; return Math.atan2(Math.sin(d), Math.cos(d)); },
        gap: (a) => Math.hypot(a.x - me().x, a.z - me().z),
        turnTo: (t, dt) => { const d = aim(me().x, me().z, t) - P.yaw; P.yaw += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 5); },
        at: (who, q) => { const t = who.pos; let best = null; for (let a = 0; a < 6.28; a += 0.2) for (const d of [q, q * 0.8, q * 0.6]) { const s = { x: t.x + Math.sin(a) * d, y: t.y, z: t.z + Math.cos(a) * d }; if (n.isWalkable(s) && n.walkableLine(s, t) && (!best || d > best.d)) best = { s, d }; } if (best) face(best.s.x, n.groundY?.(best.s) ?? 0, best.s.z, t); },
        behind: (g, q) => { const x = g.pos.x - g.facing.x * q, z = g.pos.z - g.facing.z * q; face(x, n.groundY?.({ x, y: g.pos.y, z }) ?? 0, z, g.pos); },
      };
      const move = await (0, eval)(`(${src})`)(v, H);
      await new Promise((ok) => setTimeout(ok, 700));
      const stream = document.getElementById('game').captureStream(60);
      for (const t of window.__taps ?? []) for (const a of t.stream.getAudioTracks()) if (t.context.state === 'running') { stream.addTrack(a); break; }
      const type = ['video/mp4;codecs=avc1.640033,mp4a.40.2', 'video/webm;codecs=vp9,opus'].find((m) => MediaRecorder.isTypeSupported(m));
      const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 24e6, audioBitsPerSecond: 192e3 });
      const parts = [];
      rec.ondataavailable = (e) => parts.push(e.data);
      const done = new Promise((ok) => (rec.onstop = ok));
      rec.start();
      let frames = 0;
      await new Promise((ok) => {
        const t0 = performance.now(); let last = t0;
        const tick = (now) => { const dt = Math.min(0.05, (now - last) / 1000); last = now; frames++; move?.(dt, (now - t0) / 1000); now - t0 < sec * 1000 ? requestAnimationFrame(tick) : ok(); };
        requestAnimationFrame(tick);
      });
      rec.stop();
      await done;
      const url = await new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(new Blob(parts)); });
      return { type, fps: Math.round(frames / sec), audio: stream.getAudioTracks().length, data: url.slice(url.indexOf(',') + 1) };
    }, { src: String(act), sec });
    writeFileSync(`${out}/${name}.${r.type.startsWith('video/mp4') ? 'mp4' : 'webm'}`, Buffer.from(r.data, 'base64'));
    info[name] = [r.type, r.fps + ' FPS', r.audio];
  }
  return { info, errs };
}
