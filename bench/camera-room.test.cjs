// カメラの居場所の計算（camera-room.js、docs/TRAP_SPOTS_2026-12-29.md の 4 章）。node bench/camera-room.test.cjs
const assert = require('node:assert/strict'), { ROOM, PLACES, thin, make, wall, enter, nearMax, stay, cutBack, start } = require('../camera-room.js');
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
// ⑤ 後ろが壁：寄らずに、壁の向こうに居たまま壁を描かない
{ const W = { minX: -5, maxX: 5, minY: 0, maxY: 5, minZ: 1, maxZ: 6 }, eye = { x: 0, y: 1.6, z: 0 }, feet = { x: 0, y: 0, z: 0 }, right = { x: 1, y: 0, z: 0 }, view = { x: 0, y: 0, z: -1 }, dir = { x: 0, y: 0, z: 1 }, half = 35 * Math.PI / 180;
  // 壁＝横の面から入る、頭より高い箱だけ（床・頭より低い物・中に居る箱は違う）
  assert.ok(wall(W, eye)); assert.ok(!wall({ ...W, maxY: 1.2 }, eye)); assert.ok(!wall({ minX: -5, maxX: 5, minY: -1, maxY: 0, minZ: -5, maxZ: 5 }, eye)); assert.ok(!wall({ minX: -5, maxX: 5, minY: 2.4, maxY: 3, minZ: -5, maxZ: 5 }, eye)); assert.ok(!wall(null, eye));
  assert.equal(enter(W, 0, 1, 0, 0, 0, 1, 9), 1); assert.equal(enter(W, 0, 1, 0, 0, 0, 1, .9), -1); assert.equal(enter(W, 0, 1, 2, 0, 0, 1, 9), 0); assert.equal(enter(W, 0, 6, 0, 0, 0, 1, 9), -1); assert.ok(Math.abs(enter(W, 0, 1, 0, .6, 0, .8, 9) - 1.25) < 1e-9);
  // 画面の下の端が床に当たる所より手前は描かなくてよい：高さ 1.6 m・水平・縦 70° なら 2.28 m。見上げて床が映らなければ、いくらでも
  assert.ok(Math.abs(nearMax(1.6, 0, half) - 1.6 / Math.tan(half)) < 1e-9); assert.ok(nearMax(2, .3, half) < nearMax(2, 0, half)); assert.equal(nearMax(1.6, -half, half), 99);
  const ask = (extra = {}, boxes = [W]) => stay({ from: eye, dir, want: .7, len: 3.36, view, right, half, feet, box: W, near: () => boxes, ...extra });
  const far = ask(); assert.ok(far > 2.4 && far <= ROOM.through, '壁の向こうに居る ' + far); const back = cutBack({ from: eye, dir, want: .7, box: W }); assert.ok(back >= ROOM.body && back < 1, '壁より手前から描く ' + back); assert.ok((far - back) <= nearMax(1.6, 0, half) + 1e-6, '画面の下に床の無い帯が出ない');
  // 間に別の壁が挟まるなら寄る。左右のどちらかがふさがるだけでも寄る。細い柱は構わない
  assert.equal(ask({}, [W, { minX: -.4, maxX: .4, minY: 0, maxY: 3, minZ: .4, maxZ: .6 }]), 0); assert.equal(ask({}, [W, { minX: .3, maxX: 3, minY: 0, maxY: 3, minZ: .5, maxZ: .7 }]), 0); assert.ok(ask({}, [W, { minX: -.1, maxX: .1, minY: 0, maxY: 3, minZ: .4, maxZ: .6 }]) > 0);
  // どの見下ろし・見上げでも、描き始める所は床の見える範囲より手前
  for (let a = -.5; a < 1.3; a += .1) { const v = { x: 0, y: -Math.sin(a), z: -Math.cos(a) }, d = { x: 0, y: Math.sin(a), z: Math.cos(a) }, w = .9 / Math.max(.3, Math.cos(a)), n = ask({ view: v, dir: d, want: w }); if (n) { const b = cutBack({ from: eye, dir: d, want: w, box: W }); assert.ok(n - b <= nearMax(1.6 + d.y * n, a, half) + .02, `床の無い帯 ${a.toFixed(1)} ${n} ${b}`); } }
  // 居てよい間は寄らない・だめになったら約 0.15 秒で寄る・一瞬（0.12 秒まで）見えなくなっただけでは寄らない
  const l = make(); l.reach(3.36, dt); for (let i = 0; i < 30; i++) l.reach(.7, dt, 2.8); assert.ok(Math.abs(l.far - 2.8) < .02 && Math.abs(l.cut - 2.1) < .02, '居たまま ' + l.far); for (let i = 0; i < 20; i++) l.reach(.7, dt, 0); assert.ok(l.far < .75);
  const h = make(); h.hold(2.8, dt); for (let i = 0; i < 6; i++) h.hold(0, dt); assert.equal(h.held, 2.8); for (let i = 0; i < 4; i++) h.hold(0, dt); assert.equal(h.held, 0);
  // 見通しの線：壁の向こうに居る間は、描き始める所から。ふだんはカメラの場所から
  const e = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 2.8, 1], cam = near => ({ near, position: { x: 0, y: 1.6, z: 2.8 }, matrixWorld: { elements: e } });
  assert.equal(start(cam(.05), { x: 0, y: 1, z: -9 }).z, 2.8); const p = start(cam(2), { x: 0, y: 1.6, z: -9 }); assert.ok(Math.abs(p.z - .8) < 1e-9); assert.ok(Math.abs(start(cam(2), { x: 0, y: 0, z: -1 }, true).z - .8) < 1e-9); assert.equal(start(cam(2), { x: 0, y: 1.6, z: 1.5 }).z, 2.8);
  const r = make(); r.reset(1.4); assert.equal(r.far, 1.4); }
assert.equal(PLACES[0].side, 1); assert.equal(PLACES[0].lift, 0); assert.ok(ROOM.hide < ROOM.show && ROOM.show < ROOM.near);
console.log('PASS camera-room');
