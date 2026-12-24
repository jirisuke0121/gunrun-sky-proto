// 跳び移りの決め技（gap-trick.js・flow-vault.js、docs/GAP_TRICK_2026-12-24.md の 17 章）を実ゲームで：node bench/gap-trick-browser.cjs
//   (1) ?gapTrick=1：縁の手前で押すと出る・決めた床に着く・出る速さは 7.5 m/s まで・着いた後も技が終わるまで噛まれない（体は点滅しない）
//   (2) 早すぎる押し・縁で止まってからの押しは、ふつうのジャンプ（速さの下限 4.5 m/s は乗り越えの技と同じ＝歩き 4.6 m/s でも出る）
//   (3) 自動ジャンプの押しでは出ない
//   (4) 細い足場（③）：着いた所で止まる・倒したままでも 0.12 秒は動かない・その間の押しは持ち越す
//   (5) スイッチなし（既定）：同じ押しで何も変わらない
//   (6) 少し遅い押し：自動ジャンプが跳んで 0.2 秒以内に押すと、その跳びが決め技に切り替わる（0.2 秒より後は切り替わらない）
//   (7) ジャンプボタンは、今押せば出る間だけ光る
const { open } = require('../tools/temple/harness.cjs'), path = require('node:path'), assert = require('node:assert/strict');
const spots = require('../tools/gap/spots.json'), runner = path.join(__dirname, '../tools/vault/runner.js');
const run = (page, s, opt) => page.evaluate(([s, o]) => {
  const g = __game, I = __skyInternals, c = g.P, F = window.skyFlowVault, U = I.U, edge = s.take + s.edge, d = s.dir;
  VAULT.start({ from: s.from, dir: d, edge, sec: 9 }, { press: -1, fast: true }); if (o.walk) VAULT.R.walk = true;
  if (o.auto !== undefined && window.skyFlow) skyFlow.autoJump = !!o.auto;
  const n0 = g.stats.gapTricks || 0, a0 = g.stats.autoJumps || 0, falls = g.stats.falls || 0, out = { rows: [], glow: [] }; let pressed = false, landed = -1, again = false, autoK = -1; const btn = document.getElementById('tJump');
  for (let k = 0; k < 200; k++) {
    const gone = (c.pos.x - s.from[0]) * d[0] + (c.pos.z - s.from[2]) * d[1], v = Math.hypot(c.vel.x, c.vel.z);
    if (o.stopAt !== undefined && !pressed && edge - gone <= o.stopAt) { VAULT.R.release = true; if (v < .3) { out.stopped = (out.stopped || 0) + 1; if (out.stopped > 30) { pressed = true; c.jumpBuf = U.jumpBuffer || .15; } } }
    else if (o.press !== undefined && !pressed && c.onGround && edge - gone <= o.press * Math.max(v, 3)) { pressed = true; out.vAt = v; c.jumpBuf = U.jumpBuffer || .15; }
    if (autoK < 0 && (g.stats.autoJumps || 0) > a0) autoK = k;
    if (o.lateAfter !== undefined && autoK >= 0 && k === autoK + o.lateAfter) { pressed = true; out.lateAir = !c.onGround; c.jumpBuf = U.jumpBuffer || .15; }
    const was = !!F?.active; VAULT.one(false); const fly = !!F?.active;
    { const on = !!btn?.classList.contains('gap-ready'); if (on !== !!out.glowOn) { out.glowOn = on; out.glow.push([on ? 'on' : 'off', +(edge - gone).toFixed(2), c.onGround ? 'ground' : fly ? 'trick' : 'air']); } }
    if (was && !fly && landed < 0) { landed = k; out.land = { x: c.pos.x, y: c.pos.y, z: c.pos.z, v: Math.hypot(c.vel.x, c.vel.z), inv: c.invuln - I.ceRef(), guarding: !!F.guarding, state: c.state, ground: c.onGround, plan: F.last && { kind: F.last.kind, to: F.last.to, T: F.last.T } }; }
    if (landed >= 0 && k - landed <= 12) { out.rows.push([k - landed, +Math.hypot(c.pos.x - out.land.x, c.pos.z - out.land.z).toFixed(3), +Math.hypot(c.vel.x, c.vel.z).toFixed(2), c.state, +(c.invuln - I.ceRef()).toFixed(3)]); if (o.again && k - landed === 2 && !again) { again = true; c.jumpBuf = U.jumpBuffer || .15; } }
    if (landed >= 0 && k - landed === 14) out.after = { v: Math.hypot(c.vel.x, c.vel.z), inv: c.invuln - I.ceRef(), y: c.pos.y, ground: c.onGround, jumps: g.stats.jumps };
    if (landed >= 0 && k - landed > 50) break;
  }
  VAULT.R.walk = false; I.keys.ShiftLeft = false;
  return Object.assign(out, { tricks: (g.stats.gapTricks || 0) - n0, autos: (g.stats.autoJumps || 0) - a0, falls: (g.stats.falls || 0) - falls, pressed, end: [c.pos.x, c.pos.y, c.pos.z].map(v => +v.toFixed(2)), why: F?.gapWhy ?? null, on: !!window.SKY_VAULT?.gap });
}, [s, opt]);
(async () => {
  const bad = [];
  { const { page, errors, close } = await open({ page: 'index.html', port: 8961, difficulty: 'normal', query: '&paraglider=0&gapTrick=1&campRush=0&autoJump=0', touch: true, viewport: { width: 844, height: 390 } });
    await page.addScriptTag({ path: runner }); const s = spots.tuck;
    let r = await run(page, s, { press: .2 });   // (1)
    assert.equal(r.tricks, 1, '(1) 縁の手前で押すと出る ' + JSON.stringify(r.why)); assert.equal(r.falls, 0); assert.equal(r.land.plan.kind, 'tuck', '(1) 幅 2.25 m の溝は低い前宙');
    assert.ok(Math.hypot(r.land.x - r.land.plan.to.x, r.land.z - r.land.plan.to.z) < .05 && Math.abs(r.land.y - r.land.plan.to.y) < .02, '(1) 決めた床に着く'); assert.ok(r.land.v > 6.2 && r.land.v <= 7.51, '(1) 出る速さ ' + r.land.v);
    assert.ok(r.land.inv > .1 && r.land.inv <= .21 && r.land.guarding, '(1) 着いた後も噛まれない・点滅しない ' + JSON.stringify(r.land)); assert.ok(r.after.inv <= 0 && r.after.v < r.land.v - .2 && r.after.v > 5.9, '(1) 技が終わったら噛まれる・速さは走りへ戻っていく ' + JSON.stringify(r.after));
    r = await run(page, s, { press: .7 }); assert.equal(r.tricks, 0, '(2) 早すぎる押しは、ふつうのジャンプ');
    r = await run(page, s, { stopAt: .9 }); assert.ok(r.pressed && r.tricks === 0, '(2) 縁で止まってから押しても出ない ' + JSON.stringify([r.stopped, r.why]));
    r = await run(page, s, { auto: 1 }); assert.ok(r.autos >= 1 && r.tricks === 0, '(3) 自動ジャンプの押しでは出ない ' + JSON.stringify([r.autos, r.tricks]));
    r = await run(page, s, { auto: 1, press: .25 }); assert.equal(r.tricks, 1, '(3) 自動ジャンプの人も、自分で押せば出る');
    r = await run(page, s, { auto: 1, lateAfter: 6 });   // (6) 跳んで 0.1 秒後に押す
    assert.ok(r.autos >= 1 && r.lateAir && r.tricks === 1, '(6) 自動ジャンプの直後の押しで、決め技に切り替わる ' + JSON.stringify([r.autos, r.lateAir, r.tricks])); assert.equal(r.falls, 0);
    assert.ok(Math.hypot(r.land.x - r.land.plan.to.x, r.land.z - r.land.plan.to.z) < .05 && Math.abs(r.land.y - r.land.plan.to.y) < .02 && r.land.ground, '(6) 決めた床に着く'); assert.ok(r.land.v > 6.2 && r.land.v <= 7.51 && r.land.inv > .05 && r.land.guarding, '(6) 着いた後の速さと噛まれない時間 ' + JSON.stringify(r.land));
    assert.equal(r.land.plan.kind, 'tuck', '(6) 遅い押しでも低い前宙（宙 ' + r.land.plan.T + ' 秒）');
    r = await run(page, s, { auto: 1, lateAfter: 15 }); assert.ok(r.autos >= 1 && r.tricks === 0, '(6) 0.2 秒より後の押しは切り替わらない'); assert.equal(r.falls, 0);
    r = await run(page, s, { auto: 0, press: .05 });   // (7)
    { const on = r.glow.find(x => x[0] === 'on'), off = r.glow.find(x => x[0] === 'off'); assert.ok(on && on[1] <= 2.45 && on[1] >= 1.6 && on[2] === 'ground', '(7) 縁の 2.3 m 手前あたりから光る ' + JSON.stringify(r.glow)); assert.ok(off && r.tricks === 1 && !r.glowOn, '(7) 技が出たら消える ' + JSON.stringify(r.glow)); }
    r = await run(page, s, { auto: 1, lateAfter: 99 }); { const off = r.glow.find(x => x[0] === 'off'); assert.ok(off && off[2] === 'air' && off[1] < -.6 && off[1] > -2, '(7) 自動ジャンプが跳んだ後も、切り替えられる 0.2 秒の間は光ったまま ' + JSON.stringify(r.glow)); assert.ok(!r.glowOn && r.tricks === 0); }
    await run(page, s, { auto: 0, press: 9 });
    bad.push(...errors.filter(e => !/ERR_|Failed to load|403/.test(e))); await close(); }
  { const { page, errors, close } = await open({ page: 'temple.html', port: 8962, difficulty: 'normal', query: '&paraglider=0&gapTrick=1&campRush=0&autoJump=0', touch: true, viewport: { width: 844, height: 390 } });
    await page.addScriptTag({ path: runner }); await page.evaluate(() => { __game.GAME.t = 100; }); const s = spots.precision;
    let r = await run(page, s, { press: .2 });   // (4)
    assert.equal(r.tricks, 1, '(4) 細い足場でも出る ' + JSON.stringify(r.why)); assert.equal(r.land.plan.kind, 'precision'); assert.equal(r.falls, 0); assert.ok(r.land.v < .01, '(4) 着いた所で止まる');
    const held = r.rows.filter(x => x[0] >= 1 && x[0] <= 6); assert.ok(held.length >= 5 && held.every(x => x[1] < .01 && x[2] < .01), '(4) 倒したままでも 0.12 秒は動かない ' + JSON.stringify(r.rows.slice(0, 9)));
    r = await run(page, s, { press: .2, again: true }); assert.equal(r.tricks, 1); assert.ok(r.rows.some(x => x[0] > 7 && x[3] !== 'ledge' && x[1] > .05) || r.after.jumps > 0, '(4) 止まっている間の押しは、止まり終わってから跳ぶ ' + JSON.stringify(r.rows));
    r = await run(page, spots.dive, { press: .2 }); assert.equal(r.tricks, 1, '寺の屋根から屋根：出る ' + JSON.stringify(r.why)); assert.equal(r.falls, 0); { const want = { stride: .10, tuck: .20, dive: .40, precision: .12, flip: .20 }[r.land.plan.kind]; assert.ok(Math.abs(r.land.inv - want) < .012, '噛まれない尾は技ごと（' + r.land.plan.kind + ' ' + r.land.inv.toFixed(3) + '）'); console.log('寺の屋根から屋根', r.land.plan.kind); }
    bad.push(...errors.filter(e => !/ERR_|Failed to load|403/.test(e))); await close(); }
  { const { page, errors, close } = await open({ page: 'index.html', port: 8963, difficulty: 'normal', query: '&paraglider=0&campRush=0&autoJump=0', touch: true, viewport: { width: 844, height: 390 } });
    await page.addScriptTag({ path: runner });
    const r = await run(page, spots.tuck, { press: .2 }); assert.ok(!r.on && r.tricks === 0, '(5) スイッチなしでは出ない'); assert.equal(r.falls, 0); assert.deepEqual(r.glow, [], '(5) スイッチなしではボタンも光らない');
    const layers = await page.evaluate(() => document.body.dataset.skyHumanDodgePoses); assert.ok(layers !== undefined);
    bad.push(...errors.filter(e => !/ERR_|Failed to load|403/.test(e))); await close(); }
  // (8) 12/24 マップを移る・練習場を開くと ?gapTrick=1 が落ちて、切のまま遊ばれていた（本人「ヒントでてる？」）
  { const { page, close } = await open({ page: 'index.html', port: 8964, difficulty: 'normal', query: '&gapTrick=1', touch: true, viewport: { width: 844, height: 390 } });
    const links = await page.evaluate(() => [...document.querySelectorAll('a[href*="canyon.html?"]')].map(a => a.getAttribute('href')));
    assert.ok(links.length > 0 && links.every(h => /gapTrick=1/.test(h)), '(8) 練習場のリンクにスイッチが付く');
    assert.ok(await page.evaluate(() => window.skyMapGo.start('temple')), '(8) マップを移れる');
    await page.waitForURL(/temple\.html/, { timeout: 30000 }); assert.ok(/gapTrick=1/.test(page.url()), '(8) 寺へ移ってもスイッチが付いている：' + page.url());
    await close(); }
  assert.deepEqual(bad, [], 'ページのエラー'); console.log('PASS gap trick');
})().catch(e => { console.error(e); process.exit(1); });
