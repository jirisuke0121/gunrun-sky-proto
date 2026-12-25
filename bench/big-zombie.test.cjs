// 大物の殴り飛ばし・ゾンビ投げの決まり（big-attack.js、docs/BIG_ZOMBIE_2026-12-25.md）。
const assert = require('node:assert/strict'), A = require('../big-attack.js');
const { PUNCH: P, THROW: T } = A;
// 当たるのは正面 ±60°・2.2 m だけ。yaw 0 は −z 向き。
const o = { x: 0, z: 0 };
assert.equal(A.inArc(o, 0, { x: 0, z: -2.1 }, P.reach, P.arc), true); assert.equal(A.inArc(o, 0, { x: 0, z: -2.3 }, P.reach, P.arc), false);
assert.equal(A.inArc(o, 0, { x: 0, z: 1.5 }, P.reach, P.arc), false, '背中側には当たらない');
assert.equal(A.inArc(o, 0, { x: 1.5 * Math.sin(1), z: -1.5 * Math.cos(1) }, P.reach, P.arc), true); assert.equal(A.inArc(o, 0, { x: 1.5 * Math.sin(1.2), z: -1.5 * Math.cos(1.2) }, P.reach, P.arc), false);
// 6 m/s でまっすぐ逃げる人には、足を止める構えの間に届かなくなる。
for (const v of [6, 9, 11]) assert.ok(P.start + 6 * P.windup - P.walk * (P.windup - P.red) - Math.max(0, v - P.walk) / 9 - P.lunge * P.red > P.reach + .1, '逃げる人に届かない ' + v);   // 9：エンジンの足の加減速（1/s）
// 合図の赤（0.15 秒）は構えの終わりにそのまま入る。
assert.ok(P.windup > .3 && P.windup <= .6 + .05, 'parry.js の windupMax の内'); assert.equal(P.red, .15);
// 弧：同じ高さで 0.7 秒・下の床ほど長い。
assert.ok(Math.abs(A.airTime(0) - .7) < .01); assert.ok(A.airTime(4) > A.airTime(0)); assert.ok(Math.abs(A.heightAt(A.airTime(0))) < 1e-9);
// 飛ぶ先。floorOf(x, z)：床の高さ。
const env = (floorOf, over = {}) => ({ floor: (x, z, top, down) => { const f = floorOf(x, z); return f == null || f > top || f < top - down ? null : f; }, free: () => true, node: () => true, crowd: () => 99, ...over });
const p = { x: 0, y: 5, z: 0 }, dir = { x: 1, z: 0 };
let f = A.planFlight(p, dir, env(() => 5)); assert.equal(f.d, 6); assert.equal(f.turn, 0); assert.equal(f.x, 6);
f = A.planFlight(p, dir, env(x => x > 3 ? null : 5)); assert.ok(f.x <= 3, '床の無い所（町の外）へは飛ばさない'); assert.ok(f.d >= 2);
f = A.planFlight(p, dir, env(x => x > 3 ? 1 : 5)); assert.equal(f.y, 1); assert.equal(f.d, 6); assert.ok(f.T > 1, '縁なら下の段へ落ちる');
f = A.planFlight(p, dir, env(x => x > 3 ? -4 : 5)); assert.notEqual(f && f.y, -4, '7 m より下へは落とさない');
f = A.planFlight(p, dir, env(() => 5, { node: x => x < 4 })); assert.ok(f.x < 4, '経路の点の無い所（追手の来ない所）へは飛ばさない');
f = A.planFlight(p, dir, env(() => 5, { free: x => x < 3.5 })); assert.ok(f.x < 3.5, '壁の手前で着く');
f = A.planFlight(p, dir, env(() => 5, { crowd: (x, y, z) => Math.hypot(x - 6, z) })); assert.ok(Math.hypot(f.x - 6, f.z) > 1, '追手のそばは避ける');
assert.equal(A.planFlight(p, dir, env(() => null)), null, '飛ばせる床が無ければ null（今までの噛まれ方）');
// 投げ込む床：人から 1.6〜4.5 m・同じ高さ・弧が空いている所。
const from = { x: 0, y: 0, z: 0 }, at = { x: 10, y: 3, z: 0 }, nodes = [{ x: 9.5, y: 3, z: 0 }, { x: 7.4, y: 3, z: 0 }, { x: 7.4, y: 0, z: 0 }, { x: 12.6, y: 3, z: 0 }, { x: 16, y: 3, z: 0 }];
assert.deepEqual(A.pickSpot(nodes, from, at, () => true), nodes[1], '近すぎ・段違い・遠すぎは選ばない'); assert.deepEqual(A.pickSpot(nodes, from, at, (_, n) => n !== nodes[1]), nodes[3]);
assert.equal(A.pickSpot(nodes, from, at, () => false), null); assert.ok(A.throwTime(from, nodes[3]) >= T.minT); assert.ok(A.throwArc(from, at) > T.arc);
assert.ok(T.hold >= .8, '投げる前に見える長さ');
// 姿勢：どの段も 0〜1 の重みで、終わりは 0 へ戻る。数は全部まとも。
for (const [mode, dur] of [['wind', P.windup], ['follow', P.follow], ['dodged', P.dodged], ['lift', T.hold], ['toss', .55], ['drag', T.back / T.walk], ['land', T.stun]]) for (let t = 0; t <= dur + 1e-9; t += dur / 20) {
  const q = A.poseAt(mode, { t, dur, left: P.windup - t, lead: .3 }); assert.ok(q.w >= 0 && q.w <= 1, mode); for (const k in q.pose) assert.ok(Number.isFinite(q.pose[k]), mode + ' ' + k);
}
for (const [mode, dur] of [['follow', P.follow], ['dodged', P.dodged], ['toss', .55], ['land', T.stun]]) assert.ok(A.poseAt(mode, { t: dur, dur }).w < .01, mode + ' は立ち姿へ戻る');
assert.equal(A.poseAt(null, {}), null);
assert.ok(A.POSE.draw.hLx < .35 && A.POSE.draw.hLs < 0, '構えの左の拳は胸の前（前へ伸ばすと、当たる前に人の顔へ届く）');
console.log('PASS big zombie: 当たる範囲・逃げる人に届かない・飛ぶ先（床・壁・町の外・下の段）・投げ込む床・姿勢');
