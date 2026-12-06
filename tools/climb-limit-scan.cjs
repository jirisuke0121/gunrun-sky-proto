// 人がよじ登れるのは 3.2 m まで（AGENTS.md）を、実ゲームの物理で確かめる。旧市街・お寺の両方で使える。
//   node tools/climb-limit-scan.cjs [index.html|temple.html] [出力.json] [追加のクエリ]
// 追手の経路の点 A（足場）から、水平 0.6〜2.6 m 先にある 3.25〜3.9 m 高い点 B（2 m 四方に 1 点）へ、
// 走って跳ぶ（跳ぶ位置を 4 通り）。途中の段・はしごを使わずに、B の高さ ±0.3 m・B から水平 1.6 m 以内に立てたら「登れた」。追手なし。
// （12/07 まで：高さだけを見ていたので、石段・坂を上ってから登った所も数えていた）
const fs = require('node:fs'); const { open } = require('./temple/harness.cjs');
(async () => {
  const file = process.argv[2] || 'index.html', out = process.argv[3], extra = process.argv[4] || '';
  const { page, errors, close } = await open({ page: file, query: extra });
  const rows = await page.evaluate(() => {
    const g = __game, s = __skyInternals, c = g.P, dt = 1 / 120, N = g.NAV.nodes;
    const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
    const clear = () => { for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0; };
    g.SCR && (g.SCR.off = true); g.PACE && (g.PACE.off = true); g.MARK && (g.MARK.off = true);
    Object.assign(g.S, { sendLog: false, gunOn: false, autoFire: false, aimAuto: false, stalkerOn: false, stalker2: false, dropShare: 0 });
    const grid = new Map(); for (const n of N) { const k = Math.floor(n.x / 2) + ',' + Math.floor(n.z / 2); (grid.get(k) || grid.set(k, []).get(k)).push(n); }
    const pairs = [], seenB = new Set();
    for (const b of N) { const kb = Math.floor(b.x / 2) + ',' + Math.floor(b.z / 2) + ',' + Math.round(b.y); if (seenB.has(kb)) continue;
      let best = null;
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const a of grid.get((Math.floor(b.x / 2) + i) + ',' + (Math.floor(b.z / 2) + j)) || []) {
        const rise = b.y - a.y, d = Math.hypot(b.x - a.x, b.z - a.z); if (rise < 3.25 || rise > 3.9 || d < 0.6 || d > 2.6) continue;
        // A と B の間に、A より高く B より低い足場が無いこと（段を踏める所は除く）
        if (N.some(m => m.y > a.y + 0.6 && m.y < b.y - 0.6 && Math.hypot(m.x - (a.x + b.x) / 2, m.z - (a.z + b.z) / 2) < d / 2 + 0.6)) continue;
        if (!best || d < best.d) best = { a, d }; }
      if (best) { seenB.add(kb); pairs.push([best.a, b, best.d]); } }
    const r2 = v => Math.round(v * 100) / 100, res = [];
    for (const [a, b, d0] of pairs) {
      const dx = (b.x - a.x) / d0, dz = (b.z - a.z) / d0, yaw = Math.atan2(-dx, -dz); let up = false, tried = 0;
      for (const back of [2.6, 1.2]) for (const before of [0.2, 0.7]) { if (up) break;
        const sx = a.x - dx * back, sz = a.z - dz * back;
        for (const k of Object.keys(g.keys)) g.keys[k] = false; key('Space', 'keyup'); key('KeyW', 'keyup');
        window.skySwing?.reset?.(); window.skyDash?.reset?.(false);
        g.GAME.over = false; g.GAME.t = 0; c.life = 5; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.GAME.safeT = 0; g.setMode('play'); clear();
        g.placeAt({ x: sx, y: a.y + 0.05, z: sz, yaw });
        Object.assign(c, { jumpBuf: 0, coyote: 0, slideBuf: 0, slideCD: 0, catchCD: 0, hookPressed: false, crouchPressed: false, invuln: 9, edgeJump: false, edgeOff: null });
        for (let i = 0; i < 12; i++) g.advance(dt); if (Math.abs(c.pos.y - a.y) > 0.4) continue; tried++;
        key('KeyW', 'keydown'); let jumped = false;
        let sawStep = false; for (let i = 0; i < 120 * 2.2; i++) { g.advance(dt); if (c.state === 'ladder' || (c.onGround && c.pos.y > a.y + 0.6 && c.pos.y < b.y - 0.6)) sawStep = true; if (c.state !== 'ledge' && c.state !== 'ladder') c.yaw = yaw;
          const along = (c.pos.x - sx) * dx + (c.pos.z - sz) * dz;
          if (!jumped && along >= back + d0 * 0.3 - before - 0.6) { key('Space', 'keydown'); jumped = true; } else if (jumped && i % 3 === 0) key('Space', 'keyup'); }
        key('KeyW', 'keyup'); key('Space', 'keyup');
        if (c.onGround && Math.abs(c.pos.y - b.y) < 0.3 && Math.hypot(c.pos.x - b.x, c.pos.z - b.z) < 1.6 && !sawStep) up = true; }
      if (tried) res.push({ a: [r2(a.x), r2(a.y), r2(a.z)], b: [r2(b.x), r2(b.y), r2(b.z)], rise: r2(b.y - a.y), d: r2(d0), up });
    }
    return res;
  });
  const up = rows.filter(r => r.up), by = {}; for (const r of up) { const k = (Math.round(r.rise * 10) / 10).toFixed(1); by[k] = (by[k] || 0) + 1; }
  console.log(`${file}${extra ? ' ' + extra : ''}: 3.25 m 超の段 ${rows.length} か所のうち、登れた ${up.length}（差ごと ${JSON.stringify(by)}）`);
  for (const r of up.slice(0, 25)) console.log(`  A ${r.a.join(',')} → B ${r.b.join(',')}  差 ${r.rise} m・距離 ${r.d} m`);
  if (out) fs.writeFileSync(out, JSON.stringify(rows)); console.log('errors', errors.slice(0, 2)); await close();
})().catch(e => { console.error(e); process.exit(1); });
