// 暁鐘の寺の池の音（12/06、temple-dress.js の waterSteps）：池の中を走ると足音が水の音に替わる・池の外では替わらない・
// 池の中の追手の足音も水の音・池に跳び込むと大きな水の音。音の部品を作った数を数える（耳では聞かない）。
//   node bench/temple-water-sfx-browser.cjs     （Playwright。tools/temple/harness.cjs のサーバーを使う）
const assert = require('node:assert/strict'); const { open } = require('../tools/temple/harness.cjs');
(async () => {
  const { page, errors, close } = await open({ difficulty: 'normal', query: '&paraglider=0' });
  try {
    const r = await page.evaluate(async () => {
      const g = __game, s = __skyInternals, T = SKY_TEMPLE, dt = 1 / 60, W = window.skyTempleDress.waterSteps, ctx = s.Ut && s.Ut.ctx;
      if (ctx && ctx.state !== 'running') { try { await ctx.resume(); } catch {} }
      let made = 0; const orig = ctx.createBufferSource.bind(ctx); ctx.createBufferSource = () => { made++; return orig(); };
      g.GAME.spawnT = g.GAME.surgeT = 1e9; g.P.invuln = 1e9;
      const R = g.debug.renderer; R.render = R.clear = () => {};   // 12/25：見るのは音だけなので描かない（描くと約 500 コマで 9〜12 分かかり、制限の 12 分をまたいで落ちた）
      const run = (from, to, sec) => { const [x, y, z] = T.at(...from), [tx, , tz] = T.at(to[0], to[1], 0); g.placeAt({ x, y, z, yaw: Math.atan2(-(tx - x), -(tz - z)) });
        dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' })); for (let i = 0; i < sec / dt; i++) { g.P.yaw = Math.atan2(-(tx - g.P.pos.x), -(tz - g.P.pos.z)); g.frameOnce(dt); } dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' })); for (let i = 0; i < 20; i++) g.frameOnce(dt); };
      const z0 = { ...W }; const keep = g.zombies.find(z => !z.dead); for (const z of g.zombies) if (z !== keep) z.remove = true; const [kx, ky, kz] = T.at(80, 56, 0); if (keep) keep.pos.set(kx, ky + 0.1, kz); for (let i = 0; i < 5; i++) g.frameOnce(dt);
      run([60, 12, 0], [70, 22], 1.5); const dry = { ...W };                 // 東の庭（池の外）
      run([-3, 12, -1.8], [10, 31], 2.0); const wet = { ...W };              // 池の中
      // 池に跳び込む：池の北西の上 2.5 m から落とす
      const [x, y, z] = T.at(-4, 31, 2.5); g.placeAt({ x, y, z, yaw: 0 }); g.P.vel.set(0, -8, 0); for (let i = 0; i < 60; i++) g.frameOnce(dt); const jumped = { ...W };
      // 池の中の追手：人を池の中に立たせ、追手 1 体を池の反対の岸の水の中に置いて歩かせる
      const zb = { ...W }; if (keep) { const [px, py, pz] = T.at(9, 31, -1.8); g.placeAt({ x: px, y: py, z: pz, yaw: 0 }); const [zx, zy, zz] = T.at(1, 23, -1.8); keep.pos.set(zx, zy + 0.05, zz); keep.vel.set(0, 0, 0); for (let i = 0; i < 180; i++) { g.P.invuln = 1e9; g.frameOnce(dt); } }
      const zw = { ...W };
      return { zb, zw, kept: !!keep, ctx: ctx ? ctx.state : 'none', made, z0, dry, wet, jumped, inPond: window.skyTempleDress.water.inWater(g.P.pos) };
    });
    if (r.ctx !== 'running') { console.log('SKIP temple water sfx: audio is ' + r.ctx); return; }
    assert.equal(r.dry.splash - r.z0.splash, 0, 'outside the pond the steps stay dry: ' + JSON.stringify(r));
    assert.ok(r.wet.splash - r.dry.splash >= 3, 'running in the pond splashes: ' + JSON.stringify(r));
    assert.ok(r.jumped.land - r.wet.land >= 1 || r.jumped.splash > r.wet.splash, 'falling into the pond makes a splash: ' + JSON.stringify(r));
    if (r.kept) assert.ok(r.zw.zsplash - r.zb.zsplash >= 2, 'a chaser walking in the pond splashes: ' + JSON.stringify({ zb: r.zb, zw: r.zw }));
    assert.ok(r.made > 0, 'the splash builds audio nodes');
    assert.equal(errors.length, 0, errors.join('\n'));
    console.log(`PASS temple water sfx: ${r.wet.splash - r.dry.splash} splashes running in the pond, 0 outside, landing in it: land ${r.jumped.land - r.wet.land} / steps ${r.jumped.splash - r.wet.splash}, a chaser in it: ${r.zw.zsplash - r.zb.zsplash} splashes`);
  } finally { await close(); }
})().catch(e => { console.error(e); process.exit(1); });
