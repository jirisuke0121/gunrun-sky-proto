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
  assert.ok(boss.damage * S.SNIPER.mag < 60, 'three rounds do not kill a boss');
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
console.log('sniper.test: ok');
// weapon-drops.js: which timed crate is SR
import('../weapon-drops.js').then(W => {
  const seq = Array.from({ length: 11 }, (_, i) => i), rot = [];
  let r = 0; const on = seq.map(q => { const t = W.crateType(q, r, 'on'); if (t !== 4) r++; return t; });
  assert.deepEqual(on.map((t, i) => t === 4 ? i : -1).filter(i => i >= 0), [3, 7], 'the 4th and 8th crates (40 s, 80 s)');
  assert.deepEqual(on.filter(t => t !== 4).slice(0, 6), [0, 1, 2, 0, 1, 2], 'SG / SMG / MG keep their turn');
  assert.ok(seq.every(q => W.crateType(q, q, 'off') !== 4), 'off: never');
  assert.ok(seq.every(q => W.crateType(q, q, 'all') === 4), 'all: always');
  assert.equal(W.sniperMode('', true), 'off', 'automated browser: none by default');
  assert.equal(W.sniperMode('?sniper=1', true), 'on');
  assert.equal(W.sniperMode('', false), 'on', 'people: on');
  assert.equal(W.sniperMode('?sniper=0', false), 'off');
  console.log('sniper.test (crates): ok');
}).catch(e => { console.error(e); process.exit(1); });
