// 中央屋上の鐘楼（12/23 から既定）を実ゲームで見る：?crown=0 で前の屋上に戻る・床の上まで追手の経路が続く・柱の頭に立てない・石段②から跳んで鐘楼に乗れて、止まらずに走り続けられる・塗りは中央の建物の一部・ページのエラーなし。
// 流れの通し（赤・鉄棒・一周）は tools/roof-crown/run.cjs、今ある仕掛けは with-crown.cjs。
const assert = require('node:assert/strict'), { open } = require('../tools/temple/harness.cjs'), port = +process.env.PORT || 9748;
(async () => {
  const off = await open({ page: 'index.html', query: '&crown=0', port }); const base = await off.page.evaluate(() => ({ nodes: __game.NAV.nodes.length, boxes: window.SKY_ROOF_CROWN?.boxes ?? 0, on: !!window.SKY_ROOF_CROWN?.on, crown: __game.solids.filter(s => s.roofCrown).length })); await off.close();
  assert.deepEqual([base.on, base.boxes, base.crown], [false, 0, 0], '?crown=0 は前の地図');
  const h = await open({ page: 'index.html', query: '&campRush=0&returnRush=0&loopRush=0', port: port + 1 });
  try { const r = await h.page.evaluate(() => { const g = __game, c = g.P, N = g.NAV.nodes, on = N.filter(n => { const p = n.p || n.pos || n; return Math.abs(p.y - 11.4) < .1 && p.x > -4.8 && p.x < 6.4 && p.z > -1.6 && p.z < 6; }).length, top = N.filter(n => { const p = n.p || n.pos || n; return p.y > 15 && p.x > 7.8 && p.x < 8.5 && p.z > -1.2 && p.z < -.4; }).length;
      g.GAME.spawnT = g.GAME.surgeT = 1e9; for (const z of g.zombies) { z.dead = true; z.remove = true; }
      const runs = [], went = []; for (const dz of [-.6, -.3, 0, .3, .6]) { const a = [9.4, 11, -3.1 + dz], t = [3.4, -.8 + dz * .5], yaw = Math.atan2(-(t[0] - a[0]), -(t[1] - a[2])); g.placeAt({ x: a[0], y: a[1] + .02, z: a[2], yaw }); c.vel.set(0, 0, 0); c.state = 'normal'; c.invuln = g.time + 99; const K = g.keys; let jumped = false, y = 0;
        for (let i = 0; i < 100; i++) { c.yaw = yaw; K.KeyW = true; if (!jumped && c.onGround && c.pos.x < 8.5) { c.jumpBuf = .15; jumped = true; } g.advance(1 / 60); if (jumped && c.onGround && i > 30) { y = c.pos.y; break; } } const x0 = c.pos.x; for (let i = 0; i < 40; i++) { c.yaw = yaw; K.KeyW = true; g.advance(1 / 60); } K.KeyW = false; runs.push(+y.toFixed(2)); went.push(+(x0 - c.pos.x).toFixed(1)); }
      return { on, top, runs, went, look: __skyInternals.jn.filter(b => b.roofCrown && b.type === 'slab' && !b.lookPart).length, boxes: SKY_ROOF_CROWN.boxes }; });
    console.log(JSON.stringify({ base, r })); assert.equal(r.boxes, 7); assert.ok(r.on >= 40, '鐘楼の上に追手の経路の点がある'); assert.equal(r.top, 0, '柱の頭は足場ではない'); assert.deepEqual(r.runs, r.runs.map(() => 11.4), '石段②から跳ぶと鐘楼に乗る'); assert.ok(r.went.every(d => d > 2.5), '着いた後、前を押したままで止まらずに走り抜ける（張り出しの北の縁が狭いと止まる）'); assert.equal(r.look, 0, '足した箱は中央の建物の一部として塗る（付けないと、中央の建物の漆喰の色まで変わる）'); assert.deepEqual(h.errors, []);
    console.log('PASS 鐘楼'); } finally { await h.close(); }
})().catch(e => { console.error(e); process.exit(1); });
