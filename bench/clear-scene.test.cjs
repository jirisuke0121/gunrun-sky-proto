// Clear scene (clear-scene.js): the camera path and the framing helper.
const assert = require('node:assert/strict');
const scene = require('../clear-scene.js');
const { pose, crowd, LEN, SHORT, PLAIN } = scene;
assert.ok(LEN >= 3.5 && LEN <= 5, 'the scene is a few seconds, not a cut-scene: ' + LEN);
assert.ok(SHORT < LEN && PLAIN === 1.4, 'reduced motion is shorter; a lost run keeps the old 1.4 s');
// the camera starts close (like play) and pulls back and up; it turns to the sun only in the second beat
const a = pose(0), b = pose(LEN);
assert.ok(a.back < 5 && b.back > a.back && b.up > a.up, 'pulls back and up: ' + JSON.stringify([a, b]));
assert.ok(b.back <= 7.5, 'never so far that the runner gets lost behind roofs');
assert.equal(pose(0).turn, 0); assert.equal(pose(1.5).turn, 0); assert.equal(pose(LEN).turn, 1);
for (let t = 0; t < LEN; t += .1) { const p = pose(t), q = pose(t + .1); assert.ok(q.back >= p.back - 1e-9 && q.turn >= p.turn - 1e-9, 'smooth and one way at ' + t); }
// framing: toward the chasers within 30 m, none -> null
assert.equal(crowd({ x: 0, z: 0 }, []), null);
assert.equal(crowd({ x: 0, z: 0 }, [{ x: 50, z: 0 }]), null, 'far chasers do not count');
const d = crowd({ x: 0, z: 0 }, [{ x: 4, z: 0 }, { x: 6, z: 1 }, { x: 5, z: -1 }]);
assert.ok(d[0] > .95 && Math.abs(Math.hypot(d[0], d[1]) - 1) < 1e-9, 'points at the crowd: ' + d);
assert.equal(crowd({ x: 0, z: 0 }, [{ x: 4, z: 0 }, { x: -4, z: 0 }]), null, 'chasers on both sides: no single direction');
console.log('PASS clear scene: a few seconds, pulls back, turns to the sun in the second beat, frames the chasers');
