// 振り子のロープ（撞木）を実ゲームで試す。助走の長さ・横ずれ・離し方を変えて、着地した場所を書き出す。
// node tools/temple/rope-test.cjs [出力.json]   離し方: t0.3 = つかんで最初の緑（手前の渡廊）が出た時点、以後 0.3 秒おき
const fs = require('node:fs'); const { open } = require('./harness.cjs');
(async () => {
  const out = process.argv[2] || '/home/claude/work/temple-rope.json';
  const { page, errors, close } = await open({ query: process.env.TEMPLE_TV ? '&tv=' + process.env.TEMPLE_TV : '' });
  const rows = await page.evaluate(async () => {
    const g = __game, s = __skyInternals, c = g.P, dt = 1 / 120, T = window.SKY_TEMPLE, M = T.MAP, RS = window.skyRopeStations;
    const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
    const clear = () => { for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0; };
    clear(); g.SCR.off = g.PACE.off = g.MARK.off = true; Object.assign(g.S, { sendLog: false, gunOn: false, autoFire: false, aimAuto: false, stalkerOn: false, stalker2: false, dropShare: 0 });
    const r2 = v => Math.round(v * 100) / 100, D = () => ({ e: r2(c.pos.x + M.origin.e), n: r2(M.origin.n - c.pos.z), h: r2(c.pos.y) });
    const rows = [];
    if (!RS || !RS.step) return [{ error: 'ロープの部品が読み込まれていない', has: !!RS, list: (window.SKY_ROPE_STATIONS || {}).STATIONS?.length }];
    for (const r of M.ropes) { const st = window.SKY_ROPE_STATIONS.STATIONS.find(x => x.id === r.id), k = Math.hypot(r.dE, r.dN), d = [r.dE / k, r.dN / k], nrm = [-d[1], d[0]];
      for (const run of [3, 5]) for (const side of [0, 0.7, -0.7]) for (const jumpAt of [0.9, 0.4]) for (const mode of ['t0.3', 't0.6', 't0.9', 't1.2', 't1.5']) {
        for (const kk of Object.keys(g.keys)) g.keys[kk] = false; key('Space', 'keyup'); key('KeyW', 'keyup'); window.skySwing.reset(); RS.cancel?.();
        g.GAME.over = false; g.GAME.t = 0; c.life = 5; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.setMode('play'); clear();
        const from = [r.park[0] - d[0] * run + nrm[0] * side, r.park[1] - d[1] * run + nrm[1] * side, r.park[2]], [x, y, z] = T.at(...from), yaw = Math.atan2(d[0], d[1]);
        g.placeAt({ x, y, z, yaw: Math.atan2(-d[0], d[1]) }); Object.assign(c, { jumpBuf: 0, coyote: 0, invuln: -1, hookPressed: false }); for (let i = 0; i < 12; i++) g.advance(dt);
        key('KeyW', 'keydown'); let t = 0, grabbed = null, released = null, greenAt = null, landed = null, maxH = 0, states = new Set(), jumped = false;
        for (let i = 0; i < 120 * 9; i++) { g.advance(dt); t += dt; states.add(c.state);
          const along = (c.pos.x + M.origin.e - r.park[0]) * d[0] + (M.origin.n - c.pos.z - r.park[1]) * d[1];
          if (!jumped && along > -jumpAt) { key('Space', 'keydown'); jumped = true; } else if (jumped && i % 12 === 5) key('Space', 'keyup');
          const cur = RS.current && RS.current();
          if (cur && grabbed === null) { grabbed = r2(t); key('Space', 'keyup'); }
          if (cur) { const cue = RS.landing(st, cur.th, cur.w, s.U.gravity, cur.e); if (cue.ok && greenAt === null) greenAt = t;
            const go = greenAt !== null && t - greenAt >= +mode.slice(1) - 0.3; // 最初の緑（渡廊）の 0.4 秒後に池の門の緑が始まる。そこから 0.3 秒おきに離してみる
            if (go && released === null) { key('Space', 'keydown'); released = r2(t); } }
          if (grabbed !== null && !cur) { maxH = Math.max(maxH, c.pos.y); if (released === null) released = r2(t); if (c.onGround && c.state === 'normal') { landed = D(); break; } }
          if (released !== null && i % 12 === 5) key('Space', 'keyup'); }
        key('KeyW', 'keyup'); key('Space', 'keyup');
        rows.push({ id: r.id, run, side, jumpAt, mode, grabbed, green: greenAt === null ? null : r2(greenAt), released, landed, maxH: r2(maxH), end: D(), states: [...states].join('/') }); } }
    return rows;
  });
  fs.writeFileSync(out, JSON.stringify(rows, null, 1));
  for (const r of rows) console.log(r.error ? JSON.stringify(r) : `${r.mode.padEnd(5)} 助走${r.run} 横${r.side} 跳ぶ${r.jumpAt}  つかむ ${r.grabbed}  緑 ${r.green}  離す ${r.released}  着地 ${r.landed ? `E${r.landed.e} N${r.landed.n} H${r.landed.h}` : '—（終わり E' + r.end.e + ' N' + r.end.n + ' H' + r.end.h + '）'}  ${r.states}`);
  console.log('ページのエラー', JSON.stringify(errors.slice(0, 3))); await close();
})();
