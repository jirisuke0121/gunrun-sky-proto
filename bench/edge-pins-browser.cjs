// Direction pins (edge-pins.js): off-screen pursuers get a pin, a dry gun gets a note + click, and (2026-12-06) a crate pin
// only while dry: the first dry spell ever on any difficulty, then Easy only.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const base = 'http://127.0.0.1:8812/';
(async () => {
  const server = spawn('python3', ['-m', 'http.server', '8812', '--bind', '127.0.0.1'], { stdio: 'ignore' });
  let browser;
  try {
    for (let i = 0; i < 60; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
    browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
      args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    for (const map of (process.env.MAPS || 'index.html,temple.html').split(',')) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
      await context.addInitScript(() => { window.__hold = true; });
      await context.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"top":[],"total":0,"me":null}' }));
      const page = await context.newPage(), errors = [];
      page.on('pageerror', e => errors.push(e.message)); page.setDefaultTimeout(120000);
      // ピンは描画のコマごとに置き直される。混んだ端末では 0.3 秒に 1 コマも来ないことがあるので、秒数に加えてコマ数でも待つ。
      const settle = async ms => { await page.waitForTimeout(ms); await page.evaluate(() => new Promise(done => { let n = 4; const tick = () => --n > 0 ? requestAnimationFrame(tick) : done(); requestAnimationFrame(tick); })); };
      await page.goto(base + map, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.skyStartReadiness?.ready);
      await page.locator('#bStart').click();
      await page.waitForFunction(() => __game.mode === 'play');
      await page.evaluate(() => { const s = __skyInternals; s.z.spawnT = Infinity; for (let i = 0; i < 20; i++) { s.c.invuln = Infinity; __game.frameOnce(1 / 60); } });
      await settle(300);
      const visible = sel => page.evaluate(sel => [...document.querySelectorAll(sel)].filter(e => !e.hidden && e.offsetParent !== null).length, sel);
      // Full ammo, nobody behind: the ammo pin and the note stay hidden.
      await page.evaluate(() => { const s = __skyInternals; s.U.reserveAmmo = 24; s.Et.ammo = s.Et.mag; s.Et.reserve = 24; for (const z of s.Jt) { z.pos.set(500, -500, 500); } });
      await settle(300);
      assert.equal(await visible('.edge-pin.crate'), 0, map + ': no ammo pin with a full gun');
      assert.equal(await visible('#ammoEmptyNote'), 0, map + ': no note with a full gun');
      // A pursuer directly behind the camera: one red pin.
      await page.evaluate(() => {
        const s = __skyInternals, f = s.Se.getWorldDirection(new s.Geom.Vector3()), z = s.Jt[0];
        z.dead = false; z.remove = false; z.spawnT = 0; z.pos.set(s.c.pos.x - f.x * 8, s.c.pos.y, s.c.pos.z - f.z * 8);
      });
      await settle(300);
      assert.equal(await visible('.edge-pin.pursuer'), 1, map + ': one pin for the pursuer behind');
      // 2026-12-10: the arrow follows the distance - small, faint and pink far away; bigger up close; red and pulsing within ~8 m.
      const behindAt = async m => { await page.evaluate(m => { const s = __skyInternals, f = s.Se.getWorldDirection(new s.Geom.Vector3()), z = s.Jt[0]; z.pos.set(s.c.pos.x - f.x * m, s.c.pos.y, s.c.pos.z - f.z * m); }, m); await settle(250);
        return page.evaluate(() => { const el = document.querySelector('.edge-pin.pursuer:not([hidden])'); return el ? { s: el.getBoundingClientRect().width && +(el.style.transform.match(/scale\(([\d.]+)\)/)?.[1]) * 1.8, o: +el.style.opacity, near: el.dataset.near, fill: getComputedStyle(el.querySelector('svg')).fill } : null; }); };
      const far = await behindAt(28), mid = await behindAt(16), close = await behindAt(5);
      assert.ok(far && mid && close, map + ': pin at 28 / 16 / 5 m');
      assert.ok(far.s < mid.s && mid.s < close.s, map + ': arrow grows as the pursuer gets closer ' + [far.s, mid.s, close.s]);
      assert.ok(close.s <= 1.8 + 1e-9 && far.s >= .75 - 1e-9, map + ': size stays within 0.75-1.8x');
      assert.ok(far.o < close.o, map + ': far arrow is fainter');
      assert.equal(far.near, '0', map + ': far arrow is not in the red state');
      assert.notEqual(far.fill, close.fill, map + ': colour changes only when close');
      assert.equal(close.near, '1', map + ': red within 8 m');
      await behindAt(8 + 3);
      // Dry gun with an enemy near: note + click.
      const clicks = await page.evaluate(async () => {
        const s = __skyInternals; let n = 0; const orig = s.Tt.empty; s.Tt.empty = (...a) => { n++; return orig?.apply(s.Tt, a); };
        s.U.reserveAmmo = 24; s.Et.ammo = 0; s.Et.reserve = 0; s.Et.reloadT = 0; s.Et.autoReload = 0;
        await new Promise(r => setTimeout(r, 1500)); s.Tt.empty = orig; return n;
      });
      assert.equal(await visible('#ammoEmptyNote'), 1, map + ': out-of-ammo note');
      assert.equal(await page.evaluate(() => document.getElementById('ammoEmptyNote').innerText.trim()), 'EMPTY', map + ': the note is just EMPTY (with a crossed-out gun)');
      assert.equal(await page.evaluate(() => document.getElementById('ammoBox').classList.contains('ammo-empty')), true, map + ': HUD gun icon is crossed out');
      assert.equal(await visible('.edge-pin.crate'), 0, map + ': no crate down yet -> no crate pin');
      assert.equal(clicks, 1, map + ': one empty click the moment it runs dry, none repeating for 1.5 s');
      // ---- crate pin (2026-12-06) ----
      // wait for a few real frames of edge-pins.js (swiftshader frames can be slow)
      const frames = () => page.evaluate(() => new Promise(r => { let n = 0; const f = () => (++n >= 4 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }));
      const setDiff = id => page.evaluate(id => Object.defineProperty(window.skyChallenge, 'id', { get: () => id, configurable: true }), id);
      const refill = () => page.evaluate(() => { const s = __skyInternals; s.Et.ammo = s.Et.mag; s.Et.reserve = 24; });
      const dryOut = () => page.evaluate(() => { const s = __skyInternals; s.Et.ammo = 0; s.Et.reserve = 0; s.Et.reloadT = 0; s.Et.autoReload = 0; });
      // The gun is still dry from the step above: end that spell first. A crate landing while it lasts shows the pin at once (as it should), and
      // refilling then counts as "the first dry spell was used": with one frame between the two calls the check below failed (12/24).
      await refill(); await frames();
      await page.evaluate(() => {
        const s = __skyInternals, f = s.Se.getWorldDirection(new s.Geom.Vector3());
        // a landed crate straight behind the camera (so the pin sits at the screen edge)
        window.skyWeaponDrops.crates = () => [{ x: s.c.pos.x - f.x * 20, y: s.c.pos.y + 1, z: s.c.pos.z - f.z * 20, weapon: 'SMG' }];
        localStorage.removeItem(window.skyEdgePins.firstKey);
      });
      // 1) First dry spell ever, on Normal: the pin shows (at the edge, with its arrow).
      await refill(); await setDiff('normal'); await frames(); await frames();
      await dryOut(); await frames(); await frames();
      assert.equal(await visible('.edge-pin.crate'), 1, map + ': first dry spell ever shows the crate pin even on Normal');
      assert.equal(await page.evaluate(() => window.skyEdgePins.ammoPin.dataset.on), '0', map + ': crate behind -> edge arrow');
      const inside = await page.evaluate(() => { const r = window.skyEdgePins.ammoPin.getBoundingClientRect(), h = document.getElementById('hud').getBoundingClientRect(); return r.left >= h.left && r.right <= h.right && r.top >= h.top && r.bottom <= h.bottom; });
      assert.equal(inside, true, map + ': the edge pin is not cut off by the screen edge');
      // 2) Rounds again: pin gone, first spell remembered.
      await refill(); await frames();
      assert.equal(await visible('.edge-pin.crate'), 0, map + ': pin gone once the gun has rounds');
      assert.equal(await page.evaluate(() => localStorage.getItem(window.skyEdgePins.firstKey)), '1', map + ': first dry spell remembered');
      // 3) Next dry spell on Normal: nothing.
      await dryOut(); await frames();
      assert.equal(await visible('.edge-pin.crate'), 0, map + ': Normal after the first time -> no crate pin');
      await refill(); await frames();
      // 4) Hard: nothing.
      await setDiff('hard'); await dryOut(); await frames();
      assert.equal(await visible('.edge-pin.crate'), 0, map + ': Hard -> no crate pin');
      await refill(); await frames();
      // 5) Easy: every dry spell; a crate on screen gets the mark over it instead of the arrow.
      await setDiff('easy'); await dryOut(); await frames();
      assert.equal(await visible('.edge-pin.crate'), 1, map + ': Easy -> crate pin every dry spell');
      await page.evaluate(() => { const s = __skyInternals, f = s.Se.getWorldDirection(new s.Geom.Vector3()); window.skyWeaponDrops.crates = () => [{ x: s.c.pos.x + f.x * 10, y: s.Se.position.y - 1.7, z: s.c.pos.z + f.z * 10 }]; });
      await frames();
      assert.equal(await page.evaluate(() => window.skyEdgePins.ammoPin.dataset.on), '1', map + ': crate in view -> mark over the crate');
      await refill(); await frames();
      assert.equal(await visible('.edge-pin.crate'), 0, map + ': Easy pin gone after refilling');
      await dryOut(); await frames();
      // Infinite reserve never shows it.
      await page.evaluate(() => { const s = __skyInternals; s.U.reserveAmmo = 99; });
      await settle(300);
      assert.equal(await visible('#ammoEmptyNote'), 0, map + ': no note with unlimited ammo');
      assert.deepEqual(errors, []);
      console.log('PASS', map, 'edge pins: pursuer pin, out-of-ammo note + click, dry-only crate pin (first time / Easy)');
      await context.close();
    }
  } finally { await browser?.close(); server.kill(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
