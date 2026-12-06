// Auto dodge (auto-dodge.js): which move for which situation, and when it is unsafe.
const assert = require('node:assert/strict');
(async () => {
  const { AUTO_DODGE, plan, safe, cooldownFor } = await import('../auto-dodge.js');
  const { vaultPose, orient } = await import('../zombie-vault.js');
  const P = { x: 0, y: 0, z: 0 }, F = { x: 0, z: -1 };
  const Z = (x, z, extra = {}) => ({ pos: { x, y: 0, z }, dead: false, stalker: false, ...extra });
  const open = () => true, flat = () => 0;
  // Front → over the attacker, landing 3 m beyond it. Side → spin away. Behind → roll forward.
  assert.equal(plan(P, F, Z(0, -1), [Z(0, -1)])[0].kind, 'over');
  assert.ok(Math.abs(plan(P, F, Z(0, -1), [Z(0, -1)])[0].dist - 4) < 1e-9);
  const side = plan(P, F, Z(1, 0), [Z(1, 0)])[0];
  assert.equal(side.kind, 'spin'); assert.ok(side.dir.x < 0, 'away from the attacker');
  assert.equal(plan(P, F, Z(0, 1), [Z(0, 1)])[0].kind, 'roll');
  // Three or more around → over the crowd, towards the most open side.
  const ring = [Z(0, -1), Z(1, .2), Z(-1, .2)];
  const c0 = plan(P, F, ring[0], ring)[0];
  assert.equal(c0.kind, 'crowd'); assert.ok(c0.dir.z > .7, 'the open side is behind');
  // Safe: same-height floor, open path, no chaser at the landing spot; horizontal speed never above the run speed (6).
  for (const k of ['over', 'spin', 'roll', 'crowd']) {
    const cand = k === 'over' ? plan(P, F, Z(0, -1), [Z(0, -1)])[0] : k === 'spin' ? side : k === 'roll' ? plan(P, F, Z(0, 1), [Z(0, 1)])[0] : c0;
    const m = safe(P, cand, [], open, flat);
    assert.ok(m, k); assert.ok(Math.hypot(m.vx, m.vz) <= 6 + 1e-9, `${k} not faster than running`);
    assert.ok(Math.abs(m.vy - AUTO_DODGE.gravity * cand.time / 2) < 1e-9);
  }
  const over = plan(P, F, Z(0, -1), [Z(0, -1)])[0];
  assert.ok(safe(P, over, [], open, flat).vy * safe(P, over, [], open, flat).vy / 40 > 1.9, 'over clears a zombie (peak above 1.9 m)');
  assert.equal(safe(P, over, [], open, () => null), null, 'no floor (edge)');
  assert.equal(safe(P, over, [], open, () => -3), null, 'a drop is not a dodge');
  assert.equal(safe(P, over, [Z(0, -4)], open, flat), null, 'a chaser at the landing spot');
  assert.equal(safe(P, over, [], (x, y, z) => !(z < -1.5 && z > -2.5), flat), null, 'a wall in the way');
  // Cooldown per difficulty (normal for unknown modes).
  assert.deepEqual([cooldownFor('easy'), cooldownFor('normal'), cooldownFor('hard'), cooldownFor('extreme'), cooldownFor('learn')], [6, 8, 12, 16, 8]);
  // Poses end upright after one full turn.
  for (const k of ['over', 'roll', 'crowd']) assert.ok(Math.abs(vaultPose(k, 1).pitch - Math.PI * 2) < 1e-6, k);
  assert.ok(Math.abs(vaultPose('spin', 1).twist - Math.PI * 2) < 1e-6);
  // Moving backwards (towards the camera) flips backwards; sideways becomes a side flip; the spin keeps its twist.
  const mid = vaultPose('crowd', .5);
  assert.ok(orient(mid, { just: 'crowd', fwd: -1, side: 0 }).pitch === -mid.pitch);
  const sideFlip = orient(mid, { just: 'roll', fwd: 0, side: 1 });
  assert.ok(sideFlip.pitch === 0 && Math.abs(sideFlip.roll) === Math.abs(mid.pitch));
  assert.equal(orient(vaultPose('spin', .5), { just: 'spin', fwd: -1, side: 0 }).twist, vaultPose('spin', .5).twist);
  console.log('auto-dodge ok');
})().catch(e => { console.error(e); process.exit(1); });
