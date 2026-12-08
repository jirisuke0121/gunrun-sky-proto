// Zombie vault (zombie-vault.js): when the vault counts as "just", who staggers, and the body pose.
const assert = require('node:assert/strict');
(async () => {
  const { ZOMBIE_VAULT, isJust, crowdAround, vaultPose, MOVE_STYLES, STYLE_CLIPS, pickStyle } = await import('../zombie-vault.js');
  const { DODGE_MOVES } = await import('../human-dodge.js');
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
  // 12/08 move styles: every style ends upright (whole turns), each style's clip exists, the picker never repeats the last style,
  // ?dodgeStyle=0 always gives the first, a named style is forced, and mirroring only flips the sideways turns.
  for (const [kind, list] of Object.entries(MOVE_STYLES)) {
    assert.ok(list.length >= 2, kind);
    for (const style of list) {
      const clip = STYLE_CLIPS[kind + ':' + style] || kind;
      assert.ok(DODGE_MOVES[clip], `${kind}:${style} has clip ${clip}`);
      for (const m of [1, -1]) {
        const end = vaultPose(kind, 1, style, m), start = vaultPose(kind, 0, style, m);
        for (const k of ['pitch', 'roll', 'twist']) {
          assert.ok(Math.abs(Math.sin(end[k] || 0)) < 1e-6 && Math.cos(end[k] || 0) > .999 - .02, `${kind}:${style} ends upright (${k} ${end[k]})`);
          assert.ok(Math.abs(start[k] || 0) < .02, `${kind}:${style} starts upright (${k})`);
        }
      }
      const a = vaultPose(kind, .4, style, 1), b = vaultPose(kind, .4, style, -1);
      assert.equal(a.pitch, b.pitch); assert.ok(Math.abs((a.roll || 0) + (b.roll || 0)) < 1e-9);
    }
    let seed = 7; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
    let last = null; const seen = new Set();
    for (let i = 0; i < 40; i++) { const s = pickStyle(kind, last, rnd); assert.notEqual(s, last, `${kind} repeats ${s}`); seen.add(s); last = s; }
    assert.equal(seen.size, list.length, `${kind}: every style shows up`);
    assert.equal(pickStyle(kind, list[0], rnd, '0'), list[0]);
    assert.equal(pickStyle(kind, list[1], rnd, list[1]), list[1]);
  }
  assert.equal(pickStyle('crowd', null, Math.random), null, 'the take-off leg has one style');
  assert.ok(vaultPose('over', .45, 'tuck').pitch > vaultPose('over', .45, 'handstand').pitch * .9, 'the tuck vault turns as fast');
  console.log('zombie-vault ok');
})().catch(e => { console.error(e); process.exit(1); });
