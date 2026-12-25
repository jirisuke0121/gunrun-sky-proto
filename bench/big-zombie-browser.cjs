// 大物の殴り飛ばし・ゾンビ投げ・専用の体（big-attack.js、docs/BIG_ZOMBIE_2026-12-25.md）を、両マップの実ページで確かめる。
//   node bench/big-zombie-browser.cjs [index.html temple.html]
const assert = require('node:assert/strict'), stage = require('../tools/big-zombie/stage.cjs');
const maps = process.argv.slice(2).filter(a => a.endsWith('.html')).length ? process.argv.slice(2).filter(a => a.endsWith('.html')) : ['index.html', 'temple.html'], SPOTS = Number(process.env.SPOTS || 60);
const install = () => {
  const B = BZ, { g, c, s, p, f, yaw } = B, A = window.skyBigAttack; window.__bosses = [];
  Object.defineProperty(window.skyBossZombie, 'bosses', { configurable: true, get: () => window.__bosses });
  window.T = {
    begin(front, o = {}) { B.clear(); s.Jt.length = 0; B.home(); for (const k in g.keys) g.keys[k] = false; window.skyParry.reset(); window.skyZombieVault?.cancel(); window.skyBite?.reset?.(); window.skyDodgeShow?.reset?.(); s.z.t = 20; A.reset();
      const z = B.add(...p(front), true); window.__bosses = [z]; z.yaw = yaw + Math.PI; if (z.skyBig) z.skyBig.next = o.throw ? 0 : 1e9; return z; },
    run(z, frames, each) { for (let i = 0; i < frames; i++) { if (each?.(i) === false) return i; B.step(1); } return frames; },
    floored: () => g.nodeAt(c.pos.x, c.pos.y + .1, c.pos.z) >= 0,
  };
};
(async () => {
  for (const map of maps) {
    const S = await stage({ map, port: 18990 }), { page } = S; await page.evaluate(install);
    // 1. 体：進化ゾンビに決まる・大物だけ・腕の骨が太い・ほかの追手の材質には付かない
    const look = await page.evaluate(() => { const z = T.begin(5), o = BZ.add(...BZ.p(5, 1.5), false); for (const q of [z, o]) q.spawnT = 99; BZ.step(3); BZ.shot({ own: true }); let arm = 0, big = 0, other = 0;
      z.m.root.traverse(n => { if (n.isBone && /LArmUpperarm$/.test(n.name)) arm = n.scale.x; if (n.isSkinnedMesh && !n.userData.skyInkHull && /-big$/.test(n.material.customProgramCacheKey())) big++; }); o.m.root.traverse(n => { if (n.isSkinnedMesh && /-big$/.test(n.material.customProgramCacheKey())) other++; });
      return { kind: z.m.src.kind, arm, big, other, scale: z.m.root.scale.x, r: z.r, h: z.h, fist: z.m.skyFist?.length }; });
    assert.equal(look.kind, 'unity-evolved'); assert.ok(look.arm > 1.1 && look.big > 0 && look.other === 0 && look.fist === 4, JSON.stringify(look)); assert.ok(Math.abs(look.scale - 1.4) < 1e-6 && look.r === .38, '当たりの体は前のまま');
    await page.evaluate(() => { const r = __game.debug.renderer; r.render = () => {}; r.clear = () => {}; });   // ここから先は絵を見ない（速くする）
    // 2. 立ち止まった人：ライフ −1・飛ぶ・組み付かれない・着いた所は経路の点のある床・無敵
    const stand = await page.evaluate(() => { const z = T.begin(5), { c, s, at } = BZ; let held = false, flew = false, invuln = 0, wind = 0; const from = c.pos.clone();
      T.run(z, 260, () => { held ||= !!z.biteHold || !!window.skyBite.locked; wind = Math.max(wind, z.atkT); if (A().flying) flew = true; else if (flew) { invuln = c.invuln - s.ceRef(); return false; } });
      BZ.step(4); return { life: c.life, held, flew, wind, invuln, moved: Math.hypot(c.pos.x - from.x, c.pos.z - from.z), floor: T.floored(), v: Math.hypot(c.vel.x, c.vel.z), stats: A().stats }; function A() { return window.skyBigAttack; } });
    assert.ok(stand.flew && stand.life === 2 && !stand.held && stand.floor, 'stand ' + JSON.stringify(stand)); assert.ok(stand.moved > 1.9 && stand.moved < 6.3 && stand.invuln > .8 && stand.invuln < 1.1 && stand.wind > .5 && stand.v < 1.2, 'stand ' + JSON.stringify(stand));
    // 3. まっすぐ逃げる人には届かない
    const flee = await page.evaluate(() => { const z = T.begin(5), { c, g, yaw } = BZ; c.yaw = yaw + Math.PI; let swung = false; T.run(z, 200, () => { if (z.atkT > 0) { g.keys.KeyW = true; swung = true; } else if (swung) return false; }); g.keys.KeyW = false; return { life: c.life, stats: window.skyBigAttack.stats }; });
    assert.ok(flee.life === 3 && flee.stats.swings === 1 && flee.stats.missed === 1, 'flee ' + JSON.stringify(flee));
    // 4. 赤・オレンジで合わせる／スライディングでくぐる：噛まれず、大物は 1 秒より長く止まる
    for (const how of ['red', 'orange', 'slide']) {
      const r = await page.evaluate(how => { const z = T.begin(5), { c, g, s, f } = BZ; let done = false, stop = 0; T.run(z, 260, () => { const cue = window.skyParry.shown;
        if (!done && (how === 'red' ? cue === 'red' : how === 'orange' ? cue === 'orange' && z.atkT > 0 && z.atkT < .35 : z.atkT > 0 && z.atkT < .3)) { done = true; if (how === 'slide') { g.keys.KeyW = true; c.vel.set(f.x * 6, 0, f.z * 6); s.startSlide(); } else { BZ.key('Space', 'keydown'); BZ.step(1); BZ.key('Space', 'keyup'); } }
        if (done && z.stun > 0) stop += 1 / 60; if (done && stop > .2 && !(z.stun > 0)) return false; }); g.keys.KeyW = false; return { done, life: c.life, stop, stats: window.skyBigAttack.stats }; }, how);
      assert.ok(r.done && r.life === 3 && r.stats.dodged === 1 && r.stop > 1.05 && r.stop < 2, how + ' ' + JSON.stringify(r));
    }
    // 5. 軽い弾では構えが止まらない・重い攻撃では止まる
    const armor = await page.evaluate(() => { const go = (stun, push) => { const z = T.begin(5); T.run(z, 200, () => !(z.atkT > 0 && z.atkT < .4)); const before = z.atkT; z.hurt(1, 1, 0, stun, push); return { before, after: z.atkT }; }; return { light: go(.6, 7.8), heavy: go(1.2, 9) }; });
    assert.equal(armor.light.after, armor.light.before); assert.equal(armor.heavy.after, 0);
    // 6. 巻き添え：腕の通り道の追手が飛ぶ。点・倒した数は増えない・数は減らない
    const sweep = await page.evaluate(() => { const z = T.begin(5), { g, s, p } = BZ, pals = [[0, -1], [0, 1]].map(q => BZ.add(...p(...q), false)); for (const o of pals) o.spawnT = 99; const kills = g.stats.kills, hit = pals.map(o => o.lastHitT); let swung = false;
      T.run(z, 260, () => { if (z.atkT > 0) swung = true; else if (swung) return false; }); return { n: window.skyBigAttack.stats.swept, stun: pals.map(o => o.stun), kills: g.stats.kills - kills, same: pals.every((o, i) => o.lastHitT === hit[i]), alive: pals.every(o => !o.dead) }; });
    assert.ok(sweep.n >= 1 && sweep.kills === 0 && sweep.same && sweep.alive, 'sweep ' + JSON.stringify(sweep));
    // 7. どこで殴られても：着くのは経路の点のある床・町の外へ落ちない・壁や床にめり込まない
    const land = await page.evaluate(n => { const { g, c, s } = BZ, N = g.NAV.nodes, A = window.skyBigAttack, out = { tried: 0, flew: 0, bad: [], drop: 0, d: 0 }; let k = 17;
      for (let i = 0; i < n * 6 && out.tried < n; i++) { k = (k * 1103 + 12345) % 1000003; const q = N[k % N.length], a = (k % 16) * Math.PI / 8, bx = q.x + Math.sin(a) * 1.4, bz = q.z + Math.cos(a) * 1.4; if (!s.oe(q.x, q.y + .05, q.z, .3, 1.75) || !s.oe(bx, q.y + .1, bz, .38, 2.2) || !BZ.floorAt(bx, bz, q.y)) continue;
        const z = T.begin(5); c.pos.set(q.x, q.y + .001, q.z); z.pos.set(bx, q.y + .001, bz); z.yaw = Math.atan2(bx - q.x, bz - q.z); out.tried++;
        const life = c.life; z.atkT = .02; z.skyBig.mode = 'wind'; z.skyBig.side = i % 2 ? 1 : -1; A.strike(z); if (!A.flying) { if (c.life === life && !A.stats.walls) out.bad.push(['当たらない', q.x, q.y, q.z]); continue; }
        const F = A.flight; out.flew++; out.d += F.d; out.drop = Math.max(out.drop, F.drop); const y0 = F.y; window.__bosses = []; s.Jt.length = 0; const falls = g.stats.falls;
        for (let j = 0; j < 200 && A.flying; j++) BZ.step(1); const at = [c.pos.x, c.pos.y, c.pos.z]; BZ.step(30);
        if (g.stats.falls !== falls || c.pos.y < y0 - .6 || !T.floored() || !s.oe(c.pos.x, c.pos.y + .06, c.pos.z, .28, 1.6)) out.bad.push([q.x, q.y, q.z, +a.toFixed(2), F.d, F.drop, ...at.map(v => +v.toFixed(2)), +c.pos.y.toFixed(2)]); }
      out.d = +(out.d / out.flew).toFixed(2); return out; }, SPOTS);
    assert.ok(land.tried >= SPOTS * .8 && land.flew >= land.tried * .7, 'land ' + JSON.stringify(land)); assert.deepEqual(land.bad, [], 'land ' + JSON.stringify(land));
    // 8. ゾンビ投げ：人が高い所。着くのは人のそばの床・数は同じ／持ち上げている間に撃つと落とす
    const toss = await page.evaluate(() => { const { g, c, s } = BZ, A = window.skyBigAttack, N = g.NAV.nodes; const res = {}; let u, q;
      const set = () => { const z = T.begin(5, { throw: true }), pal = BZ.add(...BZ.p(7), false); c.pos.set(u.x, u.y + .001, u.z); z.pos.set(q.x, q.y + .001, q.z); pal.pos.set(q.x + 1.2, q.y + .001, q.z); pal.speedMul = .01; z.skyBig.next = 0; z.skyBig.born = 0; return { z, pal }; };
      find: for (let i = 0; i < N.length; i += 3) for (let k = 0; k < N.length; k += 7) { u = N[i]; q = N[k]; const d = Math.hypot(u.x - q.x, u.z - q.z); if (d < 6 || d > 11 || u.y - q.y < 1.9 || u.y - q.y > 6) continue; if (!s.oe(q.x, q.y + .1, q.z, .5, 4) || !s.oe(q.x + 1.2, q.y + .1, q.z, .35, 2) || !BZ.floorAt(q.x + 1.2, q.z, q.y)) continue; const { z } = set(); if (A.spot(z)) { res.found = true; break find; } }
      if (!res.found) return res; { const { z, pal } = set(), count = s.Jt.length; BZ.step(1); res.mode = z.skyBig.mode; let top = 0; T.run(z, 200, () => { top = Math.max(top, pal.pos.y - q.y); if (A.stats.landed) return false; }); res.top = top; res.landed = A.stats.landed; res.same = s.Jt.length === count; res.life = c.life; res.d = Math.hypot(pal.pos.x - c.pos.x, pal.pos.z - c.pos.z); res.dy = pal.pos.y - c.pos.y; res.node = g.nodeAt(pal.pos.x, pal.pos.y + .1, pal.pos.z) >= 0; }
      { const { z, pal } = set(); BZ.step(20); const up = pal.pos.y; pal.hurt(1, 1, 0, .6, 7.8); BZ.step(60); res.shot = { mode: z.skyBig.mode, dropped: A.stats.dropped, throws: A.stats.throws, fell: up - pal.pos.y, held: !!pal.skyHeld }; }
      { const { z, pal } = set(); BZ.step(20); z.hurt(1, 1, 0, 1.2, 9); BZ.step(60); res.heavy = { dropped: A.stats.dropped, throws: A.stats.throws }; } return res; });
    assert.ok(toss.found && toss.mode === 'lift' && toss.landed === 1 && toss.same && toss.life === 3 && toss.node, 'toss ' + JSON.stringify(toss)); assert.ok(toss.top > 1.8 && toss.d > 1.2 && toss.d < 5 && Math.abs(toss.dy) < 1, 'toss ' + JSON.stringify(toss));
    assert.ok(toss.shot.dropped === 1 && toss.shot.throws === 0 && toss.shot.fell > 1 && !toss.shot.held, 'shot ' + JSON.stringify(toss.shot)); assert.ok(toss.heavy.dropped === 1 && toss.heavy.throws === 0, 'heavy ' + JSON.stringify(toss.heavy));
    assert.deepEqual(S.errors, [], 'page errors'); console.log('PASS', map, JSON.stringify({ moved: +stand.moved.toFixed(1), land: { tried: land.tried, flew: land.flew, d: land.d, drop: +land.drop.toFixed(1) }, toss: { d: +toss.d.toFixed(1), top: +toss.top.toFixed(1) } })); await S.close();
  }
  // 9. 切ると前のまま：噛まれて組み付かれる・赤く塗った体
  const S = await stage({ query: 'bigPunch=0&bigThrow=0&bigLook=0', port: 18990 }); await S.page.evaluate(install);
  const off = await S.page.evaluate(() => { const z = T.begin(5), { c } = BZ; let wind = 0, held = false; T.run(z, 200, () => { if (c.life === 3) wind = Math.max(wind, z.atkT); held ||= !!window.skyBite.locked; if (c.life < 3 && held) return false; }); let red = 0; z.m.root.traverse(n => { if (n.isMesh && [].concat(n.material).some(m => m.userData?.boss)) red++; }); return { life: c.life, held, wind, red, big: !!z.m.skyBig, flying: window.skyBigAttack.flying }; });
  assert.ok(off.life === 2 && off.held && off.wind <= .31 && off.red > 0 && !off.big && !off.flying, 'off ' + JSON.stringify(off)); assert.deepEqual(S.errors, []); console.log('PASS 切り替え（?bigPunch=0&bigThrow=0&bigLook=0）', JSON.stringify(off)); await S.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
