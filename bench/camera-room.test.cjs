// カメラの居場所の計算（camera-room.js、docs/TRAP_SPOTS_2026-12-29.md の 4 章）。node bench/camera-room.test.cjs
const assert = require('node:assert/strict'), { ROOM, PLACES, thin, make } = require('../camera-room.js');
const box = (x, y, z) => ({ minX: 0, minY: 0, minZ: 0, maxX: x, maxY: y, maxZ: z }), dt = 1 / 60;
// 細い物だけを通す：柱・手すり・梁は通す。板・薄い壁・箱は通さない
assert.ok(thin(box(.3, 7, .3)) && thin(box(5, .3, .3)) && thin(box(.4, .2, 6)));
assert.ok(!thin(box(.2, 4, 8)) && !thin(box(3, .3, 3)) && !thin(box(1, 1, 1)) && !thin(box(.5, 7, .5)));
// 空いていれば、今までの置き方のまま
{ const l = make(); for (let i = 0; i < 120; i++) l.plan(dt, () => 3.4); assert.equal(l.side, 1); assert.equal(l.lift, 0); }
// 右肩の側が壁：反対の肩へ逃げ、空いたら元へ戻る（すぐには戻さない）
{ const l = make(); for (let i = 0; i < 60; i++) l.plan(dt, side => side > 0 ? .8 : 3.4); assert.ok(l.side <= -.15, '肩を替える ' + l.side); assert.ok(l.lift < .05, '見下ろさない ' + l.lift);
  const was = l.side; for (let i = 0; i < 12; i++) l.plan(dt, () => 3.4); assert.ok(Math.abs(l.side - was) < .1, '0.2 秒では戻さない'); for (let i = 0; i < 90; i++) l.plan(dt, () => 3.4); assert.ok(l.side > .98, '戻る ' + l.side); }
// 後ろが壁：おまかせの人だけ見下ろす。マウス視点では向きを変えない
{ const back = (side, lift) => lift > .4 ? 2.8 : .7, a = make(), b = make(); for (let i = 0; i < 60; i++) { a.plan(dt, back, { canLift: true }); b.plan(dt, back, { canLift: false }); } assert.ok(a.lift > .4, '見下ろす ' + a.lift); assert.equal(b.lift, 0); }
// どこも空いていないなら動かさない・別の処理が持っている間は元へ
{ const l = make(); for (let i = 0; i < 60; i++) l.plan(dt, () => .6); assert.equal(l.side, 1); assert.equal(l.lift, 0);
  for (let i = 0; i < 60; i++) l.plan(dt, side => side > 0 ? .8 : 3.4); for (let i = 0; i < 90; i++) l.plan(dt, () => .5, { free: false }); assert.ok(l.side > .98); }
// 寄る：約 0.15 秒かけて。壁の向こうにいる長さ（cut）だけ手前を描かない。遠すぎる分はその場で
{ const l = make(); l.reach(3.4, dt); let n = 0, last = 3.4; while (l.far > 1.21 && n < 60) { const at = l.reach(1.2, dt); assert.ok(at <= last && last - at < .62, '1 コマで寄る ' + (last - at)); assert.ok(Math.abs(l.cut - (at - 1.2)) < 1e-6); last = at; n++; } assert.ok(n * dt > .08 && n * dt < .3, n + ' コマ'); l.reach(1.2, dt); assert.equal(l.cut, 0);
  const g = make(); g.reach(6, dt); assert.ok(g.reach(.5, dt) <= .5 + ROOM.cutMax); }
// 離れる：0.09 秒空き続けたら 2.1 m まで速く（体が見える）、その先はゆっくり。一瞬だけ空いた所では動かない
{ const l = make(); l.reach(.6, dt); for (let i = 0; i < 4; i++) l.reach(3.4, dt); assert.equal(l.far, .6); l.reach(.6, dt); let n = 0; while (l.far < ROOM.near && n < 60) { l.reach(3.4, dt); n++; } assert.ok(n * dt < .25, '体が見えるまで ' + n * dt); let m = 0; while (l.far < 3.39 && m < 200) { const was = l.far; l.reach(3.4, dt); assert.ok(l.far - was < ROOM.slow * dt + .02); m++; } assert.ok(m * dt > .2 && m * dt < 1); }
assert.equal(PLACES[0].side, 1); assert.equal(PLACES[0].lift, 0); assert.ok(ROOM.hide < ROOM.show && ROOM.show < ROOM.near);
console.log('PASS camera-room');
