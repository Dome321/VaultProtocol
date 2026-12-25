/** Kartenbilder für Ladebild und Kartenauswahl (1600×900, ohne HUD). NUR filtert nach Karten, KAMERAS überschreibt Standorte. Ergebnis: Ordner in ZIEL. */
async (p) => {
  const { mkdirSync } = process.getBuiltinModule('fs');
  const out = process.env.ZIEL, errs = [];
  mkdirSync(out, { recursive: true });
  // Karte: Standort der Kamera, Blickziel, Bildwinkel
  const CAMS = {
    'm00-probelauf': [0, 2, -27, 0, 1.4, 0], 'm01-lindenhof': [-6, 2.6, -25, 3, 2, -8], 'm02-konvoi': [-3.5, 2.4, -34, 0.5, 1.4, 0], 'm03-kronberg': [-10, 2.8, -27, 2, 2, -8],
    'm04-sektor4': [-15, 5.5, -22, 4, 1.5, 2], 'm05-vandenberg': [-12, 3, -26, 2, 2, -8], 'm06-coldvault': [0, 1.8, -10, 0, 1.4, 5], 'm07-mirage': [-9, 2.8, -26, 2, 2.4, -8],
    'm08-belvedere': [-19, 2.6, -20, -4, 2, -7], 'm09-muenzamt': [-14, 3, -27, 0, 2, -8], 'm10-reserve': [-20, 3.4, -30, 0, 2.4, -8], 's01-tankstelle': [-12, 2.6, -18, 1, 1.8, -3],
    's02-supermarkt': [-14, 2.6, -13, -1, 1.6, 2], 's03-juwelier': [-8, 2.2, -11, 1, 1.6, 2], 's04-pfandhaus': [-8, 2.2, -11, 1, 1.6, 2], 's05-elektromarkt': [-9, 2.4, -12, 1, 1.6, 2],
    's06-postamt': [-8, 2.2, -11, 1, 1.6, 2], 's07-stadtbank': [-10, 2.4, -13, 1, 1.8, 2], 's08-depot': [-10, 2.4, -13, 1, 1.8, 2], 's09-hotel': [-12, 2.4, -15, 1, 3, 2],
    ...JSON.parse(process.env.KAMERAS || '{}'),
  };
  await p.setViewportSize({ width: 1600, height: 900 });
  p.setDefaultTimeout(60000);
  p.on('pageerror', (e) => errs.push(String(e.stack).slice(0, 300)));
  await p.addInitScript(() => { localStorage.setItem('vp.quality', 'high'); localStorage.setItem('vaultprotocol.firstRun', 'done'); localStorage.setItem('vaultprotocol.helpAsked', '1'); });
  for (const [m, cam] of Object.entries(CAMS).filter(([m]) => !process.env.NUR || new RegExp(process.env.NUR).test(m))) {
    await p.goto(`http://localhost:5199/?test&seed=3&mission=${m}`);
    await p.waitForFunction(() => window.__vault && document.querySelector('#loader.gone'));
    await p.evaluate(([x, y, z, tx, ty, tz, fov]) => {
      const v = window.__vault, c = v.camera;
      v.step(20);
      const orig = c.updateMatrixWorld.bind(c);
      c.children.forEach((o) => { o.visible = false; });
      c.fov = fov ?? 50;
      c.updateProjectionMatrix();
      c.position.set(x, y, z);
      c.lookAt(tx, ty, tz);
      const q = c.quaternion.clone();
      // Die Spielersteuerung stellt die Kamera jedes Bild neu; hier bleibt sie stehen
      const pin = () => { c.position.set(x, y, z); c.quaternion.copy(q); orig(true); };
      c.updateMatrixWorld = pin;
      c.updateWorldMatrix = pin;
      pin();
      document.querySelectorAll('body>*:not(canvas)').forEach((e) => { e.style.display = 'none'; });
    }, cam);
    await p.waitForTimeout(700);
    await p.screenshot({ path: `${out}/${m}.png` });
  }
  return errs;
}
