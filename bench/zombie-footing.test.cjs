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
// 3 ページとも同じ差し込み
const fs = require('node:fs'), path = require('node:path');
for (const f of ['index.html', 'canyon.html', 'temple.html']) { const s = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  for (const k of ['zombie-footing.js?v=', 'F.depth(this,lt)', 'F.seam(f,this.pos,x,y)', 'skyZombieFooting?.giveUp(', 'skyZombieFooting?.jumpDown(', 'skyZombieFooting.reaching(']) assert.equal(s.split(k).length, 2, `${f}: ${k}`); }
console.log('PASS zombie footing: seams are floor, real ledges are not; deep drops, impassable edges, reaching pose');
