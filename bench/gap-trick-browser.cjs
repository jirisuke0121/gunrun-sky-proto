// 跳び移りの決め技（gap-trick.js・flow-vault.js、docs/GAP_TRICK_2026-12-24.md の 17 章）を実ゲームで：node bench/gap-trick-browser.cjs
//   (1) 既定（12/24 夜から）：縁の手前で押すと出る・決めた床に着く・出る速さは 7.5 m/s まで・着いた後も技が終わるまで噛まれない（体は点滅しない）
//   (2) 早すぎる押し・縁で止まってからの押しは、ふつうのジャンプ（速さの下限 4.5 m/s は乗り越えの技と同じ＝歩き 4.6 m/s でも出る）
//   (3) 自動ジャンプの押しでは出ない
//   (4) 細い足場（③）：着いた所で止まる・倒したままでも 0.12 秒は動かない・その間の押しは持ち越す
//   (5) スイッチなし（既定）：同じ押しで何も変わらない
//   (6) 少し遅い押し：自動ジャンプが跳んで 0.2 秒以内に押すと、その跳びが決め技に切り替わる（0.2 秒より後は切り替わらない）
//   (7) ジャンプボタンは、今押せば出る間だけ光る（12/24 夜 2 から、縁の 0.6 秒前から）
//   (9) 光っている間の早めの押し：走り続けて、出る所で決め技になる・途中で止まったら押しは消えず、ふつうのジャンプになる
//   (11) 決め技の勢い：着いて 1.2 秒は 7.5 m/s のまま・上限は越えない・重ならない・止まれば終わる（12/25）
//   (10) まっすぐ先に着く床が無いときは 20° まで曲げて出す（実プレイの押しで数える）・?gapTurn=0&gapEarly=0 で前
//   (11) 曲がりながらの押し（実プレイ）は、曲がる前の向きへ飛ばず、倒している方へ出る・?gapWish=0 で前
const { open } = require('../tools/temple/harness.cjs'), path = require('node:path'), assert = require('node:assert/strict');
const { RUN: turns } = require('../tools/gap/turns.cjs'), turned = require('../tools/gap/data/turns-touch.json'), spots = require('../tools/gap/spots.json'), runner = path.join(__dirname, '../tools/vault/runner.js');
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
  { const { page, errors, close } = await open({ page: 'index.html', port: 8961, difficulty: 'normal', query: '&paraglider=0&campRush=0&autoJump=0', touch: true, viewport: { width: 844, height: 390 } });
    await page.addScriptTag({ path: runner }); const s = spots.tuck;
    let r = await run(page, s, { press: .2 });   // (1)
    assert.equal(r.tricks, 1, '(1) 縁の手前で押すと出る ' + JSON.stringify(r.why)); assert.equal(r.falls, 0); assert.equal(r.land.plan.kind, 'tuck', '(1) 幅 2.25 m の溝は低い前宙');
    assert.ok(Math.hypot(r.land.x - r.land.plan.to.x, r.land.z - r.land.plan.to.z) < .05 && Math.abs(r.land.y - r.land.plan.to.y) < .02, '(1) 決めた床に着く'); assert.ok(r.land.v > 6.2 && r.land.v <= 7.51, '(1) 出る速さ ' + r.land.v);
    assert.ok(r.land.inv > .1 && r.land.inv <= .21 && r.land.guarding, '(1) 着いた後も噛まれない・点滅しない ' + JSON.stringify(r.land)); assert.ok(r.after.inv <= 0 && r.rows[10][2] > 7.3 && r.rows[10][2] <= 7.51, '(1) 技が終わったら噛まれる・着いた後も 7.5 m/s が続く（(11) で戻る所まで見る） ' + JSON.stringify(r.after));
    // (11) 決め技の勢い：着いて 1.2 秒は 7.5 m/s のまま（自分の広い床の上で測る）→ 走りの速さへ戻る。止まれば終わる。続けても 7.5 m/s を越えない・走らない人（歩き）は速くならない
    const rush = o => page.evaluate(o => { const g = __game, I = __skyInternals, c = g.P, F = skyFlowVault; VAULT.start({ from: [9.5, 8, 7.5], dir: [1, 0], edge: 99, sec: 9 }, { press: -1, fast: true }); const v = []; let yaw = c.yaw;   // 中央屋上の広い所を、半径 2 m ほどの輪で走る
      const go = on => { yaw -= .055; c.yaw = yaw; if (skyFollowCamera.view) skyFollowCamera.view.yaw = yaw; I.keys.KeyW = on; I.keys.ShiftLeft = !!o.walk; c.invuln = I.ceRef() + 9; for (const z of I.Jt) { z.dead = true; z.remove = true; } g.advance(1 / 60); };
      for (let i = 0; i < 20; i++) go(true); F.rush = F.RUSH; for (let i = 0; i < 150; i++) { if (o.again && i === 30) F.rush = F.RUSH; go(!(o.stop && i >= 20 && i < 45)); v.push(+Math.hypot(c.vel.x, c.vel.z).toFixed(2)); }
      I.keys.KeyW = I.keys.ShiftLeft = false; return { v, at: [c.pos.x, c.pos.y, c.pos.z], RUSH: F.RUSH }; }, o);
    let q = await rush({}); assert.ok(q.RUSH === 1.2 && Math.max(...q.v) <= 7.51 && q.v.slice(8, 68).every(v => v > 7.3), '(11) 1.2 秒は 7.5 m/s ' + JSON.stringify(q)); assert.ok(q.v[118] <= 6.05, '(11) その後は走りの速さ ' + q.v[118]);
    q = await rush({ again: true }); assert.ok(Math.max(...q.v) <= 7.51 && q.v[98] > 7.3 && q.v[148] <= 6.05, '(11) 続けても重ならない（秒数が戻るだけ）'); q = await rush({ stop: true }); assert.ok(q.v[60] <= 6.05, '(11) 止まったら終わる ' + q.v.slice(40, 64)); q = await rush({ walk: true }); assert.ok(q.v[20] < 5, '(11) 歩きは速くならない ' + q.v[20]);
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
    { const on = r.glow.find(x => x[0] === 'on'), off = r.glow.find(x => x[0] === 'off'); assert.ok(on && on[1] <= 3.9 && on[1] >= 3 && on[2] === 'ground', '(7) 縁の 3.6 m 手前（0.6 秒前）あたりから光る ' + JSON.stringify(r.glow)); assert.ok(off && off[2] === 'trick' && r.tricks === 1 && !r.glow.some(x => x[0] === 'on' && x !== on && x[1] > -5), '(7) 技が出たら消える（次の縁に近づけばまた光る） ' + JSON.stringify(r.glow)); }
    r = await run(page, s, { auto: 1, lateAfter: 999 }); { const off = r.glow.find(x => x[0] === 'off'); assert.ok(off && off[2] === 'air' && off[1] < -.6 && off[1] > -2, '(7) 自動ジャンプが跳んだ後も、切り替えられる 0.2 秒の間は光ったまま ' + JSON.stringify(r.glow)); assert.ok(r.tricks === 0); }
    // (9)
    r = await run(page, s, { auto: 0, press: .55 }); assert.equal(r.tricks, 1, '(9) 0.55 秒前の押しでも出る ' + JSON.stringify(r.why)); assert.equal(r.falls, 0); assert.ok(Math.hypot(r.land.x - r.land.plan.to.x, r.land.z - r.land.plan.to.z) < .15 && r.land.ground, '(9) 決めた床に着く ' + JSON.stringify([r.land, r.rows.slice(0, 3)]));
    assert.ok(await page.evaluate(() => skyFlowVault.counts.early) >= 1, '(9) 記録に数える');
    r = await page.evaluate(([from, dir, edge]) => { const g = __game, I = __skyInternals, c = g.P, F = skyFlowVault; VAULT.start({ from, dir, edge, sec: 9 }, { press: -1, fast: true }); const n0 = g.stats.gapTricks || 0, j0 = g.stats.jumps; let held = 0, k = 0;
      for (; k < 200; k++) { const left = edge - ((c.pos.x - from[0]) * dir[0] + (c.pos.z - from[2]) * dir[1]); if (left <= .57 * 6 && !held && c.jumpBuf <= 0) { c.jumpBuf = I.U.jumpBuffer || .15; VAULT.one(false); held = F.held ? 1 : -1; VAULT.R.release = true; } VAULT.one(false); if (held && !c.onGround) break; }
      VAULT.R.release = false; return { held, tricks: (g.stats.gapTricks || 0) - n0, jumps: g.stats.jumps - j0, air: !c.onGround, k }; }, [s.from, s.dir, s.take + s.edge]);
    assert.ok(r.held === 1 && r.tricks === 0 && r.jumps === 1 && r.air, '(9) 待っている間に止まったら、ふつうのジャンプに返す ' + JSON.stringify(r));
    // (10)
    r = await page.evaluate(P => { const I = __skyInternals, c = I.c, F = skyFlowVault; __game.setMode('play'); skyAutoDodge.reset(); const t = []; let straight = 0; for (const [x, y, z, yaw] of P) { F.reset(); Object.assign(c, { state: 'normal', onGround: true, h: 1.75 }); c.pos.set(x, y, z); c.vel.set(-Math.sin(yaw) * 6, 0, -Math.cos(yaw) * 6); const q = F.lookGap(true); if (!q.why) q.turn ? t.push(q.turn) : straight++; } return { straight, t }; }, require('../tools/gap/data/presses-touch.json'));
    assert.ok(r.straight >= 25 && r.t.length >= 8 && r.t.every(a => Math.abs(a) <= 20), '(10) 向きのずれを許す ' + JSON.stringify(r)); console.log('実プレイの押し 168 回：まっすぐ', r.straight, '曲げて', r.t.length);
    // (11)
    { const o = (await page.evaluate(turns, { real: turned, N: 0 })).real, t = o.filter(x => x.a.plan).map(x => x.a.plan.off); assert.ok(o.length >= 70, '(11) 置けた回 ' + o.length); assert.ok(t.length >= 9 && t.every(v => v <= 30), '(11) 曲がりながらの押しは、倒している方へ ' + JSON.stringify(t)); assert.ok(o.every(x => !x.a.fell || x.b.fell), '(11) 技のせいで落ちない'); console.log('曲がりながらの押し', o.length, '回：決め技', t.length, '倒した向きとのずれ 最大', Math.max(...t) + '°'); }
    await run(page, s, { auto: 0, press: 9 });
    bad.push(...errors.filter(e => !/ERR_|Failed to load|403/.test(e))); await close(); }
  { const { page, errors, close } = await open({ page: 'temple.html', port: 8962, difficulty: 'normal', query: '&paraglider=0&campRush=0&autoJump=0', touch: true, viewport: { width: 844, height: 390 } });
    await page.addScriptTag({ path: runner }); await page.evaluate(() => { __game.GAME.t = 100; }); const s = spots.precision;
    let r = await run(page, s, { press: .2 });   // (4)
    assert.equal(r.tricks, 1, '(4) 細い足場でも出る ' + JSON.stringify(r.why)); assert.equal(r.land.plan.kind, 'precision'); assert.equal(r.falls, 0); assert.ok(r.land.v < .01, '(4) 着いた所で止まる');
    const held = r.rows.filter(x => x[0] >= 1 && x[0] <= 6); assert.ok(held.length >= 5 && held.every(x => x[1] < .01 && x[2] < .01), '(4) 倒したままでも 0.12 秒は動かない ' + JSON.stringify(r.rows.slice(0, 9)));
    r = await run(page, s, { press: .2, again: true }); assert.equal(r.tricks, 1); assert.ok(r.rows.some(x => x[0] > 7 && x[3] !== 'ledge' && x[1] > .05) || r.after.jumps > 0, '(4) 止まっている間の押しは、止まり終わってから跳ぶ ' + JSON.stringify(r.rows));
    r = await run(page, spots.dive, { press: .2 }); assert.equal(r.tricks, 1, '寺の屋根から屋根：出る ' + JSON.stringify(r.why)); assert.equal(r.falls, 0); { const want = { stride: .10, tuck: .20, dive: .40, precision: .12, flip: .20 }[r.land.plan.kind]; assert.ok(Math.abs(r.land.inv - want) < .012, '噛まれない尾は技ごと（' + r.land.plan.kind + ' ' + r.land.inv.toFixed(3) + '）'); console.log('寺の屋根から屋根', r.land.plan.kind); }
    bad.push(...errors.filter(e => !/ERR_|Failed to load|403/.test(e))); await close(); }
  { const { page, errors, close } = await open({ page: 'index.html', port: 8963, difficulty: 'normal', query: '&paraglider=0&gapTrick=0&campRush=0&autoJump=0', touch: true, viewport: { width: 844, height: 390 } });
    await page.addScriptTag({ path: runner });
    const r = await run(page, spots.tuck, { press: .2 }); assert.ok(!r.on && r.tricks === 0, '(5) ?gapTrick=0 では出ない'); assert.equal(r.falls, 0); assert.deepEqual(r.glow, [], '(5) スイッチなしではボタンも光らない');
    const layers = await page.evaluate(() => document.body.dataset.skyHumanDodgePoses); assert.ok(layers !== undefined);
    bad.push(...errors.filter(e => !/ERR_|Failed to load|403/.test(e))); await close(); }
  { const { page, close } = await open({ page: 'index.html', port: 8965, difficulty: 'normal', query: '&paraglider=0&campRush=0&autoJump=0&gapTurn=0&gapEarly=0', touch: true, viewport: { width: 844, height: 390 } });
    await page.addScriptTag({ path: runner }); let r = await run(page, spots.tuck, { press: .55 }); assert.equal(r.tricks, 0, '(10) 切なら、早めの押しはふつうのジャンプ'); r = await run(page, spots.tuck, { press: .2 }); assert.equal(r.tricks, 1); await close(); }
  // (8) 12/24 マップを移る・練習場を開くと ?gapTrick=1 が落ちて、切のまま遊ばれていた（本人「ヒントでてる？」）
  { const { page, close } = await open({ page: 'index.html', port: 8964, difficulty: 'normal', query: '&gapTrick=0', touch: true, viewport: { width: 844, height: 390 } });
    const links = await page.evaluate(() => [...document.querySelectorAll('a[href*="canyon.html?"]')].map(a => a.getAttribute('href')));
    assert.ok(links.length > 0 && links.every(h => /gapTrick=0/.test(h)), '(8) 練習場のリンクにスイッチが付く');
    assert.ok(await page.evaluate(() => window.skyMapGo.start('temple')), '(8) マップを移れる');
    await page.waitForURL(/temple\.html/, { timeout: 30000 }); assert.ok(/gapTrick=0/.test(page.url()), '(8) 寺へ移ってもスイッチが付いている：' + page.url());
    await close(); }
  assert.deepEqual(bad, [], 'ページのエラー'); console.log('PASS gap trick');
})().catch(e => { console.error(e); process.exit(1); });
