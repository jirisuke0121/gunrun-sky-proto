// What the night's events look like in play (docs/NIGHT_EVENTS_2026-12-05.md): the warning of Hard's 0:45 surge (banner +
// direction pin), a dog next to an ordinary zombie, and the banner in English. Screenshots go to NIGHT_VIEW_OUT
// (default browser-evidence/night-events). The clock is moved to just before the stage; this is not a play test.
// Until 2026-12-06 the 0:45 stage was 「犬の群れ」 (two dogs). Since 3db4075 it is an ordinary 「群れが来る」 (two bodies) and dogs come
// one in six with every new body on Normal and above, at 1.2x speed and a third of the health (docs/DIFFICULTY_REVIEW_2026-12-06.md).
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
      // Just before the 0:45 surge's warning (42.8 s on Hard), then step until it is on its way.
      const warned = await page.evaluate(() => {
        const g = __game, c = g.P, z = g.GAME;
        // Skip the stages before it (the clock jump would otherwise catch them up first, one at a time).
        c.life = 99; c.invuln = 1e9; g.SCR.i = g.SCRIPT.findIndex(e => e.at === 45);
        if (g.SCR.i < 0) return {script: g.SCRIPT.map(e => `${e.do}@${e.at}`)};
        z.t = g.SCRIPT[g.SCR.i].t - .4;
        for (let i = 0; i < 80 && !g.SCR.warn; i++) { g.advance(.05); g.cam(.05); }
        const w = g.SCR.warn;
        return w ? {kind: w.kind, name: w.e?.name, n: w.e?.n, at: w.at, t: +z.t.toFixed(2)} : null;
      });
      assert.ok(warned && warned.kind === 'surge' && warned.name === '群れが来る' && warned.n === 2, 'the 0:45 surge is warned: ' + JSON.stringify(warned));
      // Warned Hard's 2.2 s before it lands at 0:45 (one retry step of 0.25 s and one of these 0.05 s steps later at most).
      assert.ok(warned.t >= 42.8 && warned.t <= 43.15 && warned.at >= 45 && warned.at <= 45.35, 'warned on time: ' + JSON.stringify(warned));
      // Render a few frames so the HUD (banner, pins) catches up, then capture.
      await page.evaluate(() => { for (let i = 0; i < 3; i++) __game.frameOnce(.016); });
      const banner = await page.evaluate(() => ({text: document.getElementById('alert').textContent, on: document.getElementById('alert').classList.contains('on'),
        // How far (radians) the nearest lit pin is from the way to where the bodies will land.
        pinOff: (() => { const g = __game, c = g.P, f = g.SCR.warn?.f; if (!f) return null;
          const x = f.x - c.pos.x, z = f.z - c.pos.z, sin = Math.sin(c.yaw), cos = Math.cos(c.yaw), want = Math.atan2(x * cos - z * sin, -x * sin - z * cos);
          const off = [...document.querySelectorAll('#warns i')].filter(e => +e.style.opacity > .4).map(e => Math.abs(Math.atan2(Math.sin(parseFloat(e.style.transform.slice(7)) - want), Math.cos(parseFloat(e.style.transform.slice(7)) - want))));
          return off.length ? +Math.min(...off).toFixed(3) : null; })()}));
      assert.ok(banner.on && banner.pinOff !== null && banner.pinOff < .05, 'banner and direction pin are up: ' + JSON.stringify(banner));
      await page.screenshot({path: `${out}/${lang}-surge-warning.png`});
      // Let it land, then bring a dog and an ordinary zombie in front of the camera to compare.
      const landed = await page.evaluate(() => {
        const g = __game, c = g.P, z = g.GAME;
        // Which body becomes a dog is a one-in-six roll (skyZombieTypes.tick). Load that die, nothing else: the first roll from here on
        // is a hit, the rest are misses. With the share at 0 no die is rolled and no dog comes.
        const types = window.skyZombieTypes, tick = types.tick; let hit = false;
        types.tick = n => { const real = Math.random; Math.random = () => hit ? .999 : (hit = true, 0); try { return tick(n); } finally { Math.random = real; } };
        for (let i = 0; i < 140 && (g.SCR.warn || g.SCR.pending); i++) { c.life = 99; g.advance(.05); g.cam(.05); }
        g.advance(.6); types.tick = tick;
        const dogs = g.zombies.filter(e => e.dog && !e.dead), plain = g.zombies.find(e => !e.dog && !e.dead && !e.boss);
        return {t: +z.t.toFixed(1), dogs: dogs.map(d => ({hp: d.maxHp, speed: d.typeSpeed, kind: d.kind, sy: +d.m.root.scale.y.toFixed(2)})), plain: !!plain,
          log: g.SCR.log.slice(-1)[0], toast: document.getElementById('toast').textContent};
      });
      assert.ok(landed.log?.do === 'surge' && landed.log.ok && landed.log.n === 2, 'the surge landed: ' + JSON.stringify(landed));
      assert.ok(landed.dogs.length >= 1 && landed.plain, 'a dog among the ordinary bodies: ' + JSON.stringify(landed));
      for (const d of landed.dogs) { assert.equal(d.hp, 4); assert.equal(d.speed, 1.2); assert.equal(d.kind, 'dog'); }   // a third of Hard's 12 (「ハード4発」)
      if (lang === 'ja') {
        await page.evaluate(() => {
          const g = __game, c = g.P;
          const dog = g.zombies.find(e => e.dog && !e.dead), plain = g.zombies.find(e => !e.dog && !e.dead && !e.boss);
          // On the open north street (ground, z -26 to -22), looking west: the two stand 5 m ahead, a little to the right, because
          // the runner stands left of the middle of the screen. (Next to where the dog had landed, a wall or the runner often hid it.)
          c.pos.set(-14, .02, -23); c.vel.set(0, 0, 0); c.yaw = Math.PI / 2;
          for (const [e, z] of [[dog, -23.8], [plain, -25]]) if (e) { e.pos.set(-19, .02, z); e.vel.set(0, 0, 0); e.spawnT = 0; e.rise = null; e.fall = null; e.act = null; e.stun = 2; }
          for (let i = 0; i < 30; i++) g.cam(.05);
          for (let i = 0; i < 4; i++) __game.frameOnce(.016);
        });
        await page.screenshot({path: `${out}/dog-next-to-zombie.png`});
      }
      results[lang] = {warned, banner, landed, errors};
      assert.deepEqual(errors, [], 'page errors: ' + errors.join(' | '));
      await ctx.close();
    }
    assert.equal(results.ja.banner.text, '⚠ 群れが来る');
    assert.equal(results.en.banner.text, '⚠ A horde is coming');
    console.log('PASS night events view', JSON.stringify(results));
  } finally { await browser.close(); server.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
