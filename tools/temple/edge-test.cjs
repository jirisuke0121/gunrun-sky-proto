// 回廊屋根の外側の縁で何が起きるかを実ゲームの物理で見る（走り出る・外へ跳ぶ）。node tools/temple/edge-test.cjs
const { open } = require('./harness.cjs');
(async () => {
  const { page, errors, close } = await open({});
  const res = await page.evaluate(async () => {
    const g = __game, s = __skyInternals, c = g.P, dt = 1 / 120, T = window.SKY_TEMPLE, M = T.MAP, r2 = v => Math.round(v * 100) / 100;
    const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
    const clear = () => { for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0; };
    g.SCR.off = g.PACE.off = g.MARK.off = true; Object.assign(g.S, { sendLog: false, gunOn: false, autoFire: false, aimAuto: false });
    const out = [];
    const go = (name, from, dir, edge, before, seconds = 2.5) => {
      for (const k of Object.keys(g.keys)) g.keys[k] = false; key('Space', 'keyup'); key('KeyW', 'keyup'); window.skySwing.reset();
      g.GAME.over = false; g.GAME.t = 0; c.life = 5; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.setMode('play'); clear();
      const [x, y, z] = T.at(...T.snap(from)), dx = dir[0], dz = -dir[1], yaw = Math.atan2(-dx, -dz); g.placeAt({ x, y, z, yaw }); c.invuln = -1;
      for (let i = 0; i < 12; i++) g.advance(dt); key('KeyW', 'keydown'); let jumped = false, minH = 99, maxH = -99, states = new Set();
      for (let i = 0; i < 120 * seconds; i++) { g.advance(dt); states.add(c.state); if (c.state === 'normal') c.yaw = yaw; const along = (c.pos.x - x) * dx + (c.pos.z - z) * dz; minH = Math.min(minH, c.pos.y); maxH = Math.max(maxH, c.pos.y);
        if (before != null && !jumped && along >= edge - before) { key('Space', 'keydown'); jumped = true; } else if (jumped && i % 3 === 0) key('Space', 'keyup'); }
      key('KeyW', 'keyup'); key('Space', 'keyup');
      out.push({ name, before, end: [r2(c.pos.x + M.origin.e), r2(M.origin.n - c.pos.z), r2(c.pos.y)], life: c.life, minH: r2(minH), maxH: r2(maxH), states: [...states].join('/'), falls: g.stats.falls });
    };
    for (const before of [null, 0.3, 1.0, 1.8]) go('南回廊から外（南）へ', [26, 5.4, 4.6], [0, -1], 2.8, before);
    for (const before of [null, 0.3, 1.0]) go('南東の角を曲がらずに東へ', [62, 4, 4.6], [1, 0], 8, before, 3);
    for (const before of [0.3, 1.0, 1.8, 2.6]) go('塀へ向かって跳ぶ（東回廊）', [66.6, 46, 4.6], [1, 0], 2.8, before);
    for (const before of [0.05, 0.3, 1.0]) go('五重塔の四層から西の塀へ跳ぶ', [12.6, 32, 13.6], [-1, 0], 2.9, before, 3);
    for (const before of [0.05, 0.3, 1.0]) go('五重塔の三層から西へ跳ぶ', [12.6, 28, 10.6], [-1, 0], 2.9, before, 3);
    for (const before of [0.3, 1.0, 2.0]) go('山門の楼から背の塀へ跳ぶ', [36, 6.5, 7.0], [0, -1], 3.9, before);
    for (const before of [0.3, 1.0, 2.0, 3.0]) go('本殿の屋根から背の塀へ跳ぶ', [36, 56, 8], [0, 1], 5.4, before);
    for (const before of [0.3, 1.0, 2.0]) go('本殿の石段の途中から塀へ跳ぶ', [24, 58.5, 6.3], [0, 1], 2.9, before);
    // v3：棟（軒より 0.4〜1.5 m 高い）から外周の塀へ
    for (const before of [0.3, 1.0, 2.0, 3.0]) go('経蔵の棟から南の塀へ跳ぶ', [7, 8, 6.1], [0, -1], 5.4, before, 3);
    for (const before of [0.3, 1.0, 2.0, 3.0]) go('庫裏の棟から南の塀へ跳ぶ', [-5.5, 8, 6.1], [0, -1], 5.0, before, 3);
    for (const before of [0.3, 1.0, 2.0, 3.0]) go('宝蔵の棟から北の塀へ跳ぶ', [65, 56, 6.1], [0, 1], 5.4, before, 3);
    for (const before of [0.05, 0.3, 1.0]) go('講堂の棟から北の塀へ跳ぶ', [-5.5, 52, 6.1], [0, 1], 5.0, before, 3);
    for (const before of [0.3, 1.0, 2.0, 3.0]) go('書院の棟から西の塀へ跳ぶ', [-18.2, 40, 6.1], [-1, 0], 4.8, before, 3);
    for (const before of [0.3, 1.0, 1.8]) go('奥の院の棟から東の塀へ跳ぶ', [90.5, 53, 9.8], [1, 0], 2.9, before, 3);
    for (const before of [0.3, 1.0, 2.0, 3.0]) go('本殿の棟から背の塀へ跳ぶ', [36, 57.5, 9.2], [0, 1], 3.9, before, 3);
    for (const before of [0.3, 1.0]) go('南回廊の棟から南の塀へ跳ぶ', [26, 4, 5.0], [0, -1], 1.4, before);
    return out;
  });
  for (const r of res) console.log(`${r.name} 跳ぶ:${r.before ?? 'なし'} → E${r.end[0]} N${r.end[1]} H${r.end[2]} ライフ${r.life} 最低${r.minH} 最高${r.maxH} ${r.states}`);
  console.log(errors.slice(0, 3)); await close();
})().catch(e => { console.error(e); process.exit(1); });
