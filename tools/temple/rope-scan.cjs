// ロープを離さずに振り、0.05 秒ごとに「いま離したらどこへ降りるか」を書き出す（緑の窓の位置と長さを見る）。
const { open } = require('./harness.cjs');
(async () => {
  const { page, close } = await open({ query: process.env.TEMPLE_TV ? '&tv=' + process.env.TEMPLE_TV : '' });
  const rows = await page.evaluate(async () => {
    const g = __game, s = __skyInternals, c = g.P, dt = 1 / 120, T = window.SKY_TEMPLE, M = T.MAP, RS = window.skyRopeStations, r = M.ropes[0], st = window.SKY_ROPE_STATIONS.STATIONS[0];
    const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code })), r1 = v => Math.round(v * 10) / 10;
    for (const z of g.zombies) s.ue.remove(z.m.root); g.zombies.length = 0; g.SCR.off = g.PACE.off = g.MARK.off = true; Object.assign(g.S, { sendLog: false, gunOn: false, autoFire: false, aimAuto: false, stalkerOn: false, dropShare: 0 });
    g.GAME.over = false; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.setMode('play');
    const k = Math.hypot(r.dE, r.dN), d = [r.dE / k, r.dN / k], [x, y, z] = T.at(r.park[0] - d[0] * 4, r.park[1] - d[1] * 4, r.park[2]);
    g.placeAt({ x, y, z, yaw: Math.atan2(-d[0], d[1]) }); for (let i = 0; i < 12; i++) g.advance(dt);
    key('KeyW', 'keydown'); let jumped = false, t0 = null; const out = [];
    for (let i = 0; i < 120 * 7; i++) { g.advance(dt);
      const along = (c.pos.x + M.origin.e - r.park[0]) * d[0] + (M.origin.n - c.pos.z - r.park[1]) * d[1];
      if (!jumped && along > -0.7) { key('Space', 'keydown'); jumped = true; } else if (jumped && i % 12 === 5) key('Space', 'keyup');
      const cur = RS.current(); if (!cur) { if (t0 !== null) break; continue; } if (t0 === null) t0 = i;
      if ((i - t0) % 6 === 0) { const cue = RS.landing(st, cur.th, cur.w, s.U.gravity, cur.e); out.push([r1((i - t0) / 120 * 10) / 10, Math.round(cur.th * 57.3), r1(cur.w * 8.5), cue.ok ? 'OK' : cue.why, cue.x == null ? '' : r1(cue.x + M.origin.e), cue.z == null ? '' : r1(M.origin.n - cue.z), cue.y == null ? '' : r1(cue.y), r1(c.pos.y)]); } }
    return out;
  });
  console.log('秒  角度 速さ 判定 着地E 着地N 着地H 足の高さ'); let last = ''; for (const r of rows) { const k = r.slice(3, 7).join(' '); if (r[0] < 4.2) console.log(r.join('  ')); } await close();
})();
