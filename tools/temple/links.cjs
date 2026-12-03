// お寺マップの「人のつながり」を実ゲームの物理で確かめる。node tools/temple/links.cjs [出力.json]
// 設計の座標 (E, N, H) で、走る・跳ぶ・よじ登る・はしご・綱を1本ずつ試す。追手はいない（動きの成否だけ）。
const fs = require('node:fs'); const { open } = require('./harness.cjs');
const R = 4.6, NOTCH = 3.4, HALL = 8, STEP = 6.2;
// 跳び移り: from(E,N,H) から dir(dE,dN) へ run m 走った所が縁。target = 着地してほしい箱の範囲と高さ。
const jumps = [];
const J = (name, from, dir, run, target, opt = {}) => jumps.push({ name, from, dir, run, target, ...opt });
// 回廊屋根の切り欠き 9か所（幅 3.4 m）を両方向
const notch = (name, axis, a, b, fixed) => {
  // axis 'E': 東西に並ぶ屋根。a = 手前の屋根の縁、b = 向こうの屋根の縁。fixed = 直交する座標の中心
  if (axis === 'E') {
    J(`${name} 東へ`, [a - 5, fixed, R], [1, 0], 5, { e: [b, b + 12], n: [fixed - 2, fixed + 2], h: R });
    J(`${name} 西へ`, [b + 5, fixed, R], [-1, 0], 5, { e: [a - 12, a], n: [fixed - 2, fixed + 2], h: R });
  } else {
    J(`${name} 北へ`, [fixed, a - 5, R], [0, 1], 5, { e: [fixed - 2, fixed + 2], n: [b, b + 12], h: R });
    J(`${name} 南へ`, [fixed, b + 5, R], [0, -1], 5, { e: [fixed - 2, fixed + 2], n: [a - 12, a], h: R });
  }
};
notch('南の切り欠き（東）', 'E', 56.5, 59.9, 4.3);
notch('東の切り欠き（南）', 'N', 14, 17.4, 67.7); notch('東の切り欠き（北）', 'N', 37, 40.4, 67.7);
notch('西の切り欠き（南）', 'N', 20, 23.4, 4.3); notch('西の切り欠き（北）', 'N', 40, 43.4, 4.3);
// 五重塔の初層 ↔ 西回廊（3.0 m）
J('西回廊 → 五重塔の初層', [3, 32, R], [1, 0], 3.7, { e: [9.7, 12.5], n: [26, 38], h: R });
J('五重塔の初層 → 西回廊', [11.9, 32, R], [-1, 0], 2.2, { e: [2, 6.7], n: [29, 35], h: R });
// 弁天堂 ↔ 南回廊（3.0 m）
J('南回廊 → 弁天堂（1.1 m 下へ）', [53.5, 3.2, R], [0, 1], 3.5, { e: [50, 58], n: [9.7, 17.7], h: 3.5 });
J('弁天堂 → 南回廊（1.1 m 上へ）', [53.5, 15, 3.5], [0, -1], 5.3, { e: [42, 56.5], n: [2, 6.7], h: R });
// 拝殿 ↔ 本殿（石の間の上 3.5 m）
J('拝殿 → 本殿（石の間の上）', [36, 45, HALL], [0, 1], 5, { e: [26, 46], n: [53.5, 58], h: HALL });
J('本殿 → 拝殿（石の間の上）', [36, 58.5, HALL], [0, -1], 5, { e: [22, 50], n: [43, 50], h: HALL });
J('拝殿 → 本殿（吹き抜けの上）', [28, 45, HALL], [0, 1], 5, { e: [26, 46], n: [53.5, 58], h: HALL });
// 飛び石
J('庭 → 飛び石', [40, 26.5, 0], [1, 0], 4, { e: [46.8, 49], n: [25.4, 27.6], h: 0 });
J('飛び石 → 踊り場', [47, 26.5, 0], [1, 0], 2, { e: [51.8, 54], n: [25.4, 27.6], h: 0 });
J('踊り場 → 飛び石', [53.8, 26.5, 0], [-1, 0], 2, { e: [46.8, 49], n: [25.4, 27.6], h: 0 });
J('飛び石 → 庭', [48.8, 26.5, 0], [-1, 0], 2, { e: [36, 44], n: [24, 29], h: 0 });
// 五重塔の二層 → 西回廊（3.8 m・3.0 m 下）
J('五重塔の二層 → 西回廊（大ジャンプ）', [12.4, 27.5, 7.6], [-1, 0], 2.7, { e: [2, 6], n: [23.4, 40], h: R });
// 山門の楼 ↔ 南回廊
J('山門の楼 → 南回廊（西）', [36, 5, 7.0], [-1, 0], 4.5, { e: [21.4, 31.5], n: [2, 8], h: R });
J('山門の楼 → 南回廊（東）', [36, 5, 7.0], [1, 0], 4.5, { e: [40.5, 56.5], n: [2, 8], h: R });

// ── v2：僧坊町・裏山 ──
J('西回廊 → 僧坊（3.3 m）', [5.6, 30, R], [-1, 0], 3.5, { e: [-9.7, -1.3], n: [24, 33], h: R });
J('僧坊 → 西回廊（3.3 m）', [-6, 30, R], [1, 0], 4.5, { e: [2, 6], n: [23.4, 40], h: R });
J('庫裏の下屋 → 西回廊の南（3.3 m、1.1 m 上）', [-6, 15.3, 3.5], [1, 0], 4.5, { e: [2, 6], n: [14, 20], h: R });
// v4：庫裏の庭の塀・池の渡廊・拝殿の裳階・沢の岩
J('書院の下屋 → 庭の塀（門 2.7 m）', [-13.9, 34.5, 3.5], [0, -1], 3.5, { e: [-14.6, -13.2], n: [12.4, 28.3], h: 3.5 }, { sides: [0] });
J('庭の塀 → 書院の下屋（門 2.7 m）', [-13.9, 23.5, 3.5], [0, 1], 4.8, { e: [-23, -13.3], n: [31, 35], h: 3.5 }, { sides: [0] });
J('庫裏の下屋 → 僧坊の下屋（潜り門の前 3 m）', [-5.5, 13, 3.5], [0, 1], 4, { e: [-9.7, -1.3], n: [20, 24], h: 3.5 });
J('僧坊の下屋 → 庫裏の下屋（3 m）', [-5.5, 23.5, 3.5], [0, -1], 3.5, { e: [-9.7, -1.3], n: [12.6, 17], h: 3.5 });
J('裏山の二段目 → 沢の岩（2.7 m）', [84, 11, R], [0, 1], 5, { e: [82.5, 85.5], n: [18.7, 22.3], h: R });
J('沢の岩 → 二段目の北（2.7 m）', [84, 19.2, R], [0, 1], 3.1, { e: [81, 87], n: [25, 34], h: R });
J('二段目の北 → 沢の岩（2.7 m）', [84, 30, R], [0, -1], 5, { e: [82.5, 85.5], n: [18.7, 22.3], h: R });
J('沢の岩 → 二段目の南（2.7 m）', [84, 21.8, R], [0, -1], 3.1, { e: [81, 87], n: [2, 16], h: R });
J('僧坊の棟 → 書院（路地 3.6 m）', [-5.5, 37, 6.1], [-1, 0], 4.2, { e: [-23, -13.3], n: [35, 44], h: 4.6 });
J('切り欠きの底 → 塔の院の塀（3 m）', [3.2, 22, 3.4], [1, 0], 2.8, { e: [9, 21], n: [21.3, 22.7], h: 3.5 }, { sides: [0] });
J('塔の院の塀：門を跳ぶ（3 m）', [16, 22, 3.5], [1, 0], 5, { e: [24, 29.2], n: [21.3, 22.7], h: 3.5 }, { sides: [0] });
J('塔の院の塀 → 鼓楼（3.3 m）', [24.5, 22, 3.5], [1, 0], 4.7, { e: [32.5, 39.5], n: [21, 28], h: 3.5 }, { sides: [0] });
J('池の北の塀：門の屋根を渡る', [47, 39.5, 3.5], [1, 0], 5, { e: [55, 63], n: [38.8, 40.2], h: 3.5 }, { sides: [0] });
J('池の北の塀 → 東回廊の切り欠き（3 m）', [58, 39.5, 3.5], [1, 0], 5, { e: [66, 70], n: [37, 40.4], h: 3.4 }, { sides: [0] });
J('東回廊の切り欠き → 池の北の塀（3 m）', [69.5, 39.4, 3.4], [-1, 0], 3.5, { e: [55, 63], n: [38.8, 40.2], h: 3.5 }, { sides: [0] });
J('鼓楼 → 塔の院の塀（3.3 m）', [37, 22, 3.5], [-1, 0], 4.5, { e: [24, 29.2], n: [21.3, 22.7], h: 3.5 }, { sides: [0] });
J('僧坊（北）→ 講堂（路地 3 m）', [-5.5, 40, R], [0, 1], 3.8, { e: [-9.7, -1.3], n: [47, 57], h: R });
J('講堂 → 僧坊（北）', [-5.5, 52, R], [0, -1], 4.8, { e: [-9.7, -1.3], n: [39, 44], h: R });
J('東回廊 → 裏山の一段目（5 m、2.3 m 下）', [67, 20, R], [1, 0], 2.8, { e: [75, 81], n: [16, 25], h: 2.3 });
J('裏山の二段目 → 一段目へ降りる', [84, 50, R], [-1, 0], 2.8, { e: [75, 81], n: [46, 62], h: 2.3 });

// よじ登り: from から dir へ走り、縁の before m 手前で跳ぶ。up = 登れてほしいか。
const climbs = [];
const C = (name, from, dir, run, top, up, befores = [0.3, 1.1, 1.6, 2.2, 2.8]) => climbs.push({ name, from, dir, run, top, up, befores });
C('南回廊 → 山門の楼（2.4 m）', [26, 5, R], [1, 0], 5.5, 7.0, true);
C('石の間 → 拝殿（1.8 m）', [36, 53.2, STEP], [0, -1], 3.2, HALL, true, [0.3, 1.1, 1.6, 2.2]);
C('切り欠きの底 → 回廊屋根（1.2 m）', [19.7, 4, NOTCH], [1, 0], 1.7, R, true, [0.05, 0.3, 0.8]);
C('池の底 → 庭（1.8 m）', [48, 30, -1.8], [-1, 0], 4, 0, true, [0.3, 1.1, 1.6]);
C('池の底 → 飛び石（1.8 m）', [47.9, 23, -1.8], [0, 1], 2.4, 0, true, [0.3, 1.1, 1.6]);
C('庭 → 切り欠きの底（3.4 m）は登れない', [20.8, 9.5, 0], [0, -1], 3.5, NOTCH, false);
C('庭 → 回廊屋根（4.6 m）は登れない', [26, 9.5, 0], [0, -1], 3.5, R, false);
C('庭 → 鼓楼（3.5 m）は登れない', [33.6, 17, 0], [0, 1], 4, 3.5, false);
C('庭 → 弁天堂の南（3.5 m）は登れない', [53.5, 7.3, 0], [0, 1], 2.4, 3.5, false, [0.3, 1.1, 1.6, 2.0]);
C('庭 → 五重塔の初層（4.6 m）は登れない', [16, 22, 0], [0, 1], 4, R, false);
C('庭 → 向拝の屋根（4.6 m）は登れない', [36, 34, 0], [0, 1], 4.5, R, false);
C('向拝の屋根 → 拝殿（3.4 m）は登れない', [36, 39.2, R], [0, 1], 3.8, HALL, false);
C('沢 → 沢の岩（2.3 m）', [79, 20.5, 2.3], [1, 0], 3.5, R, true, [0.3, 0.9, 1.4]);
C('庫裏の庭 → 庭の塀（3.5 m）は登れない', [-18.5, 20, 0], [1, 0], 3.9, 3.5, false, [0.3, 0.9, 1.4]);
C('路地 → 庭の塀（3.5 m）は登れない', [-10.2, 20, 0], [-1, 0], 2.9, 3.5, false, [0.3, 0.9, 1.4]);
C('回廊屋根 → 外周の塀（3.4 m）は登れない', [26, 5.6, R], [0, -1], 3.0, 8.0, false);
C('山門の楼 → 背の塀（3.4 m）は登れない', [36, 6.6, 7.0], [0, -1], 4.0, 10.4, false);
C('本殿の屋根 → 背の塀（3.4 m）は登れない', [36, 56, HALL], [0, 1], 5.4, 11.4, false);
C('池の底 → 鐘楼の土台（6.4 m）は登れない', [56, 20, -1.8], [1, 0], 3, R, false, [0.3, 1.6, 2.8]);
C('山裾 → 裏山の一段目（2.3 m）', [71, 20, 0], [1, 0], 4, 2.3, true, [0.3, 0.9, 1.4, 2.0]);
C('一段目 → 二段目（2.3 m）', [76.5, 8, 2.3], [1, 0], 4.5, R, true, [0.3, 0.9, 1.4, 2.0]);
C('二段目 → 三段目（2.3 m）', [82.5, 8, R], [1, 0], 4.5, 6.9, true, [0.3, 0.9, 1.4, 2.0]);
C('三段目 → 奥の院の屋根（2.3 m）', [90.5, 44, 6.9], [0, 1], 4, 9.2, true, [0.3, 0.9, 1.4, 2.0]);
C('僧坊の下屋 → 僧坊の棟（妻 2.6 m）', [-5.5, 21, 3.5], [0, 1], 3, 6.1, true, [0.3, 0.9, 1.4]);
C('池の塀 → 山門の屋根（1.1 m）', [41.8, 12, 3.5], [0, -1], 4, 4.6, true, [0.3, 0.9, 1.4]);
C('池の塀 → 向拝の屋根（1.1 m）', [42.5, 39.3, 3.5], [-1, 0], 1.5, 4.6, true, [0.05, 0.3, 0.6]);
C('庭 → 池の塀（3.5 m）は登れない', [38.4, 12, 0], [1, 0], 2.9, 3.5, false, [0.3, 0.9, 1.4]);
C('庭 → 池の北の塀（3.5 m）は登れない', [47, 36, 0], [0, 1], 2.8, 3.5, false, [0.3, 0.9, 1.4]);
C('庭 → 塔の院の塀（3.5 m）は登れない', [12, 18, 0], [0, 1], 3.3, 3.5, false, [0.3, 0.9, 1.4]);
C('経蔵の庇 → 経蔵の軒（1.1 m）', [13.3, 8, 3.5], [-1, 0], 1.3, 4.6, true, [0.05, 0.3, 0.6]);
C('庭 → 経蔵の庇（3.5 m）は登れない', [17, 8, 0], [-1, 0], 3.4, 3.5, false, [0.3, 0.9, 1.4]);
C('書院の下屋 → 書院の棟（妻 2.6 m）', [-18.2, 32, 3.5], [0, 1], 3, 6.1, true, [0.3, 0.9, 1.4]);
C('路地 → 下屋（3.5 m）は登れない', [-11.5, 22, 0], [1, 0], 1.8, 3.5, false, [0.3, 0.9, 1.4]);
C('路地 → 僧坊の屋根（4.6 m）は登れない', [-11.5, 28, 0], [1, 0], 1.8, R, false, [0.3, 0.9, 1.4]);
C('僧坊町 → 回廊屋根（西面 4.6 m）は登れない', [-0.6, 30, 0], [1, 0], 2.6, R, false, [0.3, 0.9, 1.4, 2.0]);
C('山裾 → 回廊屋根（東面 4.6 m）は登れない', [74, 20, 0], [-1, 0], 4, R, false, [0.3, 1.1, 1.6, 2.2]);
C('庭 → 灯籠（3.55 m）は登れない', [30.5, 19, 0], [1, 0], 4.3, 3.55, false);
J('鼓楼 → 灯籠2（戻り、ほぼ同じ高さ）', [36, 25.5, 3.5], [0, -1], 4.4, { e: [34.8, 37.2], n: [17.8, 20.2], h: 3.55 });
J('灯籠2 → 灯籠1（戻り）', [36, 19.9, 3.55], [0, -1], 2.0, { e: [34.8, 37.2], n: [12, 14.4], h: 3.6 });
C('書院の棟 → 西の塀（3.9 m）は登れない', [-18.2, 40, 6.1], [-1, 0], 4.8, 10, false);
C('三段目 → 東の塀（6.1 m）は登れない', [89, 30, 6.9], [1, 0], 4.4, 13, false);
C('奥の院 → 東の塀（3.8 m）は登れない', [89, 53, 9.2], [1, 0], 4, 13, false);
C('奥の院 → 北の塀（3.4 m 先）は届かない', [90.5, 50, 9.2], [0, 1], 8, 13, false);
C('三段目 → 南の塀（3.6 m）は登れない', [90, 8, 6.9], [0, -1], 5.4, 10.5, false);

(async () => {
  const out = process.argv[2] || '/home/claude/work/temple-links.json';
  const { page, errors, close } = await open({});
  const result = await page.evaluate(async ({ jumps, climbs }) => {
    const g = __game, s = __skyInternals, c = g.P, dt = 1 / 120, T = window.SKY_TEMPLE, M = T.MAP;
    const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
    const clear = () => { for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0; };
    clear(); g.SCR.off = g.PACE.off = g.MARK.off = true;
    Object.assign(g.S, { sendLog: false, gunOn: false, autoFire: false, aimAuto: false, stalkerOn: false, stalker2: false, dropShare: 0 });
    const r2 = v => Math.round(v * 100) / 100;
    const design = () => ({ e: r2(c.pos.x + M.origin.e), n: r2(M.origin.n - c.pos.z), h: r2(c.pos.y) });
    const reset = (from, dir) => {
      for (const k of Object.keys(g.keys)) g.keys[k] = false; key('Space', 'keyup'); key('KeyW', 'keyup');
      window.skySwing.reset(); window.skyDash?.reset?.(false);
      g.GAME.over = false; g.GAME.t = 0; c.life = 5; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.GAME.safeT = 0; g.setMode('play'); clear();
      const [x, y, z] = T.at(...T.snap(from)), dx = dir[0], dz = -dir[1], yaw = Math.atan2(-dx, -dz);
      g.placeAt({ x, y, z, yaw });
      Object.assign(c, { jumpBuf: 0, coyote: 0, slideBuf: 0, slideCD: 0, catchCD: 0, hookPressed: false, crouchPressed: false, invuln: -1, edgeJump: false, edgeOff: null });
      for (let i = 0; i < 12; i++) g.advance(dt); return yaw;
    };
    // 走って、縁の手前 before m で跳ぶ（null なら跳ばない）。
    const run = (from, dir, edge, before, seconds, hold = true) => {
      const yaw = reset(from, dir), [x0, , z0] = T.at(...from), dx = dir[0], dz = -dir[1]; key('KeyW', 'keydown');
      let jumped = false, minH = c.pos.y, maxH = c.pos.y, ledge = 0, t = 0, states = new Set(), wasAir = false, land = null;
      for (let i = 0; i < 120 * seconds; i++) {
        g.advance(dt); t += dt; states.add(c.state);
        if (c.state !== 'ledge' && c.state !== 'ladder') c.yaw = yaw; else ledge++;
        const along = (c.pos.x - x0) * dx + (c.pos.z - z0) * dz; minH = Math.min(minH, c.pos.y); maxH = Math.max(maxH, c.pos.y);
        if (jumped && !c.onGround) wasAir = true;
        if (jumped && wasAir && c.onGround && !land) land = design();
        if (before != null && !jumped && along >= edge - before) { key('Space', 'keydown'); jumped = true; }
        else if (jumped && i % 3 === 0) key('Space', 'keyup');
      }
      key('KeyW', 'keyup'); key('Space', 'keyup');
      const end = design();
      return { ...(land || end), end, landed: !!land, minH: r2(minH), maxH: r2(maxH), ledge, ground: land ? true : c.onGround, life: c.life, states: [...states].join('/') };
    };
    // 足が台の上（体の半径ぶんは縁から出てよい）
    const surf = (p, h) => [[0, 0], [.3, 0], [-.3, 0], [0, .3], [0, -.3], [.3, .3], [-.3, .3], [.3, -.3], [-.3, -.3]].some(([a, b]) => Math.abs(p.h - T.snap([p.e + a, p.n + b, h])[2]) < 0.06); // 切妻の段の上でも「その場所の面に立っている」と数える
    const inBox = (p, t) => p.ground && surf(p, t.h) && p.e >= t.e[0] - .33 && p.e <= t.e[1] + .33 && p.n >= t.n[0] - .33 && p.n <= t.n[1] + .33;
    const res = { jumps: [], climbs: [], ladders: [], zips: [], stairs: [] };
    for (const j of jumps) {
      const tries = [];
      for (const before of [0.05, 0.3, 0.8]) for (const side of j.sides || [-1, 0, 1]) {
        const from = [j.from[0] + (-j.dir[1]) * side * 0.9, j.from[1] + j.dir[0] * side * 0.9, j.from[2]];
        const p = run(from, j.dir, j.run, before, 2.0);
        tries.push({ before, side, ...p, ok: inBox(p, j.target) });
      }
      res.jumps.push({ name: j.name, ok: tries.filter(t => t.ok).length, of: tries.length, tries });
    }
    for (const k of climbs) {
      const tries = [];
      for (const before of k.befores) { const p = run(k.from, k.dir, k.run, before, 2.2); tries.push({ before, ...p, h: p.end.h, up: c.onGround && p.end.h >= k.top - 0.06 && p.end.h <= k.top + 1.7 }); }
      const ups = tries.filter(t => t.up).length;
      res.climbs.push({ name: k.name, expect: k.up, ups, of: tries.length, ok: k.up === null ? null : k.up ? ups > 0 : ups === 0, tries });
    }
    // 階段: 跳ばずに走って上まで行けるか
    for (const [name, from, dir, top] of [['山門の東の階段', [51.5, 7.2, 0], [-1, 0], 4.6], ['本堂の裏の階段', [17.2, 57, 0], [-1, 0], 4.6], ['鐘楼の石段', [52.2, 26.5, 0], [1, 0], 4.6],
      ['五重塔の大階段（庭 → 初層）', [22.8, 25.5, 0], [0, 1], 4.6], ['五重塔 北の階段（初層 → 二層）', [21, 37.25, 4.6], [-1, 0], 7.6], ['五重塔 西の階段（二層 → 三層）', [10.6, 37, 7.6], [0, -1], 10.6],
      ['五重塔 南の階段（三層 → 四層）', [11, 26.75, 10.6], [1, 0], 13.6], ['本殿の西の石段（北回廊 → 本殿）', [20, 59.7, 4.6], [1, 0], 8], ['本殿の東の石段（北回廊 → 本殿）', [53, 59.7, 4.6], [-1, 0], 8],
      ['路地の石段（僧坊町 → 書院の下屋）', [-12.5, 30.3, 0], [-1, 0], 3.5], ['百段（山裾 → 三段目）', [73, 35.5, 0], [1, 0], 6.9], ['中庭の石段（僧坊町 → 茶所）', [-12.3, 51.2, 0], [-1, 0], 4.6], ['登廊（僧坊の棟 → 五重塔の三層）', [-4, 36.8, 5.8], [1, 0], 10.6]]) {
      const p = run(from, dir, 99, null, 2.6); res.stairs.push({ name, ...p.end, ok: p.end.h >= top - 0.06 });
    }
    // はしご: 下から前へ押し続けて上に立つまでの時間
    for (const L of M.ladders) {
      const from = [L.e + L.dE * 1.6, L.n + L.dN * 1.6, L.h0], dir = [-L.dE, -L.dN];
      const yaw = reset(from, dir); key('KeyW', 'keydown'); let t = 0, done = null, states = new Set();
      for (let i = 0; i < 120 * 6; i++) { g.advance(dt); t += dt; states.add(c.state); if (c.state !== 'ladder' && c.state !== 'ledge') c.yaw = yaw; if (c.onGround && c.state === 'normal' && c.pos.y >= L.h1 - 0.06) { done = r2(t); break; } }
      key('KeyW', 'keyup'); res.ladders.push({ id: L.id, name: L.name, seconds: done, ...design(), states: [...states].join('/'), ok: done !== null });
    }
    // 綱: 始点の近くで跳んでつかみ、終点に立つまで
    for (const Z of M.zips) {
      const approach = { 'zip-pagoda-hall': [[20.5, 32.5, 13.6], [0, 1]], 'zip-hall-bell': [[45, 46.5, 8], [1, 0]], 'zip-pagoda-drum': [[20.5, 34, 10.6], [0, -1]], 'zip-okunoin-hall': [[92, 53.3, 9.2], [-1, 0]] }[Z.id];
      const from = approach[0], dir = approach[1];
      const yaw = reset(from, dir); key('KeyW', 'keydown'); let t = 0, done = null, states = new Set(), zipT = 0;
      for (let i = 0; i < 120 * 8; i++) {
        g.advance(dt); t += dt; states.add(c.state); if (c.state === 'zip') zipT += dt; else c.yaw = yaw;
        const near = Math.hypot(c.pos.x - T.at(...Z.a)[0], c.pos.z - T.at(...Z.a)[2]);
        if (!zipT && near < 1.6 && i % 12 === 0) key('Space', 'keydown'); if (i % 12 === 5) key('Space', 'keyup');
        if (zipT > 0 && c.state !== 'zip' && c.onGround) { done = r2(t); break; }
      }
      key('KeyW', 'keyup'); key('Space', 'keyup');
      const p = design(); res.zips.push({ id: Z.id, name: Z.name, seconds: done, zipSeconds: r2(zipT), ...p, states: [...states].join('/'), ok: done !== null && surf(p, Z.b[2]) });
    }
    return res;
  }, { jumps, climbs });
  fs.writeFileSync(out, JSON.stringify(result, null, 1));
  const line = (ok, text) => console.log(`${ok === null ? 'info' : ok ? 'ok  ' : 'FAIL'} ${text}`);
  for (const j of result.jumps) line(j.ok === j.of, `跳び移り ${j.name}: ${j.ok}/${j.of}` + (j.ok === j.of ? '' : '  ' + j.tries.filter(t => !t.ok).slice(0, 3).map(t => `[手前${t.before} 横${t.side} → E${t.e} N${t.n} H${t.h}]`).join(' ')));
  for (const k of result.climbs) line(k.ok, `よじ登り ${k.name}: 登れた ${k.ups}/${k.of}  ` + k.tries.map(t => `${t.before}:${t.up ? '○' : '×'}(H${t.h})`).join(' '));
  for (const s of result.stairs) line(s.ok, `階段 ${s.name}: E${s.e} N${s.n} H${s.h}`);
  for (const l of result.ladders) line(l.ok, `はしご ${l.name}: ${l.seconds} 秒  H${l.h} ${l.states}`);
  for (const z of result.zips) line(z.ok, `綱 ${z.name}: ${z.seconds} 秒（綱の上 ${z.zipSeconds} 秒） → E${z.e} N${z.n} H${z.h} ${z.states}`);
  console.log('ページのエラー', errors.slice(0, 5));
  await close();
})().catch(e => { console.error(e); process.exit(1); });
