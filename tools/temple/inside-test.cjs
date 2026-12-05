// 堂の中を通る道（12/05 v7）を、実ゲームの物理で通しで走って確かめる。追手はいない（動きの成否だけ）。
//   node tools/temple/inside-test.cjs [出力.json]    TEMPLE_TV=noinside で前の形（通れないことの確認）
// 道は設計の座標 (E, N, H) の点の列。点に 0.7 m まで近づいたら次の点へ向きを変える。jump の点へ向かうときは、向きを変えた直後に跳ぶ。
// 合格：最後の点に、決めた時間内に、高さ ±0.6 m で着く。
// 破れ屋根は「中から屋根へ上がる道」。屋根から穴へは歩いては落ちず（縁で止まる）、跳ぶと北の上の堂の軒（7.0 m）をつかんで上がる（12/05 実測）ので、ここでは確かめない。
const fs = require('node:fs'); const { open } = require('./harness.cjs');
const ROUTES = [
  ['金堂：南の口 → 須弥壇の西を回って → 北の口 → 講堂の南の口', [[36, 21, 0], [36, 26.5, 1.2], [36, 29.2, 1.2], [30.8, 29.4, 1.2], [30.8, 34.8, 1.2], [33, 35, 1.2], [33, 39.4, 1.2], [33, 42.6, 0], [33.4, 44.4, 0], [36, 46, 0], [36, 50, 0]], 16],
  ['金堂：南の口 → 東の口 → 基壇の縁を跳んで中庭の東へ', [[36, 21, 0], [36, 26.5, 1.2], [36, 29.4, 1.2], [42, 29.4, 1.2], [45.5, 29.4, 1.2], [49.8, 29.2, 0, 'jump']], 12],
  ['金堂：東の口の中 → 須弥壇の北を回って → 南の口', [[45.8, 29.4, 1.2], [44.5, 29.4, 1.2], [41.5, 34.8, 1.2], [36, 34.8, 1.2], [31, 34.6, 1.2], [31, 29.4, 1.2], [36, 29, 1.2], [36, 24.5, 1.2], [36, 21, 0]], 16],
  ['金堂：堂の中 → 脇壇（1.0 m）→ 破れ屋根をよじ登って下の屋根へ', [[37, 30, 1.2], [41.2, 28.6, 1.2], [41.2, 27.3, 2.2, 'jump'], [41.2, 25.7, 4.6, 'jump']], 8],
  ['講堂：中庭 → 南の口（回廊の壁を抜ける）→ 西の口', [[33.4, 42, 0], [36, 44.2, 0], [36, 50, 0], [30, 54.9, 0], [22.6, 55, 0]], 12],
  ['講堂：中庭 → 南の口 → 東の口', [[38.6, 42, 0], [36, 44.2, 0], [36, 50, 0], [42, 53, 0], [49.4, 53, 0]], 12],
  ['講堂：西の口 → 東の口', [[21.5, 55, 0], [26, 55, 0], [30, 53, 0], [46, 53, 0], [50.5, 53, 0]], 10],
  // v9（12/05 夕）：金堂の高窓・講堂の天井裏・五重塔の初層
  ['v9 金堂：南の通路 → 須弥壇 → 西の高窓 → 下の屋根', [[36, 29.4, 1.2], [34.2, 31.2, 2.2, 'jump'], [32.5, 32, 2.2], [29.8, 32, 4.6, 'jump'], [27.6, 32, 4.6]], 8],
  ['v9 金堂：南の通路 → 須弥壇 → 東の高窓 → 下の屋根', [[36, 29.4, 1.2], [37.8, 31.2, 2.2, 'jump'], [39.5, 32, 2.2], [42.2, 32, 4.6, 'jump'], [44.4, 32, 4.6]], 8],
  ['v9 金堂：下の屋根 → 西の高窓 → 須弥壇へ飛び降りる', [[27.2, 32, 4.6], [29.8, 32, 4.6], [30.3, 32, 4.6], [33, 32, 2.2, 'jump'], [33.6, 30.9, 2.2], [36, 29.3, 1.2, 'jump']], 8],
  ['v9 講堂：堂の中 → 須弥壇 → 天井裏 → 西の切り欠き → 回廊の屋根', [[36, 50, 0], [34, 53.6, 0], [33.8, 55.2, 1.0, 'jump'], [33.8, 56.2, 3.6, 'jump'], [32.4, 56.1, 3.6], [28.5, 56, 3.6], [29, 50.5, 3.6], [29, 46.2, 3.4], [25.6, 46.2, 4.6, 'jump']], 14],
  // 天井裏 → 須弥壇へは降りない：穴（1 m）へは歩いては落ちず、跳ぶと来迎壁の上か奥の床に着く（12/05 実測）。天井裏は上る道と、切り欠きどうしの抜け道。
  // v10（12/05 夜）
  ['v10 五重塔：北の口 → 中（東を回る）→ 南の口', [[66, 37.2, 0.25], [66, 34.6, 0.25], [67.3, 32, 0.25], [66, 29.4, 0.25], [66, 26.6, 0.25]], 10],
  ['v10 講堂：天井裏の西 → 抜けた所を跳ぶ × 2 → 東の切り欠き', [[28, 51, 3.6], [30.9, 51, 3.6], [35.5, 51, 3.6, 'jump'], [37.7, 51, 3.6], [42.5, 51, 3.6, 'jump'], [43, 49.8, 3.6], [43, 46, 3.4]], 10],
  ['v10 金堂：須弥壇 → 厨子の屋根へよじ登る', [[33, 32, 2.2], [33.4, 32, 2.2], [35, 32.1, 5.1, 'jump']], 6],
  ['v10 五重塔：北の口 → 須弥壇 → 北西の踊り場', [[66, 37.2, 0.25], [66, 34.2, 0.25], [64.3, 33.7, 0.25], [64.3, 31.5, 2.5, 'jump'], [64.3, 31.9, 2.5], [64.3, 33.5, 4.6, 'jump']], 10],
  ['v10 五重塔：北西の踊り場 → はしご → 三層 → 北の窓 → 縁', [[64.4, 33.6, 4.6], [64.4, 33.3, 4.6], [64.4, 31.6, 10.6], [66.8, 33.2, 10.6], [66, 34.8, 10.6], [66, 36.6, 10.6]], 14],
  ['v9 五重塔：三層の縁 → 西の窓 → 踊り場 → 北の窓 → 縁', [[61.9, 32, 10.6], [63.5, 32, 10.6], [64.9, 33.2, 10.6], [66, 33.4, 10.6], [66, 34.6, 10.6], [66, 36.6, 10.6]], 8],
];
(async () => {
  const out = process.argv[2] || '/home/claude/work/temple-inside.json';
  const { page, errors, close } = await open({ query: process.env.TEMPLE_TV ? '&tv=' + process.env.TEMPLE_TV : '' });
  const RR = process.env.ONLY ? ROUTES.filter(r => new RegExp(process.env.ONLY).test(r[0])) : ROUTES;
  const res = await page.evaluate(ROUTES => {
    const g = __game, s = __skyInternals, c = g.P, dt = 1 / 120, T = window.SKY_TEMPLE, M = T.MAP;
    const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
    const clear = () => { for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0; };
    clear(); g.SCR.off = g.PACE.off = g.MARK.off = true;
    Object.assign(g.S, { sendLog: false, gunOn: false, autoFire: false, aimAuto: false, stalkerOn: false, stalker2: false, dropShare: 0 });
    const r2 = v => Math.round(v * 100) / 100, design = () => ({ e: r2(c.pos.x + M.origin.e), n: r2(M.origin.n - c.pos.z), h: r2(c.pos.y) });
    const rows = [];
    for (const [name, pts, limit] of ROUTES) {
      for (const k of Object.keys(g.keys)) g.keys[k] = false; key('Space', 'keyup'); key('KeyW', 'keyup');
      window.skySwing.reset(); window.skyDash?.reset?.(false);
      g.GAME.over = false; g.GAME.t = 0; c.life = 5; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.GAME.safeT = 0; g.setMode('play'); clear();
      const [x0, y0, z0] = T.at(...T.snap(pts[0])), [x1, , z1] = T.at(...pts[1]);
      g.placeAt({ x: x0, y: y0, z: z0, yaw: Math.atan2(-(x1 - x0), -(z1 - z0)) });
      Object.assign(c, { jumpBuf: 0, coyote: 0, slideBuf: 0, slideCD: 0, catchCD: 0, invuln: -1, edgeJump: false, edgeOff: null });
      for (let i = 0; i < 12; i++) g.advance(dt);
      key('KeyW', 'keydown');
      let w = 1, t = 0, done = null, jumpT = -1, minH = 99, states = new Set(); const trail = [];
      for (let i = 0; i < 120 * limit && done === null; i++) {
        const p = pts[w], [tx, , tz] = T.at(p[0], p[1], p[2]), dx = tx - c.pos.x, dz = tz - c.pos.z;
        if (c.state !== 'ledge' && c.state !== 'ladder') c.yaw = Math.atan2(-dx, -dz);
        if (p[3] === 'jump' && jumpT < 0) { key('Space', 'keydown'); jumpT = t; }
        if (jumpT >= 0 && t - jumpT > 0.12) key('Space', 'keyup');
        g.advance(dt); t += dt; states.add(c.state); minH = Math.min(minH, c.pos.y); if (i % 24 === 0) trail.push(design());
        if (Math.hypot(dx, dz) < 0.7 && Math.abs(c.pos.y - p[2]) < 0.6 && (c.onGround || c.state === 'normal')) {
          if (w === pts.length - 1) done = r2(t); else { w++; jumpT = -1; key('Space', 'keyup'); } }
      }
      key('KeyW', 'keyup'); key('Space', 'keyup');
      rows.push({ name, ok: done !== null, t: done, reached: w, of: pts.length - 1, end: design(), states: [...states].join('/'), trail });
    }
    return rows; }, RR);
  fs.writeFileSync(out, JSON.stringify(res, null, 1));
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}：${r.ok ? r.t + ' 秒' : `点 ${r.reached}/${r.of} で止まった → E${r.end.e} N${r.end.n} H${r.end.h}`}  ${r.states}`);
  console.log('ページのエラー', JSON.stringify(errors.slice(0, 3))); await close();
})().catch(e => { console.error(e); process.exit(1); });
