// node bench/ledge-hang.test.cjs — ぶら下がり（ledge-hang.js）の決まり。docs/FACADE_LINE_2026-12-08.md
const assert = require('assert');
const H = require('../ledge-hang.js');
const { CFG } = H;
// 南向きの壁（z = 0 の面、外は +z）に、高さ 4 m・長さ 4 m の取っ手（x 0〜4）
const wall = (id, x0, x1, y, extra = {}) => H.normalize({ id, a: [x0, 0], b: [x1, 0], y, n: [0, 1], ...extra });
const A = wall('A', 0, 4, 4);
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;

// 1) つかむ：手の高さ（足 + 2.0）が取っ手の −0.45〜+0.5、壁から 0.8 m 以内、壁へ向かっている
{
  const face = { x: 0, z: -1 }, v = { x: 0, y: -2, z: -1 };
  const g = H.findGrab([A], { x: 2, y: 2, z: .4 }, v, face);
  assert.ok(g && g.hold === A && near(g.s, 2), '真下から壁へ向かって落ちてくればつかむ');
  assert.ok(!H.findGrab([A], { x: 2, y: 1.3, z: .4 }, v, face), '手が 0.7 m 下（届かない）');
  assert.ok(H.findGrab([A], { x: 2, y: 1.6, z: .4 }, v, face), '手が 0.4 m 下は届く（跳び上がって指が掛かる）');
  assert.ok(!H.findGrab([A], { x: 2, y: 2.6, z: .4 }, v, face), '手が 0.6 m 上（通り過ぎた）');
  assert.ok(!H.findGrab([A], { x: 2, y: 2, z: 1.2 }, v, face), '壁から 1.2 m は遠い');
  assert.ok(!H.findGrab([A], { x: 2, y: 2, z: .4 }, { x: 0, y: -2, z: 2 }, { x: 0, z: 1 }), '壁から離れていく人はつかまない（後ろへ跳んだ直後など）');
  assert.ok(!H.findGrab([A], { x: 2, y: 2, z: .4 }, v, face, CFG, id => id === 'A'), '離した直後の取っ手はつかまない');
  const g2 = H.findGrab([A], { x: -.1, y: 2, z: .4 }, v, face);
  assert.ok(g2 && near(g2.s, CFG.margin), '端の外 0.1 m なら、端の手の位置に寄せてつかむ');
}
// 2) ぶら下がる位置：取っ手の 2.0 m 下・壁から 0.34 m
{
  const p = H.place(A, 1);
  assert.ok(near(p.x, 1) && near(p.y, 2) && near(p.z, CFG.off));
}
// 3) 跳び移る先
{
  const up = wall('U', 1, 3, 5.5), up2 = wall('U2', 1, 3, 6.2), side = wall('S', 5.5, 8, 4.3), far = wall('F', 7.5, 9, 4), back = H.normalize({ id: 'B', a: [0, 3], b: [4, 3], y: 4, n: [0, -1] });
  const all = [A, up, up2, side, far, back];
  assert.strictEqual(H.hopTarget(all, A, 2, 'up').hold, up, '上は近い方（1.5 m）');
  assert.strictEqual(H.hopTarget([A, up2], A, 2, 'up'), null, '2.2 m 上は届かない');
  assert.strictEqual(H.hopTarget(all, A, .5, 'up'), null, '横にずれた所の上には跳ばない');
  const r = H.hopTarget(all, A, 3.8, 'right');
  assert.ok(r && r.hold === side && r.s < .4, '右 1.7 m 先の取っ手（0.3 m 高い）へ、近い端をつかむ');
  assert.strictEqual(H.hopTarget(all, A, 2, 'right'), null, '3.5 m 先は遠い');
  assert.strictEqual(H.hopTarget(all, A, 2, 'left'), null, '左には無い');
  const l = H.hopTarget(all, side, .3, 'left');
  assert.ok(l && l.hold === A && l.s > 3.5, '左へ戻る');
  assert.strictEqual(H.hopTarget([A, up], up, 2, 'down').hold, A, '下へ降りる');
  assert.strictEqual(H.hopTarget([A, back], A, 2, 'up'), null, '向かいの壁（反対向き）へは跳び上がらない');
}
// 4) 続き：端どうしが 0.45 m 以内・同じ高さ・同じ向き
{
  const B = wall('B2', 4.3, 7, 4), C = wall('C', 4.3, 7, 4.5);
  assert.strictEqual(H.continuation([A, B], A, 1).hold, B);
  assert.strictEqual(H.continuation([A, C], A, 1), null, '高さが違えば続かない（跳ぶ）');
  assert.strictEqual(H.continuation([A, B], A, -1), null);
}
// 5) 倒した向き
{
  const it = H.intent(A, 0, -1);
  assert.ok(near(it.into, 1) && near(it.along, 0), '壁へ倒す＝上');
  const s = H.intent(A, 1, 0); assert.ok(near(s.along, 1));
  const b = H.intent(A, 0, 1); assert.ok(near(b.away, 1), '壁から離れる＝後ろ');
}
// 6) 跳び移りの弧：始めと終わりが合う・途中は上へ膨らむ
{
  const f = { x: 0, y: 2, z: .34 }, t = { x: 0, y: 3.5, z: .34 };
  const p0 = H.hopPoint(f, t, 0), p1 = H.hopPoint(f, t, 1), pm = H.hopPoint(f, t, .5);
  assert.ok(near(p0.y, 2) && near(p1.y, 3.5) && pm.y > 2.75);
  assert.ok(H.hopSeconds(f, t) > .3 && H.hopSeconds(f, t) < .5);
}
console.log('ledge-hang: ok');
