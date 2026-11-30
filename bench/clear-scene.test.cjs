// Clear scene (clear-scene.js): the camera path, the helicopter's path, the hoist timing and the framing helper.
const assert = require('node:assert/strict');
const scene = require('../clear-scene.js');
const { pose, heli, rope, lifted, crowd, LEN, BASIC, SHORT, PLAIN, HOIST } = scene;
assert.ok(LEN >= 6 && LEN <= 7.5, 'the hoist scene is a few seconds, not a cut-scene: ' + LEN);
assert.ok(BASIC < LEN && SHORT < BASIC && PLAIN === 1.4, 'no room overhead / reduced motion are shorter; a lost run keeps the old 1.4 s');
// order of the beats: the helicopter has arrived before the rope comes down, the runner grabs a full rope, the lift ends
// before the result, and it only leaves after the runner is off the roof
assert.ok(HOIST.arrive[1] <= HOIST.rope[0] + .3 && HOIST.rope[1] <= HOIST.grab && HOIST.grab < HOIST.lift[0] && HOIST.lift[1] <= LEN && HOIST.leave[0] > HOIST.lift[0]);
assert.equal(rope(HOIST.rope[0]), 0); assert.equal(rope(HOIST.grab), 1); assert.equal(lifted(HOIST.grab), 0); assert.equal(lifted(LEN), 1);
// the helicopter comes from far and high, holds still while the rope is out, then climbs away
const far = heli(0), hover = heli((HOIST.rope[0] + HOIST.lift[0]) / 2), away = heli(HOIST.leave[1]);
assert.ok(far.along > 60 && far.up > 10, 'comes in from the sunrise, high: ' + JSON.stringify(far));
assert.ok(Math.abs(hover.along) < .5 && Math.abs(hover.up) < .5, 'hovers over the runner: ' + JSON.stringify(hover));
assert.ok(away.along > 20 && away.up > 5, 'leaves toward the sun, climbing: ' + JSON.stringify(away));
// the camera starts close (like play), pulls back and up; it turns to the sun only in the second beat
const a = pose(0), b = pose(4.2);
assert.ok(a.back < 5 && b.back > a.back && b.up > a.up, 'pulls back and up: ' + JSON.stringify([a, b]));
assert.ok(pose(LEN).back <= 10, 'never so far that the runner is lost');
assert.equal(pose(0).turn, 0); assert.equal(pose(1.5).turn, 0); assert.equal(pose(LEN).turn, 1);
for (let t = 0; t < LEN; t += .1) { const p = pose(t), q = pose(t + .1); assert.ok(q.back >= p.back - 1e-9 && q.turn >= p.turn - 1e-9, 'smooth and one way at ' + t); }
// framing: toward the chasers within 30 m, none -> null
assert.equal(crowd({ x: 0, z: 0 }, []), null);
assert.equal(crowd({ x: 0, z: 0 }, [{ x: 50, z: 0 }]), null, 'far chasers do not count');
const d = crowd({ x: 0, z: 0 }, [{ x: 4, z: 0 }, { x: 6, z: 1 }, { x: 5, z: -1 }]);
assert.ok(d[0] > .95 && Math.abs(Math.hypot(d[0], d[1]) - 1) < 1e-9, 'points at the crowd: ' + d);
assert.equal(crowd({ x: 0, z: 0 }, [{ x: 4, z: 0 }, { x: -4, z: 0 }]), null, 'chasers on both sides: no single direction');
console.log('PASS clear scene: arrive -> rope -> grab -> lift -> leave in order, hovers still, camera pulls back and turns to the sun');
