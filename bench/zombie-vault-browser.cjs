// Zombie vault in the real game: jump at a close zombie from a standstill to vault it; timed to its attack,
// the zombies around stagger too. Player-only steps, so the zombies hold the set-up state.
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
    for (const map of (process.env.MAPS||'index.html,canyon.html,temple.html').split(',')) {
      const errors = [];
      const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: 1280, height: 720 } });
      await ctx.addInitScript(() => window.__hold = true);
      await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
      const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message));
      await p.goto(base + map, { waitUntil: 'domcontentloaded', timeout: 120000 });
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
        // 12/06 dodges. Side: a swing from the side turns the plain jump into a spin (same launch), the swinger staggers.
        window.skyZombieVault.reset();
        const dodge = () => JSON.parse(document.body.dataset.skyZombieDodge || '{}');
        const side = trial(() => { place(A, 0, 1.2, { atkT: .2 }); place(B, -6, 0); place(C, 6, 6); });
        side.kind = dodge().kind; side.twist = skyHumanView.debug?.() ? null : null;
        // Wall flip: a wall right behind (the page's free-space test reports it), two in front. The facing is chosen
        // where the real map leaves the way over open; only the wall behind is supplied by the test.
        const realFree = s.oe;
        let wy = null;
        for (let k = 0; k < 16 && wy === null; k++) {
          const a = yaw + k * Math.PI / 8, gx = -Math.sin(a), gz = -Math.cos(a);
          if (realFree(home.x + gx * 1.4, home.y + 2.1, home.z + gz * 1.4, .3, .9) && realFree(home.x + gx * 3.2, home.y + 1.4, home.z + gz * 3.2, .3, .9)) wy = a;
        }
        let wall = { kind: 'no-open-facing', maxVy: 0, stun: [0, 0] };
        if (wy !== null) {
          const gx = -Math.sin(wy), gz = -Math.cos(wy), hx = Math.cos(wy), hz = -Math.sin(wy);
          const put = (z, f, sd) => { z.pos.set(home.x + gx * f + hx * sd, home.y, home.z + gz * f + hz * sd); z.vel.set(0, 0, 0);
            Object.assign(z, { stun: 0, atkT: 0, atkCD: 5, act: null, stalker: false, dead: false }); };
          s.oe = (x, y, z, r, h) => ((x - home.x) * gx + (z - home.z) * gz < -.3 && y < home.y + 2) ? false : realFree(x, y, z, r, h);
          try {
            window.skyZombieVault.reset();
            wall = trial(() => { c.yaw = wy; put(A, 1.5, -.5); put(B, 1.9, .6); put(C, -6, 6); });
            wall.kind = dodge().kind; wall.why = window.skyZombieVault.why;
          } finally { s.oe = realFree; }
        }
        // Stamina: 3 dodges, then the next swing from the side is a plain jump.
        window.skyZombieVault.reset();
        const kinds = [];
        for (let i = 0; i < 4; i++) { const r = trial(() => { place(A, 0, 1.2, { atkT: .2 }); place(B, -6, 0); place(C, 6, 6); }); kinds.push(window.skyZombieVault.why); }
        const empty = dodge();
        return { plain, just, far, side, wall, empty, kinds, jumpVel: g.S.jumpVel, stompUp: g.S.stompUp, info: document.body.dataset.skyZombieVault };
      });
      console.log(map, JSON.stringify({ plain: { ...r.plain, poses: r.plain.poses.length }, just: { ...r.just, poses: r.just.poses.length }, far: { vault: r.far.vault, maxVy: r.far.maxVy } }));
      console.log(map, 'dodges', JSON.stringify({ side: { kind: r.side.kind, maxVy: r.side.maxVy, stun: r.side.stun[0] }, kinds: r.kinds, wall: { why: r.wall.why, kind: r.wall.kind, maxVy: r.wall.maxVy, peak: r.wall.peak, stun: r.wall.stun }, empty: r.empty }));
      assert.equal(r.side.kind, 'side', `${map}: a swing from the side turns the jump into the spin`);
      assert.ok(Math.abs(r.side.maxVy - r.jumpVel) < .6 && r.side.stun[0] >= .5, `${map}: the spin keeps the plain jump and staggers the swinger`);
      assert.equal(r.wall.kind, 'wall', `${map}: cornered against a wall with two ahead → wall flip`);
      assert.ok(Math.abs(r.wall.maxVy - r.stompUp) < .6 && r.wall.stun[0] > 0 && r.wall.stun[1] > 0, `${map}: the flip uses the stomp launch and staggers the crowd`);
      assert.deepEqual(r.kinds, ['side', 'side', 'side', 'no-stamina'], `${map}: the fourth dodge in a row has no stamina`);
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
