/**
 * Alle Titelbilder für Steam und CrazyGames. Läuft im Browser über Playwright (`async (page) => …`), der Entwicklungsserver muss laufen.
 * WAFFEN=0 lässt die Schusswaffen weg (Web-Fassung). Ergebnis: Ordner in ZIEL.
 */
async (page) => {
  const { writeFileSync, mkdirSync, readFileSync } = process.getBuiltinModule('fs');
  const out = process.env.ZIEL;
  mkdirSync(out, { recursive: true });
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e.stack).slice(0, 300)));
  // Ausschnitte: breit = Schrift links, Gruppe rechts; hoch und quadratisch = Schrift unten
  const wide = { pos: [-0.1, 1.0, 7.6], look: [-0.35, 1.12, 0], fov: 25 };
  const tall = { pos: [0.1, 1.0, 8.2], look: [0.1, 1.0, 0], fov: 33 };
  const SHOTS = [
    ['steam_header_920x430', 920, 430, { ...wide, fov: 29, shift: [0.25, 0.02] }, 'left', 100],
    ['steam_small_462x174', 462, 174, { ...wide, fov: 21, look: [0.1, 1.3, 0], shift: [0.25, 0.03] }, 'left', 58],
    ['steam_main_1232x706', 1232, 706, { ...wide, fov: 27, shift: [0, -0.1] }, 'bottom', 150],
    ['steam_vertical_748x896', 748, 896, { ...tall, shift: [0, -0.17] }, 'stack', 158],
    ['steam_library_600x900', 600, 900, { ...tall, fov: 38, shift: [0, -0.17] }, 'stack', 142],
    // Titelbild beim Start (public/start.jpg): Platz für Schriftzug und Balken unten links
    ['start_2560x1440', 2560, 1440, { ...wide, fov: 33, shift: [0.17, -0.03] }, 'none', 0],
    ['steam_library_hero_3840x1240', 3840, 1240, { ...wide, fov: 23, shift: [0.16, 0] }, 'none', 0],
    ['steam_page_background_1438x810', 1438, 810, { ...wide, fov: 30 }, 'none', 0],
    ['crazygames_1920x1080', 1920, 1080, { ...wide, fov: 27, shift: [0, -0.1] }, 'bottom', 230],
    ['crazygames_800x1200', 800, 1200, { ...tall, fov: 38, shift: [0, -0.17] }, 'stack', 190],
    ['crazygames_800x800', 800, 800, { ...tall, fov: 31, look: [-0.05, 1.0, 0], shift: [0, -0.1] }, 'bottom', 112],
  ].filter(([n]) => !process.env.NUR || new RegExp(process.env.NUR).test(n));
  await page.goto('http://localhost:5199/licenses.txt');
  const urls = await page.evaluate(async ({ shots, armed }) => {
    document.body.innerHTML = '<canvas id="c"></canvas>';
    const { build } = await import('/scripts/werbung/szene.ts');
    const s = build(document.getElementById('c'), armed);
    await new Promise((r) => setTimeout(r, 400));
    return shots.map(([, w, h, cam]) => s.shoot({ w, h, ...cam }));
  }, { shots: SHOTS, armed: process.env.WAFFEN !== '0' });
  const font = readFileSync(`${process.env.PROJEKT}/public/fonts/barlow-800.woff2`).toString('base64');
  const logo = (size, center, stack) => `<div style="font:800 ${size}px/.82 Barlow;letter-spacing:-.01em;color:#fff;text-transform:uppercase;${center ? 'text-align:center;white-space:nowrap' : ''}">Vault${center && !stack ? ' ' : '<br>'}Protocol</div>`;
  const stripe = (h) => `<i style="display:block;height:${h}px;background:repeating-linear-gradient(-45deg,#ffd400 0 ${h * 1.1}px,#141516 ${h * 1.1}px ${h * 2.2}px)"></i>`;
  for (const [i, [name, w, h, , place, size]] of SHOTS.entries()) {
    await page.setViewportSize({ width: w, height: h });
    const bar = Math.max(6, Math.round(size * 0.13));
    const text = place === 'left'
      ? `<div style="position:absolute;inset:0;background:linear-gradient(90deg,#141516 0 22%,#141516d9 34%,#14151600 58%)"></div><div style="position:absolute;left:5%;top:50%;transform:translateY(-50%)">${logo(size, false)}<div style="margin-top:${size * 0.2}px">${stripe(bar)}</div></div>`
      : place === 'bottom' || place === 'stack'
        ? `<div style="position:absolute;inset:auto 0 0;background:#141516">${stripe(bar)}<div style="padding:${size * 0.2}px 0 ${size * 0.2}px">${logo(size, true, place === 'stack')}</div></div>` : '';
    await page.setContent(`<style>@font-face{font-family:Barlow;font-weight:800;src:url(data:font/woff2;base64,${font})}body{margin:0;overflow:hidden;background:#141516}img{display:block;width:100vw;height:100vh}</style><img src="${urls[i]}">${text}`);
    await page.evaluate(() => document.fonts.load('800 40px Barlow').then(() => document.fonts.ready));
    writeFileSync(`${out}/${name}.${w > 3000 ? 'jpg' : 'png'}`, await page.screenshot(w > 3000 ? { type: 'jpeg', quality: 92 } : {}));
  }
  if (!process.env.NUR) {
    // Schriftzug allein, durchsichtig (Steam-Bibliothek)
    await page.setViewportSize({ width: 1280, height: 520 });
    await page.setContent(`<style>@font-face{font-family:Barlow;font-weight:800;src:url(data:font/woff2;base64,${font})}body{margin:0;background:transparent}</style><div style="padding:20px 40px;display:inline-block;filter:drop-shadow(0 4px 14px #000a)">${logo(250, false)}<div style="margin-top:34px">${stripe(32)}</div></div>`);
    await page.evaluate(() => document.fonts.load('800 40px Barlow'));
    writeFileSync(`${out}/steam_library_logo.png`, await page.screenshot({ omitBackground: true }));
  }
  return errs;
}
