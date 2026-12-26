// 追手の足元の確かめ（zombie-footing.js、docs/ZOMBIE_FOOTING_2026-12-21.md）の決まり。
const assert = require('node:assert/strict'), F = require('../zombie-footing.js'), K = F.FOOTING;
const nav = { E: [{ kind: 0 }, { kind: 1 }, { kind: 2 }, { kind: 7 }] };
// 1) すき間：5 cm・12 cm は床の続き、0.3 m のすき間と本当の縁は今までどおり止まる
const gap = (a, b) => x => x <= a || x >= b, from = { x: 0, z: 0 };
for (const x of [.251, .27, .29]) assert.ok(F.seam(gap(.25, .30), from, x, 0), '5 cm のすき間は渡る');
for (const x of [.26, .3, .36]) assert.ok(F.seam(gap(.25, .37), from, x, 0), '12 cm のすき間は渡る');
for (const x of [.26, .4, .54]) assert.ok(!F.seam(gap(.25, .55), from, x, 0), '30 cm のすき間は縁');
for (const x of [.251, .3, .5]) assert.ok(!F.seam(v => v <= .25, from, x, 0), '先に床が無ければ縁');
assert.ok(!F.seam(() => true, from, 0, 0), '動いていなければ見ない');
assert.ok(F.seam((x, z) => z <= -.3 || z >= -.25, from, 0, -.27), '向きが逆でも同じ');
// 2) 深さ：降りる・登る辺に乗っている間だけ 7 m
assert.equal(F.depth({ edge: -1 }, nav), 6.2); assert.equal(F.depth({ edge: 0 }, nav), 6.2); assert.equal(F.depth({ edge: 3 }, nav), 6.2);
assert.equal(F.depth({ edge: 1 }, nav), 7); assert.equal(F.depth({ edge: 2 }, nav), 7);
// 3) 通れない辺は 0.25 秒で閉じる。歩きの辺・止められていない追手は触らない
const shut = [], jam = (e, t) => shut.push([e, t]);
let z = { edge: 2, guardT: .3, navT: 1 }; assert.ok(F.giveUp(z, nav, 100, jam)); assert.deepEqual(shut, [[2, 100 + K.jam]]); assert.deepEqual([z.edge, z.navT, z.guardT], [-1, 0, 0]);
for (const o of [{ edge: 2, guardT: .2 }, { edge: 0, guardT: 1 }, { edge: -1, guardT: 1 }, { edge: 1 }]) assert.ok(!F.giveUp(o, nav, 100, jam)); assert.equal(shut.length, 1);
// 4) 腕を伸ばすのは、相手が近くて走っていないときだけ
const me = { reach: true, pos: { x: 0, y: 0, z: 0 } };
assert.ok(F.reaching(me, { x: 2, y: 1, z: 0 }, 1)); assert.ok(!F.reaching(me, { x: 20, y: 0, z: 0 }, 1)); assert.ok(!F.reaching(me, { x: 2, y: 0, z: 0 }, 6));
assert.ok(!F.reaching(me, { x: 1, y: 8, z: 0 }, 1)); assert.ok(!F.reaching({ ...me, reach: false }, { x: 1, y: 0, z: 0 }, 0));
globalThis.skyDecoy = { targetFor: () => ({ x: 1, y: 0, z: 0 }) }; assert.ok(F.reaching(me, { x: 20, y: 0, z: 0 }, 0), '分身へは伸ばす'); delete globalThis.skyDecoy;
// 5) 深く降りる登りの動きは飛び降りに。上り・小さい段はそのまま
z = { act: { sy: 11.9, ty: 6.4, dur: .8 } }; assert.ok(F.jumpDown(z, 20)); assert.equal(z.act.kind, 'jumpdown'); assert.ok(z.act.dur > 1 && z.act.dur < 1.1);
z = { act: { sy: 0, ty: 3, dur: 1 } }; assert.ok(!F.jumpDown(z, 20)); assert.equal(z.act.kind, undefined); assert.ok(!F.jumpDown({ act: { sy: 1, ty: 0, dur: 1 } }, 20)); assert.ok(!F.jumpDown({ act: null }, 20));
// 6) 角：壁の向こうが見える所へ回り込む・進めない道は 0.5 秒で閉じる・進んでいれば何もしない
const wall = { x0: 1, x1: 1.1, z0: -9, z1: .5 }, clear = (a, b) => { for (let i = 0; i <= 60; i++) { const x = a.x + (b.x - a.x) * i / 60, y = a.z + (b.z - a.z) * i / 60; if (x > wall.x0 - .3 && x < wall.x1 + .3 && y > wall.z0 - .3 && y < wall.z1 + .3) return false; } return true; };
const goal = { x: 3.5, y: 0, z: 0 }, way = F.around({ x: .6, y: 0, z: .3 }, goal, clear); assert.ok(way && clear({ x: .6, z: .3 }, way) && clear(way, goal), '角の先が見える点'); assert.equal(F.around({ x: 0, y: 0, z: -5 }, goal, () => false), null);
let e = { pos: { x: .6, y: 0, z: .3 }, blocked: true, sideT: 1, stuckT: 1 }, closed = 0; const step = (t, g = goal, c = clear) => F.corner(e, g, t, c, () => closed++);
assert.equal(step(10), null); assert.equal(step(10.05), null, '触れただけでは動かさない'); const p = step(10.2); assert.ok(p); assert.equal(e.sideT, 0); assert.equal(step(10.3), p, '着くまで同じ点'); e.pos.x = p.x; e.pos.z = p.z; e.blocked = false; assert.equal(step(10.4), null, '着いたらいつもの行き先'); assert.equal(closed, 0);
e = { pos: { x: 0, y: 0, z: 0 }, blocked: true }; for (let t = 20; t < 20.7; t += .05) step(t, { x: 1, y: .36, z: 0 }, () => true); assert.equal(closed, 1, '進めない道は閉じる');
closed = 0; e = { pos: { x: 0, y: 0, z: 0 }, blocked: true }; for (let t = 30; t < 33; t += .05) { e.pos.x += .06; step(t, { x: 9, y: 0, z: 0 }, () => true); } assert.equal(closed, 0, '壁をこすって進んでいるときは閉じない');
const stair = (x, z, y) => { let t = null; for (let k = 0; k <= 9; k++) if (x + .3 > k * .3 && k * .3 <= y) t = k * .3; return x < 5 ? t : null; };
assert.ok(F.climbable({ x: 0, y: 0, z: 0 }, { x: 1, y: 1.2, z: 0 }, () => true, stair), '段は歩いて上がれる'); assert.ok(!F.climbable({ x: 0, y: 0, z: 0 }, { x: 1, y: 1.2, z: 0 }, () => false, stair), '体が入らなければ上がれない');
assert.ok(!F.climbable({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, () => true, () => null), '床が無ければ歩けない');
assert.equal(F.waits, false, '待ち伏せの番は棒立ちしない');
// 8) 点の無いくぼみ：0.5 秒進めなければ、見える一番近い点へ戻る。点の上にいる・動いている追手には働かない
const spots = [{ x: 1, y: 0, z: 0 }, { x: -4, y: 0, z: 0 }, { x: -2, y: 2, z: 0 }], seen = (a, b) => b.x < 0;
let w = { node: -1, pos: { x: 0, y: 0, z: 0 } };
assert.equal(F.wayBack(w, spots, 50, seen), null); assert.equal(F.wayBack(w, spots, 50.3, seen), null, 'すぐには動かさない');
assert.deepEqual(F.wayBack(w, spots, 50.6, seen), { x: -4, y: .003, z: 0 }, '壁の向こう・段違いの点は選ばない'); w.pos.x = -2; assert.ok(F.wayBack(w, spots, 51, seen), '着くまで同じ点');
w.node = 3; assert.equal(F.wayBack(w, spots, 51.1, seen), null, '点に乗ったら、いつもの追い方');
// 溝（z = 0 の細い道、西の端 x <= -5 で開ける）の外の点へは、曲がり角を先に通る
w = { node: -1, pos: { x: 0, y: 0, z: 0 } }; const trench = (a, b) => a.z === b.z && a.z === 0 || Math.max(a.x, b.x) <= -5, out1 = [{ x: -5, y: 0, z: 1 }];
F.wayBack(w, out1, 70, trench); assert.deepEqual(F.wayBack(w, out1, 70.6, trench), { x: -5, y: 0, z: 0 }); w.pos.x = -4.95; assert.deepEqual(F.wayBack(w, out1, 71.5, trench), { x: -5, y: .003, z: 1 });
w = { node: -1, pos: { x: 0, y: 0, z: 0 } }; for (let t = 60; t < 63; t += .05) { w.pos.x += .06; assert.equal(F.wayBack(w, spots, t, seen), null, '進んでいる間は触らない'); }
// 3 ページとも同じ差し込み
const fs = require('node:fs'), path = require('node:path');
for (const f of ['index.html', 'canyon.html', 'temple.html']) { const s = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  for (const k of ['zombie-footing.js?v=', 'skyZombieRouting?.wayBack?.(this)', 'if(oe(p.x,p.y+.03,p.z,.3,1.77)&&window.skyChallenge.spawnAllowed(p)', 'F.depth(this,lt)', 'F.seam(f,this.pos,x,y)', 'skyZombieFooting?.giveUp(', 'skyZombieFooting?.jumpDown(', 'skyZombieFooting.reaching(', 'skyZombieFooting?.waits===!1']) assert.equal(s.split(k).length, 2, `${f}: ${k}`); }
// 12/26：道を閉じる印の入れ物は、ページごとに名前が違う（旧市街 pathJamEdges・寺と入門 flankJamEdges）。無い名前を呼ぶと、追手が止まるたびにゲームのコマが途中で止まる
for (const f of ['index.html', 'canyon.html', 'temple.html']) { const s = fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), used = new Set([...s.matchAll(/(\w+JamEdges)\.add/g)].map(m => m[1])); assert.ok(used.size, f); for (const n of used) assert.ok(new RegExp('\\b' + n + '=new Set').test(s), f + ' に ' + n + ' が無い'); }
console.log('PASS zombie footing: seams are floor, real ledges are not; deep drops, impassable edges, reaching pose, corners, no waiting guards');
