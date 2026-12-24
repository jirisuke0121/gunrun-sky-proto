// 連続性の直し（flow-links.js、?flow=1 の試作）を実ゲームで確かめる。docs/FLOW_BRIDGE_2026-12-17.md
//   node bench/flow-links-browser.cjs
// 1) 既定の地図は同じ（東の橋に溝が無い）  2) ?flow=1：溝の底 10.2 m・底に経路の点・底から橋の上へ登る辺・橋の取っ手の辺と爆風樽の着地は同じ
// 3) 人が前とジャンプだけで溝を跳び越える（ちょうど・早い・遅い）。走るだけでも越える（12/25 から既定）。それを切れば、押さないと縁で止まる（落ちない）
const { open } = require('../tools/temple/harness.cjs');
const assert = require('assert');
(async () => {
  const probe = async q => { const { page, close } = await open({ page: 'index.html', query: q, port: 8968, difficulty: 'normal', viewport: { width: 640, height: 360 } });
    const r = await page.evaluate(() => { const g = __game, c = g.P, K = g.keys, N = g.NAV.nodes, I = __skyInternals, T = window.SKY_FLOW_LINKS.TRENCH;
      const rr = g.debug.renderer; rr.render = () => {}; rr.clear = () => {};
      const yaw = Math.atan2(-1, 0), quiet = () => { g.GAME.spawnT = g.GAME.surgeT = 1e9; c.invuln = g.time + 99; c.life = 3; g.GAME.over = false; for (const z of g.zombies) { z.dead = true; z.remove = true; } };
      const floor = (x, z, y) => g.st(x, z).some(v => Math.abs(v - y) < .5);
      const cross = ahead => { g.setMode('play'); quiet(); g.placeAt({ x: 18.5, y: 12, z: -3.7, yaw }); c.vel.set(0, 0, 0); let jumped = 0, t = 0;
        for (; t < 240; t++) { quiet(); c.yaw = yaw; K.KeyW = true; if (ahead > 0 && !jumped && c.onGround && t > 4 && !floor(c.pos.x + ahead, c.pos.z, c.pos.y)) { c.jumpBuf = I.U.jumpBuffer || .15; jumped = 1; } g.advance(1 / 60); if (c.onGround && c.pos.x > 26 && Math.abs(c.pos.y - 12) < .3) break; }
        K.KeyW = false; return { t: +(t / 60).toFixed(2), x: +c.pos.x.toFixed(1), y: +c.pos.y.toFixed(1) }; };
      const mid = (T.minX + T.maxX) / 2;
      return { on: window.SKY_FLOW_LINKS.on, mid: g.st(mid, -3.7).filter(y => y > 9 && y < 13), pitNodes: N.filter(n => n.x > T.minX && n.x < T.maxX && n.z > T.minZ && n.z < T.maxZ && Math.abs(n.y - 10.2) < .2).length,
        climbOut: g.NAV.E.filter(e => e.kind === 1 && Math.abs(N[e.from].y - 10.2) < .2 && Math.abs(N[e.to].y - 12) < .2 && N[e.from].x > T.minX - .5 && N[e.from].x < T.maxX + .5 && N[e.from].z > T.minZ && N[e.from].z < T.maxZ).length,
        hang: g.NAV.E.filter(e => e.hang).length, barrel: g.st(18, -5).filter(y => y > 11), good: cross(.9), early: cross(2.2), late: cross(.3), none: (() => { skyGapAuto.enabled = false; const r = cross(-1); skyGapAuto.enabled = true; return r; })(), walk: cross(-1) }; });   // none＝走るだけの跳びを切って、押さない／walk＝既定（押さなくても跳ぶ）
    await close(); require('child_process').spawnSync('pkill', ['-f', 'http.server 8968']); return r; };
  const base = await probe(''), flow = await probe('&flow=1');
  console.log('既定', JSON.stringify(base)); console.log('?flow=1', JSON.stringify(flow));
  assert.deepStrictEqual(base.mid, [12], '既定の橋は平らなまま'); assert.strictEqual(base.pitNodes, 0); assert.strictEqual(base.on, false);
  assert.deepStrictEqual(flow.mid, [10.2], '溝の底は 10.2 m'); assert.ok(flow.pitNodes >= 9, '溝の底に経路の点'); assert.ok(flow.climbOut >= 10, '追手が溝から登る辺');
  assert.strictEqual(flow.hang, base.hang, '取っ手の辺は同じ'); assert.deepStrictEqual(flow.barrel, base.barrel, '爆風樽の着地の床は同じ');
  for (const k of ['good', 'early', 'late']) assert.ok(flow[k].x > 25.6 && flow[k].y > 11.7 && flow[k].t < 2, '溝を跳び越える：' + k);
  assert.ok(flow.none.x < 23 && flow.none.y > 11.7, '押さなければ縁で止まる（走るだけの跳びを切ったとき）'); assert.ok(flow.walk.x > 25.6 && flow.walk.y > 11.7 && flow.walk.t < 2, '既定では、走るだけで溝を跳び越える');
  console.log('ok');
})().catch(e => { console.error(e); process.exit(1); });
