// Air trick in the real game: a second jump press mid-air spins the body only.
// Same start, same frames, with and without the press: position, velocity and heading must match exactly.
// Also: the body is upright again before touchdown, the camera does not turn, and a press near the ground does nothing.
const assert = require('node:assert/strict'), { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const port = 8797, base = process.env.RUNNING_QA_URL || `http://127.0.0.1:${port}/`;
(async () => {
  let server, browser;
  try {
    if (!process.env.RUNNING_QA_URL) {
      server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { stdio: 'ignore' });
      for (let i = 0; i < 50; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
    }
    browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
      args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    for (const map of ['index.html']) {
      const errors = [];
      const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: 1280, height: 720 } });
      await ctx.addInitScript(() => window.__hold = true);
      await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
      const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message));
      await p.goto(base + map + '?airTrick=1', { waitUntil: 'domcontentloaded', timeout: 120000 });
      await p.waitForFunction(() => window.skyAirTrick && document.body.dataset.skyHumanLoaded === 'true', null, { timeout: 120000 });
      await p.locator('#bStart').click();
      await p.waitForFunction(() => __game.mode === 'play', null, { timeout: 60000 });
      const r = await p.evaluate(() => {
        const g = __game, c = g.P, s = __skyInternals, dt = 1 / 60;
        g.S.sendLog = false; g.S.autoFire = g.S.aimAuto = false; c.invuln = Infinity;
        for (const z of s.Jt) z.dead = true;
        const start = { pos: c.pos.clone(), yaw: c.yaw };
        const press = () => { dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); };
        function run(lift, vy, pressAt, frames, yaw = start.yaw, trick = true) {
          window.skyAirTrick.cancel(); window.skyAirTrick.enabled = trick;
          c.pos.copy(start.pos); c.pos.y += lift; c.yaw = yaw;
          c.vel.set(-Math.sin(yaw) * 5.5, vy, -Math.cos(yaw) * 5.5);
          c.onGround = false; c.state = 'normal'; c.airT = .2; c.jumpBuf = 0; c.coyote = 0; c.swingFlight = c.swingFall = null;
          for (const k of Object.keys(g.keys)) g.keys[k] = false;
          const trace = [];
          for (let i = 0; i < frames; i++) {
            if (i === pressAt) press();
            for (let k = 0; k < 2; k++) g.playerStep(dt / 2);
            g.cam(dt); const q = s.Se.quaternion.clone(); skyHumanView.update(dt);
            trace.push({ pos: c.pos.toArray(), vel: c.vel.toArray(), yaw: c.yaw, ground: !!c.onGround, state: c.state,
              trick: document.body.dataset.skyHumanAirTrick || '', camTurn: q.angleTo(s.Se.quaternion) });
          }
          window.skyAirTrick.enabled = true;
          return trace;
        }
        // Same press with the trick off and on: the press itself may arm other things (a zip line catch), the trick must add nothing.
        // High in open air (long fall: the sideways twist).
        const high = [run(14, 2, 3, 50, start.yaw, false), run(14, 2, 3, 50)];
        // A jump from the floor in a direction with room to land (a front flip).
        let yaw = start.yaw;
        for (let k = 0; k < 16; k++) {
          const y = start.yaw + k * Math.PI / 8, t = run(.05, 7.5, -1, 60, y, false);
          const land = t.findIndex(f => f.ground);
          if (land >= 38 && t.slice(0, land).every(f => Math.hypot(f.vel[0], f.vel[2]) > 4.5 && f.state === 'normal')) { yaw = y; break; }
        }
        const low = [run(.05, 7.5, 3, 60, yaw, false), run(.05, 7.5, 3, 60, yaw)];
        // Press just before touchdown: no trick.
        const late = run(.05, 7.5, 34, 60, yaw);
        return { high, low, late, info: document.body.dataset.skyAirTrick || '' };
      });
      const same = (a, b, label) => {
        for (let i = 0; i < a.length; i++) {
          for (let k = 0; k < 3; k++) {
            assert.ok(Math.abs(a[i].pos[k] - b[i].pos[k]) < 1e-9, `${map} ${label}: position differs at frame ${i}`);
            assert.ok(Math.abs(a[i].vel[k] - b[i].vel[k]) < 1e-9, `${map} ${label}: velocity differs at frame ${i}`);
          }
          assert.equal(a[i].yaw, b[i].yaw, `${map} ${label}: heading differs`);
        }
      };
      same(r.high[0], r.high[1], 'high');
      same(r.low[0], r.low[1], 'low');
      const highTrick = r.high[1].filter(t => t.trick);
      assert.ok(highTrick.length > 10, `${map}: trick plays in open air`);
      assert.ok(highTrick[0].trick.startsWith('twist'), `${map}: a long drop gets the sideways twist (${highTrick[0].trick})`);
      assert.equal(r.high[0].filter(t => t.trick).length, 0, `${map}: no trick without the press`);
      const camDiff = Math.max(...r.high[1].map((t, i) => Math.abs(t.camTurn - r.high[0][i].camTurn))), camMax = Math.max(...r.high[1].map(t => t.camTurn));
      console.log(map, { camDiff, camMax });
      assert.ok(camDiff < 1e-4, `${map}: the body pose never turns the camera (${camDiff})`);
      const lowTrick = r.low[1].filter(t => t.trick);
      const landed = r.low[1].findIndex(t => t.ground);
      const lastTrick = r.low[1].map(t => !!t.trick).lastIndexOf(true);
      console.log(map, { lowTrick: lowTrick.length, kind: lowTrick[0]?.trick.split(':')[0], landedFrame: landed, lastTrickFrame: lastTrick });
      assert.ok(lowTrick.length > 10 && lowTrick[0].trick.startsWith('front'), `${map}: a floor-to-floor jump gets the front flip`);
      assert.ok(landed < 0 || lastTrick < landed, `${map}: upright again before touchdown`);
      assert.equal(r.late.filter(t => t.trick).length, 0, `${map}: a press just before touchdown does nothing`);
      assert.deepEqual(errors, [], `${map}: page errors`);
      await ctx.close();
      { // 12/13: off unless ?airTrick=1 (本人「ジャンプする時に無駄に横回転する」)
        const c2 = await browser.newContext({ locale: 'ja-JP', viewport: { width: 1280, height: 720 } });
        await c2.addInitScript(() => window.__hold = true);
        await c2.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
        const q = await c2.newPage(); await q.goto(base + map, { waitUntil: 'domcontentloaded', timeout: 120000 });
        await q.waitForFunction(() => window.skyAirTrick, null, { timeout: 120000 });
        assert.equal(await q.evaluate(() => window.skyAirTrick.enabled), false, 'the air trick is off by default');
        await c2.close();
      }
    }
    console.log('PASS air trick (off by default, ?airTrick=1): physics unchanged, body-only spin, upright before touchdown, no spin near the ground');
  } finally { await browser?.close(); server?.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
