// 袋小路の縁を実ゲームで試す（12/08、docs/DEAD_ENDS_2026-12-08.md）：床の縁（外向きの点）ごとに、人を縁から 1.2 m・2.2 m 離して置き、
// 縁へ走って跳ぶ・壁を蹴る（ジャンプを 3 回押す）。縁から 5 m 以内の、高さが 1 m 以上違う床に立てたら「出られた」、奈落へ落ちたら「落ちた」。
//   REGIONS='{"A1":[x0,x1,z0,z1]}' YR='{"A1":[y0,y1]}' node tools/dead-end-edges.cjs
const { open } = require('./temple/harness.cjs');
(async () => {
  const { page, close } = await open({ page: 'index.html', difficulty: 'normal', query: '&autoDodge=0&campRush=0', port: 8975 });
  const res = await page.evaluate(([REGIONS, Y]) => {
    const g = __game, c = g.P, dt = 1 / 120, N = g.NAV.nodes;
    const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
    const clear = () => { const s = __skyInternals; for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0; };
    g.startGame(); Object.assign(g.S, { sendLog: false, gunOn: false, autoFire: false });
    const pits = JSON.parse(REGIONS);
    const out = {};
    for (const [name, [x0, x1, z0, z1]] of Object.entries(pits)) {
      const [ya, yb] = Y[name]; const pts = N.filter(n => n.y >= ya && n.y <= yb && n.x >= x0 && n.x <= x1 && n.z >= z0 && n.z <= z1);
      const has = (x, z) => pts.some(n => Math.abs(n.x - x) < .3 && Math.abs(n.z - z) < .3);
      const rows = [];
      for (const n of pts) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (has(n.x + dx, n.z + dz)) continue; // edge facing outward
        const best = { y: -9 };
        for (const run of [1.2, 2.2]) {
          for (const k of Object.keys(g.keys)) g.keys[k] = false; key('Space', 'keyup'); key('KeyW', 'keyup');
          g.GAME.over = false; g.GAME.spawnT = g.GAME.surgeT = 1e9; clear();
          const sx = n.x - dx * run, sz = n.z - dz * run; if (!has(Math.round(sx), Math.round(sz)) && run > 1.5) continue;
          g.placeAt({ x: sx, y: n.y + .02, z: sz, yaw: Math.atan2(-dx, -dz) }); c.life = 99; c.invuln = 1e9; g.advance(dt);
          key('KeyW', 'keydown'); let top = -9, t = 0, pressed = 0, fell = false;
          for (let i = 0; i < 360; i++) { c.yaw = Math.atan2(-dx, -dz); g.advance(dt); t += dt;
            if ((i === Math.round(run / 6 / dt) - 6 || i === Math.round(run / 6 / dt) + 30 || i === Math.round(run / 6 / dt) + 60) ) { key('Space', 'keydown'); pressed = 5; }
            if (pressed > 0 && --pressed === 0) key('Space', 'keyup');
            if (c.pos.y < -6) fell = true; if (!fell && c.onGround && Math.hypot(c.pos.x - n.x, c.pos.z - n.z) < 5 && Math.abs(c.pos.y - n.y) > 1 && c.pos.y > top) top = c.pos.y; }
          key('KeyW', 'keyup'); key('Space', 'keyup');
          if (fell) best.fell = true; if (top > best.y) Object.assign(best, { y: +top.toFixed(2), run, end: [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(1)), state: c.state });
        }
        rows.push({ at: [n.x, n.z], dir: [dx, dz], ...best });
      }
      const up = rows.filter(r => r.y > -9);
      out[name] = { edges: rows.length, climbedOut: up.length, fellOff: rows.filter(r => r.fell).map(r => r.at.join(',') + ' 向き ' + r.dir.join(',')), where: up.map(r => r.at.join(',') + ' 向き ' + r.dir.join(',') + ' 着 ' + r.y) };
    }
    return out;
  }, [process.env.REGIONS, JSON.parse(process.env.YR)]);
  console.log(JSON.stringify(res, null, 1)); await close();
})();
