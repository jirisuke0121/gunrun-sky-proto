// 素手の一撃（strike.js、docs/STRIKE_2026-12-25.md）の決まり：たまり方・当てる相手・飛ばす向き・脚の左右・時間割。ブラウザ不要。
const assert = require('node:assert/strict'), { STRIKE: C, NARROW, SHOW, earn, choose: pick, progress, keyed, turned, throwOf, pickSide, ahead, sweepTo, spinAt, ruleFor, GROW, stageOf } = require('../strike.js');
// 前だけに当たる決まり（?strikeWide=0）の検査は NARROW で。何も渡さなければ NARROW
const choose = (p, zs, f, clear, seen, K, ...rest) => pick(p, zs, f, clear, seen, K && K !== C ? K : NARROW, ...rest);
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
  assert.equal(choose(P, [Z(.62, .15)], [F]).length, 1, '体の横に触れている相手（約 76°）'); assert.equal(choose(P, [Z(.62, -.15)], [F]).length, 0, '横より後ろ');
});
ok('前は、倒している向きとカメラの正面のどちらでもよい', () => { const B = { x: 0, z: -1 }; assert.equal(choose(P, [Z(0, -2)], [F]).length, 0); assert.equal(choose(P, [Z(0, -2)], [B, F]).length, 1); });
ok('倒れた体・持ち上げられた追手・壁の向こうは選ばない', () => {
  assert.equal(choose(P, [Z(0, 1, { dead: true }), Z(0, 1.2, { remove: true }), Z(0, 1.4, { skyHeld: {} })], [F]).length, 0); assert.equal(choose(P, [Z(0, 2)], [F], () => false).length, 0);
});
ok('すれ違ったばかりの相手は、横や後ろでも当たる。前の相手が先', () => {
  const gone = Z(.3, -1.6), front = Z(0, 2.6), chaser = Z(-.3, -1.2), late = z => z === gone, all = () => true, pos = z => z.pos;
  assert.deepEqual(choose(P, [gone, chaser], [F], all, pos, C, late).map(t => t.z), [gone], '追って来ただけの相手は選ばない'); assert.equal(choose(P, [gone], [F], all, pos, C, late)[0].front, false);
  assert.equal(choose(P, [gone, front], [F], all, pos, C, late)[0].z, front); assert.equal(choose(P, [gone, front], [F], all, pos, C, late, gone)[0].z, gone, '狙った 1 体は当たるまで外さない'); assert.equal(choose(P, [gone], [F], all, pos, C, () => false, gone).length, 1);
  assert.equal(choose(P, [Z(0, -3.2)], [F], all, pos, C, () => true).length, 0, '3 m より離れたら当たらない');
});
ok('光は、正面から来る相手が届く 0.22 秒前から（12 m/s で詰まるとき 5.6 m）', () => {
  const run = { x: 0, z: 6 }, z = Z(0, 5.5, { vel: { x: 0, z: -6 } }), far = Z(0, 5.8, { vel: { x: 0, z: -6 } }), same = Z(0, 4, { vel: { x: 0, z: 6 } }), at = q => ahead(q.pos, q.vel, run, C.lead), all = () => true;
  assert.equal(choose(P, [z], [F], all, at).length, 1); assert.equal(choose(P, [far], [F], all, at).length, 0); assert.equal(choose(P, [same], [F], all, at).length, 0, '同じ速さで前を走る相手には点けない'); assert.ok(C.lead <= C.wind + C.wait, '点いてすぐ押しても、届くまで待てる');
});
ok('振りの向き：横より後ろは反対回り。当たる瞬間に脚が相手を向き、回りは戻らない', () => {
  const at = deg => ({ x: Math.sin(deg * Math.PI / 180), z: Math.cos(deg * Math.PI / 180) }), norm = a => Math.atan2(Math.sin(a), Math.cos(a));
  assert.equal(sweepTo(F, at(150), 1).side, -1, '左後ろの相手には左脚で右から回す'); assert.equal(sweepTo(F, at(-150), -1).side, 1); assert.equal(sweepTo(F, at(30), -1).side, -1, '前の相手には、選んだ脚のまま');
  for (const deg of [0, 30, -30, 60, -60, 95, 120, 150, 179, -120, -150]) for (const k of [1, -1]) {
    const m = sweepTo(F, at(deg), k), yaw = p => m.from + m.side * spinAt(p, m.turn, m.side); assert.ok(Math.abs(norm(yaw(.32) - m.side * Math.PI / 2 - deg * Math.PI / 180)) < 1e-9, '当たる瞬間に脚が相手を向く ' + deg); assert.ok(Math.abs(norm(yaw(1))) < 1e-9, '走る向きへ戻る');
    assert.ok(m.contact <= C.contact + C.sweep * 1.45, '当たるまで ' + m.contact); let last = -Infinity; for (let i = 0; i <= 80; i++) { const v = m.side * (yaw(progress('swing', C.swing * i / 80, C, m.contact)) - m.from); assert.ok(v >= last - 1e-9, `回りは戻らない ${deg} ${k} ${i}`); last = v; }
  }
  for (const p of [0, .1, .16, .25, .32, .5, .8, 1]) assert.ok(Math.abs(spinAt(p) - keyed(SHOW.spin, p)) < 1e-9, '真正面なら今までと同じ');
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
ok('難易度ごとの回数：上の難易度ほど技が多く要る・持てる数は 3 まで・自由調整はノーマル', () => {
  const r = (id, set) => { const x = ruleFor(id, set); return [x.start, x.max, x.need]; };
  for (const [id, v] of Object.entries(C.levels)) assert.deepEqual(r(id), [...v]);
  const need = ['easy', 'normal', 'hard', 'extreme'].map(id => ruleFor(id).need); assert.ok(need.every((v, i) => !i || v > need[i - 1]), '技の数 ' + need);
  assert.deepEqual(r('legacy'), r('normal')); assert.deepEqual(r(undefined), r('normal')); assert.equal(ruleFor('hard').reach, C.reach, '当たりは同じ');
  assert.deepEqual(r('hard', '3-9-4'), [3, 3, 4], '測る指定も 3 まで'); assert.deepEqual(r('hard', 'x'), r('hard'));
});
ok('使い込みの段：当てた蹴り 5 回で 2 段め・25 回で 3 段め。決まり（届く距離・当たる数）には段が入らない', () => {
  const [a, b] = GROW.at; assert.deepEqual([0, a - 1, a, b - 1, b, 9999].map(stageOf), [1, 1, 2, 2, 3, 3]);
  assert.ok(!JSON.stringify(C).includes('look')); assert.equal(Object.isFrozen(C), true);
});
ok('どの向きの追手にも当たる（既定）：後ろだけでも当たる・同じ距離なら前が先・3 m と高さの決まりは同じ', () => {
  const q = zs => pick(P, zs, [F]).map(t => t.z), back = Z(0, -2), front = Z(0, 2.2), far = Z(0, -3.1), high = Z(0, -2, { y: 1.6 });
  assert.deepEqual(q([back]), [back]); assert.equal(q([back, front])[0], front); assert.deepEqual(q([far]), []); assert.deepEqual(q([high]), []); assert.equal(q([Z(0, -1), front])[0].pos.z, -1, 'ずっと近い後ろの相手が先');
});
ok('飛ばす向き：巻き込める追手が多い方。落ちる縁があれば、1 体を巻き込むより縁', () => {
  assert.equal(throwOf(Z(0, -2), { x: 0, z: -1 }, 1, (z, d) => ({ room: 4.8, lip: null, crowd: d.z < -.8 ? 2 : 0 }), C, C.behind).deg, 35);
  assert.equal(throwOf(Z(0, -2), { x: 0, z: -1 }, 1, (z, d) => d.z < -.8 ? { room: 4.8, lip: null, crowd: 1 } : { room: 2, lip: 2, crowd: 0 }, C, C.behind).lip, 2);
});
console.log(`strike.test：${n} 項目`);
