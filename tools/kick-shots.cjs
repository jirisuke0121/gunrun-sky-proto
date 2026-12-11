// 技の横からの連続写真（赤の蹴り・遠い技。設計書 28 章）。ゲームのそのコマの描画のカメラを差し替えて撮る（2 回描かない）。
// 例：OUT=/tmp/k TIER=kick DR="[2,4.6]" EVERY=2 MAXI=60 CAM=5 SPAN=0.5 node tools/kick-shots.cjs（MAP=temple・AT="[x,y,z]"・QUERY="kickUp=0"・TIER=farKick|farStep|kick）
const fs = require('node:fs');
const { spawn } = require('node:child_process'), { chromium } = require('playwright');
const port = +(process.env.PORT || 18951), base = `http://127.0.0.1:${port}/`;
const out = process.env.OUT, page = (process.env.MAP || 'index') + '.html', want = process.env.TIER || 'farStep', near = JSON.parse(process.env.AT || 'null'), sideSign = /kick/i.test(want) ? -1 : 1, EV = +(process.env.EVERY || 5), MAXI = +(process.env.MAXI || 130), CD = +(process.env.CAM || 7.5), DR = JSON.parse(process.env.DR || '[4.8,6.3]'), SPAN = +(process.env.SPAN || 3);
(async () => {
  let browser, server;
  try {
    server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { stdio: 'ignore' });
    for (let i = 0; i < 60; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
    browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    const ctx = await browser.newContext({ locale: 'ja-JP', viewport: { width: 960, height: 540 } });
    await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
    const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message)); p.setDefaultTimeout(300000);
    await p.goto(base + page + '?campRush=0&shakeMoment=0&dodgeSlow=0' + (process.env.QUERY ? '&' + process.env.QUERY : ''), { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => window.skyAutoDodge && window.skyParry && window.skyDodgeShow && document.body.dataset.skyHumanLoaded === 'true', null, { timeout: 180000 });
    if (process.env.DOG) await p.waitForFunction(() => window.skyDogModel?.ready?.(), null, { timeout: 120000 });
    await p.locator('#bStart').click();
    await p.waitForFunction(() => __game.mode === 'play' && __skyInternals.Jt.filter(z => !z.dead).length >= 1, null, { timeout: 240000 });
    const r = await p.evaluate(([want, near, side, dog, EV, MAXI, CD, DR, SPAN, SKIPN]) => {
      const g = __game, s = __skyInternals, c = g.P, A = skyAutoDodge, P = skyParry, dt = 1 / 60, n = g.NAV.nodes;
      const step = () => { g.frameOnce(dt); if (g.GAME.t > 60) g.GAME.t = 60; };
      g.S.sendLog = false; g.S.autoFire = g.S.aimAuto = false; g.S.gunOn = false;
      g.GAME.spawnT = g.GAME.surgeT = 1e9; g.SCR.off = g.PACE.off = g.MARK.off = true; if (g.STALK) g.STALK.spawned = true;
      const Z = s.Jt.find(z => !z.dead && (dog || !z.dog)) || s.Jt.find(z => !z.dead); for (const z of s.Jt) if (z !== Z) { z.dead = true; z.pos.y -= 60; if (z.m?.root) z.m.root.visible = false; }
      if (dog) { Z.kind = null; Z.dog = false; window.skyZombieTypes.dressDog(Z); } else Z.kind = 'walker';
      const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
      const G = g.debug.camera, V = c.pos.constructor;
      // 撮る向きで、ゲームのそのコマの描画そのものを撮る（2 回描かない）。
      const R = g.debug.renderer, orig = R.render.bind(R); let sideCam = null;
      R.render = (sc, cam) => { if (cam !== G || !sideCam) return orig(sc, cam);
        const keep = { p: G.position.clone(), q: G.quaternion.clone(), fov: G.fov };
        G.position.copy(sideCam[0]); G.lookAt(sideCam[1]); G.fov = 50; G.updateProjectionMatrix(); G.updateMatrixWorld(true);
        if (Z.m?.root) Z.m.root.visible = true;
        orig(sc, cam);
        G.position.copy(keep.p); G.quaternion.copy(keep.q); G.fov = keep.fov; G.updateProjectionMatrix(); G.updateMatrixWorld(true); };
      const shot = (from, to) => { sideCam = [from, to]; return R.domElement.toDataURL('image/jpeg', .85); };
      const cand = n.filter(a => !near || (Math.abs(a.x - near[0]) < .6 && Math.abs(a.y - near[1]) < .3 && Math.abs(a.z - near[2]) < .6));
      for (const a of cand) for (const b of n) {
        const dy = b.y - a.y, d = Math.hypot(b.x - a.x, b.z - a.z); if (dy < .5 || dy > 3.6 || d < DR[0] || d > DR[1]) continue;
        const ux = (b.x - a.x) / d, uz = (b.z - a.z) / d, zd = side > 0 ? -1.2 : 1.6;
        A.reset(); P.reset(); P.cool = 3; skyDodgeShow.reset?.();
        c.pos.set(a.x, a.y, a.z); c.vel.set(0, 0, 0); c.state = 'normal'; c.onGround = true; c.invuln = 0; c.life = 3; c.airT = 0; c.yaw = Math.atan2(ux * -side, uz * -side);
        Object.assign(Z, { stun: 0, atkT: .45, atkCD: 5, act: null, stalker: false, dead: false, biteHold: false, biteCrowd: false, fall: null, rise: null, spawnT: 0, hp: 1e6, onGround: true });
        Z.pos.set(a.x - ux * zd, a.y, a.z - uz * zd); Z.vel.set(0, 0, 0);
        for (let i = 0; i < 40 && !(Z.atkT <= .12); i++) { c.pos.set(a.x, a.y, a.z); c.vel.set(0, 0, 0); if (side > 0) { Z.pos.set(a.x + ux * 1.2, a.y, a.z + uz * 1.2); Z.vel.set(0, 0, 0); } step(); }
        const zx = Z.pos.x, zz = Z.pos.z;
        Z.yaw = Math.atan2(-(c.pos.x - Z.pos.x), -(c.pos.z - Z.pos.z)); key('Space', 'keydown'); step(); key('Space', 'keyup');
        const fl = A.flight; if (!fl || A.lastChoice?.tier !== want) continue; if (window.__skip === undefined) window.__skip = SKIPN; if (window.__skip-- > 0 || Math.hypot(Z.pos.x - c.pos.x, Z.pos.z - c.pos.z) < .55) { for (let i = 0; i < 150; i++) step(); continue; }
        // 撮る向き：出だしと着地の中ほどを、進む線の横 9 m から。
        const end = A.lastChoice && fl, ex = a.x + ux * side * SPAN, ez = a.z + uz * side * SPAN;
        const mid = new V((a.x + ex) / 2, a.y + (+SPAN > 1 ? 2.2 : 1.3), (a.z + ez) / 2), from = new V(mid.x + uz * CD, a.y + 1.6, mid.z - ux * CD);
        sideCam = [from, mid]; const shots = [], info = []; window.__dbgSt = [];
        let landed = -1;
        for (let i = 0; i < MAXI; i++) { step(); if (i % EV === EV - 1) { shots.push(shot(from, mid)); info.push([i + 1, +(c.pos.y - a.y).toFixed(2), +Math.hypot(c.pos.x - a.x, c.pos.z - a.z).toFixed(2), +Z.stun.toFixed(1), +(Z.pos.y - a.y).toFixed(2), +Math.hypot(Z.pos.x - zx, Z.pos.z - zz).toFixed(2), (() => { const ps = skyZombieVault.pose(), h = skyZombieVault.active?.hit; return ps ? [+ps.movePhase.toFixed(2), ps.moveClip, +ps.pitch.toFixed(2), ps.shift ? [ps.shift.x, ps.shift.y, ps.shift.z].map(v => +v.toFixed(2)) : null, h?.chin ? [h.chin.x - a.x, h.chin.y - a.y, h.chin.z - a.z].map(v => +v.toFixed(2)) : null, document.body.dataset.skyHumanAction || ''] : null; })(), [Z.pos.x - a.x, Z.pos.z - a.z].map(v => +v.toFixed(2)), [+(Z.m.root.position.y - Z.pos.y).toFixed(2), skyDodgeShow.reactType(Z), Z.m.root.scale.y, Z.kind, Z.h]]); } if (landed < 0 && !A.flying && c.onGround) landed = i; if (landed >= 0 && i > landed + 25) break; }
        return { dbg: window.__dbgSt, a: [a.x, a.y, a.z], b: [b.x, b.y, b.z], tier: A.lastChoice.tier, kind: fl.kind, landed, dy: +(c.pos.y - a.y).toFixed(2), shots, info };
      }
      return null;
    }, [want, near, sideSign, !!process.env.DOG, EV, MAXI, CD, DR, SPAN, +(process.env.SKIP || 0)]);
    if (!r) { console.log('場面なし'); return; }
    fs.mkdirSync(out, { recursive: true });
    r.shots.forEach((u, i) => fs.writeFileSync(`${out}/t-${String(i).padStart(2, '0')}.jpg`, Buffer.from(u.split(',')[1], 'base64')));
    delete r.shots; console.log(JSON.stringify(r)); console.log(errors);
  } finally { await browser?.close(); server?.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
