// 体が動けない間の押しを覚える（12/29、press-keep.js、docs/PRESS_KEEP_2026-12-29.md）。本物の Space と、本編のフックのタップで。
//   (1) よじ登りの途中で 1 回押す → 登り切って跳ぶ。続けて押した 2 回め（0.2 秒おき）は数えない。先に床が無ければ跳ばない  (2) 噛まれて、振りほどく 0.2 秒前に押す → 離れて跳ぶ・0.6 秒前は跳ばない・つかまれる長さは同じ
//   (3) 登りの途中に支点をタップ → 登り切って掛かる・支点の無い所のタップは掛からない  (4) 待ち時間の残り 0.4 秒でタップ → 明けたら掛かる・残り 3 秒なら「あと 3 秒」が出て掛からない  (5) ?keepPress=0 では前のまま
const assert = require('node:assert/strict'), { open } = require('../tools/temple/harness.cjs');
(async () => { let port = +process.env.PORT || 8931;
  for (const [file, q, on] of [['index.html', '', true], ['temple.html', '&tv=noambush', true], ['index.html', '&keepPress=0', false]]) {
    const { page, close, errors } = await open({ page: file, port: port++, difficulty: 'normal', query: '&campRush=0&returnRush=0&loopRush=0&bigLap=0&pack=0&unlock=all' + q, viewport: { width: 640, height: 360 } });
    await page.addScriptTag({ path: 'tools/flow/lib.js' });
    const r = await page.evaluate(() => { const g = __game, I = __skyInternals, c = g.P, K = F.K, N = g.NAV.nodes, out = {}, dt = 1 / 60, S = window.skyPressKeep?.stats || {};
      const key = t => { for (const o of [window, document]) o.dispatchEvent(new KeyboardEvent(t, { code: 'Space', key: ' ', bubbles: true })); }, press = () => { key('keydown'); key('keyup'); K.Space = false; };
      const adv = (n, w = true) => { for (let i = 0; i < n; i++) { F.quiet(); K.KeyW = w; g.advance(dt); } };
      const forget = () => window.skyPressKeep?.reset();
      // (1) 登る所を順に探す：0.35 秒より長いよじ登り
      const climb = s => { F.reset(...s); for (let i = 0; i < 50; i++) { F.quiet(); c.yaw = s[3]; K.KeyW = true; g.advance(dt); if (c.state === 'ledge') return c.ledge.dur > .35 && c.ledge.kind === 'mantle'; if (i === 14 && c.onGround) press(); if (c.state !== 'normal') return false; } return false; };
      const count = () => g.stats.jumps - (g.stats.gapAuto || 0) + (g.stats.leaps || 0) + (g.stats.walljumps || 0), jumped = j => { let hit = count() > j; for (let i = 0; i < 40 && !hit; i++) { adv(1); hit = count() > j; } return hit; };   // 登り切った歩の中で跳ぶこともあるので、押す前の数と比べる
      const sites = []; let safe = 0, went = 0, void0 = 0, voidJump = 0, mash = 0;
      for (let n = 0; n < N.length && sites.length < 10; n += 37) { const a = N[n], s = [a.x, a.y, a.z, (n % 8) * Math.PI / 4]; if (!climb(s)) continue; sites.push(s);
        adv(4); forget(); const u = S.unsafe, j = count(); press(); while (c.state === 'ledge') adv(1); const no = S.unsafe > u, hit = jumped(j); if (!no && !hit) (out.miss ||= []).push([...s.map(v => +v.toFixed(1)), c.state, S.climb]); if (no) { void0++; if (hit) voidJump++; } else { safe++; if (hit) went++; }
        if (climb(s)) { adv(1); forget(); press(); adv(6); if (c.state === 'ledge') { const m = S.mash; press(); if (S.mash === m) adv(1); if (S.mash > m) mash++; } } }
      Object.assign(out, { sites: sites.length, safe, went, void0, voidJump, mash });
      // (2) 噛まれる
      const flat = N.find(n => [[2, 0], [-2, 0], [0, 2], [0, -2]].every(([x, z]) => F.floorAt(n.x + x, n.z + z, n.y, .1) !== null) && n.y > -1), bite = at => { F.reset(flat.x, flat.y, flat.z, 0); g.spawnZombie?.(flat.x, flat.y, flat.z - 1); let z = g.zombies.find(z => !z.stalker); if (!z) return null; z.dead = false; z.remove = false; z.pos.set(flat.x, flat.y, flat.z - .8); c.invuln = 0; forget(); skyBite.onHit(z);
        if (!skyBite.locked) return null; let t = 0, held = 0, hit = false, done = false; const j = g.stats.jumps; for (let i = 0; i < 90; i++) { c.life = 3; if (skyBite.locked) held++; if (!done && .9 - t <= at) { press(); done = true; } K.KeyW = false; g.advance(dt); t += dt; if (g.stats.jumps > j) hit = true; } return [hit, held]; };
      bite(9); out.bite = [.2, .6].map(bite);   // 1 回めは体を出すだけ
      // (3)(4) フック
      const A = I.hookAssist(), stand = () => { for (const a of g.HOOKS) for (const n of N) { const d = Math.hypot(a[0] - n.x, a[1] - n.y - 1.6, a[2] - n.z); if (d < 9 || d > 16 || a[1] < n.y + 2) continue; F.reset(n.x, n.y, n.z, F.yawTo(a[0] - n.x, a[2] - n.z)); c.pitch = .25; g.frameOnce ? g.frameOnce(0) : g.advance(0); const t = A.target(); if (t) return t; } return null; };
      const t = stand(), m = A.inspect(t); c.hookCD = 0; c.state = 'ledge'; c.ledge = { sx: c.pos.x, sy: c.pos.y, sz: c.pos.z, tx: c.pos.x, ty: c.pos.y, tz: c.pos.z, t: 0, dur: .5, kind: 'mantle', low: false, dx: 0, dz: 0, speed: 0 }; forget(); out.tapLedge = g.hookTap(m.x, m.y); adv(40, false); out.hookAfterClimb = g.stats.hooks || 0; let h0 = out.hookAfterClimb;
      stand(); c.hookCD = .4; forget(); g.hookTap(m.x, m.y); adv(6, false); out.early = (g.stats.hooks || 0) - h0; adv(30, false); out.afterWait = (g.stats.hooks || 0) - h0; h0 = g.stats.hooks || 0;
      stand(); c.hookCD = 3; forget(); g.hookTap(m.x, m.y); adv(3, false); const w = document.getElementById('hookWait'); out.chip = w && !w.hidden ? w.textContent : null; out.cd = +c.hookCD.toFixed(2); adv(80, false); out.chipGone = !w || w.hidden; out.long = (g.stats.hooks || 0) - h0; return out; });
    console.log(file + q, JSON.stringify(r)); assert.ok(r.sites >= 6 && r.safe >= 3, '登る所が足りない'); assert.ok(r.bite[0] && r.bite[1], '噛まれる場面が作れない'); assert.ok(Math.abs(r.bite[0][1] - 54) <= 2, 'つかまれる長さが変わった'); assert.equal(r.bite[1][0], false, '早すぎる押しで跳んだ'); assert.equal(r.early, 0); assert.equal(r.long, 0, '待ち時間が残っているのに掛かった');
    if (on) { assert.equal(r.went, r.safe, '登り切っても跳ばない'); assert.equal(r.voidJump, 0, '床が無いのに跳んだ'); assert.ok(r.mash > 0, '連打を見分けていない'); assert.equal(r.bite[0][0], true, '振りほどいて跳ばない'); assert.ok(r.tapLedge && r.hookAfterClimb >= 1, '登り切ってフックが掛からない'); assert.equal(r.afterWait, 1, '待ちが明けて掛からない'); assert.match(r.chip || '', /3/); assert.ok(r.cd > 2.8 && r.chipGone); }
    else { assert.equal(r.bite[0][0], false); assert.equal(r.tapLedge, false); assert.equal(r.afterWait, 0); assert.equal(r.chip, null); }
    const bad = errors.filter(e => !/404|ERR_|Failed to load/.test(e)); assert.deepEqual(bad, []); await close(); }
  console.log('press-keep browser checks passed'); })().catch(e => { console.error(e); process.exit(1); });
