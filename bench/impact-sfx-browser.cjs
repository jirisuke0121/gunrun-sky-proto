// Real-game check of the impact sounds and the glass shards (impact-sfx.js, window-dive.js): each event plays its take, the music steps
// back and returns, the hook goes launch -> ratchet -> release and is silent in a pause, shards rest on the floor and vanish, and
// ?impactSfx=0 plays none of it.   node bench/impact-sfx-browser.cjs
const path = require('node:path'), fs = require('node:fs'), { spawn } = require('node:child_process');
const { revealHomeControl } = require('./home-controls.cjs');
const root = path.resolve(__dirname, '..'), PORT = Number(process.env.SKY_TEST_PORT || 8797);
(async () => {
  const { chromium } = require('playwright');
  const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { if (await fetch(`http://127.0.0.1:${PORT}/`).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  let failed = 0; const check = (name, ok, info) => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${JSON.stringify(info)}`); };
  const shot = process.env.SHOTS; if (shot) fs.mkdirSync(shot, { recursive: true });
  async function open(query) {
    const context = await browser.newContext({ locale: 'ja-JP', viewport: { width: 960, height: 540 } });
    await context.addInitScript(() => { window.__hold = true; });
    await context.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
    const page = await context.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message)); page.setDefaultTimeout(240000);
    await page.goto(`http://127.0.0.1:${PORT}/index.html?challengeDebug=1${query}`);
    await page.waitForFunction(() => window.__game && window.skyWindowDive?.step && window.skyImpact && window.skyBlastBarrels && window.skyFlashbang);
    const level = page.locator('[data-difficulty=normal]').first(); await revealHomeControl(page, level); await level.click(); await page.locator('#bStart').click();
    await page.evaluate(() => {
      const g = __game, s = __skyInternals; for (const z of s.Jt) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } s.Jt.length = 0;
      g.SCR.off = g.PACE.off = g.MARK.off = true; Object.assign(g.S, { sendLog: false, gunOn: false, autoFire: false, aimAuto: false });
      window.quiet = () => { g.GAME.over = false; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.P.life = 3; g.P.invuln = 99; };
      window.sleep = ms => new Promise(r => setTimeout(r, ms));
      quiet(); g.setMode('play');
    });
    return { page, errors, context };
  }
  try {
    const { page, errors, context } = await open('');
    await page.waitForFunction(() => window.skyImpact.bankReady, null, { timeout: 60000 });
    check('takes decoded', true, await page.evaluate(() => skyImpact.info));
    await page.waitForFunction(() => { quiet(); return skyRunMusic.track.level > .1; }, null, { timeout: 60000 });

    // 1) the window: the take plays, the shards land on the passage floor, stay, then go.
    const glass = await page.evaluate(async () => {
      const g = __game, c = g.P, D = window.SKY_WINDOW_DIVE, dt = 1 / 60; quiet();
      g.placeAt({ x: D.PAD.minX + .3, y: D.PAD.y, z: -12, yaw: -Math.PI / 2 }); for (let i = 0; i < 12; i++) g.advance(dt);
      dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' })); let t = 0, up = false;
      while (!skyWindowDive.broken() && t < 3) { if (!up && c.pos.x > D.PAD.maxX - .5) { up = true; dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); } g.advance(dt); c.yaw = -Math.PI / 2; t += dt; }
      const played = { ...skyImpact.stats.played }, S = skyWindowDive.shards, at = async s => { for (let i = 0; i < s * 60; i++) { quiet(); g.advance(dt); } return S.filter(x => !x.gone); };
      let live = await at(.2); const flying = live.length; dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
      live = await at(1.4); const rest = live.filter(x => x.rest > 0), ys = rest.map(x => +x.p[1].toFixed(2)), zs = rest.map(x => x.p[2]);
      window.shardsNow = () => S.filter(x => !x.gone).length;
      const out = { broke: skyWindowDive.broken(), played, flying, resting: rest.length, floors: [...new Set(ys)], z: [Math.min(...zs).toFixed(1), Math.max(...zs).toFixed(1)], flat: rest.every(x => x.flat === 1), odd: rest.filter(x => x.p[1] !== 4 && x.p[1] !== 0).map(x => [x.p.map(v => +v.toFixed(2)), __skyInternals.raycast(x.p[0], x.p[1] + .5, x.p[2], 0, -1, 0, 3)?.b]).map(([p, b]) => [p, b && [b.minX, b.maxX, b.minY, b.maxY, b.minZ, b.maxZ, b.type]]) };
      return out;
    });
    check('glass', glass.broke && glass.played.glass === 1 && glass.flying === 40 && glass.resting >= 36 && glass.floors.every(y => y === 4 || y === 0) && glass.flat, glass);
    if (shot) { await page.evaluate(() => { const g = __game; g.placeAt({ x: -9.5, y: 4, z: -12, yaw: Math.PI / 2 }); g.P.pitch = -.25; for (let i = 0; i < 20; i++) g.frameOnce(1 / 60); }); await page.screenshot({ path: shot + '/shards.png' }); }
    const gone = await page.evaluate(() => { for (let i = 0; i < 6 * 60; i++) { quiet(); __game.advance(1 / 60); } return { left: shardsNow(), mesh: skyWindowDive.group.getObjectByName('Window shards').visible }; });
    check('shards vanish', gone.left === 0 && !gone.mesh, gone);

    // 2) the barrel: the take, the music dips and returns, the world is muffled only when close.
    const blast = await page.evaluate(async () => {
      const g = __game, B = skyBlastBarrels, out = {};
      const one = async (barrel, d) => {
        quiet(); g.placeAt({ x: barrel.x + d, y: barrel.y, z: barrel.z, yaw: 0 }); const before = skyRunMusic.track.level, n = skyImpact.stats.played.blast || 0, m = skyImpact.stats.muffles;
        B.detonate(barrel); await sleep(140); quiet(); const low = skyRunMusic.track.level, lp = skyDodgeShow.bus().lp.frequency.value;
        await sleep(2600); quiet(); return { d, played: (skyImpact.stats.played.blast || 0) - n, before, low, after: skyRunMusic.track.level, lp: Math.round(lp), lpAfter: Math.round(skyDodgeShow.bus().lp.frequency.value), muffled: skyImpact.stats.muffles - m };
      };
      const list = B.barrels.filter(b => b.active); out.near = await one(list[0], 1.2); out.far = await one(list[1], 14); return out;
    });
    check('blast near', blast.near.played === 1 && blast.near.low < blast.near.before * .6 && blast.near.after > blast.near.before * .8 && blast.near.muffled === 1 && blast.near.lp < 9000 && blast.near.lpAfter > 18000, blast.near);
    check('blast far', blast.far.played === 1 && blast.far.muffled === 0 && blast.far.low > blast.near.low, blast.far);

    // 3) the shock item: the thump instead of the old flash sound, and a shake that ends.
    const shock = await page.evaluate(async () => { const g = __game; quiet(); delete document.body.dataset.skyGearSound; g.P.shake = 0; const ok = skyFlashbang.throw ? skyFlashbang.throw() : (dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit1' })), true);
      let peak = 0; for (let i = 0; i < 12; i++) { g.advance(1 / 60); peak = Math.max(peak, g.P.shake || 0); } for (let i = 0; i < 30; i++) g.frameOnce(1 / 60);
      return { ok, played: skyImpact.stats.played.shock || 0, old: document.body.dataset.skyGearSound || null, peak: +peak.toFixed(2), end: +(g.P.shake || 0).toFixed(2) }; });
    check('shock', shock.played === 1 && !shock.old && shock.peak > .3 && shock.end < .05, shock);

    // 4) the hook: launch at once, ratchet while pulling, clunk at the end; a pause stops the ratchet.
    const hook = await page.evaluate(async () => {
      const g = __game, c = g.P, sky = __skyInternals, H = skyImpact.hook, raf = () => new Promise(r => requestAnimationFrame(r)), out = {};
      const start = () => { quiet(); c.state = 'hook'; c.hook = [c.pos.x + 12, c.pos.y + 6, c.pos.z]; c.hookT = 0; sky.Tt.wall(); };
      g.placeAt({ x: 0, y: 12, z: 0, yaw: 0 }); const f0 = H.fires; start(); out.fire = H.fires - f0; for (const T = performance.now(); performance.now() - T < 450;); /* a slow device: the next frame comes 0.45 s later, and the launch still sounds once */ for (let i = 0; i < 5; i++) await raf(); out.fireOnce = H.fires - f0; out.reel = !!H.reel;
      g.setMode('pause'); for (let i = 0; i < 4; i++) await raf(); out.pausedReel = !!H.reel; out.pausedEnds = H.ends;
      g.setMode('play'); quiet(); for (let i = 0; i < 4; i++) await raf(); out.resumedReel = !!H.reel;
      c.state = 'normal'; const e0 = H.ends; for (let i = 0; i < 4; i++) await raf(); out.end = H.ends - e0; out.reelAfter = !!H.reel; out.wallStill = (() => { const n = H.fires; sky.Tt.wall(); return H.fires === n; })(); return out;
    });
    check('hook', hook.fire === 1 && hook.fireOnce === 1 && hook.reel && !hook.pausedReel && hook.pausedEnds === 0 && hook.resumedReel && hook.end === 1 && !hook.reelAfter && hook.wallStill, hook);
    check('no page errors', errors.length === 0, errors); await context.close();

    // 5) the switch.
    const off = await open('&impactSfx=0');
    const old = await off.page.evaluate(async () => { quiet(); await sleep(600); const b = skyBlastBarrels.barrels.find(x => x.active); __game.placeAt({ x: b.x + 2, y: b.y, z: b.z, yaw: 0 }); skyBlastBarrels.detonate(b); return { played: skyImpact.stats.played, ready: skyImpact.bankReady }; });
    check('?impactSfx=0', Object.keys(old.played).length === 0 && !old.ready && off.errors.length === 0, { ...old, errors: off.errors });
  } catch (error) { failed++; console.error(error); } finally { await browser.close(); server.kill(); }
  if (failed) { console.log(`${failed} failed`); process.exit(1); } console.log('PASS impact sfx browser');
})();
