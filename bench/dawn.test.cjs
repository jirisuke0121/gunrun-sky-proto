// dawn.js pure parts: how far along the night a run is over the 2 minutes (dawn-clock.js draws it), what the clock says, in which order the zombies fall.
const assert = require('node:assert/strict');
const dawn = require('../dawn.js');

// the run is 120 s, a bell every 30 s (the survival payout)
assert.equal(dawn.RUN, 120); assert.equal(dawn.BELL, 30);

// difficulty = how deep the night is at the start (dawn-clock.js scale: 0 = before dawn, its darkest; 1 = the plain dawn);
// every difficulty ends on the plain dawn
assert.deepEqual(['easy', 'normal', 'hard', 'extreme'].map(id => dawn.phase(id, 0)), [.4, .18, 0, 0]);
for (const id of ['easy', 'normal', 'hard', 'extreme']) assert.equal(dawn.phase(id, 120), 1, id + ' ends at the plain dawn');
assert.ok(dawn.phase('easy', 0) > dawn.phase('normal', 0) && dawn.phase('normal', 0) > dawn.phase('hard', 0), 'the harder, the deeper the night');
assert.equal(dawn.phase('legacy', 0), dawn.phase('normal', 0), 'an unknown level is treated as normal');
assert.equal(dawn.nightName('hard'), '月のない夜'); assert.equal(dawn.nightName('legacy'), '');
assert.deepEqual(['easy', 'normal', 'hard'].map(id => dawn.NIGHTS[id].name), ['夜明け前', '深夜', '月のない夜']);

// the sky never goes back toward night, and each bell is a visible step within 3 s
for (const id of ['easy', 'normal', 'hard']) {
  let prev = -1;
  for (let t = 0; t <= 120; t += .25) { const p = dawn.phase(id, t); assert.ok(p >= prev - 1e-9, `${id} ${t}`); assert.ok(p >= 0 && p <= 1); prev = p; }
}
for (const bell of [30, 60, 90]) {
  const jump = dawn.curve(bell + 3) - dawn.curve(bell);
  assert.ok(jump > .1, `a step after the ${bell} s bell (${jump.toFixed(3)})`);
  assert.ok(dawn.curve(bell) - dawn.curve(bell - 1) < .01, 'and it is quiet just before the bell');
}
assert.equal(dawn.curve(-5), 0); assert.equal(dawn.curve(500), 1); assert.equal(dawn.curve(NaN), 0);

// the stars: all of them before dawn, none once the sky is light, never rising again
assert.equal(dawn.starLevel(0), 1); assert.equal(dawn.starLevel(1), 0); assert.equal(dawn.starLevel(.6), 0);
for (let p = 0; p < 1; p += .02) assert.ok(dawn.starLevel(p + .02) <= dawn.starLevel(p) + 1e-9);

// the clock line: seconds until sunrise, rounded up, never 0:00 while the run is on
// each bell says what changes in the sky; the second one talks about the far lights only when they exist
assert.equal(dawn.bellLine(1), '空が白みはじめた'); assert.equal(dawn.bellLine(2), '遠くの灯りが消えていく'); assert.equal(dawn.bellLine(2, false), '東の空が赤らんできた');
assert.equal(dawn.bellLine(3), 'もうすぐ日が昇る'); assert.equal(dawn.bellLine(0), ''); assert.equal(dawn.bellLine(4), '');
assert.equal(dawn.until(0), '2:00'); assert.equal(dawn.until(30), '1:30'); assert.equal(dawn.until(61.2), '0:59');
assert.equal(dawn.until(119.6), '0:01'); assert.equal(dawn.until(120), '0:00'); assert.equal(dawn.until(999), '0:00');

// zombies fall one by one inside the half second, the boss last, and nobody is left out
const sun = [1, 0];
const zs = [{ x: -10, z: 0 }, { x: 10, z: 0 }, { x: 0, z: 5, boss: true }, { x: 4, z: 4 }];
const order = dawn.fallOrder(zs, sun[0], sun[1]);
assert.equal(order.length, zs.length); assert.deepEqual([...order.map(o => o.index)].sort(), [0, 1, 2, 3]);
assert.equal(order[0].index, 1, 'the one nearest the sun goes first'); assert.equal(order.at(-1).index, 2, 'the boss goes last');
for (const o of order) assert.ok(o.at >= .18 - 1e-9 && o.at < 1.0, 'all down well before the result (1.4 s): ' + o.at);
for (let i = 1; i < order.length; i++) assert.ok(order[i].at >= order[i - 1].at);
assert.deepEqual(dawn.fallOrder([], 1, 0), []); assert.equal(dawn.fallOrder([{ x: 0, z: 0 }], 0, 0).length, 1);

// where it is on and off
assert.equal(dawn.enabled('', {}), true); assert.equal(dawn.enabled('?mood=dawn', {}), true);
assert.equal(dawn.enabled('?dawn=0', {}), false); assert.equal(dawn.enabled('?clock=0', {}), false); assert.equal(dawn.enabled('?mood=noon', {}), false);
assert.equal(dawn.enabled('?mood=dusk', {}), false); assert.equal(dawn.enabled('', { SKY_CANYON_MAP: true }), false);

console.log('dawn ok');
