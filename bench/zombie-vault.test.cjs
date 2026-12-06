// Zombie vault (zombie-vault.js): when the vault counts as "just", who staggers, and the body pose.
const assert = require('node:assert/strict');
(async () => {
  const { ZOMBIE_VAULT, isJust, crowdAround, vaultPose, sideThreat, wallFlipCrowd, staminaAt } = await import('../zombie-vault.js');
  const P = { x: 0, y: 0, z: 0 };
  const Z = (x, z, extra = {}) => ({ pos: { x, y: 0, z }, atkT: 0, atkCD: .5, stun: 0, dead: false, stalker: false, ...extra });
  // Mid-swing (the 0.3 s attack wind-up) is just; walking up with the next attack still on cooldown is not.
  assert.equal(isJust(Z(0, -1.4, { atkT: .2 }), [], P), true);
  assert.equal(isJust(Z(0, -1.4), [], P), false);
  // About to swing: close and ready (the wind-up starts at 1.1 m): just, so a late phone tap is not punished.
  assert.equal(isJust(Z(0, -1.1, { atkCD: 0 }), [], P), true);
  assert.equal(isJust(Z(0, -1.5, { atkCD: 0 }), [], P), false);
  // Already staggered: not just.
  assert.equal(isJust(Z(0, -1, { atkCD: 0, atkT: .2, stun: .5 }), [], P), false);
  // Another zombie swinging right behind counts too.
  const target = Z(0, -1.4), behind = Z(.3, 1.2, { atkT: .1 });
  assert.equal(isJust(target, [target, behind], P), true);
  assert.equal(isJust(target, [target, Z(.3, 2.2, { atkT: .1 })], P), false);
  // Crowd: within 2.5 m and about the same height, not the target, not dead, not a stalker.
  const zs = [target, Z(1, 1), Z(2.4, 0), Z(2.6, 0), Z(1, 0, { dead: true }), Z(1, 0, { stalker: true }), { ...Z(1, 0), pos: { x: 1, y: 3, z: 0 } }];
  assert.deepEqual(crowdAround(zs, P, target).map(z => zs.indexOf(z)), [1, 2]);
  // Poses start and end upright; the just vault is one full cartwheel.
  for (const just of [false, true]) {
    const a = vaultPose(just, 0), b = vaultPose(just, 1);
    assert.ok(Math.abs(a.pitch) < 1e-6 && Math.abs(a.roll) < 1e-6);
    assert.ok(Math.abs(Math.sin(b.pitch)) < 1e-6 && Math.cos(b.roll) > .999);
  }
  assert.ok(Math.abs(vaultPose(true, 1).roll - Math.PI * 2) < 1e-6);
  assert.ok(vaultPose(false, .5).pitch > .4, 'leans over the zombie');
  // 12/06 side dodge: a zombie swinging from the side or behind (not in front: that is the vault's job).
  assert.ok(sideThreat([Z(1.2, 0, { atkT: .2 })], P, 0, -1), 'side swing');
  assert.ok(sideThreat([Z(0, 1.2, { atkCD: 0 })], P, 0, -1), 'about to swing from behind');
  assert.equal(sideThreat([Z(0, -1.2, { atkT: .2 })], P, 0, -1), null, 'front belongs to the vault');
  assert.equal(sideThreat([Z(1.2, 0)], P, 0, -1), null, 'walking up on cooldown');
  assert.equal(sideThreat([Z(1.9, 0, { atkT: .2 })], P, 0, -1), null, 'too far');
  // Wall flip: wall behind, two in front, the way over is open.
  const wallAt = (zBack) => (x, y, z) => !(z > zBack - .3 && z < zBack + .3 && y < 2);
  const two = [Z(-.5, -1.5), Z(.6, -1.8)];
  assert.ok(wallFlipCrowd(two, P, 0, -1, wallAt(.65)), 'cornered');
  assert.equal(wallFlipCrowd(two, P, 0, -1, () => true), null, 'no wall behind');
  assert.equal(wallFlipCrowd([Z(0, -1.5)], P, 0, -1, wallAt(.65)), null, 'one is not a crowd');
  assert.equal(wallFlipCrowd(two, P, 0, -1, (x, y, z) => z > .3 || z < -1), null, 'blocked overhead');
  assert.ok(Math.abs(vaultPose('wall', 1).pitch - Math.PI * 2) < 1e-6 && vaultPose('wall', .1).pitch < 0, 'kick back, then front flip');
  assert.ok(Math.abs(vaultPose('side', 1).twist - Math.PI * 2) < 1e-6, 'full spin');
  // Stamina: 3, one back every 3.5 s, full again on a new run.
  assert.equal(staminaAt({ left: 0, at: 10 }, 13.5), 1);
  assert.equal(staminaAt({ left: 2, at: 10 }, 100), 3);
  assert.equal(staminaAt({ left: 0, at: 50 }, 1), 3);
  assert.ok(ZOMBIE_VAULT.crowdRadius === 2.5 && ZOMBIE_VAULT.crowdStun === 1);
  console.log('zombie-vault ok');
})().catch(e => { console.error(e); process.exit(1); });
