// 近づく声を実ゲームで確かめる：旧市街と寺で、近い 1 体が主役になる・近いほど回数が増える・切り替えで元の声に戻る・URL なしでは何も出ない。
const assert = require('node:assert/strict'), { open } = require('../tools/temple/harness.cjs');
(async () => {
  for (const file of ['index.html', 'temple.html']) {
    const { page, close, errors } = await open({ page: file, port: 8967, query: '&nearVoice=1&campRush=0&returnRush=0&loopRush=0&manualFire=1' });
    try {
      await page.waitForFunction(() => window.skyVoice.bankReady, null, { timeout: 60000 });
      const r = await page.evaluate(() => {
        const g = __game, s = __skyInternals, N = skyNearVoice, V = skyVoice, c = g.P, out = {};
        g.debug.renderer.render = () => {};
        for (let i = 0; i < 900 && !(c.onGround && g.GAME.t > .5); i++) g.frameOnce(1 / 60);
        const zs = g.zombies.filter(e => !e.dead && !e.remove).slice(0, 2), put = (e, d, a) => { e.pos.set(c.pos.x + Math.cos(a) * d, c.pos.y, c.pos.z + Math.sin(a) * d); e.rise = null; e.spawnT = 0; };
        for (const e of g.zombies) if (!zs.includes(e)) { e.dead = true; e.remove = true; }
        let t = 1000;
        const lead = d => { put(zs[0], d, 0); put(zs[1], 25, 2); N.set(true); const a = N.stats.lead; for (let i = 0; i < 100; i++) N.tick(t += .1); return { n: N.stats.lead - a, is: N.lead === zs[0], gain: N.stats.gain }; };
        out.close = lead(2); out.far = lead(16);
        const groans = () => V.stats.played.zgroan || 0, idle = () => { const a = groans(); s.Tt.groan(.41, 0, false); return groans() - a; }, cue = () => { const a = groans(); s.Tt.groan(.95, 0, false); return groans() - a; };
        out.onIdle = idle(); out.onCue = cue();
        document.getElementById('nearVoiceChip').click(); out.off = N.on; out.offIdle = idle();
        const a = N.stats.lead; for (let i = 0; i < 30; i++) N.tick(t += .1); out.offLead = N.stats.lead - a;
        return out;
      });
      assert.ok(r.close.is && r.close.n >= 11, 'close: nearly continuous ' + JSON.stringify(r));
      assert.ok(r.far.n >= 1 && r.far.n <= 6 && r.close.gain > r.far.gain * 2.5, 'far: sparse and quiet ' + JSON.stringify(r));
      assert.deepEqual([r.onIdle, r.onCue, r.off, r.offIdle, r.offLead], [0, 1, false, 1, 0], 'idle groans are replaced, warnings stay, the switch restores the old voice');
      assert.deepEqual(errors.filter(e => !/ERR_|Failed to load/.test(e)), []);
      console.log('PASS', file, JSON.stringify(r));
    } finally { await close(); }
  }
  const { page, close } = await open({ port: 8968, page: 'index.html' });
  try { assert.deepEqual(await page.evaluate(() => [!!window.skyNearVoice, !!document.getElementById('nearVoiceChip')]), [false, false]); console.log('PASS default page unchanged'); } finally { await close(); }
})().catch(e => { console.error(e); process.exit(1); });
