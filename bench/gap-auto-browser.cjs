// 走るだけの跳び（gap-auto.js、docs/GAP_LEAP_2026-12-24.md の 5 章）を実ゲームで：node bench/gap-auto-browser.cjs
//   (1) ?gapAuto=1：押さずに走るだけで溝を渡る・決めた床に着く・走りより速くならない・ふつうのジャンプより低い
//   (2) 乗り越えの技・決め技の「押した」に数えない   (3) 何も無い縁・3 m より深い段では、今までどおり止まる
//   (4) 歩き・しゃがみ・止まりかけでは出ない   (5) 宙でスティックを大きく外すとやめる・ジャンプ直後の押しは捨てる
//   (9) 幅 4 m の溝も走るだけで渡る   (10) 縁まで 0.6 m しか無い所から走り出しても跳ぶ・縁に立って倒し続けても跳ぶ・そっと倒した歩きでは跳ばない・動き出しでは下の床へは跳ばない
//   (11) 下の床へは走りの速さのまま遠くへ降りる・追手がいれば、その 3.2 m 手前まで縮める（無ければ、今までの手前の点へ。12/29、docs/TRAP_SPOTS_2026-12-29.md の 9 章）
//   (6) スイッチなし（既定）：部品は動かない・溝で止まる   (7) 入門・練習場では出ない   (8) かんたん操作でなくても出る（PC のマウス操作）
const { open } = require('../tools/temple/harness.cjs'), path = require('node:path'), assert = require('node:assert/strict');
const spots = require('../tools/gap/spots.json'), runner = path.join(__dirname, '../tools/vault/runner.js');
const run = (page, s, opt = {}) => page.evaluate(([s, o]) => {
  const g = __game, I = __skyInternals, c = g.P, A = window.skyGapAuto, F = window.skyFlowVault, U = I.U, d = s.dir, edge = s.take + s.edge;
  VAULT.start({ from: s.from, dir: d, edge, sec: 9 }, { press: -1, fast: true }); A?.reset(); if (o.walk) VAULT.R.walk = true; for (const k of ['KeyA', 'KeyS']) I.keys[k] = false;
  const st = { ...g.stats }, out = { vmax: 0, top: -9, rows: 0 }; let took = -1, landed = false;
  for (let k = 0; k < (o.ticks || 170); k++) {
    const gone = (c.pos.x - s.from[0]) * d[0] + (c.pos.z - s.from[2]) * d[1], air0 = !c.onGround;
    if (o.crouch) I.keys.KeyC = true; if (o.release !== undefined && edge - gone <= o.release) VAULT.R.release = true;
    if (took >= 0 && k === took + (o.lateAfter ?? 1e9)) c.jumpBuf = U.jumpBuffer || .15;
    if (took >= 0 && o.back && k > took + 3) { VAULT.R.release = true; I.keys.KeyS = true; }
    VAULT.one(false);
    if (took < 0 && (g.stats.gapAuto || 0) > (st.gapAuto || 0)) { took = k; out.takeAt = edge - gone; out.plan = A.last; out.buf = c.jumpBuf; }
    if (took >= 0 && !landed) { out.vmax = Math.max(out.vmax, Math.hypot(c.vel.x, c.vel.z)); out.top = Math.max(out.top, c.pos.y - s.from[1]); if (o.back) out.flying = !!A.flying; if (air0 && c.onGround) { landed = true; out.land = [c.pos.x, c.pos.y, c.pos.z]; out.sec = (k - took) / 60; if (!o.on) break; } }
  }
  for (const k of ['KeyC', 'KeyS', 'ShiftLeft']) I.keys[k] = false; VAULT.R.walk = false;
  const e = n => (g.stats[n] || 0) - (st[n] || 0);
  return Object.assign(out, { autos: e('gapAuto'), count: e('autoJumps'), tricks: e('gapTricks'), leaps: e('leaps'), jumps: e('jumps'), falls: e('falls'), end: [c.pos.x, c.pos.y, c.pos.z], gone: (c.pos.x - s.from[0]) * d[0] + (c.pos.z - s.from[2]) * d[1] - edge, why: A?.lastWhy ?? null, on: !!A });
}, [s, opt]);
const close2 = (p, to) => Math.hypot(p[0] - to[0], p[2] - to[2]);
(async () => {
  const bad = [], keep = e => bad.push(...e.filter(x => !/ERR_|Failed to load|403/.test(x)));
  for (const [touch, tag] of [[true, 'スマホ'], [false, 'PC（マウス操作）']]) {
    const { page, errors, close } = await open({ page: 'index.html', port: touch ? 8951 : 8952, difficulty: 'normal', query: '&paraglider=0&gapAuto=1&gapTrick=1&campRush=0', ...(touch ? { touch: true, viewport: { width: 844, height: 390 } } : { query: '&paraglider=0&gapAuto=1&gapTrick=1&campRush=0&camera=before' }) });
    await page.addScriptTag({ path: runner }); const s = spots.tuck;
    let r = await run(page, s); assert.equal(r.autos, 1, `(1)(8) ${tag}：走るだけで溝を渡る ` + JSON.stringify(r)); assert.equal(r.falls, 0); assert.equal(r.count, 1, '自動の跳びとして数える');
    assert.ok(close2(r.land, r.plan.to) < .15 && Math.abs(r.land[1] - r.plan.to[1]) < .02, '(1) 決めた床に着く ' + JSON.stringify([r.land, r.plan])); assert.ok(r.vmax <= 6.05, '(1) 走りより速くならない ' + r.vmax); assert.ok(r.top > .15 && r.top < 1.1, '(1) 低い弧 ' + r.top); assert.ok(r.takeAt <= .45, '縁で踏み切る ' + r.takeAt);
    assert.ok(r.tricks === 0 && r.leaps === 0 && r.buf === 0, '(2) 技の「押した」に数えない ' + JSON.stringify(r));
    r = await run(page, s, { walk: true }); assert.equal(r.autos, 0, '(4) 歩きでは出ない'); assert.ok(r.gone < .5 && r.falls === 0);
    r = await run(page, s, { crouch: true }); assert.equal(r.autos, 0, '(4) しゃがみでは出ない'); r = await run(page, s, { release: 2.4 }); assert.equal(r.autos, 0, '(4) 離して止まりかけなら出ない ' + JSON.stringify(r));
    r = await run(page, s, { back: true, on: true, ticks: 150 }); assert.ok(r.autos === 1 && r.flying === false, '(5) 後ろへ倒すとやめる');
    r = await run(page, s, { lateAfter: 13 }); assert.ok(r.autos === 1 && r.jumps === 1 && r.tricks === 0, '(5) 直後の押しで、もう 1 回跳ばない ' + JSON.stringify(r)); assert.equal(r.falls, 0);
    r = await run(page, s, { lateAfter: 5, on: true, ticks: 150 }); assert.ok(r.autos >= 1 && r.tricks === 1 && r.falls === 0, '(5) 跳んで 0.1 秒後の押しは、決め技に切り替わる ' + JSON.stringify(r));
    const wide = { from: [-6.5, 8, -3], dir: [1, 0], take: 3.5, edge: 1 }; r = await run(page, wide); assert.ok(r.autos === 1 && r.falls === 0 && r.plan.gap > 3.9 && r.land && Math.abs(r.land[1] - 8) < .05 && r.land[0] > 1.9, '(9) 幅 4 m の溝 ' + JSON.stringify(r)); assert.ok(r.vmax <= 6.05);
    for (const back of [.6, .02]) { const near = { ...wide, from: [-2 - back, 8, -3], take: back, edge: 0 }; r = await run(page, near); assert.ok(r.autos === 1 && r.falls === 0 && r.land && r.land[0] > 1.9, `(10) 縁の ${back} m 手前から ` + JSON.stringify(r)); r = await run(page, near, { walk: true }); assert.equal(r.autos, 0, '(10) 歩きでは跳ばない'); }
    { const far = await page.evaluate(() => { const g = __game, I = __skyInternals, c = g.P, A = window.skyGapAuto, out = {};   // (11) 西の塔の足元（−68, 5.2, −12）から南の低い床へ
        const at = zs => { g.zombies.length = 0; for (const q of zs) { const z = new g.Zombie(q[0], q[1], q[2]); g.zombies.push(z); z.pos.set(q[0], q[1], q[2]); } g.placeAt({ x: -68, y: 5.21, z: -9.2, yaw: Math.PI }); c.onGround = true; c.state = 'normal'; c.h = 1.7; c.yaw = Math.PI; c.vel.set(0, 0, 6); I.keys.KeyW = true; const p = A.look(); I.keys.KeyW = false; return p.why ? p.why : { gap: p.gap, D: p.D, dy: p.dy, vh: p.arc.vh, to: [p.x, p.y, p.z] }; };
        out.free = at([]); const to = out.free.to; if (to) { out.near = at([[to[0], to[1], to[2] + 2.5]]); out.away = at([[to[0], to[1], to[2] + 4]]); out.hit = at([[to[0], to[1], to[2]]]); } g.zombies.length = 0; return out; });
      const say = JSON.stringify(far); assert.ok(far.free.dy < -1 && far.free.D > far.free.gap + 1.05 && far.free.vh > 5.4, '(11) 走りの速さのまま遠くへ降りる ' + say); const z = far.free.to[2]; assert.ok(far.near.D < far.free.D && z + 2.5 - far.near.to[2] >= 3.2, '(11) 着く点の 2.5 m 先に追手：3.2 m 離れた所まで縮める ' + say); assert.ok(far.hit.D <= far.hit.gap + 1.05 || z - far.hit.to[2] >= 3.2, '(11) 着く点に追手：手前の点へ ' + say); assert.equal(far.away.D, far.free.D, '(11) 4 m 先なら遠くへ ' + say); }
    // (3) 町の中から、何も無い縁へ（床の点から外へ 9 m に床が無い所を探す）
    const voids = await page.evaluate(() => { const g = __game, N = g.NAV.nodes, out = []; const floor = (x, z, y) => N.some(n => Math.abs(n.x - x) < 1 && Math.abs(n.z - z) < 1); for (const n of N) { if (out.length >= 6) break; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { let ok = true; for (let k = 1; k <= 5 && ok; k++) ok = N.some(m => Math.abs(m.x - (n.x - dx * k)) < .3 && Math.abs(m.z - (n.z - dz * k)) < .3 && Math.abs(m.y - n.y) < .05); if (!ok) continue; for (let k = 2; k <= 9 && ok; k++) ok = !floor(n.x + dx * k, n.z + dz * k); if (ok && !out.some(o => Math.hypot(o.from[0] - n.x, o.from[2] - n.z) < 8)) { out.push({ from: [n.x - dx * 5, n.y + .01, n.z - dz * 5], dir: [dx, dz], take: 4.6, edge: .9 }); break; } } } return out; });
    assert.ok(voids.length >= 3); for (const v of voids) { r = await run(page, v, { ticks: 140, on: true }); assert.ok(r.falls === 0 && r.autos === 0, '(3) 何も無い縁では止まる ' + JSON.stringify([v, r])); }
    keep(errors); await close();
  }
  { const { page, errors, close } = await open({ page: 'temple.html', port: 8953, difficulty: 'normal', query: '&paraglider=0&gapAuto=1&campRush=0', touch: true, viewport: { width: 844, height: 390 } });
    await page.addScriptTag({ path: runner }); await page.evaluate(() => { __game.GAME.t = 100; });
    { const r = await run(page, { from: [-49, 3.5, -22], dir: [1, 0], take: .6, edge: 0 }) /* 12/27：西僧房（一）の小堂の東の軒 → 門の屋根（2.4 m）。前は西の院の塀へ跳んでいた（塀はやめた） */; assert.ok(r.autos === 1 && r.falls === 0 && r.land && Math.abs(r.land[1] - 3.5) < .1, '(10) 寺の軒：助走 0.6 m ' + JSON.stringify(r)); }
    for (const k of ['torii', 'dive']) { const r = await run(page, spots[k]); assert.equal(r.autos, 1, '寺：' + k + ' ' + JSON.stringify(r)); assert.ok(r.falls === 0 && r.land && close2(r.land, r.plan.to) < .2, '寺：決めた床に着く ' + JSON.stringify([r.land, r.plan])); }
    keep(errors); await close(); }
  { const { page, errors, close } = await open({ page: 'index.html', port: 8954, difficulty: 'normal', query: '&paraglider=0&campRush=0&gapAuto=0&autoJump=0', touch: true, viewport: { width: 844, height: 390 } });
    await page.addScriptTag({ path: runner }); const r = await run(page, spots.tuck); assert.ok(!r.on && r.autos === 0 && r.jumps === 0 && r.gone < .3, '(6) どちらの自動ジャンプも切：溝で止まる ' + JSON.stringify(r)); keep(errors); await close(); }
  { const { page, close } = await open({ page: 'canyon.html', port: 8955, difficulty: null, query: '&practice=1&gapAuto=1' });
    await page.waitForFunction(() => window.skyGapAuto); assert.deepEqual(await page.evaluate(() => [!!window.skyPracticeMode, skyGapAuto.on]), [true, false], '(7) 練習場では出ない'); await close(); }
  assert.deepEqual(bad, []); console.log('gap-auto-browser ok');
})().catch(e => { console.error(e); process.exit(1); });
