// Auto dodge in the real pages: a bite with the cooldown ready becomes a dodge (no life lost) that ends 3 m+ away;
// a second bite inside the cooldown lands as before. Positions are controlled; this is not a human play test.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process'), { chromium } = require('playwright');
const port = Number(process.env.SKY_TEST_PORT || 18821), base = `http://127.0.0.1:${port}/`;
(async () => {
  let browser, server;
  try {
    server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { stdio: 'ignore' });
    for (let i = 0; i < 60; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
    browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
      args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    for (const map of (process.env.MAPS || 'index.html,temple.html').split(',')) {
      const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: 1280, height: 720 } });
      await ctx.addInitScript(() => window.__hold = true);
      await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
      const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message));
      await p.goto(base + map + '?parry=0&dodgeSlow=0', {   // 自動のかわし（12/08 から既定は「合わせて押す」）
      waitUntil: 'domcontentloaded', timeout: 120000 });
      await p.waitForFunction(() => window.skyAutoDodge && document.body.dataset.skyHumanLoaded === 'true', null, { timeout: 180000 });
      await p.locator('#bStart').click();
      await p.waitForFunction(() => __game.mode === 'play' && __skyInternals.Jt.filter(z => !z.dead).length >= 1, null, { timeout: 240000 });
      const r = await p.evaluate(() => {
        const g = __game, c = g.P, s = __skyInternals, dt = 1 / 60;
        g.S.sendLog = false; g.S.autoFire = g.S.aimAuto = false;
        const alive = s.Jt.filter(z => !z.dead), [A] = alive;
        for (const z of alive.slice(1)) z.dead = true; // only the attacker (temple can start with a single chaser)
        for (const k of Object.keys(g.keys)) g.keys[k] = false;
        // An open spot (12/06 STEP 3): a path node with flat floor and nothing up to 4 m for 4.5 m in every direction, so the front vault
        // (which rises to 2.1 m) and the wall kick (which needs a wall) do not decide the outcome. The wall kick has its own test.
        const floorAt = (x, z, y) => s.near(x - .05, z - .05, x + .05, z + .05).some(b => b.solid && !b.off && b.type !== 'mono' && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && Math.abs(b.maxY - y) < .3);
        const openDirs = (x, y, z) => { let n = 0; for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, ux = Math.sin(a), uz = Math.cos(a); let ok = true;
          for (let d = .3; d <= 4.5 && ok; d += .25) ok = s.oe(x + ux * d, y + .1, z + uz * d, .35, 3.9) && floorAt(x + ux * d, z + uz * d, y); if (ok) n++; } return n; };
        const spot = g.NAV.nodes.find(n => Math.abs(n.x) < 75 && Math.abs(n.z) < 45 && openDirs(n.x, n.y, n.z) >= 16);
        if (spot) c.pos.set(spot.x, spot.y + .001, spot.z);
        for (let i = 0; i < 60; i++) g.playerStep(dt);
        const home = c.pos.clone(), yaw = c.yaw;
        const out = [];
        for (const [name, f, sd, want] of [['front', .9, 0, 'over'], ['side', 0, .9, 'kick'], ['behind', -.9, 0, 'roll']]) {
          let done = null, fallback = null;
          for (let k = 0; k < 8 && !done; k++) {
            const a = yaw + k * Math.PI / 4, fx = -Math.sin(a), fz = -Math.cos(a), sx = Math.cos(a), sz = -Math.sin(a);
            c.pos.copy(home); c.vel.set(0, 0, 0); c.yaw = a; c.state = 'normal'; c.onGround = true; c.invuln = 0;
            window.skyAutoDodge.reset(); window.skyZombieVault?.cancel();
            A.pos.set(home.x + fx * f + sx * sd, home.y, home.z + fz * f + sz * sd); A.vel.set(0, 0, 0);
            Object.assign(A, { stun: 0, atkT: .2, atkCD: 5, act: null, stalker: false, dead: false, biteHold: false, biteCrowd: false }); window.skyBite?.reset?.();
            
            const life = c.life;
            s.hurtPlayerFromZombie(A);
            const info = JSON.parse(document.body.dataset.skyAutoDodge || '{}');
            if (c.life !== life) { c.life = life; continue; }
            const frames = [];
            let landed = null, wasAir = false;
            for (let i = 0; i < 90 && !landed; i++) { g.advance(dt); A.vel.set(0, A.vel.y, 0); skyHumanView.update(dt); frames.push(document.body.dataset.skyHumanZombieVault || '');
              if (!c.onGround) wasAir = true; else if (wasAir) landed = { t: i * dt, x: c.pos.x, z: c.pos.z }; }
            // Measured at the landing: after that the attacker (stunned 1 s) starts chasing again.
            const away = landed ? Math.hypot(landed.x - A.pos.x, landed.z - A.pos.z) : 0;
            // A second bite right away: the cooldown is not ready, so it lands as before.
            const life2 = c.life; c.invuln = 0;
            s.hurtPlayerFromZombie(A);
            const res = { name, kind: info.kind, from: info.from, to: info.to, end: [+c.pos.x.toFixed(2), +c.pos.z.toFixed(2)], landT: landed && +landed.t.toFixed(2), att: [+A.pos.x.toFixed(2), +A.pos.z.toFixed(2)], away: +away.toFixed(2), ground: c.onGround, stun: +A.stun.toFixed(2), posed: frames.filter(Boolean).length,
              second: life2 - c.life, cooldown: window.skyAutoDodge.cooldown };
            c.life = life2;
            if (info.kind === want) done = res; else fallback = fallback || res;
          }
          out.push(done || fallback || { name, kind: 'none' });
        }
        // 12/06: a runner keeps the stick held. The dodge must still land on the spot that was checked for safety.
        const held = [];
        for (const key of ['KeyS', 'KeyA', 'KeyW']) {
          let done = null;
          for (let k = 0; k < 8 && !done; k++) {
            const a = yaw + k * Math.PI / 4, fx = -Math.sin(a), fz = -Math.cos(a);
            c.pos.copy(home); c.vel.set(0, 0, 0); c.yaw = a; c.state = 'normal'; c.onGround = true; c.invuln = 0;
            window.skyAutoDodge.reset(); window.skyBite?.reset?.(); window.skyZombieVault?.cancel();
            A.pos.set(home.x + fx * .9, home.y, home.z + fz * .9); A.vel.set(0, 0, 0);
            Object.assign(A, { stun: 0, atkT: .2, atkCD: 5, act: null, stalker: false, dead: false, biteHold: false, biteCrowd: false });
            const life = c.life; s.hurtPlayerFromZombie(A);
            if (c.life !== life) { c.life = life; continue; }
            const info = JSON.parse(document.body.dataset.skyAutoDodge || '{}');
            dispatchEvent(new KeyboardEvent('keydown', { code: key }));
            let wasAir = false, land = null;
            for (let i = 0; i < 120 && !land; i++) { g.advance(dt); A.vel.set(0, A.vel.y, 0); if (!c.onGround) wasAir = true; else if (wasAir) land = [c.pos.x, c.pos.z]; }
            dispatchEvent(new KeyboardEvent('keyup', { code: key }));
            done = { key, miss: land ? +Math.hypot(land[0] - info.to[0], land[1] - info.to[1]).toFixed(2) : 99, flying: window.skyAutoDodge.flying };
            for (let i = 0; i < 3; i++) g.advance(dt);
            done.released = !window.skyAutoDodge.flying;
          }
          held.push(done || { key, miss: 99 });
        }
        return { out, held, icon: !!document.getElementById('autoDodgeGauge'), counts: window.skyAutoDodge.counts };
      });
      console.log(map, JSON.stringify(r));
      for (const t of r.out) {
        assert.notEqual(t.kind, 'none', `${map} ${t.name}: a dodge was possible in some direction`);
        assert.ok(t.away >= 2.8, `${map} ${t.name}: ends ${t.away} m from the attacker`);
        assert.ok(t.ground, `${map} ${t.name}: landed`);
        assert.ok(t.posed > 5, `${map} ${t.name}: the body played the move`);
        assert.equal(t.second, 1, `${map} ${t.name}: a second bite inside the cooldown lands`);
      }
      for (const h of r.held) { assert.ok(h.miss < .3, `${map}: with ${h.key} held the dodge lands ${h.miss} m from the checked spot`); assert.ok(h.released, `${map}: control returns after landing (${h.key})`); }
      assert.equal(r.out[0].kind, 'over'); assert.equal(r.out[2].kind, 'roll');
      assert.ok(r.icon, `${map}: the dodge gauge is in the skill dock`);
      assert.deepEqual(errors, [], `${map}: no page errors`);
      await ctx.close();
    }
    console.log('PASS auto dodge: bite → dodge 3 m away with the body move, cooldown lets the next bite land');
  } finally { await browser?.close(); server?.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
