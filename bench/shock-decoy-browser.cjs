// 衝撃玉（flashbang.js）と分身（skill-decoy.js）の 12/07 の作り替え（docs/SHOCK_DECOY_2026-12-07.md）。旧市街と寺で確かめる：
// 衝撃玉＝その場で弾ける／両側 2.5 m の追手が外へ 3 m 以上飛ぶ／人は動かない／飛ばされた追手は duration 秒は噛めない・そのあと動ける／屋根の縁の追手は落ちて落下ダメージ。
// 分身＝既定は噛まれても消えず duration 秒もつ（12/10）／?decoyBite=1（12/07 の作り）は追手が噛みつくと消える（eaten）。
const assert = require('node:assert/strict'), { spawn } = require('node:child_process');
let chromium; try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require('playwright-core')); }
const { revealHomeControl } = require('./home-controls.cjs');
const PORT = 8818;
(async () => {
  const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { if (await fetch(`http://127.0.0.1:${PORT}/`).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const run = async (file, query = '') => {
    const context = await browser.newContext({ locale: 'ja-JP', viewport: { width: 1280, height: 720 } });
    await context.addInitScript(() => { window.__hold = true; });
    await context.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
    const page = await context.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message)); page.setDefaultTimeout(240000);
    await page.goto(`http://127.0.0.1:${PORT}/${file}?challengeDebug=1${query}`);
    await page.waitForFunction(() => window.__game && window.skyFlashbang && window.skyDecoy);
    const button = page.locator('[data-difficulty=normal]').first(); await revealHomeControl(page, button); await button.click(); await page.locator('#bStart').click();
    await page.waitForFunction(() => __game.mode === 'play');
    const result = await page.evaluate(() => {
      const g = __game, s = __skyInternals, c = g.P, F = window.skyFlashbang, D = window.skyDecoy, dt = 1 / 60, out = {};
      for (let i = 0; i < 900 && g.zombies.length < 2; i++) { c.invuln = 1e9; g.advance(dt); }
      g.GAME.spawnT = g.GAME.surgeT = 1e9; s.U.gunOn = false;
      const zs = g.zombies.slice(0, 2);
      for (const z of g.zombies.slice(2)) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = zs.length; out.zombies = zs.length;
      const tick = (n, each) => { for (let i = 0; i < n; i++) { c.invuln = 1e9; zs.forEach(z => { z.hp = Math.max(z.hp, 4); }); each?.(); g.advance(dt); } };
      const stand = (x, y, z) => { c.state = 'normal'; c.hook = null; c.vel.set(0, 0, 0); g.placeAt({ x, y: y + .02, z, yaw: 0 }); };
      const put = (z, x, y, zz) => { z.pos.set(x, y, zz); z.vel.set(0, 0, 0); z.stun = 0; z.spawnT = 0; z.rise = z.fall = z.act = null; z.dead = false; };
      const floor = (x, y, z) => !!s.raycast(x, y + .5, z, 0, -1, 0, .9), open = (x, y, z) => s.oe(x, y + .05, z, .35, 1.75);
      // 1) 平らな広い床：人の両側 2.5 m に追手。±9 m まで床が続き、体が通れる所を探す。
      const ground = g.NAV.nodes.filter(n => n.y <= .5);
      const wide = ground.find(n => { for (let d = -9; d <= 9; d += .5) if (!floor(n.x + d, n.y, n.z) || !open(n.x + d, n.y, n.z)) return false; return true; });
      if (wide) {
        stand(wide.x, wide.y, wide.z); zs.forEach((z, i) => put(z, wide.x + (i ? -2.5 : 2.5), wide.y, wide.z)); tick(2, () => zs.forEach((z, i) => put(z, wide.x + (i ? -2.5 : 2.5), wide.y, wide.z)));
        const p0 = [c.pos.x, c.pos.z], before = F.stats.affected, charges = F.charges;
        out.thrown = F.throw(); tick(4); out.hitsAfter4Frames = F.stats.affected - before; out.chargesUsed = charges - F.charges;
        tick(80);
        out.flung = zs.map((z, i) => +(Math.abs(z.pos.x - wide.x)).toFixed(2)); out.side = zs.map((z, i) => Math.sign(z.pos.x - wide.x));
        out.playerMoved = +Math.hypot(c.pos.x - p0[0], c.pos.z - p0[1]).toFixed(3);
        out.blindedMid = zs.map(z => F.blinded(z)); out.touchMid = zs.map(z => z.touching(99));
        tick(Math.round((F.config.duration + .4) * 60) - 84);
        out.blindedEnd = zs.map(z => F.blinded(z)); out.stunEnd = zs.map(z => +z.stun.toFixed(2));
      }
      // 2) 分身：追手が届く所で出す → 噛まれて消える。届かない所で出す → 6 秒もつ。
      const base = wide || ground[0];
      const decoy = near => {
        D.reset(); zs.forEach(z => { z.dead = false; z.remove = false; }); stand(base.x, base.y, base.z);
        // 途中の出来事で増えた追手も遠くへ（分身に届くのは zs[0] だけにする）。
        const hold = () => { zs.forEach((z, i) => { if (!near || i) put(z, 900 + i * 9, 0, 900); }); for (const z of g.zombies) if (!zs.includes(z)) z.pos.set(940, 0, 900); };
        if (near) put(zs[0], base.x + 3, base.y, base.z); hold(); tick(2, hold);
        const eaten0 = D.stats.eaten, ok = D.activate(); let life = 0;
        for (let i = 0; i < 420 && D.active; i++) { c.invuln = 1e9; zs.forEach(z => { z.hp = Math.max(z.hp, 4); }); hold(); g.advance(dt); life += dt; }
        return { ok, life: +life.toFixed(2), eaten: D.stats.eaten - eaten0, targetAfter: !!D.targetFor(zs[0]), cooldown: +D.cooldown.toFixed(1) };
      };
      out.decoyNear = decoy(true); out.decoyFar = decoy(false);
      // 3) 屋根の縁：+x へ 1〜3 m 先が 2.5 m 以上落ちる高い床。人は縁の反対側、追手は縁の手前。
      F.reset(); zs.forEach(z => { z.dead = false; }); const fallStats = window.skyZombieFall?.stats || s.zombieFall?.stats || null; out.hasFallStats = !!fallStats;
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      let roof = null;
      for (const n of g.NAV.nodes) { if (n.y < 3) continue;
        for (const [dx, dz] of dirs) {
          if (!floor(n.x, n.y, n.z) || !floor(n.x - dx * 1.5, n.y, n.z - dz * 1.5) || !open(n.x - dx * 1.5, n.y, n.z - dz * 1.5)) continue;
          let lip = 0; for (let d = .5; d <= 3; d += .5) { if (!open(n.x + dx * d, n.y, n.z + dz * d)) { lip = 0; break; } if (!s.raycast(n.x + dx * d, n.y + .5, n.z + dz * d, 0, -1, 0, 3)) { lip = d; break; } }
          // 縁の先は 3 m 以上落ちて、12 m 以内に床がある（奈落ではなく、落下ダメージで確かめる）。
          const far = lip + 2, hit = lip && open(n.x + dx * far, n.y, n.z + dz * far) && s.raycast(n.x + dx * far, n.y + .5, n.z + dz * far, 0, -1, 0, 12.5);
          if (hit && hit.t >= 3.5) { roof = { n, dx, dz, lip }; break; }
        }
        if (roof) break; }
      if (roof) {
        const { n, dx, dz } = roof; stand(n.x - dx * 1.5, n.y, n.z - dz * 1.5); const z = zs[0]; if (!g.zombies.includes(z)) g.zombies.push(z); /* 分身の確かめの間、町の外（x 900）で待たせた追手が片付けられていることがある（12/29） */ put(z, n.x, n.y, n.z); if (zs[1]) put(zs[1], 900, 0, 900);
        tick(2, () => { put(z, n.x, n.y, n.z); if (zs[1]) put(zs[1], 900, 0, 900); });
        const hp0 = z.hp = z.maxHp || z.hp, y0 = z.pos.y; F.throw();
        let minHp = hp0, died = false; for (let i = 0; i < 180; i++) { c.invuln = 1e9; if (zs[1]) put(zs[1], 900, 0, 900); g.advance(dt); minHp = Math.min(minHp, z.hp); died = died || z.dead; }
        out.roof = { y0: +y0.toFixed(1), drop: +(y0 - z.pos.y).toFixed(1), hp0, minHp: +minHp.toFixed(2), died };
      }
      out.cfg = { duration: F.config.duration, decoy: D.config.duration };
      return out;
    });
    // PC の走者には、描いた時に輪郭線が付く。付いた後も、分身（走者の写し）を作るのが重くならない。12/29 までは、投げるたびに何秒も止まっていた（この検査は画面を描かないので、見えていなかった）
    const twin = query ? null : await page.evaluate(() => {
      const g = __game, s = __skyInternals, body = () => s.ue.children.find(o => o.name === 'Unity challenge human'), lines = () => { const out = []; body()?.traverse(o => { if (o.userData.skyInkHull) out.push(o); }); return out; };
      s.c.life = 9; for (let i = 0; i < 60 && !lines().length; i++) g.frameOnce(1 / 60);
      const hulls = lines(), text = []; body().traverse(o => text.push(JSON.stringify(o.userData).length));   // three.js は写すとき userData を文字に書き出す
      const t = performance.now(), copy = window.skyHumanView.createDecoyAvatar(0xff65df), ms = Math.round(performance.now() - t); copy.dispose();
      return { hulls: hulls.length, linked: hulls.every(h => h.userData.skyOf?.isMesh), text: Math.max(...text), ms };
    });
    await context.close();
    return { ...result, twin, errors };
  };
  try {
    for (const file of ['index.html', 'temple.html']) {
      const r = await run(file); console.log(file, JSON.stringify(r));
      assert.deepEqual(r.errors, []); assert.equal(r.zombies, 2, `${file}: 追手が 2 体`);
      assert.equal(r.thrown, true); assert.equal(r.chargesUsed, 1);
      assert.equal(r.hitsAfter4Frames, 2, `${file}: 投げずにその場で弾ける（4 フレーム以内に 2 体に当たる）`);
      assert.ok(r.flung.every(d => d >= 5.5), `${file}: 2.5 m にいた追手が外へ 3 m 以上飛ぶ（${r.flung}）`); assert.deepEqual(r.side, [1, -1], `${file}: それぞれ外向き`);
      assert.ok(r.playerMoved < .3, `${file}: 人は動かない（${r.playerMoved} m）`);
      assert.deepEqual(r.blindedMid, [true, true]); assert.deepEqual(r.touchMid, [false, false], `${file}: 動けない間は噛めない`);
      assert.deepEqual(r.blindedEnd, [false, false], `${file}: ${r.cfg.duration} 秒で動けるようになる`);
      if (r.roof) assert.ok(r.roof.drop >= 1.5 && (r.roof.died || r.roof.minHp < r.roof.hp0), `${file}: 屋根の縁の追手は落ちて落下ダメージ（${JSON.stringify(r.roof)}）`);
      assert.equal(r.decoyNear.ok, true); assert.equal(r.decoyNear.eaten, 0, `${file}: 既定では追手が届いても分身は消えない`);
      assert.ok(Math.abs(r.decoyNear.life - r.cfg.decoy) < .1, `${file}: 噛まれても ${r.cfg.decoy} 秒もつ（${r.decoyNear.life} s）`);
      assert.equal(r.decoyNear.targetAfter, false); assert.ok(r.decoyNear.cooldown > 10, `${file}: 切れたあとも再使用待ちは続く`);
      assert.equal(r.decoyFar.eaten, 0); assert.ok(Math.abs(r.decoyFar.life - r.cfg.decoy) < .1, `${file}: 届かなければ ${r.cfg.decoy} 秒もつ（${r.decoyFar.life} s）`);
      assert.ok(r.twin.hulls > 0 && r.twin.linked, `${file}: PC の走者に輪郭線が付き、元の体につながっている`);
      assert.ok(r.twin.text < 20000 && r.twin.ms < 1500, `${file}: 輪郭線が付いた後も、分身を作るのが軽い（書き出す文字 ${r.twin.text}・${r.twin.ms} ms）`);
      const on = await run(file, '&decoyBite=1'); console.log(file, 'decoyBite=1', JSON.stringify(on.decoyNear));
      assert.equal(on.decoyNear.eaten, 1, `${file}: ?decoyBite=1 は追手が噛みつくと分身が消える`);
      assert.ok(on.decoyNear.life >= 1 && on.decoyNear.life < on.cfg.decoy - 1, `${file}: ?decoyBite=1 は 1 秒以上・${on.cfg.decoy} 秒より早く消える（${on.decoyNear.life} s）`);
    }
    console.log('shock + decoy ok');
  } finally { await browser.close(); server.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
