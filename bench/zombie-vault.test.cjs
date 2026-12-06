// Zombie vault (zombie-vault.js): when the vault counts as "just", who staggers, and the body pose.
const assert = require('node:assert/strict');
(async () => {
  const { ZOMBIE_VAULT, isJust, crowdAround, vaultPose } = await import('../zombie-vault.js');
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
  assert.ok(ZOMBIE_VAULT.crowdRadius === 2.5 && ZOMBIE_VAULT.crowdStun === 1);
  console.log('zombie-vault ok');
})().catch(e => { console.error(e); process.exit(1); });
