// Films the auto dodge moves in the real page (docs/AUTO_DODGE_MOTION_PLAN_2026-12-06.md): the chasers walk in and bite on their
// own (nothing is forced after placing them 2.6 m away), and after the move the chasers keep chasing, so the clip shows whether the
// dodge really buys distance. Two views from the same run: the player's follow camera (page screenshot, HUD included, real time)
// and a side camera every game step (for 1/2 speed). Wall kick and slide use a real wall / low ceiling found in the map.
// Writes frames to $OUT/<kind>/{f,s}-NNNN.jpg and $OUT/<kind>.json (measured distances). Encode with tools/dodge-film.py.
//   node tools/dodge-film.cjs [kinds...]   (MAP=index|canyon|temple, OUT=browser-evidence/dodge-film)
const fs = require('node:fs');
const { spawn } = require('node:child_process'), { chromium } = require('playwright');
const port = Number(process.env.SKY_TEST_PORT || 18931), base = `http://127.0.0.1:${port}/`;
const out = process.env.OUT || 'browser-evidence/dodge-film', page = (process.env.MAP || 'index') + '.html';
const frames = process.env.FRAMES !== '0';
const kinds = process.argv.slice(2).length ? process.argv.slice(2) : ['wall', 'crowd', 'over', 'kick', 'roll', 'slide'];
(async () => {
  let browser, server;
  try {
    server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { stdio: 'ignore' });
    for (let i = 0; i < 60; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
    browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
      args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: 960, height: 540 } });
    await ctx.addInitScript(() => window.__hold = true);
    await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
    const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message)); p.setDefaultTimeout(300000);
    await p.goto(base + page + '?dodgePoses=1&shakeMoment=0');
    await p.waitForFunction(() => window.skyAutoDodge && window.skyStartReadiness?.ready && document.body.dataset.skyHumanLoaded === 'true');
    await p.locator('#bStart').click();
    await p.waitForFunction(() => __game.mode === 'play' && __skyInternals.Jt.filter(z => !z.dead).length >= 1);
    const layers = await p.evaluate(() => document.body.dataset.skyHumanDodgePoses);
    console.log('dodge poses:', layers);
    await p.evaluate(() => {
      const g = __game, c = g.P, s = __skyInternals, dt = 1 / 60;
      g.S.sendLog = false; g.S.autoFire = g.S.aimAuto = false; g.GAME.spawnT = g.GAME.surgeT = Infinity;
      const alive = s.Jt.filter(z => !z.dead);
      window.__Z = alive.slice(0, 3);
      for (const z of alive.slice(3)) z.dead = true;
      const floorAt = (x, z, y) => s.near(x - .05, z - .05, x + .05, z + .05).some(b => b.solid && !b.off && b.type !== 'mono' && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && Math.abs(b.maxY - y) < .3);
      const openDirs = (x, y, z, h = 3.6, reach = 5) => { let n = 0; for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, ux = Math.sin(a), uz = Math.cos(a); let ok = true;
        for (let d = .3; d <= reach && ok; d += .25) ok = s.oe(x + ux * d, y + .1, z + uz * d, .35, h) && floorAt(x + ux * d, z + uz * d, y); if (ok) n++; } return n; };
      window.__openDirs = openDirs;
      const reset = (home, yaw) => {
        window.skyAutoDodge.reset(); window.skyBite?.reset?.(); window.skyZombieVault?.cancel();
        c.pos.set(home.x, home.y, home.z); c.vel.set(0, 0, 0); c.yaw = yaw; c.state = 'normal'; c.onGround = true; c.invuln = 0; c.catchCD = 0; c.life = Math.max(c.life, 3);
        for (let i = 0; i < 4; i++) g.playerStep(dt);
        c.pos.set(home.x, home.y, home.z); c.vel.set(0, 0, 0);
      };
      const put = (z, x, y, zz, extra = {}) => { z.pos.set(x, y, zz); z.vel.set(0, 0, 0);
        Object.assign(z, { stun: 0, atkT: 0, atkCD: 0, act: null, stalker: false, dead: false, biteHold: false, biteCrowd: false, fall: null, rise: null, spawnT: 0 }, extra); };
      // Does an instant bite at this spot from this side pick the move? (used only to find spots; the film itself is not forced)
      const probe = (home, yaw, ang, kind) => {
        reset(home, yaw); const A = window.__Z[0];
        for (const z of window.__Z) put(z, home.x + 40, home.y, home.z + 40);
        put(A, home.x + Math.sin(ang) * .9, home.y, home.z + Math.cos(ang) * .9, { atkT: .2 });
        s.hurtPlayerFromZombie(A);
        const info = JSON.parse(document.body.dataset.skyAutoDodge || '{}');
        const ok = window.skyAutoDodge.flying && info.kind === kind && info.dodges !== window.__lastDodges;
        window.__lastDodges = info.dodges;
        reset(home, yaw); return ok;
      };
      window.__findSpot = (kind) => {
        const nodes = g.NAV.nodes.filter(n => Math.abs(n.y - (g.NAV.nodes[0]?.y ?? n.y)) < 99);
        // Default: an open spot (as in the browser test), the player facing -Z; the attacker side decides the move.
        const sides = { crowd: 0, over: Math.PI, kick: Math.PI / 2, roll: 0 };
        if (kind in sides) {
          // 6 m of open floor in 14 of 16 directions: the first chaser pushes the player up to 1.7 m before it bites.
          for (const n of nodes) if (Math.abs(n.x) < 70 && Math.abs(n.z) < 40 && openDirs(n.x, n.y, n.z, 3.6, 6) >= 14) return { home: { x: n.x, y: n.y + .001, z: n.z }, yaw: 0, ang: sides[kind] };
          return null;
        }
        // Wall kick / slide: walk the nav nodes and try 8 attacker sides; pick a spot where the move comes out, preferring open ground
        // around (so the clip is readable).
        let best = null;
        for (const n of nodes) {
          const home = { x: n.x, y: n.y + .001, z: n.z };
          if (!s.oe(home.x, home.y + .05, home.z, .35, kind === 'slide' ? 1 : 1.7)) continue;
          const open = openDirs(home.x, home.y, home.z, kind === 'slide' ? 1 : 3.6, 3.5);
          if (open < 5 || (best && open <= best.open)) continue;
          for (let k = 0; k < 8; k++) {
            const ang = k * Math.PI / 4, yaw = ang; // face the attacker (camera behind the player, attacker in front)
            // The chaser must be able to walk in from 2.6 m (floor and room all the way).
            let walk = true;
            for (let d = .6; d <= 2.6 && walk; d += .2) { const x = home.x + Math.sin(ang) * d, z = home.z + Math.cos(ang) * d; walk = floorAt(x, z, home.y) && (d < 1.2 && kind === 'slide' ? true : s.oe(x, home.y + .05, z, .3, 1.8)); }
            if (!walk) continue;
            if (probe(home, yaw + Math.PI, ang, kind)) { best = { home, yaw: yaw + Math.PI, ang, open }; break; }
          }
          if (best && best.open >= 9) break;
        }
        return best;
      };
      window.__setup = (kind, spot, seed = 1) => {
        const { home, yaw, ang } = spot, Z = window.__Z, A = Z[0];
        // Seeded randomness, so a run can be repeated exactly for filming.
        let st = seed >>> 0; Math.random = () => { st = (st + 0x6D2B79F5) >>> 0; let t = st; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
        reset(home, yaw); window.skyFollowCamera?.reset?.();
        for (const z of Z) put(z, home.x + 40, home.y, home.z + 40);
        // Chasers 2.6 m out; they walk in and bite by themselves.
        const at = (z, a, d) => put(z, home.x + Math.sin(a) * d, home.y, home.z + Math.cos(a) * d);
        // (the first to arrive pushes the player before it bites, so a ring arrives together only from closer in; the slide's
        // low ceiling is short, so its chaser starts 1 m out)
        at(A, ang, kind === 'crowd' ? 1.3 : kind === 'slide' ? 1 : 2.6);
        if (kind === 'crowd') { at(Z[1], ang + 2.1, 1.5); at(Z[2], ang - 2.1, 1.5); }
        document.getElementById('toast')?.classList.remove('on'); document.getElementById('hint')?.classList.remove('on');
        window.__run = { kind, home, A, t: 0, trig: null, startDodges: window.skyAutoDodge.counts.dodges, life: c.life, minAfter: Infinity, sideA: ang };
        for (let i = 0; i < 20; i++) { g.cam(dt); skyHumanView.update(dt); }
        return true;
      };
      const side = new (g.debug.camera.constructor)(50, 16 / 9, .05, 400);
      window.__step = (wantSide, wantFollow) => {
        const R = window.__run, A = R.A;
        g.advance(dt); g.cam(dt); skyHumanView.update(dt); R.t += dt;
        const counts = window.skyAutoDodge.counts;
        if (!R.trig && counts.dodges > R.startDodges) {
          const info = JSON.parse(document.body.dataset.skyAutoDodge || '{}');
          R.trig = { t: R.t, kind: info.kind, from: { x: c.pos.x, z: c.pos.z }, dir: info.to ? { x: info.to[0] - info.from[0], z: info.to[1] - info.from[1] } : null };
        }
        const near = Math.min(...window.__Z.filter(z => !z.dead).map(z => Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z)));
        if (R.trig && !window.skyAutoDodge.flying && c.onGround) { R.landed = R.landed || { t: R.t, near, x: c.pos.x, z: c.pos.z }; R.minAfter = Math.min(R.minAfter, near); }
        if (c.life < R.life) R.hurt = R.hurt || +R.t.toFixed(2);
        let url = null;
        if (wantSide) {
          // Side camera: 5.5 m off the dodge line, tracking the player.
          const d = R.trig?.dir, dl = d ? Math.hypot(d.x, d.z) || 1 : 1;
          const ux = d ? d.x / dl : Math.sin(R.sideA), uz = d ? d.z / dl : Math.cos(R.sideA);
          R.cam = R.cam || { x: c.pos.x, z: c.pos.z };
          R.cam.x += (c.pos.x - R.cam.x) * .15; R.cam.z += (c.pos.z - R.cam.z) * .15;
          side.aspect = g.debug.camera.aspect; side.updateProjectionMatrix();
          side.position.set(R.cam.x + uz * 5.5, R.home.y + 1.5, R.cam.z - ux * 5.5);
          side.lookAt(R.cam.x, R.home.y + 1.1, R.cam.z); side.updateMatrixWorld(true);
          g.debug.renderer.render(g.debug.scene, side); url = g.debug.renderer.domElement.toDataURL('image/jpeg', .92);
        }
        if (wantFollow) g.debug.renderer.render(g.debug.scene, g.debug.camera);
        return { url, t: R.t, trig: !!R.trig, flying: window.skyAutoDodge.flying, near: +near.toFixed(2), clip: document.body.dataset.skyHumanDodgeClip || '',
          pos: [+(c.pos.x - R.home.x).toFixed(2), +(c.pos.y - R.home.y).toFixed(2), +(c.pos.z - R.home.z).toFixed(2)], st: c.state, A: [+(A.pos.x - R.home.x).toFixed(2), +(A.pos.y - R.home.y).toFixed(2), +(A.pos.z - R.home.z).toFixed(2)], stun: +(A.stun || 0).toFixed(2) };
      };
    });
    for (const kind of kinds) {
      const spot = await p.evaluate(k => window.__findSpot(k), kind);
      if (!spot) { console.log(kind, 'no spot found'); continue; }
      const dir = `${out}/${kind}`; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
      // The chasers' own steps vary from run to run, so the same start does not always give the same move. Try up to TRIES times
      // without frames and report every result; film the first run that gives this move (all results go to the json).
      const tries = [];
      for (let k = 0; k < Number(process.env.TRIES || 1); k++) {
        await p.evaluate(([k, sp, sd]) => window.__setup(k, sp, sd), [kind, spot, k + 1]);
        let chosen = null;
        for (let i = 0; i < 300 && !chosen; i++) { const r = await p.evaluate(() => window.__step(false, false)); if (r.trig) chosen = await p.evaluate(() => window.__run.trig.kind); }
        tries.push(chosen);
        if (chosen === kind) break;
      }
      console.log(kind, 'tries', tries.join(' '));
      await p.evaluate(([k, sp, sd]) => window.__setup(k, sp, sd), [kind, spot, tries.length]);
      let fi = 0, si = 0, after = null, log = [];
      for (let step = 0; step < 60 * 6; step++) {
        const follow = step % 2 === 0;
        const r = await p.evaluate(([ws, wf]) => window.__step(ws, wf), [frames, follow && frames]);
        if (frames) fs.writeFileSync(`${dir}/s-${String(si++).padStart(4, '0')}.jpg`, Buffer.from(r.url.split(',')[1], 'base64'));
        if (follow && frames) await p.screenshot({ path: `${dir}/f-${String(fi++).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 92 });
        log.push([+r.t.toFixed(3), r.trig, r.flying, r.near, r.clip, r.pos, r.st, r.A, r.stun]);
        if (r.trig && !r.flying && after === null) after = step;
        if (after !== null && step - after >= 60 * 1.5) break;
        if (!r.trig && step > 60 * 3.5) break;
      }
      const run = await p.evaluate(() => { const R = window.__run; return { trig: R.trig, landed: R.landed, minAfter: R.minAfter, hurt: R.hurt || null, kind: R.kind }; });
      fs.writeFileSync(`${out}/${kind}.json`, JSON.stringify({ spot, run, tries, log }, null, 1));
      console.log(kind, JSON.stringify({ trigAt: run.trig?.t?.toFixed(2), chosen: run.trig?.kind, landedNear: run.landed?.near?.toFixed(2), minAfter: isFinite(run.minAfter) ? run.minAfter.toFixed(2) : null, hurt: run.hurt, frames: fi }));
    }
    console.log('errors', errors);
  } finally { await browser?.close(); server?.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
