// 振り切れるか：追手 2 体を後ろ 5〜6 m に置いて道を走り、出口に着いてから追手が届くまでの秒（先行の秒）を測る。
//   node tools/temple/escape-test.cjs [出力.json] [tv]   人は無敵・撃たない。追手は普通の追い方。
//   基準（docs/TEMPLE_FOOTING_PLAN_2026-12-05.md の 11 章）：堂の中を抜ける道の先行が、平地の走り（比べる）と、外を回る道より長い。
const { open } = require('./harness.cjs');
const out = process.argv[2] || '/tmp/escape.json', tv = process.argv[3] || '';
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const R0 = [ // [名前, 道, 追手の位置, 秒の上限]
  ['平地（比べる）', [[23, 20, 0], [23, 30.5, 0]], [[23, 15, 0], [24.2, 14.6, 0]], 8],
  ['金堂：基壇（南の口の前）→ 中 → 須弥壇 → 西の高窓 → 下の屋根', [[36, 24.6, 1.2], [36, 26.5, 1.2], [36, 29.4, 1.2], [34.2, 31.2, 2.2, 'jump'], [32.5, 32, 2.2], [29.8, 32, 4.6, 'jump'], [27.5, 32, 4.6]], [[36, 19, 0], [34.8, 18.8, 0]], 10],
  ['（外）金堂：基壇（南の口の前）→ 下の屋根へよじ登って西へ', [[36, 24.6, 1.2], [30, 24.6, 1.2], [29.2, 26.4, 4.6, 'jump'], [27.6, 32, 4.6]], [[36, 19, 0], [34.8, 18.8, 0]], 10],
  ['講堂：堂の中 → 来迎壁 → 天井裏 → 抜けた所を 2 回跳ぶ → 東の切り欠き', [[30, 50.5, 0], [33.8, 54, 0], [33.8, 55.2, 1.0, 'jump'], [33.8, 56.2, 3.6, 'jump'], [31, 56, 3.6], [29.6, 51, 3.6], [30.9, 51, 3.6], [35.5, 51, 3.6, 'jump'], [37.7, 51, 3.6], [42.5, 51, 3.6, 'jump'], [43, 49.8, 3.6], [43, 46, 3.4]], [[36, 45.2, 0], [37, 45.0, 0]], 16],
  ['五重塔：北の口 → 須弥壇 → 踊り場 → はしご → 三層 → 北の窓', [[66, 37.2, 0.25], [66, 34.2, 0.25], [64.3, 33.7, 0.25], [64.3, 31.5, 2.5, 'jump'], [64.3, 31.9, 2.5], [64.3, 33.5, 4.6, 'jump'], [64.4, 33.4, 4.6], [64.4, 31.6, 10.6], [66.8, 33.2, 10.6], [66, 33.6, 10.6], [66, 34.8, 10.6], [66, 36.6, 10.6]], [[66, 42.5, 0], [67.2, 42.2, 0]], 30],
];
const R = ONLY ? R0.filter(r => ONLY.test(r[0])) : R0;
(async () => {
  const { page, close } = await open({ difficulty: 'normal', query: tv ? '&tv=' + tv : '' });
  const res = await page.evaluate(R => {
    const g = __game, s = __skyInternals, c = g.P, dt = 1 / 120, T = window.SKY_TEMPLE, M = T.MAP, r2 = v => Math.round(v * 100) / 100;
    const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
    const clear = () => { for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0; };
    let v = 20261205; Math.random = () => ((v = (Math.imul(v, 1664525) + 1013904223) >>> 0) / 4294967296);
    g.startGame(); g.SCR.off = g.PACE.off = g.MARK.off = true; if (g.STALK) g.STALK.spawned = true;
    Object.assign(g.S, { sendLog: false, gunOn: false, autoFire: false, aimAuto: false, stalkerOn: false, stalker2: false, dropShare: 0 });
    const rows = [];
    for (const [name, pts, zs, limit] of R) {
      for (const k of Object.keys(g.keys)) g.keys[k] = false; key('Space', 'keyup'); key('KeyW', 'keyup'); window.skySwing?.reset?.(); window.skyDash?.reset?.(false);
      g.GAME.over = false; g.GAME.t = 0; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.GAME.safeT = 0; g.setMode('play'); clear();
      const [x0, y0, z0] = T.at(...T.snap(pts[0])), [x1, , z1] = T.at(...pts[1]);
      g.placeAt({ x: x0, y: y0, z: z0, yaw: Math.atan2(-(x1 - x0), -(z1 - z0)) }); c.life = 99; c.invuln = 1e9;
      Object.assign(c, { jumpBuf: 0, coyote: 0, slideBuf: 0, slideCD: 0, catchCD: 0, edgeJump: false, edgeOff: null });
      c.node = g.nodeAt(c.pos.x, c.pos.y + .1, c.pos.z); g.updateField();
      for (const zp of zs) { const [ex, ey, ez] = T.at(...T.snap(zp)), e = new g.Zombie(ex, ey + .003, ez); Object.assign(e, { spawnT: 0, onGround: true, flank: false, dropper: false, stalker: false, pz: false, speedMul: 1 }); g.zombies.push(e); }
      const near = () => Math.min(...g.zombies.filter(e => !e.dead && !e.remove).map(e => Math.abs(e.pos.y - c.pos.y) < 1.5 ? Math.hypot(e.pos.x - c.pos.x, e.pos.z - c.pos.z) : 99));
      key('KeyW', 'keydown');
      let w = 1, t = 0, done = null, jumpT = -1, caught = null, minGap = 99;
      for (let i = 0; i < 120 * limit && done === null; i++) {
        const p = pts[w], [tx, , tz] = T.at(p[0], p[1], p[2]), dx = tx - c.pos.x, dz = tz - c.pos.z;
        if (c.state !== 'ledge' && c.state !== 'ladder') c.yaw = Math.atan2(-dx, -dz);
        if (p[3] === 'jump' && jumpT < 0) { key('Space', 'keydown'); jumpT = t; } if (jumpT >= 0 && t - jumpT > 0.12) key('Space', 'keyup');
        g.advance(dt); t += dt; const d = near(); minGap = Math.min(minGap, d); if (caught === null && d < 1.0) caught = r2(t);
        if (Math.hypot(dx, dz) < 0.7 && Math.abs(c.pos.y - p[2]) < 0.6 && (c.onGround || c.state === 'normal')) { if (w === pts.length - 1) done = r2(t); else { w++; jumpT = -1; key('Space', 'keyup'); } } }
      key('KeyW', 'keyup'); key('Space', 'keyup');
      let lead = null; const gapAtEnd = r2(near());
      if (done !== null) { for (let i = 0; i < 120 * 12; i++) { g.advance(dt); if (near() < 1.6) { lead = r2(i * dt); break; } } }
      rows.push({ name, ok: done !== null, t: done, reached: w, of: pts.length - 1, gapAtEnd, lead: done === null ? null : lead === null ? '12+' : lead, caught, minGap: r2(minGap), end: [r2(c.pos.x + M.origin.e), r2(M.origin.n - c.pos.z), r2(c.pos.y)] }); }
    return rows; }, R);
  require('fs').writeFileSync(out, JSON.stringify(res, null, 1));
  for (const r of res) console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.name}：${r.ok ? `${r.t} 秒・出口で追手まで ${r.gapAtEnd} m・先行 ${r.lead} 秒${r.caught !== null ? `（途中で追い付かれた ${r.caught} 秒）` : ''}` : `点 ${r.reached}/${r.of} で止まった → ${r.end.join(' ')}`}`);
  await close();
})();
