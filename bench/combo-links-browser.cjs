// 連続技の試作（combo-links.js、?combo=1）を実ゲームで確かめる。docs/COMBO_PLAN_2026-12-17.md の 8 章
//   node bench/combo-links-browser.cjs
// 1) 既定の地図は同じ（下屋が無い）
// 2) ?combo=1：北の通りの下屋の上（3.5 m）に経路の点 4 つ・追手は通りから上がれる・人は地面から走って跳んでも上がれない・
//    下屋の上から建物の屋根（6.4 m）へは、前とジャンプだけでよじ登れる
// 3) combo は遊びの決まりを変える切り替え（記録は channel:dev）
// 4) 大屋根の家（?combo=1）：屋根に経路の点・中央屋上から追手の道がつながる・中央屋上から滑って軒を越え、崩れる渡り板で南東の屋根へ（3 枚とも落ち、9 秒で戻る）・
//    東の橋の南の縁から跳ぶと屋根に着く（落下なし）・板が落ちている間に軒へ走っても奈落へ落ちない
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
      // 大屋根
      const Hs = window.SKY_COMBO_LINKS.HOUSE, roof = N.map((n, i) => ({ n, i })).filter(({ n }) => n.x > Hs.x0 && n.x < Hs.x1 && n.z > Hs.z0 && n.z < Hs.z1 && n.y > 4.5);
      const great = { roof: roof.length, parts: window.SKY_COMBO_LINKS.parts.length };
      if (roof.length) { const P = window.SKY_COMBO_LINKS.parts, falls0 = g.stats.falls || 0, EAST = -Math.PI / 2;
        const mid = roof.find(({ n }) => Math.abs(n.x - 25) < .6 && Math.abs(n.z - 9) < .6), f = new Float32Array(N.length).fill(Infinity); I.decoyField(mid.i, f);
        const from = g.nodeAt(8, 8.1, 10); great.chase = isFinite(f[from]) ? +f[from].toFixed(1) : -1;
        // 滑る → 崩れる渡り板
        window.skyComboLinks.restoreAll(); g.setMode('play'); quiet(); g.placeAt({ x: 12, y: 8.02, z: 10.2, yaw: EAST }); c.vel.set(0, 0, 0); let top = 0, slid = false, t = 0;
        for (; t < 60 * 6; t++) { quiet(); c.yaw = EAST; K.KeyW = c.state !== 'slide' && c.pos.x < 43; if (!slid && c.onGround && c.pos.x > 18.2) { c.crouchPressed = true; slid = true; } g.advance(1 / 60); top = Math.max(top, Math.hypot(c.vel.x, c.vel.z)); if (c.onGround && c.pos.x > 41.5) break; }
        great.slide = { sec: +(t / 60).toFixed(1), top: +top.toFixed(1), at: [+c.pos.x.toFixed(1), +c.pos.y.toFixed(1)] }; K.KeyW = false;
        for (let i = 0; i < 60; i++) { quiet(); c.vel.set(0, 0, 0); g.advance(1 / 60); } great.down = P.map(q => q.b.off);
        // 板が落ちている間に軒へ走る
        g.placeAt({ x: 31, y: window.SKY_COMBO_LINKS.roofY(31) + .05, z: 10.4, yaw: EAST }); c.vel.set(0, 0, 0);
        for (let i = 0; i < 150; i++) { quiet(); c.yaw = EAST; K.KeyW = true; g.advance(1 / 60); } K.KeyW = false; great.held = [+c.pos.x.toFixed(1), +c.pos.y.toFixed(1)];
        g.placeAt({ x: 0, y: 8.02, z: 0, yaw: 0 }); for (let i = 0; i < 60 * 9; i++) { quiet(); c.vel.set(0, 0, 0); g.advance(1 / 60); } great.back = P.map(q => q.b.off);
        // 橋から跳ぶ
        g.placeAt({ x: 26.5, y: 12.02, z: -3.6, yaw: Math.PI }); c.vel.set(0, 0, 0); let land = null;
        for (let i = 0; i < 240; i++) { quiet(); c.yaw = Math.PI; K.KeyW = true; if (c.onGround && c.pos.z > -2.3 && c.pos.y > 11) c.jumpBuf = I.U.jumpBuffer || .15; g.advance(1 / 60); if (c.onGround && c.pos.y < 11) { land = [+c.pos.x.toFixed(1), +c.pos.y.toFixed(1), +c.pos.z.toFixed(1)]; break; } }
        K.KeyW = false; great.leap = land; great.falls = (g.stats.falls || 0) - falls0; }
      return { great, built: window.SKY_COMBO_LINKS.built, top: top.length, cost, nodes: N.length,
        fromStreet: [run(-25.2, .02, -5.9, -25.2, -2, 150, 12), run(-21.5, .02, -2.1, -25.2, -2.1, 150, 12), run(-25.2, .02, -5.6, -25.2, -2, 150, 0)],
        toRoof: run(-25.2, L.top + .02, -2.4, -25.2, 2, 150, 0),
        rule: !!(window.skyRuleFlags && (window.skyRuleFlags.RULE || []).includes('combo')) }; });
    await close(); return { ...r, errors }; };
  const base = await probe(''), on = await probe('&combo=1');
  console.log(JSON.stringify({ base, on }));
  assert.strictEqual(base.built, false, '既定の地図に下屋が無い'); assert.strictEqual(base.top, 0, '既定の地図に 3.5 m の点が無い');
  assert.strictEqual(on.built, true); assert.strictEqual(on.top, 4, '下屋の上に経路の点 4 つ');
  assert.ok(on.cost.every(v => v > 0 && v < 30), '追手は通りから下屋の上へ上がれる（3.5 m のよじ登りの重み込みで 約 18）: ' + on.cost);
  assert.ok(on.fromStreet.every(y => y < 3), '人は地面から跳んでも下屋に上がれない（追手を足場にしたときだけ）: ' + on.fromStreet);
  assert.ok(on.toRoof > 6, '下屋の上から建物の屋根へよじ登れる: ' + on.toRoof);
  assert.ok(base.toRoof < 3.6, '既定では同じ所から屋根へ上がれない: ' + base.toRoof);
  assert.strictEqual(base.great.roof, 0, '既定の地図に大屋根が無い'); assert.strictEqual(base.great.parts, 0);
  const G = on.great; assert.ok(G.roof > 200 && G.parts === 3, '大屋根の経路の点と渡り板 3 枚');
  assert.ok(G.chase > 0 && G.chase < 40, '追手は中央屋上から大屋根へ走って来られる: ' + G.chase);
  assert.ok(G.slide.at[0] > 41.5 && Math.abs(G.slide.at[1] - 4.4) < .2 && G.slide.sec < 5 && G.slide.top > 11, '中央屋上から滑って南東の屋根へ: ' + JSON.stringify(G.slide));
  assert.deepStrictEqual(G.down, [true, true, true], '渡り板は通った後に 3 枚とも落ちる'); assert.deepStrictEqual(G.back, [false, false, false], '渡り板は戻る');
  assert.ok(G.held[1] > 2.5, '板が落ちている間に軒へ走っても奈落へ落ちない: ' + G.held);
  assert.ok(G.leap && G.leap[1] > 4.6 && G.leap[1] < 8 && G.leap[2] > 3.8, '橋の南の縁から跳ぶと大屋根に着く: ' + G.leap); assert.strictEqual(G.falls, 0, '落下なし');
  assert.strictEqual(on.errors.length, 0, 'ページの誤りなし');
  console.log('combo-links-browser: ok');
})().catch(e => { console.error(e); process.exit(1); });
