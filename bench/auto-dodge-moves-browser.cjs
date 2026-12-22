// Auto dodge STEP 3 (docs/AUTO_DODGE_MOTION_PLAN_2026-12-06.md): each move in the real page, from an open spot.
//   wall  a wall 1 m away (supplied by the test) → leap, two steps up it, backflip off it; the attacker is slammed (1.5 s)
//   crowd three around → over their heads
//   over  from the front → handstand over the attacker
//   kick  from the side → kick it away, backflip the other way
//   roll  from behind → dive roll
// Checks: the move is chosen, lands on the floor 3 m+ from the attacker, never faster than running (6 m/s), the body plays the
// move's own clip of key poses (dodgeMove_<kind>) and faces the move, no ledge grab on the way. With ?layerCap=256 (a device that
// cannot take the poses) the same moves still run with the old rotation-only body. Writes side-view film strips for the eye.
// The game is stepped with advance() (the full frame with its clocks), because the moves' phases run on the game clock.
const assert = require('node:assert/strict'), fs = require('node:fs');
const { spawn } = require('node:child_process'), { chromium } = require('playwright');
const port = Number(process.env.SKY_TEST_PORT || 18901), base = `http://127.0.0.1:${port}/`, out = 'browser-evidence/auto-dodge-moves';
(async () => {
  let browser, server;
  try {
    fs.mkdirSync(out, { recursive: true });
    server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { stdio: 'ignore' });
    for (let i = 0; i < 60; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
    browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
      args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    const all = {};
    for (const [variant, query, film] of [['poses', '?parry=0&dodgeSlow=0&dodgePoses=1&dodgeStyle=0', !process.env.NO_FILM], ['capped', '?parry=0&dodgeSlow=0&dodgePoses=1&layerCap=256&dodgeStyle=0', false]]) {
      const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: 960, height: 540 } });
      await ctx.addInitScript(() => window.__hold = true);
      await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
      const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message)); p.setDefaultTimeout(240000);
      await p.goto(base + 'index.html' + query + '&roofs=0');
      await p.waitForFunction(() => window.skyAutoDodge && window.skyStartReadiness?.ready && document.body.dataset.skyHumanLoaded === 'true');
      await p.locator('#bStart').click();
      await p.waitForFunction(() => __game.mode === 'play' && __skyInternals.Jt.filter(z => !z.dead).length >= 1);
      await p.evaluate(() => {
        const g = __game, c = g.P, s = __skyInternals, dt = 1 / 60;
        g.S.sendLog = false; g.S.autoFire = g.S.aimAuto = false;
        // No chaser may come besides the three set up below. Besides the timers (spawnT, surgeT) the game also spawns from the score
        // marker (MARK: from 2 s of game time, up to two "guard" chasers about 7-60 m away, the marker weighted to the way the runner
        // faces = the 'over' direction), the night script (SCR), the quiet-time pace (PACE) and the stalker (STALK). Same switches as the
        // game's mission mode and bench/parry-browser.cjs. Until 12/09 a marker guard sometimes rose about 12 m ahead just before the
        // 'over' trial (the first one after 2 s): the vault would have landed next to it, so the respite planner rightly took the back
        // roll ("over: chosen roll", 5 of 22 CI runs on 12/08-12/09).
        g.GAME.spawnT = g.GAME.surgeT = Infinity; g.SCR.off = g.PACE.off = g.MARK.off = true; if (g.STALK) g.STALK.spawned = true;
        // Three chasers are needed for the crowd; make sure there are at least three.
        const alive = s.Jt.filter(z => !z.dead);
        window.__Z = alive.slice(0, 3);
        for (const z of alive.slice(3)) z.dead = true;
        const floorAt = (x, z, y) => s.near(x - .05, z - .05, x + .05, z + .05).some(b => b.solid && !b.off && b.type !== 'mono' && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && Math.abs(b.maxY - y) < .3);
        const openDirs = (x, y, z) => { let n = 0; for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, ux = Math.sin(a), uz = Math.cos(a); let ok = true;
          for (let d = .3; d <= 5 && ok; d += .25) ok = s.oe(x + ux * d, y + .1, z + uz * d, .35, 3.6) && floorAt(x + ux * d, z + uz * d, y); if (ok) n++; } return n; };
        const spot = g.NAV.nodes.find(n => Math.abs(n.x) < 70 && Math.abs(n.z) < 40 && openDirs(n.x, n.y, n.z) >= 16);
        if (!spot) throw Error('no open spot');
        window.__home = { x: spot.x, y: spot.y + .001, z: spot.z };
        window.__realFree = s.oe;
        window.__trial = (kind) => {
          const Z = window.__Z, home = window.__home, A = Z[0], yaw = 0, fx = -Math.sin(yaw), fz = -Math.cos(yaw), sx = Math.cos(yaw), sz = -Math.sin(yaw);
          s.oe = window.__realFree;
          window.skyAutoDodge.reset(); window.skyBite?.reset?.(); window.skyZombieVault?.cancel();
          c.pos.set(home.x, home.y, home.z); c.vel.set(0, 0, 0); c.yaw = yaw; c.state = 'normal'; c.onGround = true; c.invuln = 0; c.catchCD = 0;
          for (let i = 0; i < 4; i++) g.playerStep(dt);
          c.pos.set(home.x, home.y, home.z); c.vel.set(0, 0, 0);
          const put = (z, f, sd, extra = {}) => { z.pos.set(home.x + fx * f + sx * sd, home.y, home.z + fz * f + sz * sd); z.vel.set(0, 0, 0);
            Object.assign(z, { stun: 0, atkT: 0, atkCD: 5, act: null, stalker: false, dead: false, biteHold: false, biteCrowd: false, fall: null }, extra); };
          for (const z of Z) put(z, -30, 30);
          // 場面に用意した 3 体のほかの追手を消す（12/09）。湧きを止めていても途中で 1 体湧くことがあり、14 m 以内に来た回は
          // 「越える」の余裕が 2.0 → 1.3 秒に下がって、余裕で技を選ぶ決まりどおり前転が選ばれ、検査が落ちていた（CI でときどき）。
          for (const z of s.Jt) if (!z.dead && !Z.includes(z)) z.dead = true;
          let wall = null;
          if (kind === 'wall') {
            // A tall wall 1 m to the east (+X), 6 m wide, 4 m high. The attacker comes from the front.
            wall = { x0: home.x + 1, x1: home.x + 1.6, z0: home.z - 3, z1: home.z + 3 };
            s.oe = (x, y, z, r, h) => (x + r > wall.x0 && x - r < wall.x1 && z + r > wall.z0 && z - r < wall.z1 && y < home.y + 4 && y + h > home.y) ? false : window.__realFree(x, y, z, r, h);
            put(A, .9, 0, { atkT: .2 });
          }
          if (kind === 'crowd') { put(A, .9, 0, { atkT: .2 }); put(Z[1], -.2, 1.1); put(Z[2], -.2, -1.1); }
          if (kind === 'over') put(A, .9, 0, { atkT: .2 });
          if (kind === 'kick') put(A, .2, .9, { atkT: .2 });
          if (kind === 'roll') put(A, -.9, 0, { atkT: .2 });
          const start = { x: c.pos.x, z: c.pos.z }, a0 = { x: A.pos.x, z: A.pos.z };
          // The move choice weighs every chaser within 14 m (dodge-respite.js, RESPITE.radius): stop plainly if one that is not ours is near.
          const stray = s.Jt.find(z => !z.dead && !Z.includes(z) && Math.hypot(z.pos.x - home.x, z.pos.z - home.z) < 20);
          if (stray) throw Error(`${kind}: a chaser that is not part of the test is ${Math.hypot(stray.pos.x - home.x, stray.pos.z - home.z).toFixed(1)} m away (born: ${stray.born || 'at the start'})`);
          const life = c.life; s.hurtPlayerFromZombie(A);
          const info = JSON.parse(document.body.dataset.skyAutoDodge || '{}');
          const dodged = c.life === life, stun0 = +A.stun.toFixed(2);
          let maxH = 0, states = new Set(), clips = new Set(), facings = [], landed = null, wasAir = false, t = 0, frames = 0;
          for (let i = 0; i < 150 && !landed; i++) {
            const bx = c.pos.x, bz = c.pos.z;
            g.advance(dt); for (const z of Z) if (z !== A || !(A.stun > 0)) z.vel.set(0, z.vel.y, 0); g.cam(dt); skyHumanView.update(dt); t += dt;
            if (window.skyAutoDodge.flying) maxH = Math.max(maxH, Math.hypot(c.pos.x - bx, c.pos.z - bz) / dt);
            states.add(c.state); if (document.body.dataset.skyHumanDodgeClip) { clips.add(document.body.dataset.skyHumanDodgeClip); frames++; }
            const f = window.skyZombieVault?.active?.facing; if (f !== undefined) facings.push(f);
            if (!c.onGround) wasAir = true; else if (wasAir && !window.skyAutoDodge.flying) landed = { x: c.pos.x, z: c.pos.z, y: c.pos.y };
          }
          s.oe = window.__realFree;
          return { kind, dodged, chosen: info.kind, maxH: +maxH.toFixed(2), states: [...states], clips: [...clips], clipFrames: frames,
            facing: facings.length ? +facings[0].toFixed(2) : null, landed: !!landed, t: +t.toFixed(2), stun0,
            yDiff: landed ? +Math.abs(landed.y - home.y).toFixed(2) : null,
            away: landed ? +Math.hypot(landed.x - A.pos.x, landed.z - A.pos.z).toFixed(2) : null,
            moved: landed ? +Math.hypot(landed.x - start.x, landed.z - start.z).toFixed(2) : null,
            pushed: +Math.hypot(A.pos.x - a0.x, A.pos.z - a0.z).toFixed(2),
            others: [Z[1], Z[2]].map(z => +z.stun.toFixed(2)), wallDist: landed && wall ? +(wall.x0 - landed.x).toFixed(2) : null };
        };
      });
      const res = {};
      for (const kind of ['wall', 'crowd', 'over', 'kick', 'roll']) res[kind] = await p.evaluate(k => window.__trial(k), kind);
      if (film) {
        // Side-view film strip of each move (camera 5 m to the side of the start, the body seen as a player would not: for checking poses).
        for (const kind of ['wall', 'crowd', 'over', 'kick', 'roll']) {
          const shots = await p.evaluate(kind => {
            const g = __game, c = g.P, s = __skyInternals, dt = 1 / 60, home = window.__home, Z = window.__Z, A = Z[0];
            s.oe = window.__realFree; window.skyAutoDodge.reset(); window.skyBite?.reset?.(); window.skyZombieVault?.cancel();
            c.pos.set(home.x, home.y, home.z); c.vel.set(0, 0, 0); c.yaw = 0; c.state = 'normal'; c.onGround = true; c.invuln = 0;
            const put = (z, f, sd) => { z.pos.set(home.x + sd, home.y, home.z - f); z.vel.set(0, 0, 0); Object.assign(z, { stun: 0, atkT: 0, atkCD: 5, act: null, dead: false, biteHold: false }); };
            for (const z of Z) put(z, -30, 30);
            for (const z of s.Jt) if (!z.dead && !Z.includes(z)) z.dead = true;   // 場面の 3 体のほかは消す（上と同じ）
            let wall = null;
            if (kind === 'wall') { wall = { x0: home.x + 1, x1: home.x + 1.6, z0: home.z - 3, z1: home.z + 3 };
              s.oe = (x, y, z, r, h) => (x + r > wall.x0 && x - r < wall.x1 && z + r > wall.z0 && z - r < wall.z1 && y < home.y + 4 && y + h > home.y) ? false : window.__realFree(x, y, z, r, h); }
            if (kind === 'crowd') { put(A, .9, 0); put(Z[1], -.2, 1.1); put(Z[2], -.2, -1.1); }
            else if (kind === 'kick') put(A, .2, .9); else if (kind === 'roll') put(A, -.9, 0); else put(A, .9, 0);
            A.atkT = .2;
            s.hurtPlayerFromZombie(A);
            const cam = g.debug.camera.clone(), urls = [];
            const side = kind === 'wall' || kind === 'kick' ? [0, 0, 6] : [6, 0, 0];
            for (let i = 0; i < 56; i++) {
              g.advance(dt); for (const z of Z) if (!(z.stun > 0)) z.vel.set(0, z.vel.y, 0); g.cam(dt); skyHumanView.update(dt);
              if (i % 7 === 3) {
                cam.position.set(home.x + side[0], home.y + 1.6, home.z + side[2]); cam.lookAt(home.x + (kind === 'wall' ? -1 : 0), home.y + 1.2, home.z + (kind === 'kick' ? 0 : -1.2));
                cam.updateMatrixWorld(true); g.debug.renderer.render(g.debug.scene, cam); urls.push(g.debug.renderer.domElement.toDataURL('image/jpeg', .8));
              }
            }
            s.oe = window.__realFree; return urls;
          }, kind);
          shots.forEach((u, i) => fs.writeFileSync(`${out}/${kind}-${i}.jpg`, Buffer.from(u.split(',')[1], 'base64')));
        }
      }
      all[variant] = { res, errors };
      console.log(variant, JSON.stringify(res));
      await ctx.close();
    }
    for (const variant of ['poses', 'capped']) {
      const { res, errors } = all[variant];
      for (const [kind, r] of Object.entries(res)) {
        assert.ok(r.dodged && r.chosen === kind, `${variant} ${kind}: chosen ${r.chosen}`);
        assert.ok(r.landed && r.yDiff < .3, `${variant} ${kind}: landed on the floor`);
        assert.ok(!r.states.includes('ledge'), `${variant} ${kind}: no ledge grab on the way`);
        assert.ok(r.maxH <= 6.2, `${variant} ${kind}: never faster than running (${r.maxH} m/s)`);
        assert.ok(r.away >= 2.8, `${variant} ${kind}: ${r.away} m from the attacker`);
        // A move that ends on a chaser's head plays its own leg, then the stomp off it (dodgeMove_stomp / relay).
        if (variant === 'poses') assert.ok(r.clips[0] === 'dodgeMove_' + kind && r.clips.slice(1).every(c => /^dodgeMove_(stomp|relay)$/.test(c)) && r.clipFrames > 10, `${kind}: plays its key poses (${r.clips})`);
        else assert.equal(r.clips.length, 0, `${kind}: no key poses on a capped device`);
      }
      assert.ok(res.wall.stun0 >= 1.4 && res.wall.wallDist >= 3.4, `${variant} wall: slammed attacker, lands ${res.wall.wallDist} m from the wall`);
      assert.ok(res.wall.facing !== null && Math.abs(Math.abs(res.wall.facing) - Math.PI / 2) < .45, `${variant} wall: the body faces the wall`);
      assert.ok(res.kick.pushed >= 1.2 && res.kick.facing !== null && Math.abs(Math.abs(res.kick.facing) - Math.PI / 2) < .6, `${variant} kick: attacker kicked away, body faces it`);
      assert.ok(res.crowd.others.every(v => v > 0), `${variant} crowd: the others stagger`);
      assert.deepEqual(errors, [], `${variant}: no page errors`);
    }
    console.log('PASS auto dodge moves: wall kick, crowd, handstand vault, kick, dive roll; key poses when allowed, rotation-only when capped');
  } finally { await browser?.close(); server?.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
