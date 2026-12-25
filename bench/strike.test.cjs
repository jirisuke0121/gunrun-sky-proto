// 回し蹴り（strike.js、docs/STRIKE_2026-12-25.md）の決まり：たまり方・届く追手・飛ばす向き・脚の左右・時間割・見せ方。ブラウザ不要。
const assert = require('node:assert/strict'), { STRIKE: C, SHOW, earn, ring, progress, keyed, turned, throwOf, pickSide, sweepTo, spinAt, ruleFor, GROW, stageOf, filmScale, filmAngles, legSeen, sweepOf } = require('../strike.js');
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('ok', name); };
ok('決まった数の技で 1 回たまる。たまっている間の技は数えない', () => {
  let s = earn({ charges: 0, tricks: 0 }, 2); assert.deepEqual([s.charges, s.tricks, s.gained], [0, 2, 0]); s = earn(s, 1); assert.deepEqual([s.charges, s.tricks, s.gained], [1, 0, 1]);
  s = earn(s, 9); assert.deepEqual([s.charges, s.tricks, s.gained], [1, 0, 0]); s = earn({ charges: 0, tricks: s.tricks }, 1); assert.deepEqual([s.charges, s.tricks], [0, 1], '使った後は、最初から');
});
const P = { x: 0, y: 0, z: 0 }, F = { x: 0, z: 1 }, Z = (x, z, o = {}) => ({ pos: { x, y: o.y || 0, z }, ...o });
ok('届くのは、まわり全部。赤はオレンジより広い', () => {
  assert.ok(C.red > C.orange); const zs = [Z(0, 1), Z(0, -2), Z(3, 0), Z(-3, 2.9), Z(0, 5)]; assert.equal(ring(P, zs, C.orange).length, 3); assert.equal(ring(P, zs, C.red).length, 4); assert.equal(ring(P, zs, C.red)[0].z, zs[0], '近い順');
  assert.equal(ring(P, [Z(0, 1, { dead: true }), Z(0, 1, { remove: true }), Z(0, 1, { skyHeld: {} }), Z(0, 1, { spawnT: 1 }), Z(0, 1, { y: C.up + .1 })], 4.5).length, 0); assert.equal(ring(P, [Z(0, 2)], 4.5, () => false).length, 0, '壁の向こう');
  const dog = Z(0, 5, { dog: true }); assert.equal(ring(P, [dog], 4.5, () => true, z => ({ x: 0, y: 0, z: z.pos.z - 1 })).length, 1, '犬は、見えている位置で測る');
});
ok('見せ方：当たるまでを実時間 0.3 秒に延ばし、当たりで止まり、ふつうの速さへ戻る', () => {
  const f = C.film; assert.ok(Math.abs(C.contact2 / filmScale(f, C.contact2, null) - f.wind) < 1e-9); assert.equal(filmScale(f, .1, 0), f.stopK); assert.equal(filmScale(f, .1, f.stop + .01), f.holdK); assert.equal(filmScale(f, .1, f.stop + f.hold + f.out), 1);
  let last = 0; for (let t = f.stop + f.hold; t < 2; t += .02) { const v = filmScale(f, .1, t); assert.ok(v >= last - 1e-9); last = v; }
  for (const u of [F, { x: 1, z: 0 }, { x: 0, z: -1 }]) for (const a of filmAngles(F, u, f.angle)) assert.ok(Math.abs(a) <= f.angle + 1e-9);
});
ok('振りの向き：横より後ろは反対回り。当たる瞬間に脚が相手を向き、回りは戻らない', () => {
  const at = deg => ({ x: Math.sin(deg * Math.PI / 180), z: Math.cos(deg * Math.PI / 180) }), norm = a => Math.atan2(Math.sin(a), Math.cos(a));
  assert.equal(sweepTo(F, at(150), 1).side, -1, '左後ろの相手には左脚で右から回す'); assert.equal(sweepTo(F, at(-150), -1).side, 1); assert.equal(sweepTo(F, at(30), -1).side, -1, '前の相手には、選んだ脚のまま');
  for (const deg of [0, 30, -30, 60, -60, 95, 120, 150, 179, -120, -150]) for (const k of [1, -1]) {
    const m = sweepTo(F, at(deg), k), yaw = p => m.from + m.side * spinAt(p, m.turn, m.side); assert.ok(Math.abs(norm(yaw(.32) - m.side * Math.PI / 2 - deg * Math.PI / 180)) < 1e-9, '当たる瞬間に脚が相手を向く ' + deg); assert.ok(Math.abs(norm(yaw(1))) < 1e-9, '走る向きへ戻る');
    assert.ok(m.contact <= C.contact2 + C.sweep * 1.45, '当たるまで ' + m.contact); let last = -Infinity; for (let i = 0; i <= 80; i++) { if (progress(C.swing2 * i / 80, m.contact) < .16) continue; const v = m.side * (yaw(progress(C.swing2 * i / 80, m.contact)) - m.from); assert.ok(v >= last - 1e-9, `回りは戻らない ${deg} ${k} ${i}`); last = v; }
  }
  for (const p of [0, .1, .16, .25, .32, .5, .8, 1]) assert.ok(Math.abs(spinAt(p) - keyed(SHOW.spin, p)) < 1e-9, '真正面なら今までと同じ');
});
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
  assert.equal(progress(0), 0); assert.ok(Math.abs(progress(C.contact2) - .32) < 1e-9); assert.equal(progress(C.swing2), 1);
  assert.ok(Math.abs(keyed(SHOW.spin, .32) - Math.PI / 2) < 1e-9); assert.ok(Math.abs(keyed(SHOW.spin, 1) - Math.PI * 2) < 1e-9); assert.equal(keyed(SHOW.hop, 1), 0); assert.equal(keyed(SHOW.roll, 1), 0);
  assert.ok(C.contact2 + C.sweep * 1.45 <= .25, '噛みつきの構えより早く当たる');
});
ok('難易度ごとの回数：上の難易度ほど技が多く要る・自由調整はノーマル', () => {
  const r = (id, set) => { const x = ruleFor(id, set); return [x.start, x.max, x.need]; };
  for (const [id, v] of Object.entries(C.levels)) assert.deepEqual(r(id), [...v]);
  const need = ['easy', 'normal', 'hard', 'extreme'].map(id => ruleFor(id).need); assert.ok(need.every((v, i) => !i || v > need[i - 1]), '技の数 ' + need);
  assert.deepEqual(r('legacy'), r('normal')); assert.deepEqual(r(undefined), r('normal')); assert.equal(ruleFor('hard').red, C.red, '届く広さは同じ');
  assert.deepEqual(r('hard', '3-9-4'), [3, 3, 4], '測る指定も 3 まで'); assert.deepEqual(r('hard', 'x'), r('hard'));
});
ok('使い込みの段：当てた蹴り 5 回で 2 段め・25 回で 3 段め。決まり（届く距離・当たる数）には段が入らない', () => {
  const [a, b] = GROW.at; assert.deepEqual([0, a - 1, a, b - 1, b, 9999].map(stageOf), [1, 1, 2, 2, 3, 3]);
  assert.ok(!JSON.stringify(C).includes('look')); assert.equal(Object.isFrozen(C), true);
});
ok('カメラ：先に選ぶ角度は、当たった後の脚を横から見る側（体の裏に隠れない）', () => {
  for (const k of [1, -1]) for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, u = { x: Math.sin(a), z: Math.cos(a) }, L = filmAngles(F, u, C.film.angle, k), first = legSeen(F, u, k, L[0]); assert.ok(first > .8, [k, i, first].join()); }
  assert.equal(sweepOf(0, F, 1), 0); assert.ok(Math.abs(sweepOf(0, { x: 1, z: 0 }, 1) - Math.PI / 2) < 1e-9); assert.ok(Math.abs(sweepOf(0, { x: 1, z: 0 }, -1) - Math.PI * 1.5) < 1e-9, '脚の回る順に飛ぶ');
});
console.log(`strike.test：${n} 項目`);
