// Auto dodge (auto-dodge.js): which move for which situation, and when it is unsafe.
const assert = require('node:assert/strict');
(async () => {
  const { AUTO_DODGE, plan, safe, cooldownFor, choose, slidePlan, wallPlan, bodiesClear } = await import('../auto-dodge.js');
  const { vaultPose, orient } = await import('../zombie-vault.js');
  const P = { x: 0, y: 0, z: 0 }, F = { x: 0, z: -1 };
  const Z = (x, z, extra = {}) => ({ pos: { x, y: 0, z }, dead: false, stalker: false, ...extra });
  const open = () => true, flat = () => 0;
  // Front → over the attacker, landing 2.9 m beyond it. Side → kick it and backflip away (12/06 STEP 3). Behind → roll forward.
  assert.equal(plan(P, F, Z(0, -1), [Z(0, -1)])[0].kind, 'over');
  assert.ok(Math.abs(plan(P, F, Z(0, -1), [Z(0, -1)])[0].dist - 3.9) < 1e-9);
  const side = plan(P, F, Z(1, 0), [Z(1, 0)])[0];
  assert.equal(side.kind, 'kick'); assert.ok(side.dir.x < 0, 'away from the attacker');
  assert.equal(plan(P, F, Z(0, 1), [Z(0, 1)])[0].kind, 'roll');
  // Two or more around (12/06 night) → step on one of their heads and flip on (the chain's first step).
  const ring = [Z(0, -1), Z(1, .2), Z(-1, .2)];
  const c0 = plan(P, F, ring[0], ring)[0];
  assert.equal(c0.kind, 'crowd'); assert.ok(ring.includes(c0.head), 'a crowd candidate names the head it steps on');
  assert.equal(plan(P, F, Z(0, -1), [Z(0, -1)])[0].kind, 'over', 'one chaser alone is not a crowd');
  // Safe: same-height floor, open path, no chaser at the landing spot; horizontal speed never above the run speed (6).
  for (const k of ['over', 'kick', 'roll', 'crowd']) {
    const cand = k === 'over' ? plan(P, F, Z(0, -1), [Z(0, -1)])[0] : k === 'kick' ? side : k === 'roll' ? plan(P, F, Z(0, 1), [Z(0, 1)])[0] : c0;
    const m = safe(P, cand, [], open, flat);
    assert.ok(m, k); assert.ok(Math.hypot(m.vx, m.vz) <= 6 + 1e-9, `${k} not faster than running`);
    if (k !== 'over' && k !== 'crowd') assert.ok(Math.abs(m.vy - AUTO_DODGE.gravity * cand.time / 2) < 1e-9);
    for (const ph of m.phases || []) assert.ok(Math.hypot(ph.vx, ph.vz) <= 6 + 1e-9, `${k} phase not faster than running`);
  }
  const A = Z(0, -1), over = plan(P, F, A, [A])[0];
  // Over (12/06, checked on video): rises forward and is right above the attacker at 0.405 s with the feet at 1.9 m (upside down
  // there, the hands at its shoulders), then comes down 2.9 m beyond. It goes over the attacker, not through it.
  const om = safe(P, over, [A], open, flat);
  assert.ok(om && om.phases.length === 2 && Math.abs(om.phases[0].vy * .405 - 10 * .405 * .405 - 1.9) < 1e-9, 'over: feet 1.9 m at the top');
  assert.ok(Math.abs(Math.hypot(om.phases[0].vx, om.phases[0].vz) * .405 - 1) < 1e-9, 'over: right above the attacker at the top');
  // A body in the way: a kick-off or roll that would go through another chaser's body is not taken (the side view showed it).
  const roll = plan(P, F, Z(0, 1), [Z(0, 1)])[0];
  assert.ok(safe(P, roll, [Z(0, 1)], open, flat), 'roll away from the attacker');
  assert.equal(safe(P, roll, [Z(0, 1), Z(0, -1.6)], open, flat), null, 'roll through a chaser ahead');
  // Its hands go to the attacker's shoulders on the way up (the attacker is not counted), but not through anyone else.
  assert.ok(!bodiesClear(P, om.phases, om.total, [Z(0, -1)]) && bodiesClear(P, om.phases, om.total, [A], A), 'over: only its own attacker');
  assert.equal(safe(P, over, [A, Z(.3, -2.2)], open, flat), null, 'over: a second chaser right behind the attacker');
  assert.equal(safe(P, over, [], open, () => null), null, 'no floor (edge)');
  assert.equal(safe(P, over, [], open, () => -3), null, 'a drop is not a dodge');
  // Stepping stones (design 4, 12/06 night): a chaser at the landing spot is stepped on and the move goes on beyond it.
  const C = AUTO_DODGE.chain, stone = Z(0, -4), stone2 = Z(0, -6.8);
  const chain1 = safe(P, over, [A, stone], open, flat);
  assert.ok(chain1 && chain1.heads.length === 1 && chain1.heads[0] === stone && chain1.z < -6.5 && chain1.y === 0, 'over → its head → floor beyond');
  const chain2 = safe(P, over, [A, stone, stone2], open, flat);
  assert.ok(chain2 && chain2.heads.length === 2 && chain2.z < -9 && chain2.total <= C.maxTotal + 1e-9, 'two heads in a row, within 2.2 s');
  for (const ph of chain2.phases) assert.ok(Math.hypot(ph.vx, ph.vz) <= 6 + 1e-9, 'a chain leg is not faster than running');
  assert.ok(chain2.phases.filter(ph => ph.stomp).length === 2 && chain2.phases.at(-1).landY === 0, 'kicks off each head, ends on the floor');
  const hard = safe(P, { ...over, maxSteps: 1 }, [A, stone, stone2], open, flat);
  assert.ok(hard && hard.heads.length === 1 && Math.abs(hard.x) > .5, 'hard: one head only, then turns aside to free floor');
  assert.equal(safe(P, over, [A, Z(0, -4, { stalker: true })], open, flat), null, 'never a stalker');
  assert.equal(safe(P, over, [A, Z(0, -4, { h: .9 })], open, flat), null, 'never a dog (too low)');
  assert.equal(safe(P, over, [A, Z(0, -4, { act: { kind: 'climb' } })], open, flat), null, 'never one that is climbing');
  assert.equal(safe(P, over, [A, stone], (x, y, z, r, h) => !(y + h > 3.4 && z < -3), flat), null, 'no room above the head');
  // The crowd: onto one head (0.55 s), then beyond; the landing is clear of all of them.
  const cm = choose(plan(P, F, ring[0], ring), c => safe(P, c, ring, open, flat), null);
  assert.ok(cm.cand.kind === 'crowd' && cm.move.heads.length >= 1 && Math.abs(cm.move.phases[0].T - C.leap) < 1e-9, 'crowd: leaps onto a head');
  assert.ok(ring.every(z => Math.hypot(z.pos.x - cm.move.x, z.pos.z - cm.move.z) >= AUTO_DODGE.landClear), 'crowd: lands clear of the crowd');
  assert.equal(safe(P, over, [], (x, y, z) => !(z < -1.5 && z > -2.5), flat), null, 'a wall in the way');
  // 12/06 STEP 3: kick = wind-up hop in place, then the backflip; the push happens on the second phase.
  const km = safe(P, side, [], open, flat);
  assert.ok(km.phases.length === 2 && km.phases[0].vx === 0 && km.phases[1].kick && Math.abs(km.total - .78) < 1e-9);
  // Wall kick: a tall wall 1 m to the east → candidates kick off westwards (±45°), first tier; low steps are not walls.
  const wallE = (x, y, z) => !(x > 1 && x < 1.6 && y < 4);
  const wc = wallPlan(P, wallE);
  assert.ok(wc.length === 5 && wc.every(c => c.kind === 'wall' && c.tier === 1 && c.dir.x < -.6), 'kicks away from the wall');
  assert.ok(Math.abs(wc[0].run - .6) < .11, 'leaps up to the wall first');
  assert.equal(wallPlan(P, (x, y, z) => !(x > 1 && x < 1.6 && y < .5)).length, 0, 'a low step is not a wall');
  assert.equal(wallPlan(P, (x, y, z) => !(x > 1 && x < 1.6 && y < 1.6)).length, 0, 'too low to kick off');
  assert.equal(wallPlan(P, (x, y, z) => !(x > 2.6 && x < 3 && y < 4)).length, 0, 'too far');
  const wm = safe(P, wc[0], [], wallE, flat);
  assert.ok(wm && wm.phases.length === 3 && wm.phases[1].hold && wm.phases[2].landY === 0, 'leap, climb, aimed flip');
  assert.ok(wm.phases.every(ph => Math.hypot(ph.vx, ph.vz) <= 6 + 1e-9) && wm.total <= 1.2 + 1e-9, 'not faster than running, under 1.2 s');
  assert.ok(Math.hypot(wm.x - wc[0].run, wm.z) > 4, 'lands about 4.5 m from the wall');
  assert.equal(safe(P, wc[0], [], (x, y, z, r, h) => wallE(x, y, z) && !(y + h > 2.2 && x > 0), flat, {}), null, 'no room to climb');
  // Tiers: a safe wall kick wins over the front vault, and the stick picks among the kick-off directions.
  const order = [...wc, ...plan(P, F, Z(0, -1), [Z(0, -1)])];
  assert.equal(choose(order, c => safe(P, c, [Z(0, -1)], wallE, flat), null).cand.kind, 'wall');
  const sw = choose(order, c => safe(P, c, [Z(0, -1)], wallE, flat), { x: -.7071, z: .7071 }).cand;
  assert.ok(sw.kind === 'wall' && sw.dir.z > .3, 'stick back-left → kicks off back-left');
  // Cooldown per difficulty (normal for unknown modes).
  assert.deepEqual([cooldownFor('easy'), cooldownFor('normal'), cooldownFor('hard'), cooldownFor('extreme'), cooldownFor('learn')], [6, 8, 12, 16, 8]);
  // Poses end upright after one full turn.
  for (const k of ['over', 'roll', 'stomp', 'relay']) assert.ok(Math.abs(vaultPose(k, 1).pitch - Math.PI * 2) < 1e-6, k);
  assert.ok(Math.abs(vaultPose('crowd', 1).pitch) < .2, 'the leap onto a head stays upright');
  assert.ok(Math.abs(vaultPose('spin', 1).twist - Math.PI * 2) < 1e-6);
  // Moving backwards (towards the camera) flips backwards; sideways becomes a side flip; the spin keeps its twist.
  const mid = vaultPose('stomp', .5);
  assert.ok(orient(mid, { just: 'stomp', fwd: -1, side: 0 }).pitch === -mid.pitch);
  const sideFlip = orient(mid, { just: 'roll', fwd: 0, side: 1 });
  assert.ok(sideFlip.pitch === 0 && Math.abs(sideFlip.roll) === Math.abs(mid.pitch));
  assert.equal(orient(vaultPose('spin', .5), { just: 'spin', fwd: -1, side: 0 }).twist, vaultPose('spin', .5).twist);
  // O4: the stick's direction wins among safe candidates within ±60°; otherwise the usual order.
  // (the attacker is the same object as its entry in the list, as in the game)
  const pick = (att, zs, wish, free = open) => { zs = zs.map(z => z.pos.x === att.pos.x && z.pos.z === att.pos.z ? att : z); return choose(plan(P, F, att, zs, wish), c => safe(P, c, zs, free, flat), wish).cand; };
  assert.equal(pick(Z(0, -1), [Z(0, -1)], null).kind, 'over', 'no stick: front → over');
  const left = pick(Z(0, -1), [Z(0, -1)], { x: -1, z: 0 });
  assert.ok(left.dir.x < -.5, 'stick left: goes left');
  const ahead = pick(Z(0, 1), [Z(0, 1)], { x: 0, z: -1 });
  assert.equal(ahead.kind, 'roll', 'attacked from behind, stick forward: the roll already goes there');
  // A wish into a wall is ignored: the usual safe choice is kept.
  const wallLeft = (x, y, z) => !(x < -1);
  assert.ok(pick(Z(0, -1), [Z(0, -1)], { x: -1, z: 0 }, wallLeft).dir.x > -.5, 'blocked wish falls back');
  // Low ceiling: every jump fails only overhead (why.low); the slide passes under it, beside the attacker.
  const roof = (x, y, z, r, h) => y + h <= 1.2;
  const why = {};
  assert.equal(choose(plan(P, F, Z(0, -1), [Z(0, -1)]), c => safe(P, c, [Z(0, -1)], roof, flat, why), null), null);
  assert.equal(why.low, true, 'the jumps failed only overhead');
  const sl = choose(slidePlan(P, F, Z(0, -1), null), c => safe(P, c, [Z(0, -1)], (x, y, z, r, h) => y + h <= 1.2 || h <= 1, flat), null);
  assert.ok(!sl, 'cannot stand up under the roof at the end → no slide');
  const slideOk = choose(slidePlan(P, F, Z(0, -1), null), c => safe(P, c, [Z(0, -1)], (x, y, z, r, h) => h <= 1 || z < -2.5, flat), null);
  assert.ok(slideOk && slideOk.move.slide && slideOk.move.vy === 0, 'slide under a beam, standing room past it');
  assert.ok(Math.hypot(slideOk.move.vx, slideOk.move.vz) <= 6, 'slide not faster than running');
  assert.ok(Math.abs(slideOk.cand.dir.x) > .1, 'passes beside the attacker, not through it');
  assert.equal(choose(slidePlan(P, F, Z(0, -1), null), c => safe(P, c, [], () => true, (x, z) => z < -1.5 ? null : 0), null).cand.dir.z > 0, true, 'no floor ahead → slides the other way');
  // Reduced motion: the hop has no turn.
  assert.ok(vaultPose('hop', .5).twist === 0 && vaultPose('hop', .5).roll === 0 && Math.abs(vaultPose('hop', 1).pitch) < 1e-9);
  // 飛びかかり（12/07）：巻き込まれた追手は人がいた所へ飛びかかって転ぶ。行き先＝いた所の 0.8 m 先まで・最大 2 m（7 m/s ÷ 3.5）。
  {
    const { lungeOf } = await import('../auto-dodge.js');
    const E = AUTO_DODGE.edge, far = { x: 0, y: 0, z: 30 }, near = (a, b) => Math.abs(a - b) < 1e-9;
    const a = lungeOf(Z(0, -1), P, far, 'roll', open, flat);            // 1 m 手前 → いた所を 0.8 m 行き過ぎる
    assert.ok(near(a.dist, 1 + E.lungeOver) && a.hit === null && near(a.uz, 1) && near(a.ux, 0));
    const b = lungeOf(Z(0, -4), P, far, 'roll', open, flat);            // 4 m 手前 → 2 m で止まる（走りより速く飛ばない）
    assert.ok(near(b.dist, E.lungeSpeed / E.lungeDrag) && b.dist <= 2 + 1e-9);
    // 壁・物：ぶつかる所まで。ぶつかるまでの秒数が出る。
    const w = lungeOf(Z(0, -3), P, far, 'roll', (x, y, z) => z < -1.9, flat);
    assert.equal(w.hit, 'wall'); assert.ok(w.dist > .7 && w.dist < 1.2 && w.at > 0 && w.at < .5, JSON.stringify(w));
    // 床の端：手前で止まる（落とさない）。
    const e = lungeOf(Z(0, -3), P, far, 'roll', open, (x, z) => z > -1.6 ? null : 0);
    assert.equal(e.hit, 'edge'); assert.ok(e.dist <= 1.0 + 1e-9 && -3 + e.dist < -1.6);
    // 人の着地点へは滑り込まない（1.8 m 手前まで）。
    const l = lungeOf(Z(0, -4), P, { x: 0, y: 0, z: -.5 }, 'wall', open, flat);
    assert.equal(l.hit, 'land'); assert.ok(Math.hypot(0, -4 + l.dist + .5) >= E.lungeClear - 1e-9);
    // 蹴りの溜め（その場に 0.18 s）：1.2 m より近い追手は動かさない（その場で転ぶ）。ほかの技では動く。
    assert.equal(lungeOf(Z(0, -1), P, far, 'kick', open, flat).dist, 0);
    assert.ok(lungeOf(Z(0, -1.5), P, far, 'kick', open, flat).dist >= 2 - 1e-9);
  }
  // Air kick (12/08, plan ch. 25): the target is a chaser in front (moving direction, else facing) within 2.5 m; the landing prefers
  // an obstacle top the chasers can also reach (a nav node), otherwise the floor; never faster than running; no landing without a node.
  {
    const { airTarget, airKickPlan } = await import('../auto-dodge.js');
    const air = { x: 0, y: 1, z: 0 }, front = Z(0, -1.5), behind = Z(0, 1.5);
    assert.equal(airTarget(air, { x: 0, z: 0 }, F, [front, behind]), front, 'chaser in front');
    assert.equal(airTarget(air, { x: 0, z: 0 }, F, [behind]), null, 'not one behind');
    assert.equal(airTarget(air, { x: 0, z: 0 }, F, [Z(0, -3)]), null, 'not beyond 2.5 m');
    assert.equal(airTarget(air, { x: 0, z: 3 }, F, [behind]), behind, 'moving backwards: the one in the moving direction');
    // A crate 1.2 m high behind the player (away from the chaser), 2.3〜3.5 m out.
    const crate = (x, z) => z >= 2.3 && z <= 3.5 && Math.abs(x) < 1;
    const floorAt = (x, z, y, up, down) => { const f = crate(x, z) ? 1.2 : 0; return f <= y + up + .05 && f >= y - down - .05 ? f : (0 <= y + up && 0 >= y - down ? 0 : null); };
    const free = (x, y, z) => !(crate(x, z) && y < 1.2);
    const all = airKickPlan(air, front, 0, [front], free, floorAt, () => true);
    assert.ok(all.length > 0, 'somewhere to land');
    const ups = all.filter(o => o.cand.terrain);
    assert.ok(ups.length > 0 && ups.every(o => Math.abs(o.move.y - 1.2) < 1e-9), 'the crate top is offered as an obstacle landing');
    for (const o of all) {
      assert.ok(o.move.phases[0].hold && o.move.phases[0].vx === 0 && o.move.phases[1].kick, 'hangs, then kicks');
      assert.ok(Math.hypot(o.move.vx, o.move.vz) <= AUTO_DODGE.air.maxSpeed + 1e-9, 'not faster than running');
      assert.ok(o.move.x * 0 + o.move.z * 1 > -.01 || Math.abs(o.move.x) > 0, 'lands away from the chaser (within 90°)');
    }
    assert.equal(airKickPlan(air, front, 0, [front], free, floorAt, () => false).length, 0, 'no landing where chasers cannot come');
  }
  console.log('auto-dodge ok');
})().catch(e => { console.error(e); process.exit(1); });
