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
  // 蹴り上げ（12/11）：当たる瞬間が姿勢の並びの「蹴り」に来る・見た目の体は当たる瞬間に止まって（速さ 0）から実際の位置へ追いつく・床より下へ行かない。
  { const { KICK_UP, kickWarp, kickUpPose, kickUpShift, kickUpSpot } = await import('../zombie-vault.js');
    for (const hitP of [.14, .2, .25]) { assert.ok(Math.abs(kickWarp(hitP, hitP) - KICK_UP.at) < 1e-9); assert.equal(kickWarp(0, hitP), 0); assert.ok(Math.abs(kickWarp(1, hitP) - 1) < 1e-9);
      for (let p = 0; p < 1; p += .01) assert.ok(kickWarp(p + .01, hitP) > kickWarp(p, hitP), '進みは戻らない'); }
    assert.ok(Math.abs(kickUpPose(KICK_UP.at).pitch + KICK_UP.lean) < 1e-6, '当たる瞬間は lean だけ反る'); assert.ok(Math.abs(kickUpPose(1).pitch + Math.PI * 2) < 1e-6, '後ろへ 1 回転して終わる');
    for (let p = 0; p < 1; p += .01) assert.ok(kickUpPose(p + .01).pitch <= kickUpPose(p).pitch + 1e-9, '回転は後ろ向きのまま');
    const S = { x: 0, y: 2, z: 0 }, lift = .8, at = .2, chin = { x: 0, y: 3.6, z: 1 }, H = kickUpSpot(S, lift, chin);
    assert.ok(H.y >= S.y && H.y <= S.y + lift && Math.hypot(H.x, H.z) <= KICK_UP.reach + 1e-9);
    assert.ok(Math.abs((H.z + KICK_UP.foot.fwd + KICK_UP.chin.fwd) - chin.z) < 1e-9 && Math.abs(H.y + KICK_UP.foot.up + KICK_UP.chin.down - chin.y) < 1e-9, '足先が顎に来る');
    assert.equal(kickUpSpot(S, lift, { x: 0, y: 2.3, z: 1 }).y, S.y, '低い相手でも床より下げない');
    const real = t => t < at ? { x: 0, y: S.y + lift * t / at, z: 0 } : { x: 0, y: S.y + lift + 6 * (t - at), z: -5 * (t - at) };
    const seen = t => { const c = real(t), s = kickUpShift(S, H, lift, c, t, at) || { x: 0, y: 0, z: 0 }; return { x: c.x + s.x, y: c.y + s.y, z: c.z + s.z }; };
    assert.ok(Math.abs(seen(at * KICK_UP.crouch * .9).y - S.y) < 1e-9, '溜め：始めは床のまま');
    for (let t = 0; t < .6; t += 1 / 120) assert.ok(seen(t).y >= S.y - 1e-9, '床より下へ行かない');
    const a = seen(at - 1 / 60), b = seen(at), c2 = seen(at + 2 / 60);
    assert.ok(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) < .03 && Math.hypot(c2.x - b.x, c2.y - b.y, c2.z - b.z) < .06, '当たる前後は止まって見える');
    assert.equal(kickUpShift(S, H, lift, real(at + KICK_UP.catchUp), at + KICK_UP.catchUp, at), null, '追いついたらずらさない');
    for (const k of ['kickUp', 'kickUpTuck']) assert.ok(DODGE_MOVES[k].some(([t, n]) => n === 'dodgeKick' && t <= KICK_UP.at) && DODGE_MOVES[k][0][1] === 'parkourLand_compress', k + '：沈んでから蹴る'); }
  console.log('zombie-vault ok');
})().catch(e => { console.error(e); process.exit(1); });
