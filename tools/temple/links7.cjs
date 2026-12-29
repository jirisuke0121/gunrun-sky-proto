// お寺マップの「人のつながり」を実ゲームの物理で確かめる。node tools/temple/links7.cjs [出力.json]
// links5.cjs の続き（12/05 の足場を絞った形 v7 に合わせた。TEMPLE_TV=wide で前の形の項目だけ）。
// 設計の座標 (E, N, H) で、走る・跳ぶ・よじ登る・はしご・綱を1本ずつ試す。追手はいない（動きの成否だけ）。
const fs = require('node:fs'); const { open } = require('./harness.cjs');
const R = 4.6, NOTCH = 3.4, HALL = 8, STEP = 6.2;
const V7 = !process.env.TEMPLE_TV || !process.env.TEMPLE_TV.includes('wide'); // 12/05 v7（足場を絞った形）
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
J('南の切り欠き（西） 東へ（南回廊 → 中門）', [23, 17, R], [1, 0], 5, { e: [31, 43], n: [14, 20], h: R, anyH: true }); // v10 で中門の棟を上げたので、勢いのまま斜面を棟（6.35 m）まで上がることがある。中門のどこかに立てば成功
J('南の切り欠き（東） 西へ（南回廊 → 中門）', [49, 17, R], [-1, 0], 5, { e: [29, 41], n: [14, 20], h: R, anyH: true });
J('南の切り欠き（西） 西へ（中門の軒の帯 → 南回廊）', [36, 19.4, R], [-1, 0], 5, { e: [16, 28], n: [15, 19], h: R }, { sides: [0] });
J('南の切り欠き（東） 東へ（中門の軒の帯 → 南回廊）', [36, 19.4, R], [1, 0], 5, { e: [44, 56], n: [15, 19], h: R }, { sides: [0] });
notch('東の切り欠き', 'N', 23, 26.4, 54);
notch('西の切り欠き', 'N', 37, 40.4, 18);
// 五重塔の初層 ↔ 西回廊（3.0 m）
// 弁天堂 ↔ 南回廊（3.0 m）
// 拝殿 ↔ 本殿（石の間の上 3.5 m）
// 飛び石
// 五重塔の二層 → 西回廊（3.8 m・3.0 m 下）
// 山門の楼 ↔ 南回廊

// ── v2：僧坊町・裏山 ──
// v4：庫裏の庭の塀・池の渡廊・拝殿の裳階・沢の岩

// よじ登り: from から dir へ走り、縁の before m 手前で跳ぶ。up = 登れてほしいか。
const climbs = [];
const C = (name, from, dir, run, top, up, befores = [0.3, 1.1, 1.6, 2.2, 2.8]) => climbs.push({ name, from, dir, run, top, up, befores });
// ── v5 ──
J('山門の屋根 → 参道の灯籠（1.8 m、1 m 下）', [41, 6, R], [0, 1], 3, { e: [30, 60], n: [9, 14], h: 0 }, { sides: [0] }); // 山門の屋根の北の縁から庭へ降りる（灯籠へは楼の下の細い縁からだけ）
J('参道の灯籠 → 中門（0.8 m、1 m 上）', [36, 11.2, 3.6], [0, 1], 2, { e: [31, 41], n: [14, 20], h: R });
J('西回廊 → 中庭の石幢（2.4 m・頭 1.2 m 角）', [17, 32, R], [1, 0], 3, { e: [22.4, 23.6], n: [31.4, 32.6], h: R }, { sides: [0], leads: [0.9, 1.3, 1.7] });
J('西回廊 → 金堂の下の屋根へ直に跳ぶ（6 m・縁をつかむ）', [17, 32, R], [1, 0], 3, { e: [26, 46], n: [25, 39], h: R }, { sides: [0], leads: [0.05, 0.15, 0.3, 0.45, 0.6, 0.8], seconds: 3.4 });
J('中庭の石幢 → 金堂の下の屋根（2.4 m）', [22.5, 32, R], [1, 0], 1.1, { e: [26, 46], n: [25, 39], h: R }, { sides: [0] });
J('金堂の下の屋根 → 中庭の石幢（2.4 m）', [28.4, 32, R], [-1, 0], 2.4, { e: [22.4, 23.6], n: [31.4, 32.6], h: R }, { sides: [0] });
J('中庭の石幢 → 西回廊（2.4 m）', [23.5, 32, R], [-1, 0], 1.1, { e: [16, 20], n: [19, 37], h: R }, { sides: [0] });
J('金堂の下の屋根 → 中庭の灯籠（東）', [44.8, 32, R], [1, 0], 1.2, { e: [47, 49.4], n: [30.8, 33.2], h: 3.6 });
J('中庭の灯籠（東）→ 東回廊（2.6 m、1 m 上）', [47.4, 32, 3.6], [1, 0], 2, { e: [52, 56], n: [26.4, 40], h: R });
// 12/08：寺の経路（既定）では西の階段が無く、真ん中（N29〜35）では二層の西の縁（3.0 m 上）をつかんで二層へ上がる（前は階段が塞いでいた）。初層か二層に立てば通る
const ROUTES = !(process.env.TEMPLE_Q || '').includes('templeRoutes=0');
J('東回廊 → 五重塔 初層（3.0 m）', [53, 32, R], [1, 0], 3.7, ROUTES ? { e: [59.7, 72], n: [26, 38], h: R, anyH: true, minH: R } : { e: [59.7, 72], n: [26, 38], h: R });
J('回廊の切り欠き → 東の塀（3 m）', [53, 24.2, 3.4], [1, 0], 3, { e: [59, 66], n: [23.5, 24.9], h: 3.5 }, { sides: [0] });
const GW = +(process.env.GATE_W || 6), FINE = [0.05, 0.15, 0.3, 0.45, 0.6, 0.8];
J(`東の塀：門を直に跳ぶ（${GW} m）東へ`, [61, 24.2, 3.5], [1, 0], 5, { e: [66 + GW, 77], n: [23.5, 24.9], h: 3.5 }, { sides: [0], leads: FINE, seconds: 3.4 });
J(`東の塀：門を直に跳ぶ（${GW} m）西へ`, [76.6, 24.2, 3.5], [-1, 0], 10.6 - GW, { e: [59, 66], n: [23.5, 24.9], h: 3.5 }, { sides: [0], leads: FINE, seconds: 3.4 });
if (GW > 4.3) { J('門の石柱 → 東の塀（東へ。2.4 m、1.6 m 上）', [66 + GW / 2 - 0.5, 24.2, 1.9], [1, 0], 1.1, { e: [66 + GW, 77], n: [23.5, 24.9], h: 3.5 }, { sides: [0], seconds: 3 });
  J('門の石柱 → 東の塀（西へ。2.4 m、1.6 m 上）', [66 + GW / 2 + 0.5, 24.2, 1.9], [-1, 0], 1.1, { e: [59, 66], n: [23.5, 24.9], h: 3.5 }, { sides: [0], seconds: 3 }); }
J('灯籠渡り：鳥居の 2 組目 → 灯籠（一）（2.6 m・0.9 m 下）', [66, 47.6, 4.4], [0, 1], 1.0, { e: [65.4, 66.6], n: [50.8, 52], h: 3.5 }, { sides: [0] }); // v13 で北東の塀を鳥居の列に替えた
J('灯籠渡り：灯籠（一）→（二）（3.2 m）', [66, 50.9, 3.5], [0, 1], 1.1, { e: [65.4, 66.6], n: [55.2, 56.4], h: 3.5 }, { sides: [0] });
J('灯籠渡り：灯籠（二）→ 外周の塀（北）（3.1 m）', [66, 55.3, 3.5], [0, 1], 1.1, { e: [60, 72], n: [59.5, 61.5], h: 3.5 }, { sides: [0] });
J('灯籠渡り：外周の塀（北）→ 灯籠（二）', [66, 60.8, 3.5], [0, -1], 1.3, { e: [65.4, 66.6], n: [55.2, 56.4], h: 3.5 }, { sides: [0] });
J('灯籠渡り：灯籠（二）→（一）', [66, 56.3, 3.5], [0, -1], 1.1, { e: [65.4, 66.6], n: [50.8, 52], h: 3.5 }, { sides: [0] });
J('灯籠渡り：灯籠（一）→ 鳥居の 2 組目（0.9 m 上）', [66, 51.9, 3.5], [0, -1], 1.1, { e: [64.2, 67.6], n: [45.8, 48.2], h: 4.4 }, { sides: [0] });
J('手水舎 → 東僧房の下屋（2 m、0.5 m 上）', [75, 21.2, 3.0], [1, 0], 3, { e: [80, 88.4], n: [20, 23], h: 3.5 }, { sides: [0] });
J('東僧房の下屋 → 手水舎（2 m、0.5 m 下）', [83, 21.2, 3.5], [-1, 0], 3, { e: [74.6, 78], n: [19.4, 22.8], h: 3.0 }, { sides: [0] });
J('手水舎 → 東の塀（0.7 m、0.5 m 上）', [76.3, 19.8, 3.0], [0, 1], 3, { e: [66 + GW, 77], n: [23.5, 24.9], h: 3.5 }, { sides: [0] });
J('東の塀 → 東僧房（北）の軒（3 m、1.1 m 上）', [72.4, 24.2, 3.5], [1, 0], 4.6, { e: [80, 88.4], n: [23, 40], h: R }, { sides: [0] });
J('東僧房（北）の軒 → 東の塀（3 m、1.1 m 下）', [84, 24.2, R], [-1, 0], 4, { e: [66 + GW, 77], n: [23.5, 24.9], h: 3.5 }, { sides: [0] });
J('鳥居：1 組目 → 2 組目（2.5 m・0.2 m 上）', [60, 47, 4.2], [1, 0], 1.6, { e: [64.2, 67.6], n: [45.8, 48.2], h: 4.4 });
J('鳥居：2 組目 → 3 組目（2.3 m・0.8 m 上）', [66, 47, 4.4], [1, 0], 1.5, { e: [69.9, 73.3], n: [45.3, 48.7], h: 5.2 });
J('鳥居：3 組目 → 東へ降りる（百段か裏山の一段目）', [72, 47, 5.2], [1, 0], 1.2, { e: [73.4, 80], n: [43, 55], h: 2.3, anyH: true }, { sides: [0] }); // 勢いがあると百段を越えて一段目（4.6 m）に降りる
J('池の北の塀 → 西僧房（二）（2.8 m、0.9〜1.1 m 上）', [-2.2, 39.5, 3.5], [0, 1], 0.7, { e: [-6.4, 2], n: [43, 57], h: V7 ? 4.4 : R, anyH: true, minH: 4.3 }); // 軒（4.4 m）の勢いで棟（5.9 m）まで上がってもよい
J('西僧房（一）の門の屋根 → 西僧房（二）（1.9 m、0.9 m 上）', [-10.7, 46.6, 3.5], [1, 0], 2.4, { e: [-6.4, 2], n: [43, 57], h: 4.4 });
J('西僧房（二）→ 西僧房（三）の院（2.5 m、塀か小堂へ）', [-2.2, 54, 5.9], [1, 0], 4.2, { e: [4.5, 10.6], n: [43, 57], h: 3.5, anyH: true, minH: 3.4 }, { sides: [0] });
J('西僧房（三）の院の南の塀 → 西僧房（二）（2.6 m、0.9 m 上）', [11, 43.7, 3.5], [-1, 0], 6.4, { e: [-6.4, 2], n: [43, 57], h: 4.4 }, { sides: [0] });
J('西僧房（三）の門の屋根 → 西回廊（1.9 m、0.8〜1.1 m 上）', [12.3, 45, 3.5], [1, 0], 1.8, { e: [16, 20], n: [40.4, 49], h: R, anyH: true, minH: 4.2 }, { sides: [0] });
J('西回廊 → 西僧房（三）の門の屋根か東の塀（1.9 m、1 m 下）', [19.5, 45, R], [-1, 0], 3.5, { e: [11.5, 14.1], n: [43, 47], h: 3.5 }); // 勢いで門の屋根の奥の院の塀（同じ高さ・続き）に降りてもよい
J('西僧房（一）の院の南の塀 → 外周の塀（3 m）', [-12, 43.7, 3.5], [-1, 0], 6.5, { e: [-23.5, -21.5], n: [4.4, 59.6], h: 3.5 }, { sides: [0] });
J('経蔵の院の南の塀 → 外周の塀（2.4 m）', [-13, 13.7, 3.5], [-1, 0], 6.1, { e: [-23.5, -21.5], n: [4.4, 59.6], h: 3.5 }, { sides: [0] });
J('東僧房の軒 → 外周の塀（3.1 m、1.1 m 下）', [84.2, V7 ? 26.5 : 30, R], [1, 0], 4.2, { e: [91.5, 93.5], n: [4.4, 43], h: 3.5 });
J('東僧房（北）→ 裏山の一段目（3 m、2.3 m 下）', [84.2, 37, R], [0, 1], 3, { e: [76, 94], n: [43, 47], h: 2.3 });
J('講堂の東の台 → 北回廊の屋根（1.6 m 下）', [45, 48, 6.2], [1, 0], 3, { e: [48, 56], n: [45, 49], h: R }, { sides: [0] });
C('外周の塀 → 山門の屋根（1.1 m）', [26, 3.5, 3.5], [1, 0], 4, R, true, [0.3, 0.9, 1.4]);
C('南東の庭 → 手水舎（3.0 m）', [70.6, 21.2, 0], [1, 0], 4, 3.0, true, [0.3, 0.9, 1.4]);
C('東の前庭（地面）→ 門の石柱（1.9 m）', [69, 28.5, 0], [0, -1], 3.9, 1.9, true, [0.3, 0.9, 1.4]);
C('庭 → 外周の塀（3.5 m）は登れない', [60, 9, 0], [0, -1], 4.5, 3.5, false, [0.3, 0.9, 1.4]);
C('中庭 → 回廊の切り欠き（3.4 m）は登れない', [49, 24.6, 0], [1, 0], 3, 3.4, false, [0.3, 0.9, 1.4]);
C('回廊の切り欠き → 回廊の屋根（1.2 m）', [54, 24.6, 3.4], [0, 1], 1.8, R, true, [0.3, 0.9]);
C('金堂の基壇 → 下の屋根（3.4 m）は登れない', [36, 21, 0], [0, 1], 4, R, false, [0.3, 0.9, 1.4]);
C('金堂の下の屋根 → 上の屋根（1.6 m）', [36, 25.4, R], [0, 1], 2.6, 6.2, true, [0.3, 0.9, 1.4]);
C('北回廊（講堂の前）→ 講堂の軒（1.6 m）', [36, 45.4, R], [0, 1], 1.6, 6.2, true, [0.2, 0.6]);
J('北の灯籠 → 北回廊（1.8 m、1 m 上）', [36, 41.2, 3.6], [0, 1], 2, { e: [24, 48], n: [45, 47], h: R }, { sides: [0] });
J('外周の塀（南）→ 東僧房（南）の院の南の塀（2.4 m・跳ぶ向きに直角）', [84.2, 3.5, 3.5], [0, 1], 1.0, { e: [79.9, 88.5], n: [6.9, 8.5], h: 3.5 }, { sides: [0] });
C('裏山の三段目 → 奥の院（2.3 m）', [83.7, 51.5, 6.9], [0, 1], 2.5, 9.2, true, [0.3, 0.9, 1.4]);


// ── v7（12/05）：足場を絞った形の跳び（docs/TEMPLE_FOOTING_PLAN_2026-12-05.md）─────────────────
if (V7) {
  // 外周の築地塀の切れ目（幅 3 m）を両方向。塀の笠のまんなかの線を走って、切れ目の手前で跳ぶ。
  const wallE = (nm, line, cuts) => { for (const a of cuts) { J(`${nm}の切れ目（東経 ${a}）東へ`, [a - 5, line, 3.5], [1, 0], 5, { e: [a + 3, a + 9], n: [line - 1, line + 1], h: 3.5 }, { sides: [0] });
    J(`${nm}の切れ目（東経 ${a}）西へ`, [a + 8, line, 3.5], [-1, 0], 5, { e: [a - 6, a], n: [line - 1, line + 1], h: 3.5 }, { sides: [0] }); } };
  const wallN = (nm, line, cuts) => { for (const a of cuts) { J(`${nm}の切れ目（北緯 ${a}）北へ`, [line, a - 5, 3.5], [0, 1], 5, { e: [line - 1, line + 1], n: [a + 3, a + 9], h: 3.5 }, { sides: [0] });
    J(`${nm}の切れ目（北緯 ${a}）南へ`, [line, a + 8, 3.5], [0, -1], 5, { e: [line - 1, line + 1], n: [a - 6, a], h: 3.5 }, { sides: [0] }); } };
  wallE('外周の塀（南西）', 3.5, [-1.3]); wallE('外周の塀（南東）', 3.5, [65.7]); wallE('外周の塀（北）', 60.5, [2.3, 39.3]);
  // v8：北回廊の切り欠き（3.4 m）・2 棟に分けた僧房の路地（3 m）・池の塀（北）の切れ目（2.7 m）
  if (!(process.env.TEMPLE_TV || '').includes('v7')) {
    for (const a of [27.3, 41.3]) { J(`北回廊の切り欠き（東経 ${a}）東へ`, [a - 5, 46.2, R], [1, 0], 5, { e: [a + 3.4, a + 10], n: [45, 47], h: R, anyH: true, minH: 4.2 }, { sides: [0] });
      J(`北回廊の切り欠き（東経 ${a}）西へ`, [a + 8.4, 46.2, R], [-1, 0], 5, { e: [a - 7, a], n: [45, 47], h: R, anyH: true, minH: 4.2 }, { sides: [0] }); }
    J('西僧房（二）の路地 北へ（棟の上・3 m）', [-2.2, 44.5, 5.9], [0, 1], 4.2, { e: [-6.4, 2], n: [51.7, 57], h: 4.4, anyH: true, minH: 4.3 }, { sides: [0] });
    J('西僧房（二）の路地 南へ（棟の上・3 m）', [-2.2, 55.5, 5.9], [0, -1], 3.8, { e: [-6.4, 2], n: [43, 48.7], h: 4.4, anyH: true, minH: 4.3 }, { sides: [0] });
    J('東僧房（北）の路地 北へ（棟の上・3 m）', [84.2, 24.5, 6.1], [0, 1], 5.2, { e: [80, 88.4], n: [32.7, 40], h: R, anyH: true, minH: 4.5 }, { sides: [0] });
    J('東僧房（北）の路地 南へ（棟の上・3 m）', [84.2, 38.5, 6.1], [0, -1], 5.8, { e: [80, 88.4], n: [23, 29.7], h: R, anyH: true, minH: 4.5 }, { sides: [0] });
    J('池の塀（北）の切れ目 北へ（2.7 m）', [-8, 30, 3.5], [0, 1], 4.7, { e: [-8.7, -7.3], n: [37.4, 40.1], h: 3.5 }, { sides: [0] });
    J('池の塀（北）の切れ目 南へ（2.7 m）', [-8, 39.5, 3.5], [0, -1], 2.1, { e: [-8.7, -7.3], n: [28.5, 34.7], h: 3.5 }, { sides: [0] });
  }
  // 池まわりの切れ目（渡廊の 2.7 m）
  J('池の渡廊の切れ目 北へ（2.7 m）', [3.1, 21.8, 3.5], [0, 1], 5, { e: [2, 4.2], n: [29.5, 38.8], h: 3.5 }, { sides: [0] });
  J('池の渡廊の切れ目 南へ（2.7 m）', [3.1, 34.5, 3.5], [0, -1], 5, { e: [2, 4.2], n: [17.7, 26.8], h: 3.5 }, { sides: [0] });
  // 院（塀の庭＋小堂）：長い塀の門口（3 m）、塀 → 小堂（0.9〜1.2 m 先・0.9 m 上）、小堂 → 塀、石柱の 3 連
  const yards = [
    { nm: '東僧房（南）', w: 80.7, e: 87.7, n0: 7, n1: 20, g: 12.7, hall: [82.4, 85.7, 11, 18.6], pil: [[86, 9, 1.5], [84, 9, 2.6], [82, 9, 3.7]] },
    { nm: '西僧房（一）', w: -17.7, e: -10.7, n0: 43, n1: 57, g: 48.7, hall: [-15.7, -12.4, 47.5, 55.6], pil: [[-12.4, 45, 1.5], [-14.4, 45, 2.6], [-17.4, 45, 3.5]], half: 1.05 },   // 12/29 石の段（上の段は下屋と同じ 3.5 m。temple-world.js の CORNER）
    { nm: '西僧房（三）', w: 5.3, e: 12.3, n0: 43, n1: 57, g: 48.7, hall: [7.3, 10.6, 47.5, 55.6], pil: [[10.6, 45, 1.5], [8.6, 45, 2.6], [6.6, 45, 3.7]] },
    { nm: '経蔵', w: -18.3, e: null, n0: 13, n1: 23, g: 16.7, hall: [-16.6, -13.3, 14.4, 20], pil1: process.env.TEMPLE_TV && process.env.TEMPLE_TV.includes('nosutrapillar') ? null : [-13.0, 20.8] }];
  for (const y of yards) {
    for (const [side, line] of [['西', y.w], ['東', y.e]]) { if (line === null) continue;
      const s0 = Math.max(y.n0 + 0.3, y.g - 4), s1 = Math.min(y.n1 - 0.3, y.g + 7);
      J(`${y.nm}の院：${side}の塀の門口（3 m）北へ`, [line, s0, 3.5], [0, 1], y.g - s0, { e: [line - 0.8, line + 0.8], n: [y.g + 3, y.n1], h: 3.5 }, { sides: [0] });
      J(`${y.nm}の院：${side}の塀の門口（3 m）南へ`, [line, s1, 3.5], [0, -1], s1 - y.g - 3, { e: [line - 0.8, line + 0.8], n: [y.n0, y.g], h: 3.5 }, { sides: [0] }); }
    const [a0, a1, h0, h1] = y.hall, c = (a0 + a1) / 2, sn = Math.min(h0 + 0.8, y.g - 0.4); // 小堂の横の、門口より南の塀
    J(`${y.nm}の院：西の塀 → 小堂（同じ高さ）`, [y.w, sn, 3.5], [1, 0], a0 - y.w - 1.0, { e: [a0, a1], n: [h0, h1], h: 3.5, anyH: true, minH: 3.4 }, { sides: [0] });
    J(`${y.nm}の院：小堂の軒 → 西の塀（小さく跳ぶ）`, [a0 + 0.6, sn, 3.5], [-1, 0], 0.6, { e: [y.w - 6, y.w + 0.8], n: [y.n0 - 1, y.g + 0.5], h: 3.5, anyH: true, minH: 3.4 }, { sides: [0], leads: [0.05, 0.2] }); // 勢いで塀の先（外周の塀・隣の屋根）まで跳んでもよい。庭に落ちないこと
    if (y.e !== null) { J(`${y.nm}の院：東の塀 → 小堂（同じ高さ）`, [y.e, sn, 3.5], [-1, 0], y.e - a1 - 1.0, { e: [a0, a1], n: [h0, h1], h: 3.5, anyH: true, minH: 3.4 }, { sides: [0] });
      J(`${y.nm}の院：小堂の軒 → 東の塀（小さく跳ぶ）`, [a1 - 0.6, sn, 3.5], [1, 0], 0.6, { e: [y.e - 0.8, y.e + 6], n: [y.n0 - 1, y.g + 0.5], h: 3.5, anyH: true, minH: 3.4 }, { sides: [0], leads: [0.05, 0.2] }); }
    if (y.pil1) { const [pe, pn] = y.pil1; // 12/06：経蔵の院の石柱 1 本（庭 → 石柱 → 北の塀・東の塀）
      J(`${y.nm}の院：庭 → 石柱（1.5 m）`, [pe - 2.5, pn, 0], [1, 0], 1.9, { e: [pe - 0.6, pe + 5], n: [pn - 3, pn + 6], h: 1.5, anyH: true, minH: 1.4 }, { sides: [0] }); // 石柱を足がかりに、そのまま塀の先（下屋・池の門の屋根）まで行ってもよい。庭に落ちないこと
      J(`${y.nm}の院：石柱 → 北の塀（3.5 m）`, [pe, pn, 1.5], [0, 1], 0.6, { e: [pe - 3, pe + 3], n: [pn + 0.6, pn + 9], h: 3.5, anyH: true, minH: 3.4 }, { sides: [0] });
      J(`${y.nm}の院：石柱 → 東の塀（3.5 m）`, [pe, pn, 1.5], [1, 0], 0.6, { e: [pe + 0.5, pe + 5], n: [pn - 6, pn + 3], h: 3.5, anyH: true, minH: 3.4 }, { sides: [0] }); }
    if (y.pil) { const [p1, p2, p3] = y.pil, d = Math.sign(p2[0] - p1[0]);
      J(`${y.nm}の院：庭 → 石柱（1.5 m）`, [p1[0], y.hall[2] - 0.5, 0], [0, -1], y.hall[2] - 0.5 - p1[1] - 0.6, { e: [p1[0] - 0.6, p1[0] + 0.6], n: [y.n0 - 5, p1[1] + 0.6], h: 1.5, anyH: true, minH: 1.4 }, { sides: [0] }); // 石柱を足がかりに、そのまま塀の上（3.5 m）まで上がってもよい
      J(`${y.nm}の院：石柱 1.5 → 2.6 m`, [p1[0], p1[1], 1.5], [d, 0], 0.6, { e: [p2[0] - 0.6, p2[0] + 0.6], n: [p2[1] - 0.6, p2[1] + 0.6], h: 2.6 }, { sides: [0] });
      J(`${y.nm}の院：石柱 2.6 → ${p3[2]} m`, [p2[0], p2[1], 2.6], [d, 0], 0.6, { e: [p3[0] - (y.half || 0.6), p3[0] + (y.half || 0.6)], n: [p3[1] - 0.6, p3[1] + 0.6], h: p3[2] }, { sides: [0] }); }
  }
}

// ── 12/27 メリハリ（docs/TEMPLE_ACCENT_2026-12-27.md）：外周の塀・院の塀・東の塀・並んだ池の塀をやめた形。無くなった物の項目は外し、残したつなぎを足す。TEMPLE_TV=noaccent で前の形の項目
const ACCENT = !/(^|,)(noaccent|wide|nogim|nofling|nolong|plainlook|v7)(,|$)/.test(process.env.TEMPLE_TV || '');
if (ACCENT) {
  const gone = [/外周の塀/, /東の塀(（3 m）|：| →|（東へ|（西へ|（0\.7|（3 m、)/, /→ 東の塀/, /院：(西|東)の塀/, /小堂の軒 → (西|東)の塀/, /西僧房（三）/, /池の北の塀 → 西僧房（二）/, /池の塀（北）の切れ目/, /経蔵の院：石柱 →/, /院：庭 → 石柱/, /東僧房（南）の院：石柱/, /門の石柱/, /西僧房（一）の門の屋根 → 西僧房（二）/];
  for (const list of [jumps, climbs]) { const keep = list.filter(q => !gone.some(r => r.test(q.name)) || /手水舎（3\.0/.test(q.name)); list.length = 0; list.push(...keep); }
  J('池の北の門の屋根 → 西僧房（二）の下屋（1.4 m）', [0.8, 39.1, 3.5], [0, 1], 1.1, { e: [-6.4, 2], n: [41.6, 57], h: 3.5, anyH: true, minH: 3.4 }, { sides: [0] });
  J('西僧房（二）の下屋 → 池の北の門の屋根（1.4 m）', [0.8, 42.5, 3.5], [0, -1], 0.9, { e: [-0.7, 5], n: [38.8, 40.2], h: 3.5 }, { sides: [0], leads: [0.05, 0.2] });
  J('西僧房（二）・北 → 院の門の屋根か小堂（西へ 2 m）', [-2.2, 52.6, 4.4], [-1, 0], 4.2, { e: [-15.7, -8.4], n: [47.5, 56], h: 3.5, anyH: true, minH: 3.4 }, { sides: [0] });
  J('西僧房（一）の門の屋根 → 小堂（2.4 m）', [-8.6, 53, 3.5], [-1, 0], 1.4, { e: [-15.7, -12.4], n: [47.5, 55.6], h: 3.5, anyH: true, minH: 3.4 }, { sides: [0] });
  J('西僧房（一）の門の屋根 → 西僧房（二）（2 m、0.9 m 上）', [-9.9, 54, 3.5], [1, 0], 1.5, { e: [-6.4, 2], n: [43, 57], h: 4.4, anyH: true, minH: 4.3 }, { sides: [0] });
  J('西僧房（一）の小堂 → 下屋（3.1 m）', [-14.05, 53, 4.1], [0, -1], 5.5, { e: [-18.4, -12], n: [38.8, 44.4], h: 3.5, anyH: true, minH: 3.4 }, { sides: [0] });
  J('西僧房（一）の下屋 → 小堂（3.1 m）', [-14.05, 40, 3.5], [0, 1], 4.4, { e: [-15.7, -12.4], n: [47.5, 55.6], h: 3.5, anyH: true, minH: 3.4 }, { sides: [0] });
  J('経蔵：石柱（1.5 m）→ 小堂（2 m 上）', [-13.0, 21.3, 1.5], [-0.35, -1], 0.9, { e: [-16.6, -13.3], n: [14.4, 20], h: 3.5, anyH: true, minH: 3.4 }, { sides: [0], leads: [0.05, 0.3, 0.6] });
  J('経蔵：小堂 → 東の下屋（2.3 m）', [-15, 17, 4.1], [1, 0], 1.7, { e: [-11, -7.4], n: [15, 21], h: 3.5 }, { sides: [0] });
  J('東僧房（南）：石柱（2.6 m）→ 茶室（1.4 m・0.9 m 上）', [82, 8.6, 2.6], [0, 1], 1.0, { e: [80.4, 85.7], n: [11, 18.6], h: 3.5, anyH: true, minH: 3.4 }, { sides: [0], leads: [0.05, 0.3] });
  J('東僧房（南）の小堂 → 東僧房の下屋（1.4 m）', [84.05, 14, 4.1], [0, 1], 4.6, { e: [80, 88.4], n: [20, 29], h: 3.5, anyH: true, minH: 3.4 }, { sides: [0] });
  J('北の長屋 → 西僧房（二）の下屋（2.7 m）', [11, 58.9, 3.5], [-1, 0], 6.3, { e: [-6.4, 2], n: [51.7, 59.5], h: 3.5, anyH: true, minH: 3.4 }, { sides: [0] });
  J('西僧房（二）の下屋 → 北の長屋（2.7 m）', [-4, 58.9, 3.5], [1, 0], 6, { e: [4.7, 16.7], n: [58.3, 61], h: 3.5 }, { sides: [0] });
  J('東僧房（南）の庭 → 石柱（1.5 m）', [84, 5.5, 0], [0, 1], 2.9, { e: [83, 85], n: [8.4, 19], h: 1.5, anyH: true, minH: 1.4 }, { sides: [0] });
  J('西僧房（一）の庭 → 石柱（1.5 m）', [-9, 45, 0], [-1, 0], 2.8, { e: [-18.4, -11.8], n: [44.4, 45.6], h: 1.5, anyH: true, minH: 1.4 }, { sides: [0] });
}

// ── 12/27 その 2 回廊の島（docs/TEMPLE_ISLES_2026-12-27.md）：切った回廊の項目を外す。新しいつなぎは bench/temple-isles-browser.cjs。TEMPLE_TV=noisles で前
if (ACCENT && !/(^|,)noisles(,|$)/.test(process.env.TEMPLE_TV || '')) { const cut = [/^南の切り欠き/, /^東の切り欠き/, /^西の切り欠き/, /^北回廊の切り欠き（東経 27\.3）東へ/];
  const keep = jumps.filter(q => !cut.some(r => r.test(q.name))); jumps.length = 0; jumps.push(...keep); }

(async () => {
  const out = process.argv[2] || '/home/claude/work/temple-links.json';
  const ONLY = process.env.LINKS_ONLY; if (ONLY) { const keep = a => { const k = a.filter(x => (x.name || x[0] || '').includes(ONLY)); a.length = 0; a.push(...k); }; keep(jumps); keep(climbs); }
  const { page, errors, close } = await open({ query: (process.env.TEMPLE_TV ? '&tv=' + process.env.TEMPLE_TV : '') + (process.env.TEMPLE_Q || '') /* 12/08：TEMPLE_Q='&templeRoutes=0' で前の形 */ });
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
        if (jumped && wasAir && c.onGround && c.state === 'normal' && !land) land = design(); // 縁をつかんでよじ登っている途中（ledge）は着地に数えない
        if (before != null && !jumped && along >= edge - before) { key('Space', 'keydown'); jumped = true; }
        else if (jumped && i % 3 === 0) key('Space', 'keyup');
      }
      key('KeyW', 'keyup'); key('Space', 'keyup');
      const end = design();
      return { ...(land || end), end, landed: !!land, minH: r2(minH), maxH: r2(maxH), ledge, ground: land ? true : c.onGround, life: c.life, states: [...states].join('/') };
    };
    // 足が台の上（体の半径ぶんは縁から出てよい）
    const surf = (p, h) => [[0, 0], [.3, 0], [-.3, 0], [0, .3], [0, -.3], [.3, .3], [-.3, .3], [.3, -.3], [-.3, -.3]].some(([a, b]) => Math.abs(p.h - T.snap([p.e + a, p.n + b, h])[2]) < 0.06); // 切妻の段の上でも「その場所の面に立っている」と数える
    const inBox = (p, t) => p.ground && (t.anyH ? p.h >= (t.minH ?? -99) : surf(p, t.h)) && p.e >= t.e[0] - .33 && p.e <= t.e[1] + .33 && p.n >= t.n[0] - .33 && p.n <= t.n[1] + .33;
    const res = { jumps: [], climbs: [], ladders: [], zips: [], stairs: [] };
    for (const j of jumps) {
      const tries = [];
      for (const before of j.leads || [0.05, 0.3, 0.8]) for (const side of j.sides || [-1, 0, 1]) {
        const from = [j.from[0] + (-j.dir[1]) * side * 0.9, j.from[1] + j.dir[0] * side * 0.9, j.from[2]];
        const p = run(from, j.dir, j.run, before, j.seconds || 2.0);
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
    for (const [name, from, dir, top] of [['山門の石段（庭 → 山門の屋根）', [51, 7.6, 0], [-1, 0], 4.6], ['金堂の南の石段（庭 → 基壇）', [36, 20.6, 0], [0, 1], 1.2],
      ['金堂の裏の石段（下の屋根 → 上の屋根）', [43.5, 36.8, 4.6], [-1, 0], 7.0], ['五重塔の大階段（庭 → 初層）', [72.8, 26, 0], [0, 1], 4.6], ['五重塔 北の階段（初層 → 二層）', [70, 37.25, 4.6], [-1, 0], 7.6], ['五重塔 西の階段（二層 → 三層）', [60.6, 36, 7.6], [0, -1], 10.6], ['五重塔 南の階段（三層 → 四層）', [61, 26.75, 10.6], [1, 0], 13.6],
      ['鐘楼の石段（踊り場 → 鐘楼）', [2.5, 26.5, 0], [1, 0], 4.6], ['百段（庭 → 裏山の三段目）', [74.7, 42, 0], [0, 1], 6.9]]) {
      // 12/08：寺の経路（temple-routes.js）が既定のときは、五重塔の外の木の階段 3 本は無い（軒の桁にぶら下がって登る。bench/temple-routes-browser.cjs）
      if (/五重塔 (北|西|南)の階段/.test(name) && !SKY_TEMPLE.MAP.solids.some(b => /stair-pagoda-[123]/.test(b.id || ''))) continue;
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
      const approach = { 'zip-pagoda-okunoin': [[70.5, 33.5, 13.6], [0, 1]], 'zip-peak-pagoda': [[89.6, 60.2, 15.9], [-0.62, -0.78]], 'zip-pagoda-kondo': [[60.6, 34.5, 10.6], [0, -1]], 'zip-okunoin-kodo': [[84.9, 54.8, 9.2], [-1, 0]], 'zip-pagoda-bell': [[62.6, 33.5, 13.6], [-1, 0]] }[Z.id];
      // 12/08：寺の経路（既定）では西の階段が無いので、三層の西の縁（切り欠きを登り切った所）から西へ走って綱に跳びつく
      if (Z.id === 'zip-pagoda-kondo' && !M.solids.some(b => /stair-pagoda-[123]/.test(b.id || ''))) approach.splice(0, 2, [62.6, 32, 10.6], [-1, 0]);
      const from = approach[0], dir = approach[1];
      const yaw = reset(from, dir); key('KeyW', 'keydown'); let t = 0, done = null, states = new Set(), zipT = 0;
      for (let i = 0; i < 120 * 8; i++) {
        g.advance(dt); t += dt; states.add(c.state); if (c.state === 'zip') zipT += dt; else c.yaw = yaw;
        const near = Math.hypot(c.pos.x - T.at(...Z.a)[0], c.pos.z - T.at(...Z.a)[2]);
        if (!zipT && near < 1.6 && i % 12 === 0) key('Space', 'keydown'); if (i % 12 === 5) key('Space', 'keyup');
        if (zipT > 0 && c.state !== 'zip' && c.onGround) { done = r2(t); break; }
      }
      key('KeyW', 'keyup'); key('Space', 'keyup');
      const p = design(); res.zips.push({ id: Z.id, name: Z.name, seconds: done, zipSeconds: r2(zipT), ...p, states: [...states].join('/'), ok: done !== null && surf(p, Z.land ?? Z.b[2]) });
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
