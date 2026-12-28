// Zombie vault in the real game: jump at a close zombie from a standstill to vault it; timed to its attack,
// the zombies around stagger too. Player-only steps, so the zombies hold the set-up state.
// 12/08 から既定の判定「合わせて押す」には地面からの踏み台が無い（bench/parry-browser.cjs が確かめる）。ここは前の作り ?parry=0 を見る。
const assert = require('node:assert/strict'), { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const port = 8799, base = process.env.RUNNING_QA_URL || `http://127.0.0.1:${port}/`;
(async () => {
  let server, browser;
  try {
    if (!process.env.RUNNING_QA_URL) {
      server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { stdio: 'ignore' });
      for (let i = 0; i < 50; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
    }
    browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
      args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    for (const map of (process.env.MAPS||'index.html,temple.html').split(',')) {
      const errors = [];
      const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: 1280, height: 720 } });
      await ctx.addInitScript(() => window.__hold = true);
      await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
      const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message));
      await p.goto(base + map + '?parry=0&ascent=0', { waitUntil: 'domcontentloaded', timeout: 120000 });
      await p.waitForFunction(() => window.skyZombieVault && document.body.dataset.skyHumanLoaded === 'true', null, { timeout: 120000 });
      await p.locator('#bStart').click();
      await p.waitForFunction(() => __game.mode === 'play' && __skyInternals.Jt.filter(z => !z.dead).length >= 3, null, { timeout: 240000 });
      const r = await p.evaluate(() => {
        const g = __game, c = g.P, s = __skyInternals, dt = 1 / 60;
        g.S.sendLog = false; g.S.autoFire = g.S.aimAuto = false; c.invuln = Infinity;
        const alive = s.Jt.filter(z => !z.dead), [A, B, C] = alive;
        for (const z of alive.slice(3)) z.dead = true;
        for (const k of Object.keys(g.keys)) g.keys[k] = false;
        c.vel.set(0, 0, 0);
        for (let i = 0; i < 60; i++) g.playerStep(dt);
        const home = c.pos.clone(), yaw = c.yaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw), sx = Math.cos(yaw), sz = -Math.sin(yaw);
        const place = (z, f, side, extra) => { z.pos.set(home.x + fx * f + sx * side, home.y, home.z + fz * f + sz * side); z.vel.set(0, 0, 0);
          Object.assign(z, { stun: 0, atkT: 0, atkCD: 5, act: null, stalker: false, dead: false }, extra); };
        const press = () => { dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' })); };
        function trial(setup) {
          c.pos.copy(home); c.vel.set(0, 0, 0); c.yaw = yaw; c.state = 'normal'; c.onGround = true; c.jumpBuf = 0;
          window.skyZombieVault.cancel(); window.skyAirTrick?.cancel();
          setup();
          for (let i = 0; i < 4; i++) { g.playerStep(dt); }
          const stomps = g.stats.stomps || 0;
          press();
          const frames = [];
          for (let i = 0; i < 40; i++) {
            g.playerStep(dt / 2); g.playerStep(dt / 2); g.cam(dt); skyHumanView.update(dt);
            frames.push({ vy: c.vel.y, y: c.pos.y - home.y, ground: c.onGround, pose: document.body.dataset.skyHumanZombieVault || '' });
          }
          return { vault: (g.stats.stomps || 0) - stomps, maxVy: Math.max(...frames.map(f => f.vy)), peak: Math.max(...frames.map(f => f.y)),
            poses: frames.filter(f => f.pose).map(f => f.pose.split(':')[0]),
            stun: [A, B, C].map(z => +z.stun.toFixed(2)), flash: document.getElementById('zombieVaultFlash')?.style.opacity ?? null };
        }
        const plain = trial(() => { place(A, 1.2, 0); place(B, 0, 2); place(C, -2, .4); });
        const just = trial(() => { place(A, 1.2, 0, { atkT: .2 }); place(B, 0, 2); place(C, -2, .4); });
        const far = trial(() => { place(A, 1.8, 0); place(B, 0, 6); place(C, -6, 0); });
        return { plain, just, far, jumpVel: g.S.jumpVel, stompUp: g.S.stompUp, info: document.body.dataset.skyZombieVault };
      });
      console.log(map, JSON.stringify({ plain: { ...r.plain, poses: r.plain.poses.length }, just: { ...r.just, poses: r.just.poses.length }, far: { vault: r.far.vault, maxVy: r.far.maxVy } }));
      assert.equal(r.plain.vault, 1, `${map}: standing jump at a zombie 1.2 m ahead vaults it`);
      assert.ok(Math.abs(r.plain.maxVy - r.stompUp) < .6, `${map}: the vault uses the stomp launch`);
      assert.ok(r.plain.peak > 1.9, `${map}: clears the zombie's head (${r.plain.peak})`);
      assert.ok(r.plain.stun[0] >= .7 && r.plain.stun[1] === 0 && r.plain.stun[2] === 0, `${map}: plain vault staggers only the target`);
      assert.ok(r.plain.poses.length > 15 && r.plain.poses.every(k => k === 'vault'), `${map}: vault pose plays`);
      assert.equal(r.just.vault, 1);
      assert.ok(r.just.stun[0] >= 1.1 && r.just.stun[1] >= .95 && r.just.stun[2] >= .95, `${map}: just vault staggers the crowd (${r.just.stun})`);
      assert.ok(r.just.poses.length > 15 && r.just.poses.every(k => k === 'just'), `${map}: cartwheel pose plays`);
      assert.equal(r.far.vault, 0, `${map}: from a standstill, a zombie 1.8 m away is out of reach (normal jump)`);
      assert.ok(Math.abs(r.far.maxVy - r.jumpVel) < .6, `${map}: normal jump otherwise`);
      assert.deepEqual(errors, [], `${map}: page errors`);
      await ctx.close();
    }
    console.log('PASS zombie vault: standing vault, launch unchanged, just vault staggers the crowd, normal jump out of reach');
  } finally { await browser?.close(); server?.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
