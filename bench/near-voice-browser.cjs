// 近づく声を実ゲームで確かめる：旧市街と寺で、近い 1 体が主役になる・近いほど回数が増える・世界が止まると黙る・?nearVoice=0 で前の声。
const assert = require('node:assert/strict'), { open } = require('../tools/temple/harness.cjs');
(async () => {
  for (const file of ['index.html', 'temple.html']) {
    const { page, close, errors } = await open({ page: file, port: 8967, query: '&campRush=0&returnRush=0&loopRush=0&manualFire=1' });
    try {
      await page.waitForFunction(() => window.skyVoice.bankReady, null, { timeout: 60000 });
      const r = await page.evaluate(() => {
        const g = __game, s = __skyInternals, N = skyNearVoice, V = skyVoice, c = g.P, out = {};
        g.debug.renderer.render = () => {};
        for (let i = 0; i < 900 && !(c.onGround && g.GAME.t > .5); i++) g.frameOnce(1 / 60);
        const zs = g.zombies.filter(e => !e.dead && !e.remove).slice(0, 2), put = (e, d, a) => { e.pos.set(c.pos.x + Math.cos(a) * d, c.pos.y, c.pos.z + Math.sin(a) * d); e.rise = null; e.spawnT = 0; };
        for (const e of g.zombies) if (!zs.includes(e)) { e.dead = true; e.remove = true; }
        let t = 1000;
        const lead = d => { put(zs[0], d, 0); put(zs[1], 25, 2); N.reset(); const a = N.stats.lead; for (let i = 0; i < 100; i++) N.tick(t += .1); return { n: N.stats.lead - a, is: N.lead === zs[0], gain: N.stats.gain }; };
        out.close = lead(2); out.far = lead(16);
        const groans = () => V.stats.played.zgroan || 0, idle = () => { const a = groans(); s.Tt.groan(.41, 0, false); return groans() - a; }, cue = () => { const a = groans(); s.Tt.groan(.95, 0, false); return groans() - a; };
        out.onIdle = idle(); out.onCue = cue();
        return out;
      });
      // 世界が止まったまま（描画の輪は止めてある）0.3 秒を過ぎたら、近くに追手がいても新しい声を出さない
      r.frozen = await page.evaluate(async () => { const N = skyNearVoice; await new Promise(f => setTimeout(f, 700)); const a = N.stats.lead; await new Promise(f => setTimeout(f, 1500)); return N.stats.lead - a; });
      // 背後の声：主役が後ろにいるときは主役に任せ（専用の声は重ねない）、主役が前・もう 1 体が後ろなら専用の声も鳴る
      r.rear = await page.evaluate(async () => {
        const g = __game, c = g.P, V = skyVoice, zs = g.zombies.filter(e => !e.dead && !e.remove).slice(0, 2), out = [];
        const put = (e, k) => { e.pos.set(c.pos.x - Math.sin(c.yaw) * k, c.pos.y, c.pos.z - Math.cos(c.yaw) * k); e.rise = null; e.act = null; e.spawnT = 0; };
        for (const [lead, other] of [[-5, 60], [4, -8]]) {
          put(zs[0], lead); put(zs[1], other); skyNearVoice.reset(); skyNearVoice.tick(performance.now() / 1000 + 1e4);
          await new Promise(f => setTimeout(f, 300)); const a = V.stats.rear || 0;
          for (let i = 0; i < 45; i++) { skyNearVoice.tick(performance.now() / 1000 + 1e4); await new Promise(f => setTimeout(f, 100)); }
          out.push([skyNearVoice.lead === zs[0], (V.stats.rear || 0) - a]);
        }
        return out;
      });
      assert.ok(r.rear[0][0] && r.rear[0][1] === 0 && r.rear[1][0] && r.rear[1][1] >= 1, 'rear cue only for a second zombie behind ' + JSON.stringify(r.rear));
      assert.ok(r.close.is && r.close.n >= 11, 'close: nearly continuous ' + JSON.stringify(r));
      assert.ok(r.far.n >= 1 && r.far.n <= 6 && r.close.gain > r.far.gain * 2.5, 'far: sparse and quiet ' + JSON.stringify(r));
      assert.deepEqual([r.onIdle, r.onCue, r.frozen], [0, 1, 0], 'idle groans are replaced, warnings stay, silent while the world is frozen');
      assert.deepEqual(errors.filter(e => !/ERR_|Failed to load/.test(e)), []);
      console.log('PASS', file, JSON.stringify(r));
    } finally { await close(); }
  }
  const { page, close } = await open({ port: 8968, page: 'index.html', query: '&nearVoice=0' });
  try {
    await page.waitForFunction(() => window.skyVoice.bankReady, null, { timeout: 60000 });
    assert.deepEqual(await page.evaluate(() => { const p = skyVoice.stats.played, a = p.zgroan || 0; __skyInternals.Tt.groan(.41, 0, false); return [!!window.skyNearVoice, (p.zgroan || 0) - a]; }), [false, 1]);
    console.log('PASS ?nearVoice=0 keeps the old voice');
  } finally { await close(); }
})().catch(e => { console.error(e); process.exit(1); });
