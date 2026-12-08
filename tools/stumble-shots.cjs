// Close-up photo strips of the chasers' stumble / fall reactions (dodge-show.js `react`), from the side, in the real page.
// One row of bodies per shot: a Unity zombie, a townsfolk zombie and a dog, each given the same reaction at the same time.
// Look at these before and after changing how a chaser falls (AGENTS.md: 見た目を直すときは、先に近くから連続写真を撮って原因を見る).
//   node tools/stumble-shots.cjs [reaction...]      reaction = down | down:back | crash | pressDown | sinkDown | reel ...
//   windup: the bite wind-up of parry.js (stumble-pose.js WINDUP: coil → lunge → strike, then the 0.35 s hold after the bite), over WIND seconds (default 0.5 = 0.2 s warning + 0.3 s wind-up)
//   VARIANT=0.9,0.5,0.2 (shape: <.4 all fours, <.75 one knee, else sprawl; pace; mirror)
//   MAP=index|temple  OUT=browser-evidence/stumble  QUERY="dodgePlan=old"  DUR=2.5  SPEED=5 (dive speed, m/s)  DIST=5.2  TIMES=0.05,0.2,...
// Writes $OUT/<reaction>/t-NN.jpg and $OUT/<reaction>.jpg (the strip), and prints what was measured.
const fs = require('node:fs');
const { spawn, spawnSync } = require('node:child_process'), { chromium } = require('playwright');
const port = Number(process.env.SKY_TEST_PORT || 18941), base = `http://127.0.0.1:${port}/`;
const out = process.env.OUT || 'browser-evidence/stumble', page = (process.env.MAP || 'index') + '.html';
const dur = Number(process.env.DUR || 2.5), speed = Number(process.env.SPEED || 5), dist = Number(process.env.DIST || 5.2);
const wind = Number(process.env.WIND || .5);
const times = (process.env.TIMES || (kindsArg().includes('windup') ? '0,0.12,0.25,0.31,0.37,0.44,0.5,0.6,0.7,0.85' : null) || '0.04,0.14,0.26,0.4,0.55,0.75,1.0,1.4,1.8,2.05,2.25,2.45').split(',').map(Number);
function kindsArg() { return process.argv.slice(2); }
const kinds = process.argv.slice(2).length ? process.argv.slice(2) : ['down', 'down:back', 'crash', 'pressDown', 'sinkDown'];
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
    // The ordinary page (the ?dodgeDemo=1 entrance removes every chaser it did not place itself, each frame).
    await p.goto(base + page + '?shakeMoment=0&parry=0' + (process.env.QUERY ? '&' + process.env.QUERY : ''), { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => window.skyAutoDodge && window.skyDodgeShow && document.body.dataset.skyHumanLoaded === 'true');
    await p.locator('#bStart').click();
    await p.waitForFunction(() => __game.mode === 'play' && __skyInternals.Jt.filter(z => !z.dead).length >= 1);
    await p.evaluate(() => window.skyDogModel?.load?.());
    await p.waitForFunction(() => !window.skyDogModel || window.skyDogModel.ready?.() !== false, null, { timeout: 60000 }).catch(() => {});
    await p.evaluate(([dist, wind]) => {
      const g = __game, c = g.P, s = __skyInternals, dt = 1 / 60, GAP = 2.7, HALF = GAP + 1.6;
      g.S.sendLog = false; g.S.autoFire = g.S.aimAuto = false;
      // Only the three bodies of the strip: the run's own chasers are removed as they appear.
      const mine = new Set(), sweep = () => { for (const z of s.Jt) if (!mine.has(z) && !z.remove) { z.dead = true; z.remove = true; } };
      const floorAt = (x, z, y) => s.near(x - .05, z - .05, x + .05, z + .05).some(b => b.solid && !b.off && b.type !== 'mono' && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ && Math.abs(b.maxY - y) < .12);
      // A flat strip 9 m long with nothing between it and a camera `dist` m to the side.
      const find = () => {
        for (let r = 0; r < 60; r += 1.5) for (let a = 0; a < (r ? 16 : 1); a++) {
          const cx = c.pos.x + Math.sin(a * Math.PI / 8) * r, cz = c.pos.z + Math.cos(a * Math.PI / 8) * r;
          const tops = s.near(cx - .05, cz - .05, cx + .05, cz + .05).filter(b => b.solid && !b.off && b.type !== 'mono' && cx > b.minX && cx < b.maxX && cz > b.minZ && cz < b.maxZ).map(b => b.maxY);
          for (const y of tops) for (let k = 0; k < 8; k++) {
            const ang = k * Math.PI / 4, ux = Math.sin(ang), uz = Math.cos(ang), rx = uz, rz = -ux; let ok = true;
            for (let d = -HALF; d <= HALF && ok; d += .4) for (const w of [-.7, 0, .7]) { const x = cx + ux * d + rx * w, z = cz + uz * d + rz * w; if (!floorAt(x, z, y) || !s.oe(x, y + .1, z, .3, 2.2)) { ok = false; break; } }
            for (let d = -HALF; d <= HALF && ok; d += 1) for (let w = 1; w <= dist + .3 && ok; w += .5) ok = s.oe(cx + ux * d + rx * w, y + .5, cz + uz * d + rz * w, .2, 1.4);
            if (ok) return { x: cx, y, z: cz, ux, uz };
          }
        }
        return null;
      };
      const spot = find(); if (!spot) throw new Error('no flat strip found');
      window.__spot = spot;
      const make = kind => {
        const keep = Math.random; Math.random = () => kind === 'town' ? .9 : .1;
        let z; try { z = new s.ri(spot.x, spot.y + .01, spot.z); } finally { Math.random = keep; }
        s.Jt.push(z); mine.add(z);
        if (kind === 'dog') window.skyZombieTypes?.dressDog?.(z); else z.kind = 'walker';   // or the run's own mix turns some into dogs
        return z;
      };
      sweep(); for (let i = 0; i < 5; i++) { g.advance(dt); sweep(); }
      window.__Z = ['unity', 'town', 'dog'].map(make);
      // The player stands off to the side, behind the camera, out of the way (and cannot be hurt).
      window.__set = (back) => {
        const { x, y, z, ux, uz } = spot, rx = uz, rz = -ux;
        c.pos.set(x + rx * (dist + 3), y, z + rz * (dist + 3)); c.vel.set(0, 0, 0); c.invuln = 99; c.life = 3; c.state = 'normal'; c.onGround = true;
        c.yaw = Math.atan2(rx, rz);   // facing the strip, so the game's own camera has the bodies in view (it hides what it cannot see)
        for (let i = 0; i < 20; i++) g.cam(dt);
        window.__Z.forEach((zb, i) => {
          const d = (i - 1) * GAP - (back ? -.6 : .6);
          zb.pos.set(x + ux * d, y + .01, z + uz * d); zb.vel.set(0, 0, 0);
          // Facing along the strip (the body's front is -Z at yaw 0); `back`: facing the other way, so the fall is backwards.
          const f = back ? -1 : 1; zb.yaw = Math.atan2(-ux * f, -uz * f);
          Object.assign(zb, { stun: 0, atkT: 0, atkCD: 9, act: null, stalker: false, dead: false, remove: false, biteHold: false, biteCrowd: false, fall: null, rise: null, spawnT: 0, hp: Infinity });
        });
        window.skyDodgeShow.reset?.();
        for (let i = 0; i < 3; i++) { g.advance(dt); sweep(); }
        window.__Z.forEach((zb, i) => { const d = (i - 1) * GAP - (back ? -.6 : .6); zb.pos.set(x + ux * d, y + .01, z + uz * d); zb.vel.set(0, 0, 0); const f = back ? -1 : 1; zb.yaw = Math.atan2(-ux * f, -uz * f); });
      };
      window.__go = (type, dur, speed, variant) => {
        const { ux, uz } = spot;
        window.__wind = null;
        if (type === 'windup') { window.__wind = window.__Z.map(zb => ({ zb, r: { fixed: null, dx: 0, dz: 0 }, at: zb.pos.clone(), yaw: zb.yaw })); window.__t = 0; return; }
        if (window.skyDodgeShow.stumble) window.skyDodgeShow.stumble.force = variant;
        for (const zb of window.__Z) {
          zb.stun = dur; zb.lastHitT = g.time;
          if (type === 'down' || type === 'crash') { zb.vel.x = ux * speed; zb.vel.z = uz * speed; }
          window.skyDodgeShow.react(zb, type, dur, { x: ux, z: uz });
        }
        window.__t = 0;
      };
      const side = new (g.debug.camera.constructor)(50, 16 / 9, .05, 400);
      window.__shot = (until) => {
        while (window.__t < until - 1e-6) { g.advance(dt); g.cam(dt); sweep(); window.__t += dt; for (const zb of window.__Z) zb.atkCD = 9; c.invuln = 99;
          if (window.__wind) for (const w of window.__wind) { w.zb.pos.copy(w.at); w.zb.vel.set(0, 0, 0); w.zb.yaw = w.yaw; }   // 溜めは、その場で（追手の AI に歩かせない）
        }
        const { x, y, z, ux, uz } = spot, rx = uz, rz = -ux, G = g.debug.camera;
        side.aspect = G.aspect; side.updateProjectionMatrix();
        side.position.set(x + rx * dist, y + 1.15, z + rz * dist); side.lookAt(x, y + .75, z); side.updateMatrixWorld(true);
        const keep = { p: G.position.clone(), q: G.quaternion.clone(), fov: G.fov };
        G.position.copy(side.position); G.quaternion.copy(side.quaternion); G.fov = side.fov; G.updateProjectionMatrix(); G.updateMatrixWorld(true);
        for (const zb of window.__Z) if (zb.m?.root) zb.m.root.visible = true;
        // 溜めは、ゲームと同じく描く直前（character-look.js の後）に骨を曲げる。先に曲げると character-look.js が控えの値へ戻す。
        if (window.__wind && !window.__windHooked) { window.__windHooked = true; const sc = g.debug.scene, before = sc.onBeforeRender;
          sc.onBeforeRender = function (...a) { before?.apply(this, a); for (const w of window.__wind || []) if (w.r.fixed) w.ok = window.skyDodgeShow.stumble.apply(w.zb, w.r, window.__t, 1); }; }
        if (window.__wind) for (const w of window.__wind) { const a = window.__t <= window.__windDur ? window.skyDodgeShow.windupAt(window.__t / window.__windDur, { left: window.__windDur - window.__t, dist: 1.15 }) : window.skyDodgeShow.windupAt(1, { after: window.__t - window.__windDur }); w.r.fixed = a; w.info = { name: a.pose.name, w: +a.w.toFixed(2), ok: w.ok, yaw: +(w.zb.yaw || 0).toFixed(2), root: +(w.zb.m?.root?.rotation?.y || 0).toFixed(2), pose: w.r.pose || null }; }
        g.debug.renderer.render(g.debug.scene, G); const url = g.debug.renderer.domElement.toDataURL('image/jpeg', .9);
        G.position.copy(keep.p); G.quaternion.copy(keep.q); G.fov = keep.fov; G.updateProjectionMatrix(); G.updateMatrixWorld(true);
        return { url, info: window.__Z.map(zb => ({ kind: zb.dog ? 'dog' : zb.m?.src?.kind === 'existing' ? 'town' : 'unity', stun: +(zb.stun || 0).toFixed(2), r: window.skyDodgeShow.reaction?.(zb),
          moved: +Math.hypot(zb.pos.x - x, zb.pos.z - z).toFixed(2),
          feet: (() => { const B = zb.m?.skyStumbleBones; if (!B) return null; const v = new (G.position.constructor)(); return [B.lFoot, B.rFoot].map(b => { b.getWorldPosition(v); return [+v.x.toFixed(3), +(v.y - y).toFixed(3), +v.z.toFixed(3)]; }); })(), pose: window.__wind ? window.__wind.find(w => w.zb === zb)?.info : window.skyDodgeShow.poseInfo?.(zb) || null })) };
      };
      window.__windDur = wind;
    }, [dist, wind]);
    fs.mkdirSync(out, { recursive: true });
    for (const kind of kinds) {
      const [type, mod] = kind.split(':'), name = kind.replace(':', '-'), dir = `${out}/${name}`;
      fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
      await p.evaluate(b => window.__set(b), mod === 'back');
      await p.evaluate(([t, d, s, v]) => window.__go(t, d, s, v), [type, dur, mod === 'back' ? -speed : speed, process.env.VARIANT ? process.env.VARIANT.split(',').map(Number) : null]);
      const files = []; let last = null, prevInfo = null; const slide = {};
      for (let i = 0; i < times.length; i++) {
        const r = await p.evaluate(t => window.__shot(t), times[i]);
        const f = `${dir}/t-${String(i).padStart(2, '0')}.jpg`; fs.writeFileSync(f, Buffer.from(r.url.split(',')[1], 'base64')); files.push(f); last = r.info;
        // 足の滑り：続けて床にある（高さ 0.12 m 未満）足が、2 枚の間に水平に動いた距離の合計（体ごと・m）。体そのものが動いた分は引く。
        if (prevInfo) r.info.forEach((b, k) => { const a = prevInfo[k]; if (!b.feet || !a?.feet) return; for (let j = 0; j < 2; j++) { const P0 = a.feet[j], P1 = b.feet[j];
          if (P0[1] < .12 && P1[1] < .12) slide[b.kind] = +((slide[b.kind] || 0) + Math.hypot(P1[0] - P0[0], P1[2] - P0[2])).toFixed(3); } });
        prevInfo = r.info;
      }
      console.log(name, JSON.stringify(last)); console.log(name, 'slide', JSON.stringify(slide));
      // The strip: 4 across, each frame labelled with its time.
      const py = `
import sys
from PIL import Image, ImageDraw
files = sys.argv[2:]; times = [float(t) for t in sys.argv[1].split(',')]
ims = [Image.open(f).resize((640, 360)) for f in files]
cols = 4; rows = (len(ims) + cols - 1) // cols
W = Image.new('RGB', (640 * cols, 360 * rows))
for i, im in enumerate(ims):
    d = ImageDraw.Draw(im); d.rectangle([0, 0, 92, 22], fill=(0, 0, 0)); d.text((6, 5), '%.2f s' % times[i], fill=(255, 255, 255))
    W.paste(im, ((i % cols) * 640, (i // cols) * 360))
W.save(files[0].rsplit('/', 2)[0] + '/${name}.jpg', quality=84)
`;
      const r = spawnSync('python3', ['-c', py, times.join(','), ...files], { encoding: 'utf8' }); if (r.status) console.log(r.stderr);
    }
    if (errors.length) console.log('errors:', errors.slice(0, 5));
  } finally { await browser?.close(); server?.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
