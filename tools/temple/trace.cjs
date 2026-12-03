// お寺マップの代表的な動きを、実ゲームの物理と入力で通しで走らせ、軌跡（1/30 秒ごとの位置）と所要時間を記録する。
//   node tools/temple/trace.cjs [出力.json]
// 設計図に重ねる「実測の線」と、人の経路の秒数（追手の秒数と比べる）に使う。追手はいない。
const fs = require('node:fs'); const { open } = require('./harness.cjs');
// 経路: 点の列。j = その点（縁）の何 m 手前で跳ぶか。zip / bar は、つかんだら自動で続ける。
const ROUTES = {
  // ── v5（四天王寺式）──
  'v5-axis': { name: '軸：山門 → 参道の灯籠 → 中門の棟', start: [36, 8.6, 4.6], pts: [{ at: [36, 9], j: 0.1 }, { at: [36, 13.2], j: 0.15 }, { at: [36, 17] }] },
  'v5-kondo': { name: '西回廊 → 中庭の石幢 → 金堂の下の屋根 → 裏の石段 → 上の屋根 → 棟', start: [16.6, 32, 4.6], pts: [{ at: [20, 32], j: 1.3 }, { at: [23.6, 32], j: 0.3 }, { at: [27.5, 32] }, { at: [27.6, 36.8] }, { at: [33.8, 36.8] }, { at: [34.5, 33.2] }] },
  'v6-pillar-kondo': { name: '中庭 → 金堂の裏の石柱3本 → 下の屋根 → 石段 → 上の屋根', start: [49.5, 40.5, 0], pts: [{ at: [46.6, 40.5], j: 0.9 }, { at: [44.6, 40.5], j: 0.5 }, { at: [42.6, 40.5], j: 0.5 }, { at: [42, 39.9], j: 0.3 }, { at: [44.6, 38.2] }, { at: [44.6, 36.8] }, { at: [38.4, 36.8] }, { at: [36.5, 33.5] }] },
  'v6-sekido-back': { name: '金堂の下の屋根 → 中庭の石幢 → 西回廊', start: [28.2, 32, 4.6], pts: [{ at: [26, 32], j: 1.3 }, { at: [22.4, 32], j: 0.3 }, { at: [17.5, 32] }] },
  'v6-gate-tunnel': { name: '外周の塀（南）→ 山門の屋根 → 楼の中を抜ける → 石段 → 南東の庭', start: [25, 3.5, 3.5], pts: [{ at: [30, 3.5], j: 1.0 }, { at: [31, 5.8] }, { at: [40.6, 5.8] }, { at: [41.4, 7.6] }, { at: [50.6, 7.6] }] },
  'v6-chozuya': { name: '南東の庭 → 手水舎 → 東僧房の下屋 → 東僧房（北）の棟', start: [69.5, 21.2, 0], pts: [{ at: [74.6, 21.2], j: 1.1 }, { at: [78, 21.2], j: 0.25 }, { at: [84.2, 21.5] }, { at: [84.2, 23], j: 1.0 }, { at: [84.2, 30] }] },
  'v6-pillar-emonk': { name: '東の路地 → 東僧房の石柱3本 → 軒 → 棟', start: [79, 24.5, 0], pts: [{ at: [79, 27.4], j: 0.9 }, { at: [79, 29.4], j: 0.5 }, { at: [79, 31.4], j: 0.5 }, { at: [79.6, 32], j: 0.3 }, { at: [84.2, 33] }] },
  'v5-kondo-e': { name: '金堂の下の屋根 → 中庭の灯籠（東）→ 東回廊 → 五重塔 初層', start: [44.5, 32, 4.6], pts: [{ at: [46, 32], j: 0.25 }, { at: [49.4, 32], j: 0.4 }, { at: [54, 32] }, { at: [56.7, 32], j: 0.25 }, { at: [62, 32] }] },
  'v5-kodo': { name: '金堂の下の屋根 → 北の灯籠 → 北回廊（講堂の前）→ 講堂の軒 → 棟', start: [36, 37, 4.6], pts: [{ at: [36, 39], j: 0.2 }, { at: [36, 43.2], j: 0.4 }, { at: [36, 46] }, { at: [36, 47], j: 0.9 }, { at: [36, 52.5] }] },
  'v5-noboriro': { name: '東僧房（北）の棟 → 登廊 → 五重塔の三層 → 南の階段 → 四層', start: [84.2, 30, 6.1], pts: [{ at: [84.2, 36.8] }, { at: [72.5, 36.8] }, { at: [70.5, 36.5] }, { at: [70.5, 28.2] }, { at: [69, 28.2] }] },
  'v5-ring': { name: '回廊の屋根を一周（切り欠き4つを跳ぶ）', start: [18, 21, 4.6], pts: [{ at: [18, 37], j: 0.25 }, { at: [18, 46] }, { at: [54, 46] }, { at: [54, 40] }, { at: [54, 26.4], j: 0.25 }, { at: [54, 17] }, { at: [44, 17], j: 0.25 }, { at: [40.4, 18.6] }, { at: [39.5, 19.4] }, { at: [31, 19.4], j: 0.25 }, { at: [24, 18.5] }, { at: [20, 17] }] },
  'v5-pagoda-ring': { name: '五重塔 初層 → 東回廊（3.0 m）→ 棟で止まる', start: [63, 30, 4.6], pts: [{ at: [59.7, 30], j: 0.25 }, { at: [54.2, 30] }] },
  'v5-bell': { name: '西回廊 → 鐘楼', start: [18, 26.5, 4.6], pts: [{ at: [12.5, 26.5] }] },
  'v5-wall-east': { name: '東回廊の切り欠き → 東の塀 → 門を直に跳ぶ（6 m・縁をつかむ）→ 東僧房（北）の軒 → 棟', start: [54, 24.4, 3.4], pts: [{ at: [56, 24.2], j: 0.25 }, { at: [66, 24.2], j: 0.15 }, { at: [73, 24.2] }, { at: [77, 24.2], j: 0.3 }, { at: [82, 24.6] }, { at: [84.2, 30] }] },
  'v7-gate-post': { name: '東の前庭（地面）→ 門の石柱 → 東の塀 → 手水舎の向かいの下屋', start: [69, 29, 0], pts: [{ at: [69, 24.9], j: 0.9 }, { at: [69.55, 24.2], j: 0.2 }, { at: [73, 24.2] }, { at: [77, 24.2], j: 0.3 }, { at: [82, 24.6] }] },
  'v7-toro': { name: '鳥居の列（2 組目）→ 灯籠 2 本 → 外周の塀（北）→ 西へ', start: [66, 46.5, 4.4], pts: [{ at: [66, 48.2], j: 0.2 }, { at: [66, 52], j: 0.25 }, { at: [66, 56.4], j: 0.25 }, { at: [66, 60.5] }, { at: [58, 60.5] }] },
  'v7-ring-lap': { name: '回廊の棟を一周の半分：南西の角 → 西 → 切り欠き → 北西の角 → 北（講堂の前）', start: [24, 17, 4.9], pts: [{ at: [18, 17] }, { at: [18, 37], j: 0.25 }, { at: [18, 42] }, { at: [18, 47] }, { at: [24, 47] }, { at: [36, 46.7] }] },
  'v11-kondo-hip': { name: '金堂の寄棟：東の軒 → 東の斜面 → 棟 → 西の斜面 → 西の軒 → 南西の隅の線を斜めに上がって棟', start: [42.4, 32, 7.0], pts: [{ at: [39, 32] }, { at: [33, 32] }, { at: [29.8, 32] }, { at: [29.8, 28.8] }, { at: [32.9, 31.9] }] },
  'v11-kodo-hip': { name: '講堂の寄棟：東の軒 → 棟 → 南西の隅の線を斜めに下りる → 南の軒 → 南の斜面を上がって棟', start: [47.3, 52.5, 6.2], pts: [{ at: [42.5, 52.5] }, { at: [30, 52.5] }, { at: [24.8, 47.8] }, { at: [36, 47.8] }, { at: [36, 52.5] }] },
  'v7-skirt': { name: '中庭の石幢 → 金堂の下の屋根 → 西の壁をよじ登って上の屋根 → 棟', start: [16.6, 32, 4.9], pts: [{ at: [20, 32], j: 1.3 }, { at: [23.6, 32], j: 0.3 }, { at: [27.2, 32] }, { at: [30.2, 29.4] }, { at: [34.5, 32] }] },
  // 跳ぶ点は縁の 1 m 先に置く（縁の上に置くと、横に 0.2 m ずれただけで機械が点へ向き直って真横へ跳んだ）
  'v5-ne': { name: '北回廊（講堂の前）→ 鳥居の列 5 組を駆け上がる → 裏山の三段目 → 奥の院', start: [44, 46, 4.6], pts: [{ at: [50, 47] }, { at: [57, 47] }, { at: [62.7, 47], j: 1.25 }, { at: [68.6, 47], j: 1.25 }, { at: [72, 47.4] }, { at: [72, 49.7], j: 1.25 }, { at: [72, 55.6], j: 1.25 }, { at: [72, 58.8] }, { at: [74.3, 58.8], j: 1.25 }, { at: [80, 57.3] }, { at: [82, 57.3], j: 1.0 }, { at: [84.3, 57.3] }] },
  'v13-torii-down': { name: '裏山の三段目 → 鳥居の列 5 組を駆け下りる → 回廊の北東の角', start: [80, 58.8, 6.9], pts: [{ at: [75, 58.8], j: 1.25 }, { at: [72, 58.8] }, { at: [72, 56.1], j: 1.25 }, { at: [72, 50.2], j: 1.25 }, { at: [72.4, 47] }, { at: [68.9, 47], j: 1.25 }, { at: [63.2, 47], j: 1.25 }, { at: [57.3, 47] }, { at: [53, 47] }] },
  'v15-peak': { name: '奥の院 → 岩の段 2 つをよじ登る → 石段 → 山頂 → 綱 → 五重塔 四層', start: [83.2, 59.3, 9.2], pts: [{ at: [84.6, 59.3], j: 0.9 }, { at: [86.5, 56] }, { at: [86.6, 56], j: 0.9 }, { at: [89.2, 55.8] }, { at: [88.2, 56.75] }, { at: [90.6, 56.75] }, { at: [89.6, 60.1] }, { at: [88.4, 58.8], j: 1.2 }, { at: [70.6, 36.4] }] },
  'v15-return': { name: '池の門の屋根 → 池の塀を北へ → 池の北の塀 → 渡廊 → 鐘楼の石段へ飛び降りる → 鐘楼 → 西回廊', start: [-10, 26.5, 3.5], pts: [{ at: [-8, 29.2] }, { at: [-8, 39.5] }, { at: [1, 39.5] }, { at: [3.1, 39] }, { at: [3.1, 27.2] }, { at: [4.2, 26.5], j: 0.2 }, { at: [12, 26.5] }, { at: [15.5, 26.5] }, { at: [19, 26.5] }] },
  // v16：本線を一周（追手付きの再生 tools/temple/loop-chase.cjs に使う）。西回廊 → 北回廊 → 鳥居 → 裏山 → 奥の院 → 山頂 → 綱 → 四層 → 綱 → 鐘楼 → 撞木 → 池の門 → 池の塀・渡廊 → 鐘楼 → 西回廊
  'v16-main': { name: '本線を一周（鳥居 → 山頂 → 綱 → 四層 → 綱 → 鐘楼 → 撞木 → 池の門 → 帰り道）', start: [19, 26.5, 4.6], maxT: 150, pts: [{ at: [18, 37], j: 0.25 }, { at: [18, 42] }, { at: [18, 47] }, { at: [24, 46.2] }, { at: [36, 46] }, { at: [44, 46] }, { at: [50, 47] }, { at: [57, 47] }, { at: [62.7, 47], j: 1.25 }, { at: [68.6, 47], j: 1.25 }, { at: [72, 47.4] }, { at: [72, 49.7], j: 1.25 }, { at: [72, 55.6], j: 1.25 }, { at: [72, 58.8] }, { at: [74.3, 58.8], j: 1.25 }, { at: [80, 57.3] }, { at: [82, 57.3], j: 1.0 }, { at: [83.3, 57.6] }, { at: [83.4, 59.3] }, { at: [84.6, 59.3], j: 0.9 }, { at: [86.5, 56] }, { at: [86.6, 56], j: 0.9 }, { at: [89.2, 55.8] }, { at: [88.2, 56.75] }, { at: [90.6, 56.75] }, { at: [89.6, 60.1] }, { at: [88.4, 58.8], j: 1.2 }, { at: [70.6, 36.4] }, { at: [66, 36.6] }, { at: [61.6, 36.6] }, { at: [62.4, 34.3] }, { at: [59.6, 33.5], j: 0.7 }, { at: [16, 24.5] }, { at: [13.6, 26.5] }, { at: [9.0, 26.5], j: 1.3, rope: true }, { at: [-10, 26.5] }, { at: [-8, 29.2] }, { at: [-8, 39.5] }, { at: [1, 39.5] }, { at: [3.1, 39] }, { at: [3.1, 26.5] }, { at: [4.2, 26.5], j: 0.2 }, { at: [8.6, 26.5] }, { at: [12, 26.5] }, { at: [15.5, 26.5] }, { at: [19, 26.5] }] },
  'v5-outer-e': { name: '外周の塀：山門の東 → 南東の角 → 東の塀を北へ', start: [43, 3.5, 3.5], pts: [{ at: [92.5, 3.5] }, { at: [92.5, 41] }] },
  'v5-outer-w': { name: '外周の塀 → 池の塀 → 池の門 → 池の北の塀 → 池の渡廊 → 弁天堂の棟', start: [29, 3.5, 3.5], pts: [{ at: [-8, 3.5] }, { at: [-8, 7], j: 0.25 }, { at: [-8, 39.5] }, { at: [3.1, 39.5] }, { at: [3.1, 18.5] }, { at: [3.5, 13.9] }] },
  'v5-outer-nw': { name: '外周の塀：南西の角 → 西 → 北西の角 → 北 → 西僧房（二）の下屋 → 棟', start: [-20, 3.5, 3.5], pts: [{ at: [-22.5, 3.5] }, { at: [-22.5, 60.5] }, { at: [-2.2, 60.5] }, { at: [-2.2, 58.4] }, { at: [-2.2, 57], j: 1.0 }, { at: [-2.2, 50] }] },
  'v5-wmonk': { name: '池の北の塀 → 西僧房（二）→ 谷跳び →（三）→ 西回廊', start: [-2.2, 39.5, 3.5], pts: [{ at: [-2.2, 40.2], j: 0.3 }, { at: [-2.2, 50] }, { at: [2, 50], j: 0.25 }, { at: [9.3, 49] }, { at: [12.4, 43.8] }, { at: [13, 43.6], j: 0.25 }, { at: [18, 43.2] }] },
  'v5-wmonk-a': { name: '経蔵の棟 → 庇 → 池の塀を北へ → 西僧房（一）の下屋 → 棟 → 谷跳び →（二）', start: [-15, 18, 6.1], pts: [{ at: [-11, 18], j: 0.2 }, { at: [-8, 18.5] }, { at: [-8, 39.5] }, { at: [-8.7, 39.5], j: 0.25 }, { at: [-14.2, 40.5] }, { at: [-14.2, 43], j: 1.0 }, { at: [-14.2, 50] }, { at: [-10, 50], j: 0.25 }, { at: [-2.2, 50] }] },
  'v5-emonk': { name: '東僧房（南）の棟 → 下屋 → 東僧房（北）の棟', start: [84.2, 12, 6.1], pts: [{ at: [84.2, 20], j: 0.2 }, { at: [84.2, 23], j: 1.0 }, { at: [84.2, 35] }] },
  'v5-hill': { name: '東僧房（北）→ 裏山の一段目 → 二段目 → 三段目 → 奥の院', start: [84.2, 36, 6.1], pts: [{ at: [84.2, 40], j: 0.25 }, { at: [84.2, 45.5] }, { at: [84.2, 47], j: 1.0 }, { at: [84.2, 51], j: 1.0 }, { at: [84.2, 54], j: 1.0 }, { at: [84.3, 57.3] }] },
  'v5-roka-bell': { name: '池の渡廊 → 鐘楼の石段へ飛び降りる → 鐘楼', start: [3.1, 33, 3.5], pts: [{ at: [3.1, 27.2] }, { at: [4.2, 26.5], j: 0.2 }, { at: [12, 26.5] }] },
  'v5-ground': { name: '地面：山門の前 → 中門をくぐる → 金堂の石段 → 基壇', start: [32.5, 11.5, 0], pts: [{ at: [33.5, 12.5] }, { at: [36, 14] }, { at: [36, 20.5] }, { at: [36, 24.5] }] },
};
(async () => {
  const out = process.argv[2] || '/home/claude/work/temple-traces.json';
  const only = (process.env.TRACE_ONLY || '').split(',').filter(Boolean); if (only.length) for (const k of Object.keys(ROUTES)) if (!only.some(o => k === o || k.startsWith(o))) delete ROUTES[k];
  const { page, errors, close } = await open({ query: process.env.TEMPLE_TV ? '&tv=' + process.env.TEMPLE_TV : '' });
  const result = await page.evaluate(async ({ ROUTES }) => {
    const g = __game, s = __skyInternals, c = g.P, dt = 1 / 120, T = window.SKY_TEMPLE, M = T.MAP, r2 = v => Math.round(v * 100) / 100;
    const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code }));
    const clear = () => { for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0; };
    g.SCR.off = g.PACE.off = g.MARK.off = true;
    Object.assign(g.S, { sendLog: false, gunOn: true, autoFire: false, aimAuto: false, stalkerOn: false, stalker2: false, dropShare: 0 });
    const D = () => [r2(c.pos.x + M.origin.e), r2(M.origin.n - c.pos.z), r2(c.pos.y)];
    const res = {};
    for (const [id, R] of Object.entries(ROUTES)) {
      for (const k of Object.keys(g.keys)) g.keys[k] = false; key('Space', 'keyup'); key('KeyW', 'keyup');
      window.skySwing.reset(); window.skyDash?.reset?.(false); window.skyBlastBarrels?.reset?.();
      g.GAME.over = false; g.GAME.t = 0; c.life = 5; g.GAME.spawnT = g.GAME.surgeT = 1e9; g.GAME.safeT = 0; g.setMode('play'); clear();
      const [x, y, z] = T.at(...T.snap(R.start)), first = T.at(R.pts[0].at[0], R.pts[0].at[1], 0);
      g.placeAt({ x, y, z, yaw: Math.atan2(-(first[0] - x), -(first[2] - z)) });
      Object.assign(c, { jumpBuf: 0, coyote: 0, slideBuf: 0, slideCD: 0, catchCD: 0, hookPressed: false, crouchPressed: false, invuln: -1, edgeJump: false, edgeOff: null });
      for (let i = 0; i < 12; i++) g.advance(dt);
      key('KeyW', 'keydown');
      const path = [], events = []; let ropeAt = null, ropeGreen = null, ropeLet = false, i = 0, t = 0, pressT = -1, jumpedFor = -1, lastState = c.state, lastBar = null, done = null;
      for (let step = 0; step < 120 * (R.maxT || 70); step++) {
        const P = R.pts[i], [px, , pz] = T.at(P.at[0], P.at[1], 0), dx = px - c.pos.x, dz = pz - c.pos.z, dist = Math.hypot(dx, dz);
        const a = window.skySwing.active, RS = window.skyRopeStations, rc = RS && RS.current && RS.current();
        if (rc) { if (ropeAt === null) { ropeAt = t; ropeGreen = null; ropeLet = false; key('Space', 'keyup'); pressT = -1; events.push({ t: r2(t), e: 'grab rope', at: D() }); }
          const st = window.SKY_ROPE_STATIONS.STATIONS.find(x => x.id === rc.id) || window.SKY_ROPE_STATIONS.STATIONS[0], cue = RS.landing(st, rc.th, rc.w, s.U.gravity, rc.e);
          if (cue.ok && ropeGreen === null) ropeGreen = t;
          if (ropeGreen !== null && !ropeLet && t - ropeGreen >= (R.ropeRelease ?? 0.9)) { key('Space', 'keydown'); pressT = t; ropeLet = true; events.push({ t: r2(t), e: 'release rope', at: D() }); } }
        else ropeAt = null;
        if (!rc && (c.state === 'normal' || c.state === 'slide')) c.yaw = Math.atan2(-dx, -dz);
        if (P.j != null && jumpedFor !== i && dist <= P.j + 0.02 && c.onGround) { key('Space', 'keydown'); pressT = t; jumpedFor = i; events.push({ t: r2(t), e: 'jump', at: D() }); }
        if (P.zip && jumpedFor === i && c.state === 'normal' && !c.onGround && pressT < 0 && step % 10 === 0) { key('Space', 'keydown'); pressT = t; }
        if (a && a.bar.id !== lastBar) { lastBar = a.bar.id; events.push({ t: r2(t), e: 'grab ' + a.bar.id, at: D() }); }
        if (a && a.angle >= (R.release || 0.7) && a.omega > 1.1 && a.age > 0.05 && pressT < 0) { key('Space', 'keydown'); pressT = t; events.push({ t: r2(t), e: 'release ' + a.bar.id, at: D() }); }
        if (pressT >= 0 && t - pressT > 0.05) { key('Space', 'keyup'); pressT = -1; }
        g.advance(dt); t += dt;
        if (c.state !== lastState) { events.push({ t: r2(t), e: 'state ' + c.state, at: D() }); lastState = c.state; }
        if (step % 4 === 0) path.push([...D(), window.skyRopeStations?.current?.() ? 'r' : c.state === 'zip' ? 'z' : c.state === 'swing' ? 's' : c.state === 'ladder' ? 'l' : c.onGround ? 'g' : 'a']);
        const reached = !(window.skyRopeStations?.current?.()) && dist < (P.j != null ? 0.35 : 0.7) || (jumpedFor === i && !a && !(window.skyRopeStations?.current?.()) && c.state !== 'zip' && (c.onGround || P.zip === undefined) && t - (events.findLast(e => e.e === 'jump')?.t ?? t) > 0.12);
        if (reached && !(P.j != null && jumpedFor !== i)) { if (i === R.pts.length - 1) { if (c.onGround) { done = r2(t); break; } } else i++; }
        if (c.pos.y < -30 || c.life < 5) break;
      }
      key('KeyW', 'keyup'); key('Space', 'keyup');
      res[id] = { name: R.name, seconds: done, end: D(), reachedPoint: i, of: R.pts.length, events, path };
    }
    return res;
  }, { ROUTES });
  fs.writeFileSync(out, JSON.stringify(result));
  for (const [id, r] of Object.entries(result)) console.log(`${r.seconds === null ? 'FAIL' : 'ok  '} ${r.name}: ${r.seconds} 秒  終点 E${r.end[0]} N${r.end[1]} H${r.end[2]}  点 ${r.reachedPoint + 1}/${r.of}  ${r.events.filter(e => !e.e.startsWith('state')).map(e => e.e).join(' → ')}`);
  console.log('ページのエラー', errors.slice(0, 5));
  await close();
})().catch(e => { console.error(e); process.exit(1); });
