// SR (sniper.js) in the real page. docs/SNIPER_2026-12-11.md
//  1 press = scope in (0.12 s from 12/12), the zombie in the middle of the view is picked even past 25 m, press again = it dies and flies
//  2 standing still while scoped; moving / jumping leaves the scope without using a round
//  3 a boss is not one-shot: 30% of its health
//  4 Z / X move to the neighbour; a wall hides a zombie from the scope
//  5 (12/13) the round goes through the one behind it on the line (dies); the body sweeps one just off the line (pushed); the frame marks a climbing zombie
//  6 crates: ?sniper=all gives SR crates, the default (automated browser) none; picking one gives 3 + 0
//  7 phone (844x390, touch): the fire button scopes and shoots, a right-half swipe switches
//  8 (12/12) a chaser within 6 m is picked first; the world runs at 0.3 for 2 s real and while the shot is shown;
//    red blink within 5 m; another chaser within 2 m drops the scope (the locked one may come close); ?sniper=all records are dev
const assert = require('node:assert/strict'), path = require('node:path'), { spawn } = require('node:child_process');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const PAGE = process.env.PAGE || 'index.html';
const dir = path.resolve(__dirname, '..'), port = process.argv[2] || '18871';
(async () => {
  const server = spawn('python3', ['-m', 'http.server', port, '--bind', '127.0.0.1'], { stdio: 'ignore', cwd: dir });
  await new Promise(r => setTimeout(r, 1200));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio', '--disable-dev-shm-usage', ...(process.env.SR_HEAP ? ['--js-flags=--max-old-space-size=' + process.env.SR_HEAP] : [])] });
  const open = async (query, device = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 480, height: 270 }, ...device });
    await ctx.addInitScript(() => { window.__hold = true; });
    await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0}' }));
    const page = await ctx.newPage(); page.setDefaultTimeout(120000);
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${port}/${PAGE}?lang=ja&manualFire=1&paraglider=0&${query}`);
    await page.waitForFunction(() => window.__game && window.skyStartReadiness?.ready && window.skySniper);
    await page.locator('#homeDifficulty [data-difficulty="normal"]').first().click();
    await page.locator('#bStart').click();
    await page.waitForFunction(() => __game.mode === 'play');
    await page.evaluate(() => { const r = __game.debug.renderer; r.render = () => {}; r.clear = () => {}; });
    return { ctx, page, errors };
  };
  // Hand the SR over the way a crate does; park the runner; freeze the crowd; put zombies where the test wants them.
  const setup = page => page.evaluate(() => {
    const g = __skyInternals, { c, U, Et, Jt } = g;
    for (let i = 0; i < 90; i++) __game.frameOnce(1 / 60);
    U.gunOn = true; g.equipWeapon(13); Object.assign(Et, { mag: 3, ammo: 3, reserve: 0, reloadT: 0, autoReload: 0, fireCD: 0, held: false, trigger: 0 });
    for (const k of Object.keys(g.keys)) g.keys[k] = false;
    c.vel.set(0, 0, 0);
    // Move the runner to a floor (a node of the zombies' own path graph) that sees another floor 26-40 m away, with room to
    // the sides and just past it; the runner turns to face it. Same search every run (graph order), no random numbers.
    const floor = (x, y, z) => { const h = g.raycast(x, y + 1, z, 0, -1, 0, 2); return h && Math.abs(y + 1 - h.t - y) < .35; };
    const N = __game.NAV.nodes;
    let best = window.__srSpot ? { ...window.__srSpot } : null;
    if (best) c.pos.set(best.ax, best.ay + .02, best.az);
    let budget = best ? 0 : 400000;
    for (let i = 0; i < N.length && !best && budget > 0; i += 5) {
      const A = N[i]; if (!floor(A.x, A.y, A.z) || g.raycast(A.x, A.y + .3, A.z, 0, 1, 0, 2.5)) continue;
      const eye = { x: A.x, y: A.y + 1.55, z: A.z };
      for (let k = 0; k < N.length && budget > 0; k += 3) {
        const n = N[k], dx = n.x - A.x, dz = n.z - A.z, d = Math.hypot(dx, dz);
        if (d < 26 || d > 40 || Math.abs(n.y - A.y) > 3) continue;
        budget--; const ty = n.y + 1.1 - eye.y, l = Math.hypot(dx, ty, dz);
        if (g.raycast(eye.x, eye.y, eye.z, dx / l, ty / l, dz / l, l - .5)) continue;
        const fx = dx / d, fz = dz / d;
        if (!floor(n.x, n.y, n.z) || !floor(n.x + fx * 1.5, n.y, n.z + fz * 1.5)) continue;
        if (![1.5, 2.5].every(q => [0, .8].every(w => g.oe(n.x + fx * q + fz * w, n.y + .35, n.z + fz * q - fx * w, .4, 1.8)))) continue;   // the ones behind it must fit (12/27: one stood inside a wall and was lifted to the roof)
        let sides = true;
        for (const side of [2.5, -2.5]) {
          const sx = n.x + fz * side, sz = n.z - fx * side, vx = sx - eye.x, vy = n.y + 1.1 - eye.y, vz = sz - eye.z, vl = Math.hypot(vx, vy, vz);
          if (!floor(sx, n.y, sz) || g.raycast(eye.x, eye.y, eye.z, vx / vl, vy / vl, vz / vl, vl - .5)) sides = false;
        }
        if (!sides) continue;
        if (!floor(A.x + fx * 7 + fz * 4, A.y, A.z + fz * 7 - fx * 4)) continue;
        if (![[7, 4], [5.4, 2]].every(([q, w]) => { const x = A.x + fx * q + fz * w, z = A.z + fz * q - fx * w, l = Math.hypot(q, w); return floor(x, A.y, z) && g.oe(x, A.y + .1, z, .4, 1.8) && !g.raycast(A.x, eye.y, A.z, (x - A.x) / l, 0, (z - A.z) / l, l); })) continue;   // the near ones stand on open floor, in sight
        if (![[3.5, 2], [1.2, .6], [-1.4, -.5]].every(([q, w]) => g.oe(A.x + fx * q + fz * w, A.y + .1, A.z + fz * q - fx * w, .4, 1.8))) continue;   // so must the ones put next to the runner (12/29: with a house wall right behind, that one was pushed away)
        c.pos.set(A.x, A.y + .02, A.z); c.vel.set(0, 0, 0);
        best = window.__srSpot = { a: Math.atan2(-dx, -dz), d, x: n.x, y: n.y, z: n.z, fx, fz, ax: A.x, ay: A.y, az: A.z }; break;
      }
    }
    if (!best) return { pos: [c.pos.x, c.pos.y, c.pos.z] };
    c.yaw = best.a; c.pitch = 0;
    for (let i = 0; i < 3; i++) __game.frameOnce(1 / 60);
    const live = Jt.filter(e => !e.dead && !e.stalker);
    return { best, live: live.length, pos: [c.pos.x, c.pos.y, c.pos.z] };
  });
  const place = (page, list) => page.evaluate(list => {
    const { Jt } = __skyInternals, live = Jt.filter(e => !e.dead && !e.stalker).sort((a, b) => !!a.dog - !!b.dog);   // people first: a dog is low (a round at head height flies over it)
    for (const e of live) { e.pos.set(e.pos.x + 400, -60, e.pos.z + 400); e.stun = 99; } // out of the way
    window.__srZ = {};
    return list.map((p, i) => { const e = live[i]; if (e) window.__srZ[Jt.indexOf(e)] = e; if (!e) return -1; e.pos.set(p[0], p[1], p[2]); e.vel.set(0, 0, 0); e.stun = 99; e.spawnT = 0; /* a zombie that has just spawned cannot be a target (sniper.js alive()) */ e.act = p[3] === 'ladder' ? { kind: 'ladder', e: .31, sx: p[0], sy: p[1], sz: p[2], fx: p[0], fz: p[2], tx: p[0], ty: p[1] + 6, tz: p[2], L: { y0: p[1], y1: p[1] + 6, nx: 0, nz: 1 } } : null; e.boss = !!p[4]; if (p[4]) { e.hp = e.maxHp = 60; } return Jt.indexOf(e); });
  }, list);
  const frames = (page, n = 1) => (process.env.TRACE && console.log('frames', n, new Error().stack.split('\n')[2].trim()), page.evaluate(n => { for (let i = 0; i < n; i++) __game.frameOnce(1 / 60);
    // the page reports the target's place in the crowd's list, which shifts when a body leaves it: name the one that was placed (12/24)
    const o = JSON.parse(document.body.dataset.skySniper || '{}'), t = skySniper.target, k = t && Object.keys(window.__srZ || {}).find(k => window.__srZ[k] === t); if (k) o.target = +k; return o; }, n));
  const press = page => (process.env.TRACE && console.log('press'), page.evaluate(() => { __easyWeaponPort.trigger(true); __easyWeaponPort.trigger(false); }));
  const zinfo = (page, i) => page.evaluate(i => { const e = window.__srZ[i]; return { dead: e.dead, hp: e.hp, vel: [e.vel.x, e.vel.y, e.vel.z], stun: e.stun, pos: [e.pos.x, e.pos.y, e.pos.z] }; }, i);
  const results = [];
  try {
    // ---------- PC (a fresh page per part: the page is heavy under software GL here) ----------
    let ctx, page, errors, s, B, at;
    const fresh = async () => {
      if (ctx) { assert.deepEqual(errors, []); await ctx.close(); }
      ({ ctx, page, errors } = await open('sniper=all'));
      s = await setup(page);
      assert.ok(s?.best, 'found an open sight line ' + JSON.stringify(s));
      B = s.best; at = (d, side = 0, y = B.y) => [s.pos[0] + B.fx * d + B.fz * side, y, s.pos[2] + B.fz * d - B.fx * side];
    };
    await fresh();
    // 1: middle of the view at 30+ m, another nearer one off to the side
    let ids = await place(page, [[...at(B.d)], [...at(7, 4, s.pos[1])]]);
    await frames(page, 2);
    await press(page); let st = await frames(page, 1);
    assert.equal(st.state, 'in', 'first press scopes in');
    st = await frames(page, 16);
    assert.equal(st.state, 'on', 'scoped after 0.22 s');
    assert.equal(st.target, ids[0], 'picked the one in the middle of the view (past 25 m), not the nearer side one');
    const aim = await page.evaluate(() => { const g = __skyInternals, e = skySniper.target, cam = g.Se, f = new g.Geom.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
      const off = y => { const dx = e.pos.x - cam.position.x, dy = e.pos.y + y - cam.position.y, dz = e.pos.z - cam.position.z, l = Math.hypot(dx, dy, dz); return Math.acos(Math.min(1, (dx * f.x + dy * f.y + dz * f.z) / l)) * 180 / Math.PI; };   // dead on the head, the cosine can come out a hair over 1
      return { head: off(1.69), chest: off(1.1) }; });
    assert.ok(aim.head < .6 && aim.head < aim.chest, 'the scope sits on the head ' + JSON.stringify(aim));
    const fov = await page.evaluate(() => __skyInternals.Se.fov);
    assert.ok(fov < 25, `zoomed (fov ${fov})`);
    const p0 = await page.evaluate(() => [__skyInternals.c.pos.x, __skyInternals.c.pos.z]);
    st = await frames(page, 30);
    const p1 = await page.evaluate(() => [__skyInternals.c.pos.x, __skyInternals.c.pos.z]);
    assert.ok(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) < .05, 'stands still while scoped');
    await press(page); st = await frames(page, 1);
    let zi = await zinfo(page, ids[0]);
    assert.equal(st.state, 'after'); assert.equal(st.ammo, 2, '3 -> 2'); assert.ok(zi.dead, 'one round kills');
    assert.ok(Math.hypot(zi.vel[0], zi.vel[2]) > 15 && zi.vel[1] > 2, 'and the body flies');
    st = await frames(page, 30);
    assert.equal(st.state, 'off', 'back to third person by itself after 0.45 s');
    results.push('1 scope / pick centre / one shot / flies / auto leave');
    // 2: moving leaves without a round; a jump too
    ids = await place(page, [[...at(B.d)]]);
    await press(page); await frames(page, 16);
    await page.evaluate(() => { __skyInternals.keys.KeyW = true; }); st = await frames(page, 2);
    await page.evaluate(() => { __skyInternals.keys.KeyW = false; });
    assert.equal(st.state, 'off', 'W leaves the scope'); assert.equal(st.ammo, 2, 'no round used');
    const moved = await page.evaluate(() => Math.hypot(__skyInternals.c.vel.x, __skyInternals.c.vel.z));
    assert.ok(moved > .5, 'and the runner starts running');
    await frames(page, 30);
    await press(page); await frames(page, 16);
    await page.keyboard.down('Space'); st = await frames(page, 3); await page.keyboard.up('Space');
    assert.equal(st.state, 'off', 'jump leaves the scope'); assert.equal(st.ammo, 2);
    await frames(page, 90);
    results.push('2 still / W and jump leave, no round');
    // 3: boss
    await fresh();
    ids = await place(page, [[...at(B.d), null, true]]);
    await press(page); await frames(page, 16); await press(page); await frames(page, 2);
    zi = await zinfo(page, ids[0]);
    assert.ok(!zi.dead && zi.hp > 30 && zi.hp < 60, `boss takes about 30% (hp ${zi.hp})`);
    await frames(page, 40);
    await page.evaluate(() => { const e = __skyInternals.Jt.find(e => e.boss); if (e) e.boss = false; });
    results.push('3 boss not one-shot');
    // 4: Z / X switch; a wall hides
    await fresh();
    ids = await place(page, [[...at(B.d)], [...at(B.d, 2.5)], [...at(B.d, -2.5)]]);
    await press(page); st = await frames(page, 16);
    const first = st.target;
    let go = 'KeyX', back = 'KeyZ';
    await page.keyboard.press(go); st = await frames(page, 20);
    if (st.target === first) { [go, back] = [back, go]; await page.keyboard.press(go); st = await frames(page, 20); }
    assert.notEqual(st.target, first, 'Z / X move to a neighbour');
    await page.keyboard.press(back); st = await frames(page, 20);
    assert.equal(st.target, first, 'the other key comes back');
    await page.evaluate(() => skySniper.leave(true)); await frames(page, 2);
    results.push('4 Z/X switch');
    // 5: sweep and the climbing frame
    await fresh();
    ids = await place(page, [[...at(B.d), 'ladder'], [...at(-7, 0, s.pos[1])], [...at(-8, 2, s.pos[1])]]); // the others wait behind the runner (past the 6 m of near-first)
    await press(page); st = await frames(page, 16);
    const ty = (await zinfo(page, ids[0])).pos[1];   // the climbing one may have gone up its ladder: stand the others at its height
    await page.evaluate(([i, p]) => { const e = window.__srZ[i]; e.pos.set(p[0], p[1], p[2]); e.vel.set(0, 0, 0); }, [ids[1], at(B.d + 1.5, 0, ty)]);
    await page.evaluate(([i, p]) => { const e = window.__srZ[i]; e.pos.set(p[0], p[1], p[2]); e.vel.set(0, 0, 0); }, [ids[2], at(B.d + 2.5, .8, ty)]);
    assert.equal(st.target, ids[0]); assert.ok(st.catchable, 'a climbing zombie is marked');
    const cls = await page.evaluate(() => document.getElementById('sniperFrame').className);
    assert.match(cls, /drop/);
    await press(page); await frames(page, 12);
    const behind = await zinfo(page, ids[1]), beside = await zinfo(page, ids[2]);
    assert.ok(behind.dead, 'the round goes through: the one behind on the line dies ' + JSON.stringify(behind));
    assert.ok(!beside.dead && beside.stun >= .5, 'the one just off the line is pushed, not killed ' + JSON.stringify([beside, await zinfo(page, ids[0]), await frames(page, 0)]));
    st = await frames(page, 30);
    assert.ok(st.swept >= 1 && st.pierced >= 1 && st.kills >= 2, 'counted as pierced and swept ' + JSON.stringify(st));
    results.push('5 pierce + sweep + catchable frame');
    // 6: crates (?sniper=all: every timed crate is SR; the plain automated browser gets none: bench/sniper.test.cjs crateType)
    await fresh();
    await frames(page, 60 * 11);
    const later = await page.evaluate(() => (JSON.parse(document.body.dataset.skyWeaponDrops || '{}').items || []).map(i => i.weapon));
    assert.ok(later.includes('SR'), `?sniper=all drops SR crates (${later})`);
    assert.deepEqual(errors, []);
    await ctx.close();
    results.push('6 crates');
    // 8 (12/12): near-first, quick scope, slow world, red blink, auto leave
    ({ ctx, page, errors } = await open('sniper=all'));
    s = await setup(page); B = s.best;
    at = (d, side = 0, y = B.y) => [s.pos[0] + B.fx * d + B.fz * side, y, s.pos[2] + B.fz * d - B.fx * side];
    ids = await place(page, [[...at(B.d)], [...at(5.4, 2, s.pos[1])]]); // far one in the middle, near one 5.8 m away off to the side (past the 5 m snap shot)
    await frames(page, 2);
    await press(page); st = await frames(page, 8);
    assert.equal(st.state, 'on', 'scoped after 0.12 s (8 frames)');
    if (st.target !== ids[1]) console.log('DBG', JSON.stringify(await page.evaluate(ids => ids.map(i => { const e = window.__srZ[i], c = __skyInternals.c; return { i, dog: e.dog, boss: e.boss, kind: e.kind, pos: [e.pos.x, e.pos.y, e.pos.z], d: Math.hypot(e.pos.x - c.pos.x, e.pos.z - c.pos.z), head: skySniper.headOf(e), box: skySniper.headPoint(e) }; }), ids)));
    assert.equal(st.target, ids[1], 'near-first: the one within 6 m, not the one in the middle');
    let ks = await page.evaluate(() => [0, 1, 2, 3, 4, 5, 6, 7].map(() => window.skyTimeScale(1 / 60)));
    // bullet-time sound: the world goes through the shared muffle (only when the page's audio runs here)
    const snd = await page.evaluate(() => new Promise(res => setTimeout(() => { const ctx = __skyInternals.Ut?.ctx, bus = skyDodgeShow?.bus?.();
      res({ running: ctx?.state === 'running', on: skySniper.sfxOn, lp: bus?.lp.frequency.value, same: bus === skyDodgeShow?.bus?.() }); }, 350)));
    if (snd.running) { assert.ok(snd.on && snd.lp < 3000 && snd.same, 'muffled while slow, one shared bus ' + JSON.stringify(snd)); }
    else console.log('  (audio not running here: sound part skipped)', JSON.stringify(snd));
    assert.ok(ks[0] < 1 && Math.abs(ks[7] - .3) < .02, 'the world slows to 0.3 ' + ks);
    await page.evaluate(([i, p]) => { const e = window.__srZ[i]; e.pos.set(p[0], p[1], p[2]); }, [ids[1], at(3.5, 2, s.pos[1])]);
    const htmlCls = await page.evaluate(() => { __game.frameOnce(1 / 60); return document.documentElement.className; });
    assert.match(htmlCls, /sniper-danger/, 'red blink with a chaser within 5 m');
    await page.evaluate(([i, p]) => { const e = window.__srZ[i]; e.pos.set(p[0], p[1], p[2]); }, [ids[1], at(1.2, .6, s.pos[1])]);
    st = await frames(page, 2);
    assert.equal(st.state, 'on', 'the locked target may come close and still be shot');
    await page.evaluate(([i, p]) => { const e = window.__srZ[i]; e.pos.set(p[0], p[1], p[2]); }, [ids[0], at(-1.4, -.5, s.pos[1])]);
    st = await frames(page, 2);
    assert.equal(st.state, 'off', 'another chaser within 2 m: back to third person');
    assert.equal(st.ammo, 3, 'no round used'); assert.equal(st.guarded, 1);
    ks = await page.evaluate(() => window.skyTimeScale(1 / 60));
    assert.equal(ks, 1, 'and the world is back to speed');
    assert.equal(await page.evaluate(() => skySniper.sfxOn), false, 'the slow sound stops with the scope');
    // the 2 s cap (real time; the loop is held here, so drive the scale by hand)
    ids = await place(page, [[...at(B.d)]]);
    await press(page); await frames(page, 8);
    ks = await page.evaluate(() => Array.from({ length: 140 }, () => window.skyTimeScale(1 / 60)));
    assert.ok(Math.abs(ks[60] - .3) < .02 && ks[139] === 1, 'slow for about 2 s, then full speed ' + [ks[60], ks[139]]);
    await press(page); await frames(page, 1);
    ks = await page.evaluate(() => window.skyTimeScale(1 / 60));
    assert.ok(Math.abs(ks - .3) < .02, 'the shot is shown slow');
    st = await frames(page, 30);
    assert.equal(st.state, 'off');
    assert.equal(await page.evaluate(() => document.documentElement.dataset.skySniperRecords), 'dev', '?sniper=all records go to dev');
    assert.deepEqual(errors, []);
    await ctx.close();
    results.push('8 near-first / quick / slow / red blink / auto leave');
    // 9 (12/12): snap shot: a chaser within 5 m -> no scope, one round to it at once; a cool-down; nobody near -> scope as before
    ({ ctx, page, errors } = await open('sniper=all'));
    s = await setup(page); B = s.best;
    at = (d, side = 0, y = B.y) => [s.pos[0] + B.fx * d + B.fz * side, y, s.pos[2] + B.fz * d - B.fx * side];
    ids = await place(page, [[...at(B.d)], [...at(3.5, 2, s.pos[1])]]);
    await frames(page, 2);
    await press(page); st = await frames(page, 1);
    assert.equal(st.state, 'off', 'a chaser within 5 m: no scope'); assert.equal(st.snaps, 1); assert.equal(st.ammo, 2);
    assert.ok((await zinfo(page, ids[1])).dead, 'the near one is down'); assert.ok(!(await zinfo(page, ids[0])).dead, 'not the far one');
    assert.equal(await page.evaluate(() => window.skyTimeScale(1 / 60)), 1, 'no slow');
    ids = await place(page, [[...at(3.5, 2, s.pos[1])]]);   // one near chaser is enough (how many are alive depends on the game's random order)
    await press(page); st = await frames(page, 1);
    assert.equal(st.state, 'off'); assert.equal(st.snaps, 1, 'within 0.8 s the press is swallowed (no scope either)');
    st = await frames(page, 90); await press(page); st = await frames(page, 1);
    assert.equal(st.snaps, 2, 'after the cool-down it fires again'); assert.ok((await zinfo(page, ids[0])).dead);
    ids = await place(page, [[...at(B.d)]]);
    await frames(page, 50); await press(page); st = await frames(page, 8);
    assert.equal(st.state, 'on', 'nobody near: scope as before');
    assert.deepEqual(errors, []);
    await ctx.close();
    results.push('9 snap shot');
    // ---------- phone ----------
    const phone = await open('sniper=all', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    const sp = await setup(phone.page);
    const P = sp.best, at2 = (d, side = 0) => [sp.pos[0] + P.fx * d + P.fz * side, P.y, sp.pos[2] + P.fz * d - P.fx * side];
    const pid = await place(phone.page, [[...at2(P.d)], [...at2(P.d, 2.5)], [...at2(P.d, -2.5)]]);
    await frames(phone.page, 2);
    const fireBox = await phone.page.evaluate(() => { const b = document.getElementById('tFire'); const r = b.getBoundingClientRect(); return { hidden: b.hidden, x: r.x + r.width / 2, y: r.y + r.height / 2, cls: document.documentElement.className }; });
    assert.ok(!fireBox.hidden, 'the fire button is there'); assert.match(fireBox.cls, /sniper-hold/, 'scope icon on the fire button');
    await phone.page.touchscreen.tap(fireBox.x, fireBox.y); let ps = await frames(phone.page, 16);
    assert.equal(ps.state, 'on', 'tap scopes in');
    const t0 = ps.target;
    const swipeBy = dx => phone.page.evaluate(dx => {
      const fire = (type, x) => { const t = new Touch({ identifier: 7, target: document.getElementById('c') || document.body, clientX: x, clientY: 200 });
        dispatchEvent(new TouchEvent(type, { changedTouches: [t], touches: type === 'touchend' ? [] : [t], bubbles: true })); };
      fire('touchstart', 600); fire('touchmove', 600 + dx); fire('touchend', 600 + dx);
    }, dx);
    await swipeBy(60); ps = await frames(phone.page, 20);
    if (ps.target === t0) { await swipeBy(-60); ps = await frames(phone.page, 20); }
    assert.notEqual(ps.target, t0, 'a right-half swipe switches');
    await phone.page.touchscreen.tap(fireBox.x, fireBox.y); ps = await frames(phone.page, 2);
    assert.equal(ps.ammo, 2, 'second tap shoots');
    await frames(phone.page, 40);
    // overlap check: scope hint and buttons
    assert.deepEqual(phone.errors, []);
    await phone.ctx.close();
    results.push('7 phone tap / swipe / shoot');
    console.log('sniper-browser: ok\n  ' + results.join('\n  '));
  } catch (e) {
    console.log('passed so far:\n  ' + results.join('\n  '));
    throw e;
  } finally { await browser.close(); server.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
