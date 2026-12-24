// What the night's events look like in play (docs/NIGHT_EVENTS_2026-12-05.md): the warning of Hard's 45 s surge (banner +
// direction pin), a dog next to an ordinary zombie, and the banner in English. (The dog stage this used to show went on
// 2026-12-06: dogs now come one in six with the ordinary spawns, zombie-types.js.) Screenshots go to NIGHT_VIEW_OUT
// (default browser-evidence/night-events). The clock is moved to just before the stage; this is not a play test.
//   node bench/night-events-view-browser.cjs [dir] [port]
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const {chromium} = require('playwright'), {spawn} = require('node:child_process');
const dir = process.argv[2] || path.resolve(__dirname, '..'), port = process.argv[3] || '18861';
const out = process.env.NIGHT_VIEW_OUT || path.join(dir, 'browser-evidence/night-events');
(async () => {
  fs.mkdirSync(out, {recursive: true});
  const server = spawn('python3', ['-m', 'http.server', port, '--bind', '127.0.0.1'], {stdio: 'ignore', cwd: dir});
  await new Promise(r => setTimeout(r, 1200));
  const browser = await chromium.launch({headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
  const results = {};
  try {
    for (const lang of ['ja', 'en']) {
      const ctx = await browser.newContext({viewport: {width: 720, height: 405}});
      await ctx.addInitScript(() => { window.__hold = true; try { localStorage.setItem('gunrun-render-quality-v1', 'minimum'); localStorage.setItem('gunrun-challenge-difficulty-v1', 'hard'); } catch {} });
      await ctx.route('https://**/*', r => r.fulfill({status: 200, contentType: 'application/json', body: '{"top":[],"total":0}'}));
      const page = await ctx.newPage(), errors = [];
      page.setDefaultTimeout(240000);
      page.on('pageerror', e => errors.push(e.message));
      await page.goto(`http://127.0.0.1:${port}/index.html?lang=${lang}`);
      await page.waitForFunction(() => window.__game && window.skyStartReadiness?.ready && window.skyNightEvents);
      await page.locator('#bStart').click();
      await page.waitForFunction(() => __game.mode === 'play');
      // Just before the surge's warning (42.8 s on Hard), then step until it is on its way.
      const warned = await page.evaluate(() => {
        const g = __game, c = g.P, z = g.GAME;
        // Skip the stages before it (the clock jump would otherwise catch them up first, one at a time).
        c.life = 99; c.invuln = 1e9; g.SCR.i = g.SCRIPT.findIndex(e => e.name === '群れが来る'); z.t = g.SCRIPT[g.SCR.i].t - .4;
        for (let i = 0; i < 80 && !g.SCR.warn; i++) { g.advance(.05); g.cam(.05); }
        const w = g.SCR.warn;
        return w ? {kind: w.kind, name: w.e?.name, at: w.at, t: +z.t.toFixed(2)} : null;
      });
      assert.ok(warned && warned.kind === 'surge' && warned.name === '群れが来る', 'the surge is warned: ' + JSON.stringify(warned));
      // Render a few frames so the HUD (banner, pins) catches up, then capture.
      await page.evaluate(() => { for (let i = 0; i < 3; i++) __game.frameOnce(.016); });
      const banner = await page.evaluate(() => ({text: document.getElementById('alert').textContent, on: document.getElementById('alert').classList.contains('on')}));
      await page.screenshot({path: `${out}/${lang}-surge-warning.png`});
      // Let it land, then bring a dog and an ordinary zombie in front of the camera to compare.
      const landed = await page.evaluate(() => {
        const g = __game, c = g.P, z = g.GAME;
        for (let i = 0; i < 80 && g.SCR.warn; i++) { c.life = 99; g.advance(.05); g.cam(.05); }
        g.advance(.6);
        // One dog for sure, made the way the spawner makes them (which body turns into a dog is random).
        if (!g.zombies.some(e => e.dog && !e.dead)) { const near = g.zombies.find(e => !e.dead && !e.boss), dog = new g.Zombie(near.pos.x + 1.5, near.pos.y, near.pos.z); skyZombieTypes.dressDog(dog); dog.spawnT = 0; g.zombies.push(dog); }
        const dogs = g.zombies.filter(e => e.dog && !e.dead), plain = g.zombies.find(e => !e.dog && !e.dead && !e.boss);
        return {t: +z.t.toFixed(1), dogs: dogs.map(d => ({hp: d.hp, speed: d.typeSpeed, kind: d.kind, sy: +d.m.root.scale.y.toFixed(2)})), plain: !!plain,
          log: g.SCR.log.slice(-1)[0], toast: document.getElementById('toast').textContent};
      });
      assert.ok(landed.dogs.length >= 1, 'dogs landed: ' + JSON.stringify(landed));
      for (const d of landed.dogs) { assert.equal(d.hp, 4); assert.equal(d.speed, 1.2); assert.equal(d.kind, 'dog'); }   // a third of Hard's 12
      if (lang === 'ja') {
        await page.evaluate(() => {
          const g = __game, c = g.P;
          const dog = g.zombies.find(e => e.dog && !e.dead), plain = g.zombies.find(e => !e.dog && !e.dead && !e.boss);
          // Stand 5 m from the dog, on the side it came from (its way to the player is open ground), and face it.
          let dx = c.pos.x - dog.pos.x, dz = c.pos.z - dog.pos.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
          c.pos.set(dog.pos.x + dx * 5, dog.pos.y, dog.pos.z + dz * 5); c.vel.set(0, 0, 0); c.yaw = Math.atan2(dx, dz);
          const sx = dz, sz = -dx;
          for (const [e, side] of [[dog, -.8], [plain, .8]]) if (e) { e.pos.set(dog.pos.x + sx * side, dog.pos.y, dog.pos.z + sz * side); e.vel.set(0, 0, 0); e.spawnT = 0; e.rise = null; e.fall = null; e.act = null; e.stun = 2; }
          for (let i = 0; i < 30; i++) g.cam(.05);
          for (let i = 0; i < 4; i++) __game.frameOnce(.016);
        });
        await page.screenshot({path: `${out}/dog-next-to-zombie.png`});
      }
      results[lang] = {warned, banner, landed, errors};
      assert.deepEqual(errors, [], 'page errors: ' + errors.join(' | '));
      await ctx.close();
    }
    assert.match(results.ja.banner.text, /^⚠ 群れが来る/);
    assert.match(results.en.banner.text, /^⚠ A horde is coming/);
    console.log('PASS night events view', JSON.stringify(results));
  } finally { await browser.close(); server.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
