// 暁鐘の寺：高い面（3.3 m 以上）の縁を 1.5 m おきに調べ、下の床から人が走って跳んでよじ登れるかを実ゲームの物理で試す。
//   node tools/temple/roof-climb-scan.cjs [出力.json]   （TEMPLE_TV=... で ?tv= の版、SCAN_ONLY=kondo,kodo で屋根を絞る）
// 出発は縁の外 2.6 m（無ければ 1.0 m）の床（追手の経路の点がある床）。高さの差 0.5〜3.5 m だけ試す。追手はいない。
const fs = require('node:fs'); const { open } = require('./harness.cjs');
(async () => {
  const out = process.argv[2] || '/home/claude/work/roof-climb.json';
  const { page, errors, close } = await open({ query: process.env.TEMPLE_TV ? '&tv=' + process.env.TEMPLE_TV : '' });
  const rows = await page.evaluate(async ONLY => {
    const g = __game, s = __skyInternals, c = g.P, dt = 1 / 120, T = window.SKY_TEMPLE, M = T.MAP, N = g.NAV.nodes;
    const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
    const clear = () => { for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0; };
    clear(); g.SCR.off = g.PACE.off = g.MARK.off = true;
    Object.assign(g.S, { sendLog: false, gunOn: false, autoFire: false, aimAuto: false, stalkerOn: false, stalker2: false, dropShare: 0 });
    const r2 = v => Math.round(v * 100) / 100;
    // 床：その点の 0.6 m 以内にある経路の点の高さ（重複は 0.3 m でまとめる）
    const grid = new Map(); for (const n of N) { const k = Math.floor(n.x) + ',' + Math.floor(n.z); (grid.get(k) || grid.set(k, []).get(k)).push(n); }
    const floors = (x, z) => { const hs = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const n of grid.get((Math.floor(x) + i) + ',' + (Math.floor(z) + j)) || []) if (Math.hypot(n.x - x, n.z - z) < 0.6 && !hs.some(h => Math.abs(h - n.y) < 0.3)) hs.push(n.y); return hs; };
    const run = (e, n, h, dir, edge, before) => {
      for (const k of Object.keys(g.keys)) g.keys[k] = false; key('Space', 'keyup'); key('KeyW', 'keyup');
      window.skySwing.reset(); window.skyDash?.reset?.(false);
      g.GAME.over = false; g.GAME.t = 0; c.life = 5; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.GAME.safeT = 0; g.setMode('play'); clear();
      const [x, y, z] = T.at(e, n, h), dx = dir[0], dz = -dir[1], yaw = Math.atan2(-dx, -dz);
      g.placeAt({ x, y: y + 0.02, z, yaw });
      Object.assign(c, { jumpBuf: 0, coyote: 0, slideBuf: 0, slideCD: 0, catchCD: 0, hookPressed: false, crouchPressed: false, invuln: -1, edgeJump: false, edgeOff: null });
      for (let i = 0; i < 12; i++) g.advance(dt);
      if (Math.abs(c.pos.y - y) > 0.5) return { bad: true };
      key('KeyW', 'keydown'); let jumped = false, maxH = c.pos.y;
      for (let i = 0; i < 120 * 2.4; i++) { g.advance(dt); if (c.state !== 'ledge' && c.state !== 'ladder') c.yaw = yaw;
        const along = (c.pos.x - x) * dx + (c.pos.z - z) * dz; maxH = Math.max(maxH, c.pos.y);
        if (!jumped && along >= edge - before) { key('Space', 'keydown'); jumped = true; } else if (jumped && i % 3 === 0) key('Space', 'keyup'); }
      key('KeyW', 'keyup'); key('Space', 'keyup');
      return { h: r2(c.pos.y), ground: c.onGround, maxH: r2(maxH) };
    };
    const res = [];
    const tops = M.solids.filter(b => !b.hidden && b.type !== 'mono' && b.h1 >= 3.3 && (!ONLY || ONLY.includes(b.gable || b.id.split('#')[0])));
    const covered = (b, e, n) => M.solids.some(o => o !== b && o.type !== 'mono' && o.h1 > b.h1 - 0.45 && o.h0 < b.h1 + 1.7 && e > o.e0 - 0.01 && e < o.e1 + 0.01 && n > o.n0 - 0.01 && n < o.n1 + 0.01);
    for (const b of tops) {
      const sides = [['s', [0, 1], b.e0, b.e1, n => [n, b.n0]], ['n', [0, -1], b.e0, b.e1, n => [n, b.n1]], ['w', [1, 0], b.n0, b.n1, n => [b.e0, n]], ['e', [-1, 0], b.n0, b.n1, n => [b.e1, n]]];
      for (const [side, dir, a0, a1, at] of sides) {
        const len = a1 - a0; if (len < 0.5) continue; const cnt = Math.max(1, Math.round(len / 1.5));
        for (let q = 0; q < cnt; q++) { const u = a0 + (q + 0.5) * len / cnt, [ee, en] = at(u);
          // 縁のすぐ外に、同じかそれ以上の高さの床があれば（つながっている面）調べない
          if (covered(b, ee - dir[0] * 0.3, en - dir[1] * 0.3)) continue;
          let best = null;
          for (const d of [2.6, 1.0]) { const pe = ee - dir[0] * d, pn = en - dir[1] * d, [x, , z] = T.at(pe, pn, 0);
            for (const fh of floors(x, z)) { const rise = b.h1 - fh; if (rise < 0.5 || rise > 3.5) continue;
              let up = false, tries = 0;
              for (const before of d > 2 ? [0.3, 1.1, 1.6, 2.2] : [0.3, 0.9]) { const p = run(pe, pn, fh, dir, d, before); if (p.bad) continue; tries++; if (p.ground && p.h >= b.h1 - 0.1 && p.h <= b.h1 + 2.5) { up = true; break; } }
              if (!tries) continue;
              if (!best || (up && !best.up)) best = { up, rise: r2(rise), floor: r2(fh), d };
              if (up) break; }
            if (best && best.up) break; }
          if (best) res.push({ id: b.id, part: b.part || '', gable: b.gable || '', top: b.h1, side, e: r2(ee), n: r2(en), ...best });
        }
      }
    }
    return res;
  }, process.env.SCAN_ONLY ? process.env.SCAN_ONLY.split(',') : null);
  fs.writeFileSync(out, JSON.stringify(rows));
  const by = new Map(); for (const r of rows) { const k = (r.gable || r.id.split('#')[0]) + ' ' + r.side + ' H' + r.top; const o = by.get(k) || by.set(k, { n: 0, up: 0, rises: new Set(), floors: new Set() }).get(k); o.n++; if (r.up) { o.up++; o.rises.add(r.rise); o.floors.add(r.floor); } }
  let tot = 0, up = 0; for (const [k, o] of [...by].sort((a, b) => b[1].up - a[1].up)) { tot += o.n; up += o.up; if (o.up) console.log(`${k}: 登れる ${o.up}/${o.n}（約 ${(o.up * 1.5).toFixed(0)} m） 床 ${[...o.floors].sort().join('/')} 差 ${[...o.rises].sort().join('/')}`); }
  console.log(`合計 ${rows.length} 点のうち登れる ${up}（${(100 * up / Math.max(1, tot)).toFixed(0)}%）`, 'errors', errors.slice(0, 3));
  await close();
})().catch(e => { console.error(e); process.exit(1); });
