// SR (sniper.js) pure parts: who the scope picks, who it moves to, what one round does, who the body sweeps.
// docs/SNIPER_2026-12-11.md
const assert = require('node:assert/strict');
const S = require('../sniper.js');
const z = (x, y, zz, extra = {}) => ({ pos: { x, y, z: zz }, h: 1.8, r: .3, hp: 8, dead: false, spawnT: 0, ...extra });
const eye = { x: 0, y: 1.6, z: 0 };
const open = () => true;
const ahead = { yaw: 0, pitch: 0 }; // looking toward -z

// candidates: range, alive, spawned, line of sight
{
  const list = S.candidates([z(0, 0, -10), z(0, 0, -95), z(0, 0, -20, { dead: true }), z(0, 0, -30, { spawnT: .5 }), z(0, 0, -40, { stalker: true })], eye, open);
  assert.equal(list.length, 1, 'only the live, spawned, in-range one');
  const blocked = S.candidates([z(0, 0, -10)], eye, () => false);
  assert.equal(blocked.length, 0, 'a wall in the way hides it');
}
// pickTarget: centre of view first (even when farther), else the nearest, else null
{
  const far = z(0, 0, -60), nearSide = z(8, 0, -2);
  const list = S.candidates([far, nearSide], eye, open);
  assert.equal(S.pickTarget(list, eye, ahead).enemy, far, 'the one in the middle of the screen, not the nearest');
  const behind = z(0, 0, 6), behind2 = z(0, 0, 12);
  assert.equal(S.pickTarget(S.candidates([behind2, behind], eye, open), eye, ahead).enemy, behind, 'none in the cone: the nearest');
  assert.equal(S.pickTarget([], eye, ahead), null);
  assert.ok(S.SNIPER.range > 25, 'reaches past the 25 m of the other guns');
}
// switchTarget: to the side asked, the closest in angle, within 60 degrees
{
  const mid = z(0, 0, -30), right1 = z(6, 0, -30), right2 = z(14, 0, -30), left = z(-5, 0, -30), wide = z(30, 0, 8);
  const list = S.candidates([mid, right1, right2, left, wide], eye, open);
  const cur = list.find(c => c.enemy === mid);
  assert.equal(S.switchTarget(list, eye, cur, 1).enemy, right1, 'right: the next one to the right');
  assert.equal(S.switchTarget(list, eye, cur, -1).enemy, left, 'left: the next one to the left');
  const edge = list.find(c => c.enemy === right2);
  assert.equal(S.switchTarget(list, eye, edge, 1), null, 'nothing more to the right within 60 degrees');
}
// damageFor: one round kills an ordinary zombie (any health), a boss takes 30% and a heavy flinch
{
  for (const hp of [4, 8, 12, 24]) { const d = S.damageFor(z(0, 0, 0, { hp })); assert.ok(d.kill && d.damage > hp); }
  const boss = S.damageFor(z(0, 0, 0, { boss: true, hp: 60, maxHp: 60 }));
  assert.equal(boss.kill, false); assert.ok(Math.abs(boss.damage - 18) < 1e-9);
  assert.ok(boss.stun >= 1 && boss.push >= 8.5, 'counts as a heavy hit in boss-zombie.js reaction()');
  assert.ok(boss.damage < 60 && boss.damage * 3 < 60, 'up to three rounds do not kill a boss (4 do: 12/12 mag 5)');
  assert.equal(S.SNIPER.mag, 5); assert.equal(S.SNIPER.cap, 8);
}
// sweepTargets: on the line, in order, at most three, same floor only
{
  const hit = z(0, 0, -20), a = z(0, 0, -22), b = z(.6, 0, -24), c = z(0, 0, -25), d = z(0, 0, -25.5), off = z(3, 0, -23), up = z(0, 4, -22), back = z(0, 0, -18);
  const out = S.sweepTargets([hit, a, b, c, d, off, up, back], hit, hit.pos, { x: 0, z: -1 });
  assert.deepEqual(out.map(o => o.enemy), [a, b, c], 'the first three behind it, on its floor and its line');
}
// catchable: climbing / leaping / hanging
assert.ok(S.catchable(z(0, 0, 0, { act: { kind: 'ladder' } })));
assert.ok(S.catchable(z(0, 0, 0, { act: { kind: 'leap' } })));
assert.ok(!S.catchable(z(0, 0, 0, { act: null })));
assert.ok(!S.catchable(z(0, 0, 0, { act: { kind: 'descent' } })));
// 12/12 nearFirst: a chaser within 6 m (horizontal) beats the centre of the screen; otherwise the usual pick
{
  const far = z(0, 0, -40), near = z(4, 0, 3), nearer = z(-2, 0, 2.5), out = z(0, 0, 7);
  assert.equal(S.nearFirst(S.candidates([far, near, nearer], eye, open), eye, ahead).enemy, nearer, 'the nearest within 6 m, even behind');
  assert.equal(S.nearFirst(S.candidates([far, out], eye, open), eye, ahead).enemy, far, 'none within 6 m: centre of the screen');
  assert.equal(S.nearFirst([], eye, ahead), null);
}
// 12/12 guard: warn within 5 m, leave within 2 m; the locked target may come close until it starts to bite
{
  const me = { x: 0, y: 0, z: 0 };
  assert.deepEqual([S.guard([z(0, 0, 6)], me, null, true).warn, S.guard([z(0, 0, 4.5)], me, null, true).warn], [false, true]);
  const close = z(1.5, 0, 0);
  assert.equal(S.guard([close], me, null, true).leave, true, 'someone else at 1.5 m: leave');
  assert.equal(S.guard([close], me, close, true).leave, false, 'the locked target at 1.5 m: still shootable');
  assert.equal(S.guard([z(1.5, 0, 0, { atkT: .2 })], me, null, true).leave, true);
  const biting = z(1.5, 0, 0, { atkT: .2 });
  assert.equal(S.guard([biting], me, biting, true).leave, true, 'the target starts its bite: leave');
  assert.equal(S.guard([close], me, close, false).leave, true, 'not armed (after the shot): leave');
  assert.equal(S.guard([z(1, 3, 0)], me, null, true).leave, false, 'a floor above does not count');
  assert.equal(S.guard([z(1, 0, 0, { dead: true })], me, null, true).leave, false);
}
// 12/12 slowAt: 0.3 while scoped, back to 1 by 2 s real, slow again while the shot is shown
{
  assert.ok(S.slowAt(0, false) > .99 && Math.abs(S.slowAt(.1, false) - .3) < 1e-9 && Math.abs(S.slowAt(1.5, false) - .3) < 1e-9);
  assert.ok(S.slowAt(1.85, false) > .3 && S.slowAt(1.85, false) < 1);
  assert.equal(S.slowAt(2, false), 1); assert.equal(S.slowAt(5, false), 1);
  assert.equal(S.slowAt(5, true), .3, 'the shot is shown slow even after the 2 s');
  assert.ok(S.SNIPER.scopeIn <= .12 && S.SNIPER.scopeInOld === .22);
}
// 12/12 headPoint: the centre of the engine's head box (1.52..1.86 m), a dog's head box in front of it along its yaw
{
  assert.deepEqual(S.headPoint(z(2, 3, 4)), { x: 2, y: 3 + 1.69, z: 4 });
  assert.deepEqual(S.headPoint(z(0, 0, 0, { h: 2.4, boss: true })).y, 1.69, 'the boss too: the engine box does not grow');
  const dog = S.headPoint(z(0, 0, 0, { dog: true, yaw: Math.PI / 2 }), 1.1);
  assert.ok(Math.abs(dog.x + .528) < 1e-9 && Math.abs(dog.z) < 1e-9 && Math.abs(dog.y - .858) < 1e-9, 'dog head ahead of its body ' + JSON.stringify(dog));
  const [c] = S.candidates([z(0, 0, -20)], eye, open);
  assert.ok(Math.abs(c.point.y - 1.69) < 1e-9, 'the scope aims at the head');
}
console.log('sniper.test: ok');
// weapon-drops.js: which timed crate is SR
import('../weapon-drops.js').then(W => {
  const seq = Array.from({ length: 11 }, (_, i) => i), rot = [];
  let r = 0; const on = seq.map(q => { const t = W.crateType(q, r, 'on'); if (t !== 4) r++; return t; });
  assert.deepEqual(on.map((t, i) => t === 4 ? i : -1).filter(i => i >= 0), [3, 5], 'the 4th and 6th crates (40 s, 60 s; 12/12)');
  assert.deepEqual(on.filter(t => t !== 4).slice(0, 6), [0, 1, 2, 0, 1, 2], 'SG / SMG / MG keep their turn');
  assert.ok(seq.every(q => W.crateType(q, q, 'off') !== 4), 'off: never');
  assert.ok(seq.every(q => W.crateType(q, q, 'all') === 4), 'all: always');
  assert.equal(W.sniperMode('', true), 'off', 'automated browser: none by default');
  assert.equal(W.sniperMode('?sniper=1', true), 'on');
  assert.equal(W.sniperMode('', false), 'on', 'people: on');
  assert.equal(W.sniperMode('?sniper=0', false), 'off');
  console.log('sniper.test (crates): ok');
}).catch(e => { console.error(e); process.exit(1); });

// snapPick (12/12): nearest within 5 m on the runner's floor band, any direction; else null
{
  const pos = { x: 0, y: 0, z: 0 }, cand = (x, y, z) => ({ enemy: { pos: { x, y, z } }, point: { x, y: y + 1.69, z } });
  const a = cand(4, 0, 0), b = cand(0, 0, -3), up = cand(1, 3, 0), far = cand(6, 0, 0);
  assert.equal(S.snapPick([a, b, up, far], pos), b, 'nearest, even behind');
  assert.equal(S.snapPick([up, far], pos), null, 'another floor / past 5 m: none');
  assert.equal(S.SNIPER.snap, S.SNIPER.guardWarn, 'the snap distance is the red-blink distance');
}

// 12/13 pierceList: the round goes through everyone on the line, past the locked one at most 4 more; a boss stops it;
// off the line / over the head / past the wall: not hit; bodies in front of the locked one are hit too
{
  const dir = { x: 0, y: 0, z: -1 }, e0 = { x: 0, y: 1.6, z: 0 };
  const lock = z(0, 0, -20), front = z(.2, 0, -10), b1 = z(0, 0, -22), b2 = z(-.3, 0, -24), b3 = z(0, 0, -26), b4 = z(0, 0, -28), b5 = z(0, 0, -30);
  const off = z(.9, 0, -23), low = z(0, 2.5, -25), wallBehind = z(0, 0, -45);
  let out = S.pierceList([lock, front, b1, b2, b3, b4, b5, off, low, wallBehind], e0, dir, 40, lock, 20);
  assert.deepEqual(out.map(h => h.enemy), [front, lock, b1, b2, b3, b4], 'front one, the locked one, then 4 more in order');
  assert.ok(out.stopped, 'the round ends in the last one allowed');
  out = S.pierceList([lock, b1, z(0, 0, -50)], e0, dir, 40, lock, 20);
  assert.deepEqual(out.map(h => h.enemy), [lock, b1], 'nobody past the wall'); assert.ok(!out.stopped, 'the round goes on to the wall');
  const boss = z(0, 0, -23, { boss: true, h: 2.4 });
  out = S.pierceList([lock, b1, boss, b3], e0, dir, 40, lock, 20);
  assert.deepEqual(out.map(h => h.enemy), [lock, b1, boss], 'a boss takes the round'); assert.ok(out.stopped);
  const dog = z(0, 0, -24, { dog: true });
  out = S.pierceList([dog], { x: 0, y: .7, z: 0 }, dir, 40);
  assert.deepEqual(out.map(h => h.enemy), [dog], 'a dog low on the line, nothing locked: the first body is hit');
  out = S.pierceList([dog], e0, dir, 40);
  assert.equal(out.length, 0, 'a round at head height flies over a dog');
  assert.ok(S.bodyTop(boss) >= 2.6 && S.bodyTop(dog) < 1);
}
console.log('sniper.test (pierce): ok');
