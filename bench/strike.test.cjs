// 素手の一撃（strike.js、docs/STRIKE_2026-12-25.md）の決まり：たまり方・当てる相手・飛ばす向き・脚の左右・時間割。ブラウザ不要。
const assert = require('node:assert/strict'), { STRIKE: C, SHOW, earn, choose, progress, keyed, turned, throwOf, pickSide } = require('../strike.js');
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('ok', name); };
ok('始め 2・3 まで・技 2 つで 1 回', () => {
  assert.deepEqual([C.start, C.max, C.need], [2, 3, 2]);
  let s = { charges: 0, tricks: 0 }; s = earn(s, 1); assert.deepEqual([s.charges, s.tricks, s.gained], [0, 1, 0]); s = earn(s, 1); assert.deepEqual([s.charges, s.tricks, s.gained], [1, 0, 1]);
  s = earn({ charges: 0, tricks: 0 }, 4); assert.deepEqual([s.charges, s.gained], [2, 2]);
});
ok('満タンの間は、次の 1 つの手前までしかためない', () => {
  const s = earn({ charges: 3, tricks: 0 }, 9); assert.deepEqual([s.charges, s.tricks, s.gained], [3, 1, 0]);
  const u = earn({ charges: 2, tricks: s.tricks }, 1); assert.deepEqual([u.charges, u.tricks], [3, 0], '1 つ使った後は、次の技 1 つで戻る');
});
const P = { x: 0, y: 0, z: 0 }, F = { x: 0, z: 1 }, Z = (x, z, o = {}) => ({ pos: { x, y: o.y || 0, z }, ...o });
ok('当たるのは前 3 m・2 体まで', () => {
  assert.equal(choose(P, [Z(0, 2.9)], [F]).length, 1); assert.equal(choose(P, [Z(0, 3.1)], [F]).length, 0, '3 m より先'); assert.equal(choose(P, [Z(0, -2)], [F]).length, 0, '後ろ');
  assert.equal(choose(P, [Z(2, .9)], [F]).length, 0, '横（約 66°）'); assert.equal(choose(P, [Z(1.4, 1.4)], [F]).length, 1, '斜め 45°'); assert.equal(choose(P, [Z(0, 2, { y: 1.6 })], [F]).length, 0, '高さ 1.4 m より上');
  assert.equal(choose(P, [Z(0, 1), Z(.3, 1.6), Z(-.4, 2)], [F]).length, 2);
});
ok('前は、倒している向きとカメラの正面のどちらでもよい', () => { const B = { x: 0, z: -1 }; assert.equal(choose(P, [Z(0, -2)], [F]).length, 0); assert.equal(choose(P, [Z(0, -2)], [B, F]).length, 1); });
ok('倒れた体・持ち上げられた追手・壁の向こうは選ばない', () => {
  assert.equal(choose(P, [Z(0, 1, { dead: true }), Z(0, 1.2, { remove: true }), Z(0, 1.4, { skyHeld: {} })], [F]).length, 0); assert.equal(choose(P, [Z(0, 2)], [F], () => false).length, 0);
});
ok('犬は、見えている体の位置で測る', () => { const dog = Z(0, 3.6, { dog: true }); assert.equal(choose(P, [dog], [F]).length, 0); assert.equal(choose(P, [dog], [F], () => true, z => ({ x: z.pos.x, y: 0, z: z.pos.z - 1 })).length, 1); });
ok('右脚（+1）は左へ、左脚（−1）は右へ、斜め横に飛ばす', () => {
  const l = turned(F, 50, 1), r = turned(F, 50, -1); assert.ok(l.x > .7 && l.z > .6, '左前'); assert.ok(r.x < -.7 && r.z > .6, '右前'); assert.ok(Math.abs(Math.hypot(l.x, l.z) - 1) < 1e-9);
});
const open = () => ({ room: 5, lip: null }), T = (x, z) => { const d = Math.hypot(x, z); return { z: Z(x, z), d, u: { x: x / d, z: z / d } }; };
ok('落ちる縁のある側の脚で蹴る。縁が無ければ相手のいる側', () => {
  const lip = side => (z, d) => d.x * side > 0 ? { room: 3, lip: 3 } : { room: 5, lip: null };
  assert.equal(pickSide([T(0, 2)], F, 1, lip(1)), 1); assert.equal(pickSide([T(0, 2)], F, 1, lip(-1)), -1);
  assert.equal(pickSide([T(1, 1.6)], F, 1, open), 1, '相手が左'); assert.equal(pickSide([T(-1, 1.6)], F, -1, open), -1, '相手が右');
  assert.equal(pickSide([T(0, 2)], F, 1, open), -1, '正面なら前と逆の脚'); assert.equal(pickSide([T(0, 2)], F, -1, open), 1);
});
ok('飛ばす角度は 3 つから：縁に届く向き、無ければ広い向き', () => {
  const w = throwOf(Z(0, 2), F, 1, (z, d) => d.x > .85 ? { room: 2, lip: 2 } : { room: 5, lip: null }); assert.equal(w.deg, 70); assert.equal(w.lip, 2);
  const o = throwOf(Z(0, 2), F, 1, (z, d) => ({ room: d.x < .6 ? 4.8 : 1, lip: null })); assert.equal(o.deg, 30);
});
ok('時間割：当たる瞬間に脚が正面を向き、1 回転して戻る', () => {
  assert.equal(progress('wind', 0), 0); assert.ok(Math.abs(progress('wind', C.wind) - .16) < 1e-9); assert.ok(Math.abs(progress('swing', C.contact) - .32) < 1e-9); assert.equal(progress('swing', C.swing), 1);
  assert.ok(Math.abs(keyed(SHOW.spin, .32) - Math.PI / 2) < 1e-9); assert.ok(Math.abs(keyed(SHOW.spin, 1) - Math.PI * 2) < 1e-9); assert.equal(keyed(SHOW.hop, 1), 0); assert.equal(keyed(SHOW.roll, 1), 0);
  for (let i = 1; i <= 50; i++) if (i / 50 > .16) assert.ok(keyed(SHOW.spin, i / 50) >= keyed(SHOW.spin, Math.max(.16, (i - 1) / 50)) - 1e-9, '戻らない');
  assert.ok(C.wind + C.contact <= .12, '押してから当たるまで 0.12 秒以内');
});
console.log(`strike.test：${n} 項目`);
