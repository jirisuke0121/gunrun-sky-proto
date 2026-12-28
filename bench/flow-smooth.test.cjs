// 技のつなぎ目をなめらかにする計算（flow-smooth.js、docs/TOWN_LINE_2026-12-27.md の 12 章）。node bench/flow-smooth.test.cjs
const assert = require('node:assert/strict'), { R, settle, nose, soften } = require('../flow-smooth.js');
// ① 残りは、行き過ぎずに 0 へ。コマの長さが違っても同じ曲線（60・30・20 コマ/秒）
const run = fps => { const s = { x: [1, 0, 0], v: [0, 0, 0] }; for (let i = 0; i < fps / 5; i++) { settle(s, R.place, 1 / fps); assert(s.x[0] >= 0, '行き過ぎない'); } return s.x[0]; };
const [a, b, c] = [60, 30, 20].map(run); assert(Math.abs(a - b) < 1e-9 && Math.abs(a - c) < 1e-9, `${a} ${b} ${c}`); assert(a < .16, '0.2 秒で 16% 未満');
// ② 段の坂：段の角を結ぶ線にのる＝段を下りる境目で高さが跳ばない
const rise = .2, run1 = .4, grade = rise / run1, steps = Array.from({ length: 20 }, (_, i) => ({ minX: i * run1, maxX: (i + 1) * run1, minZ: -1, maxZ: 1, maxY: 10 - i * rise, slideSlope: { dx: 1, dz: 0, grade } }));
let last = null; for (let x = .2; x < 7; x += .15) { const i = Math.floor(x / run1), y = steps[i].maxY, seen = y + nose({ x, y, z: 0 }, .3, steps); if (last !== null) assert(Math.abs(last - seen - .15 * grade) < 1e-6, `x ${x.toFixed(2)} で ${(last - seen).toFixed(3)} m 下がった`); last = seen; }
assert.equal(nose({ x: 1, y: 3, z: 0 }, .3, steps), null, '坂に乗っていなければ何もしない');
// ③ 姿勢の並び：重みの合計は 1・両端の形は変えない・決めの形の前後で、変わり方が急に折れない
const info = { times: [0, .3, .6, 1], frames: ['a', 'b', 'c', 'd'] }, sum = o => Object.values(o).reduce((p, v) => p + v, 0);
for (let p = 0; p <= 1.0001; p += .01) assert(Math.abs(sum(soften(info, Math.min(1, p), .1)) - 1) < 1e-9);
assert.equal(soften(info, 0, .1).a, 1); assert.equal(soften(info, 1, .1).d, 1);
const bend = h => { let most = 0; for (let p = .12; p < .88; p += .01) { const w = q => soften(info, q, h).b || 0; most = Math.max(most, Math.abs(w(p + .01) - 2 * w(p) + w(p - .01))); } return most; };
assert(bend(.1) < bend(0) * .5, `折れ ${bend(0).toFixed(3)} → ${bend(.1).toFixed(3)}`);
console.log('PASS flow-smooth');
