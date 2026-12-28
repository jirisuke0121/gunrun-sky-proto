// カメラの居場所の計算（camera-room.js、docs/TRAP_SPOTS_2026-12-29.md の 4 章）。node bench/camera-room.test.cjs
const assert = require('node:assert/strict'), { ROOM, PLACES, FLAT, thin, make, wall, enter, nearMax, stay, cutShare, cutBack, inner, faces, start } = require('../camera-room.js');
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
  // 間に頭より低い物（木箱）が挟まるなら寄る。左右のどちらかがふさがるだけでも寄る。細い柱は構わない。頭より高い壁なら、それも描かずに居る
  assert.equal(ask({}, [W, { minX: -.4, maxX: .4, minY: 0, maxY: 1.2, minZ: .4, maxZ: .6 }]), 0); assert.equal(ask({}, [W, { minX: .3, maxX: 3, minY: 0, maxY: 1.2, minZ: .5, maxZ: .7 }]), 0); assert.ok(ask({}, [W, { minX: -.1, maxX: .1, minY: 0, maxY: 3, minZ: .4, maxZ: .6 }]) > 0);
  assert.ok(ask({}, [W, { minX: -.4, maxX: .4, minY: 0, maxY: 3, minZ: .4, maxZ: .6 }]) > 2.4);
  // 背中が壁にぴったり（体の真ん中から 0.33 m）：壁の面の手前から描く。寄らない。見下ろしていても、足元まで壁に隠れない。角で、線をふさいだ箱と背中の壁が別でも同じ
  { const P = { ...W, minZ: .33 }, cut = (o = {}) => cutBack({ from: eye, dir, want: .1, box: P, feet, view, right, near: () => [P], ...o }); assert.ok(cut() > ROOM.nape - 1e-9 && cut() < .3, '壁の手前から ' + cut()); assert.ok(ask({ want: .1, box: P }, [P]) > 2.4, '寄らない');
    const v = { x: 0, y: -Math.sin(.3), z: -Math.cos(.3) }, d = { x: 0, y: Math.sin(.3), z: Math.cos(.3) }; assert.ok(cut({ view: v, dir: d }) <= cut() + 1e-9); assert.ok(ask({ want: .1, box: P, view: v, dir: d }, [P]) > ROOM.least);
    const side = { ...W, minX: .4, maxX: 9, minZ: -9, maxZ: .32 }; assert.ok(cut({ box: side, near: () => [side, P] }) < .3, '角');
    // 横に並ぶ家（面が視線と平行）では、人の後ろ 0.5 m までそのまま描く
    const L = { ...W, minX: .4, maxX: 9, minZ: -9, maxZ: 9 }, s = { x: .28, y: 0, z: .96 }; assert.ok(cutBack({ from: eye, dir: s, want: 1, box: L, feet, view, right, near: () => [L] }) >= ROOM.body, '横の家'); }
  // どの見下ろし・見上げでも、描き始める所は床の見える範囲より手前
  for (let a = -.5; a < 1.3; a += .1) { const v = { x: 0, y: -Math.sin(a), z: -Math.cos(a) }, d = { x: 0, y: Math.sin(a), z: Math.cos(a) }, w = .9 / Math.max(.3, Math.cos(a)), n = ask({ view: v, dir: d, want: w }); if (n) { const b = cutBack({ from: eye, dir: d, want: w, box: W }); assert.ok(n - b <= nearMax(1.6 + d.y * n, a, half) + .02, `床の無い帯 ${a.toFixed(1)} ${n} ${b}`); } }
  // 居てよい間は寄らない・だめになったら約 0.15 秒で寄る・一瞬（0.12 秒まで）見えなくなっただけでは寄らない
  const l = make(); l.reach(3.36, dt); for (let i = 0; i < 30; i++) l.reach(.7, dt, 2.8); assert.ok(Math.abs(l.far - 2.8) < .02 && Math.abs(l.cut - 2.1) < .02, '居たまま ' + l.far); for (let i = 0; i < 20; i++) l.reach(.7, dt, 0); assert.ok(l.far < .75);
  const h = make(); h.hold(2.8, dt); for (let i = 0; i < 6; i++) h.hold(0, dt); assert.equal(h.held, 2.8); for (let i = 0; i < 4; i++) h.hold(0, dt); assert.equal(h.held, 0);
  // 見通しの線：壁の向こうに居る間は、描き始める所から。ふだんはカメラの場所から
  const e = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 2.8, 1], cam = near => ({ near, position: { x: 0, y: 1.6, z: 2.8 }, matrixWorld: { elements: e } });
  assert.equal(start(cam(.05), { x: 0, y: 1, z: -9 }).z, 2.8); const p = start(cam(2), { x: 0, y: 1.6, z: -9 }); assert.ok(Math.abs(p.z - .8) < 1e-9); assert.ok(Math.abs(start(cam(2), { x: 0, y: 0, z: -1 }, true).z - .8) < 1e-9); assert.equal(start(cam(2), { x: 0, y: 1.6, z: 1.5 }).z, 2.8);
  const r = make(); r.reset(1.4); assert.equal(r.far, 1.4); }
// ⑥ 家の横を走る：肩の側を替えれば何も消さずに済むなら、壁の向こうに居るより先にそうする（家が消えて、向こうの空・床が見えていた）
{ const l = make(), side = [], through = () => 3; for (let i = 0; i < 40; i++) { const got = l.plan(dt, s => s > 0 ? 1 : 3.3, { through }); side.push(got.side); } assert.ok(side[4] === 1, 'ふさがってすぐ（0.1 秒まで）は動かさない'); assert.ok(side[39] < -.1, '肩を替える ' + side[39]);
  // 一瞬だけふさがる角では、肩を替えない。どちらの肩もふさがる（後ろが壁）なら、動かさずに壁の向こうに居る
  const m = make(); for (let i = 0; i < 90; i++) m.plan(dt, s => s > 0 && i % 30 < 5 ? 1 : 3.3, { through }); assert.ok(m.side === 1, '一瞬の角 ' + m.side);
  const w = make(); for (let i = 0; i < 60; i++) { w.plan(dt, () => 1, { through }); w.reach(1, dt, 3); } assert.equal(w.side, 1); assert.ok(w.far > 2.9);
  // 壁の向こうに居る間に、肩を替えれば何も消さずに済むようになったら、少し待ってから替える
  for (let i = 0; i < 4; i++) { w.plan(dt, s => s > 0 ? 1 : 3.3, { through }); w.reach(1, dt, 3); } assert.equal(w.side, 1); for (let i = 0; i < 40; i++) { w.plan(dt, s => s > 0 ? 1 : 3.3, { through }); w.reach(3.3, dt, 0); } assert.ok(w.side < -.1); assert.ok(FLAT.length === ROOM.sides.length && FLAT.every(p => !p.lift)); }
// ⑦ せまい路地：両側の家まで切って描かなくなるので、切れる幅が少ない所まで寄る。後ろの壁だけなら遠いまま
{ const B = (x0, x1, z0, z1) => ({ minX: x0, maxX: x1, minY: 0, maxY: 5, minZ: z0, maxZ: z1, solid: true }), eye = { x: 0, y: 1.6, z: 0 }, feet = { x: 0, y: 0, z: 0 }, right = { x: 1, y: 0, z: 0 }, view = { x: 0, y: 0, z: -1 }, dir = { x: 0, y: 0, z: 1 }, half = 35 * Math.PI / 180, wide = 2.16;
  const S = B(-9, 9, 1.2, 6), ask = boxes => stay({ from: eye, dir, want: .9, len: 3.36, view, right, half, aspect: wide, feet, box: S, near: () => boxes }), open = ask([S]), alley = ask([S, B(-9, -1.4, -9, 1.2), B(1.4, 9, -9, 1.2)]); assert.ok(open > 2.8, '後ろの壁だけなら遠いまま ' + open); assert.ok(alley < open - .5 && alley >= ROOM.least, 'せまい路地では寄る ' + alley);
  assert.equal(cutShare(0, 1.6, 3, 2, view, right, half, wide, [B(-9, -1.4, -9, 1.2)]), .25); assert.equal(cutShare(0, 1.6, 3, 2, view, right, half, wide, [{ ...B(-9, 9, -9, 9), hidden: true }]), 0);
  // 描き始める面が家の中に入っている分だけ、その家の内側を暗く描く。人との間にある物（後ろの壁）は描かない・細い物・見えない物も描かない
  const cam = { near: 2, fov: 70, aspect: wide, position: { x: 0, y: 1.6, z: 2.6 }, matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1.6, 2.6, 1] } }, L = B(-9, -1.4, -9, .7), R = B(1.4, 9, -9, .7), back = B(-9, 9, .7, 6), chest = { x: 0, y: .95, z: 0 };
  assert.deepEqual(inner(cam, () => [L, R, back, { ...L, hidden: true }, B(-2, -1.7, 0, .3), B(-1, 1, -4, -3)], chest), [L, R]); assert.deepEqual(inner({ ...cam, near: .2 }, () => [L, R, back], chest), []);
  // 面はどれも外向き（内側から見たときだけ描かれる）・箱より少しだけ内側
  const to = new Float32Array(108), b = { minX: 1, maxX: 3, minY: 0, maxY: 4, minZ: -2, maxZ: 5 }; assert.equal(faces(to, 0, b), 108); const mid = [2, 2, 1.5]; for (let i = 0; i < 108; i += 9) { const p = k => [to[i + k * 3], to[i + k * 3 + 1], to[i + k * 3 + 2]], [u, v, w] = [p(0), p(1), p(2)], a = v.map((q, k) => q - u[k]), c = w.map((q, k) => q - u[k]), n = [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]]; assert.ok(n.reduce((s, q, k) => s + q * (u[k] - mid[k]), 0) > 0); assert.ok(u[0] > 1 && u[0] < 3 && u[1] > 0 && u[1] < 4); } }
assert.equal(PLACES[0].side, 1); assert.equal(PLACES[0].lift, 0); assert.ok(ROOM.hide < ROOM.show && ROOM.show < ROOM.near);
console.log('PASS camera-room');
