// 連続技の試作（combo-links.js、?combo=1）を実ゲームで確かめる。docs/COMBO_PLAN_2026-12-17.md の 8 章
//   node bench/combo-links-browser.cjs
// 1) 既定の地図は同じ（下屋が無い）
// 2) ?combo=1：北の通りの下屋の上（3.5 m）に経路の点 3 つ以上・追手は通りから上がれる・人は地面から走って跳んでも上がれない・
//    下屋の上から建物の屋根（6.4 m）へは、前とジャンプだけでよじ登れる
// 3) combo は遊びの決まりを変える切り替え（記録は channel:dev）
const { open } = require('../tools/temple/harness.cjs');
const assert = require('assert');
(async () => {
  const probe = async q => { const { page, close, errors } = await open({ page: 'index.html', query: q, port: 8969, difficulty: 'normal', viewport: { width: 640, height: 360 } });
    const r = await page.evaluate(() => { const g = __game, c = g.P, K = g.keys, N = g.NAV.nodes, I = __skyInternals, L = window.SKY_COMBO_LINKS.LEANTO;
      const rr = g.debug.renderer; rr.render = () => {}; rr.clear = () => {};
      const quiet = () => { g.GAME.spawnT = g.GAME.surgeT = 1e9; c.invuln = g.time + 99; c.life = 3; g.GAME.over = false; for (const z of g.zombies) { z.dead = true; z.remove = true; } };
      const top = N.map((n, i) => ({ n, i })).filter(({ n }) => n.x > L.minX && n.x < L.maxX && n.z > L.minZ && n.z < L.maxZ && Math.abs(n.y - L.top) < .2);
      const street = g.nodeAt(-25, .1, -5), cost = top.map(t => { const f = new Float32Array(N.length).fill(Infinity); I.decoyField(t.i, f); return isFinite(f[street]) ? +f[street].toFixed(1) : -1; });   // 追手の道のり：通り → 下屋の上
      const yawTo = (x, z) => Math.atan2(-x, -z);
      const run = (x, y, z, tx, tz, frames, jumpAt) => { g.setMode('play'); quiet(); g.placeAt({ x, y, z, yaw: yawTo(tx - x, tz - z) }); c.vel.set(0, 0, 0); let best = -9;
        for (let t = 0; t < frames; t++) { quiet(); c.yaw = yawTo(tx - c.pos.x, tz - c.pos.z); K.KeyW = true; if (c.onGround && t >= jumpAt && t % 6 === 0) c.jumpBuf = I.U.jumpBuffer || .15; g.advance(1 / 60); if (c.onGround) best = Math.max(best, c.pos.y); }
        K.KeyW = false; return +best.toFixed(2); };
      return { built: window.SKY_COMBO_LINKS.built, top: top.length, cost, nodes: N.length,
        fromStreet: [run(-25.2, .02, -5.9, -25.2, -2, 150, 12), run(-21.5, .02, -2.1, -25.2, -2.1, 150, 12), run(-25.2, .02, -5.6, -25.2, -2, 150, 0)],
        toRoof: run(-25.2, L.top + .02, -2.4, -25.2, 2, 150, 0),
        rule: !!(window.skyRuleFlags && (window.skyRuleFlags.RULE || []).includes('combo')) }; });
    await close(); return { ...r, errors }; };
  const base = await probe(''), on = await probe('&combo=1');
  console.log(JSON.stringify({ base, on }));
  assert.strictEqual(base.built, false, '既定の地図に下屋が無い'); assert.strictEqual(base.top, 0, '既定の地図に 3.5 m の点が無い');
  assert.strictEqual(on.built, true); assert.ok(on.top >= 3, '下屋の上に経路の点（東の半分 2 つ ＋ 西の端）: ' + on.top);   // 12/29 に 4 → 3：西の半分の真上へ、屋根の坂を広げた木の段（trap-spots.js の e-steps、下の面 4.8 m〜）が来た。東の半分は前のまま空いている
  assert.ok(on.cost.every(v => v > 0 && v < 30), '追手は通りから下屋の上へ上がれる（3.5 m のよじ登りの重み込みで 約 18）: ' + on.cost);
  assert.ok(on.fromStreet.every(y => y < 3), '人は地面から跳んでも下屋に上がれない（追手を足場にしたときだけ）: ' + on.fromStreet);
  assert.ok(on.toRoof > 6, '下屋の上から建物の屋根へよじ登れる: ' + on.toRoof);
  assert.ok(base.fromStreet.every(y => y < 3), '既定では、同じ所の下の通りから屋根へ上がれない: ' + base.fromStreet);   // 12/29 まで「3.5 m の宙から始めて上がれない」を見ていた。今は屋根の坂を広げた木の段（e-steps）が横にあり、その高さの宙からなら手が届く（通りからは届かない）
  assert.strictEqual(on.errors.length, 0, 'ページの誤りなし');
  console.log('combo-links-browser: ok');
})().catch(e => { console.error(e); process.exit(1); });
