// Air trick (air-trick.js): when a second jump press may spin the body, and the pose it plays.
const assert = require('node:assert/strict');
(async () => {
  const { AIR_TRICK, forecastLanding, chooseTrick, trickPose } = await import('../air-trick.js');
  const g = 20;
  // Flat floor at y=0, open air above.
  const floor = (x, y) => y > 0;
  const level = forecastLanding([0, 0, 0], [6, 7.5, 0], g, floor);
  assert.ok(Math.abs(level.time - .75) < .02, `level jump lands at ~0.75 s, got ${level.time}`);
  // A wall 2 m ahead stops the forecast early.
  const wall = (x, y) => y > 0 && x < 2;
  assert.ok(forecastLanding([0, 0, 0], [6, 7.5, 0], g, wall).time < .36);
  // Lower roof 3 m down.
  const drop = forecastLanding([0, 3, 0], [6, 7.5, 0], g, floor);
  assert.ok(drop.time > 1 && drop.y < .1);

  // Too early (still the takeoff press), too slow, or too little air left: nothing.
  assert.equal(chooseTrick({ airTime: .05, speed: 6, remain: .7, landY: 0, y: 0 }), null);
  assert.equal(chooseTrick({ airTime: .2, speed: 2, remain: .7, landY: 0, y: 0 }), null);
  assert.equal(chooseTrick({ airTime: .2, speed: 6, remain: .45, landY: 0, y: 0 }), null);
  const front = chooseTrick({ airTime: .2, speed: 6, remain: .7, landY: 0, y: .4 });
  assert.equal(front.kind, 'front');
  assert.ok(front.duration < .7 - .06 && front.duration > .4, 'finishes before the feet land');
  assert.equal(chooseTrick({ airTime: .2, speed: 6, remain: 1.2, landY: -2, y: 1 }).kind, 'twist');
  assert.equal(chooseTrick({ airTime: .2, speed: 6, remain: 3, landY: -20, y: 1 }).duration, AIR_TRICK.maxDuration);

  // Poses: start and end upright, one full turn, tuck closes before the end.
  for (const kind of ['front', 'twist']) {
    const a = trickPose(kind, 0), b = trickPose(kind, 1), mid = trickPose(kind, .5);
    assert.ok(Math.abs(a.pitch) < 1e-6 && Math.abs(a.twist) < 1e-6 && a.tuck < 1e-6, `${kind} starts upright`);
    assert.ok(b.tuck < 1e-6 && Math.abs(Math.sin(b.pitch)) < 1e-6 && Math.abs(Math.sin(b.twist)) < 1e-6 && Math.cos(b.pitch) > .999, `${kind} ends upright`);
    assert.ok(mid.tuck > .3, `${kind} tucks mid-air`);
  }
  assert.ok(Math.abs(trickPose('front', 1).pitch - Math.PI * 2) < 1e-6);
  assert.ok(Math.abs(trickPose('twist', 1).twist - Math.PI * 2) < 1e-6);
  // Upright again a little before the end, so a slightly early touchdown still looks clean.
  assert.ok(Math.cos(trickPose('front', .9).pitch) > .99);
  console.log('air-trick ok');
})().catch(e => { console.error(e); process.exit(1); });
