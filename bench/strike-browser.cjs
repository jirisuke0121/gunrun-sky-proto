// 素手の一撃（strike.js・strike-view.js、12/25 から既定・`?strike=0` で前。docs/STRIKE_2026-12-25.md）を実ゲームで確かめる。
//   node bench/strike-browser.cjs [index.html|temple.html]
// (1) ?strike=0 では一撃が出ず、素手の押しは今までのナイフ・技の回数は次のランへ持ち越さない
// (2) 押すと前の 1〜2 体が約 5 m 斜め横へ飛び、残りが 1 減る。人の位置と速さは変わらない。空振りは減らない
// (3) 技 2 つで 1 回分・3 回まで／残り 0 はナイフ／銃を持てば銃・弾切れは一撃
// (4) 縁の近くなら落ちて、倒した数になる。撃たずに逃げ切れば、倒していても 1.3 倍（サーバーが対応している版のときだけ）
// (5) 決め技の宙で押しても、着いてから出る。つかまれている間・よじ登りの間は出ない
//     押すのはスマホの射撃ボタン（#tFire）。作り物の E キーは使わない（窓に直に送ると、スライディングと射撃が同時に出る。本物の E はスライディングだけ）
//     すれ違いざま（直前まで前にいた相手）は横や後ろでも当たる。後ろから追って来ただけの相手には当たらない・光らない
// (7) PC：左クリックで出る・残弾の場所に絵
// (6) ボタンの絵・残りの点・届く相手がいる時の光。初めての一撃で新しいシェーダーを組まない
const assert = require('node:assert/strict'), path = require('node:path'), { open } = require('../tools/temple/harness.cjs');
const file = process.argv[2] || 'index.html', port = +process.env.SKY_TEST_PORT || 18962, stage = path.join(__dirname, '../tools/strike/stage.js');
const BARE = '{"top":[],"total":0,"ok":true,"bareBonus":1}';   // 記録サーバーが bare を検算できる版
const Q = '&paraglider=0&campRush=0&returnRush=0&loopRush=0&manualFire=1&probe=0&fallSave=0', real = e => e.filter(x => !/ERR_|Failed to load|403/.test(x));
let n = 0; const ok = (name, more = '') => { n++; console.log('ok', name, more); };
(async () => {
  { // (1)
    const { page, errors, close } = await open({ page: file, port, difficulty: 'normal', touch: true, viewport: { width: 844, height: 390 }, query: Q + '&strike=0' });
    const r = await page.evaluate(() => {
      const g = __game, I = __skyInternals, rr = g.debug.renderer; rr.render = () => {}; for (let i = 0; i < 20; i++) g.frameOnce(1 / 60); I.U.gunOn = false; I.nn.cd = 0; I.nn.t = 0; const b = document.getElementById('tFire'), ev = t => b.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 77, pointerType: 'touch' }));
      ev('pointerdown'); const knife = I.nn.t > 0; ev('pointerup'); g.frameOnce(1 / 60);
      Object.assign(g.stats, { gapTricks: 7, leaps: 5, gapAuto: 9 }); g.startGame(); const s = g.stats;
      return { strike: !!window.skyStrike || !!window.SKY_STRIKE?.on, tags: [...document.scripts].filter(x => /\/strike(-view)?\.js/.test(x.src)).length, knife, reset: [s.gapTricks, s.leaps, s.gapAuto], face: document.getElementById('tFire').className };
    });
    assert.equal(r.strike, false); assert.equal(r.tags, 2); assert.equal(r.knife, true); assert.deepEqual(r.reset, [0, 0, 0]); assert.doesNotMatch(r.face, /strike/); assert.deepEqual(real(errors), []); await close(); ok('?strike=0 は前のまま：一撃は出ない・素手はナイフ・技の回数はランごとに 0 から');
  }
  const { page, errors, close } = await open({ page: file, port: port + 1, difficulty: 'normal', touch: true, viewport: { width: 844, height: 390 }, query: Q, api: BARE });
  try {
    await page.addScriptTag({ path: stage }); await page.waitForFunction(() => document.body.dataset.skyHumanLoaded === 'true');
    await page.evaluate(() => { window.T = { seed: v => { let q = v >>> 0; Math.random = () => ((q = (Math.imul(q, 1664525) + 1013904223) >>> 0) / 4294967296); for (let i = 0; i < 8; i++) Math.random(); },
      lanes: STAGE.lanes(9, 1.6), tap: () => { const b = document.getElementById('tFire'); for (const k of ['pointerdown', 'pointerup']) b.dispatchEvent(new PointerEvent(k, { bubbles: true, cancelable: true, pointerId: 77, pointerType: 'touch' })); }, step: (k, f) => { for (let i = 0; i < k; i++) { f?.(i); __game.frameOnce(1 / 60); } } }; });
    // (2) 飛ばす
    const hit = await page.evaluate(() => {
      const c = __skyInternals.c, out = []; for (const [k, lane] of [T.lanes[0], T.lanes[T.lanes.length >> 1], T.lanes[T.lanes.length - 1]].entries()) for (const zs of [[[8, .1]], [[8, .2], [8.6, -.8]]]) {
        T.seed(100 + k); STAGE.start({ lane, zs, press: 2.7, charges: 2, hp: 50 }); let at = null, slow = 9; for (let i = 0; i < 80; i++) { STAGE.one(false); if (STAGE.S.pressed >= 0 && at === null && skyStrike.counts.used) at = STAGE.cast.map(z => [z.pos.x, z.pos.z, z.hp]); if (i > 12 && i < 64) slow = Math.min(slow, Math.hypot(c.vel.x, c.vel.z)); }
        const far = at ? STAGE.cast.map((z, i) => Math.hypot(z.pos.x - at[i][0], z.pos.z - at[i][1])) : [], hp = at ? at.map(q => q[2]) : [], n = skyStrike.charges, u = { ...skyStrike.counts };
        // 追手に体でふさがれると、一撃なしでは押し戻される（道が空くのは一撃の効き目）。人の動きが同じかは、追手を遠くへどけて「空振りあり・なし」で比べる
        const alone = press => { T.seed(200 + k); STAGE.start({ lane, zs: [[8, 0]], press: -1, charges: 2 }); const path = []; for (let i = 0; i < 80; i++) { for (const z of STAGE.cast) z.pos.y = -60; if (press && i === 20) T.tap(); STAGE.one(false); path.push([c.pos.x, c.pos.y, c.pos.z, Math.hypot(c.vel.x, c.vel.z)]); } return { path, w: skyStrike.counts.whiff }; }, A = alone(true), B = alone(false); let d = 0; A.path.forEach((p, i) => p.forEach((v, j) => { d = Math.max(d, Math.abs(v - B.path[i][j])); }));
        out.push({ one: zs.length === 1, far, hp, n, hits: u.hits, used: u.used, slow, d, w: A.w });
      } return out;
    });
    for (const r of hit) { assert.equal(r.used, 1); assert.ok(r.hits >= 1 && r.hits <= 2); assert.equal(r.n, 1); if (r.one) assert.ok(r.slow > 5.9, '蹴っても走りの速さは落ちない ' + r.slow); assert.equal(r.w, 1); assert.ok(r.d < 1e-9, '人の位置・速さは空振りあり・なしで同じ: ' + r.d); assert.ok(r.hp.some(h => Math.abs(h - 48.6) < 1e-6), 'ダメージはナイフと同じ 1.4：' + r.hp); }
    const far = hit.flatMap(r => r.far.slice().sort((a, b) => b - a).slice(0, r.hits)); assert.ok(Math.min(...far) > 3.5 && Math.max(...far) < 9, '飛ぶ距離 ' + far.map(x => x.toFixed(1))); ok('前の追手だけが飛ぶ・残り 2 → 1・走りの速さは落ちない・人の位置は 1 コマも変わらない', '飛んだ m ' + far.map(x => x.toFixed(1)).join(' '));
    const whiff = await page.evaluate(() => { STAGE.start({ lane: T.lanes[0], zs: [[9, 0]], press: -1, charges: 2 }); for (const z of STAGE.cast) z.pos.y -= 40; T.tap(); T.step(60); return { n: skyStrike.charges, w: skyStrike.counts.whiff }; }); assert.deepEqual(whiff, { n: 2, w: 1 }); ok('空振りでは減らない');
    // すれ違いざまと、後ろから追って来た相手：どちらにも当たる（12/25 夜から。逃げる人の追手は後ろから来る）
    const pass = await page.evaluate(() => { const c = __skyInternals.c, out = {}, lane = T.lanes[T.lanes.length >> 1], [dx, dz] = lane.d;
      T.seed(400); STAGE.start({ lane, zs: [[5, 1]], still: 1, after: 8, charges: 2, hp: 50 }); let at = null, lit = false, dir = null; for (let i = 0; i < 90; i++) { STAGE.one(false); if (STAGE.S.pressed < 0) lit ||= skyStrike.inRange; const z = STAGE.cast[0]; if (skyStrike.counts.used && !at) at = [(z.pos.x - c.pos.x) * dx + (z.pos.z - c.pos.z) * dz, z.pos.x, z.pos.z]; if (at && !dir && Math.hypot(z.vel.x, z.vel.z) > 8) { const v = Math.hypot(z.vel.x, z.vel.z); dir = (z.vel.x * dx + z.vel.z * dz) / v; } }
      out.late = { used: skyStrike.counts.used, late: skyStrike.counts.late, behind: at?.[0], dir, lit, far: at ? Math.hypot(STAGE.cast[0].pos.x - at[1], STAGE.cast[0].pos.z - at[2]) : 0 };
      T.seed(401); STAGE.start({ lane, zs: [[9, 0]], press: -1, charges: 2, hp: 50 }); let light = 0; for (let i = 0; i < 60; i++) { const z = STAGE.cast[0]; z.pos.set(c.pos.x - dx * 1.6, c.pos.y, c.pos.z - dz * 1.6); z.vel.set(dx * 6.4, 0, dz * 6.4); if (i === 25) T.tap(); STAGE.one(false); if (skyStrike.inRange) light++; }
      out.chase = { used: skyStrike.counts.used, whiff: skyStrike.counts.whiff, n: skyStrike.charges, light }; return out; });
    assert.equal(pass.late.used, 1, JSON.stringify(pass)); assert.ok(pass.late.behind < -.5, '当たった時、相手は後ろ ' + pass.late.behind); assert.ok(Math.abs(pass.late.dir) < .85, 'カメラの方（真後ろ）へは飛ばさない ' + pass.late.dir); assert.ok(pass.late.far > 3); assert.equal(pass.late.lit, true);
    assert.equal(pass.chase.used, 1); assert.equal(pass.chase.whiff, 0); assert.equal(pass.chase.n, 1); assert.ok(pass.chase.light > 10, '後ろの相手でも光る ' + pass.chase.light); ok('すれ違いざまの相手にも、後ろから追って来た相手にも当たる・光る。真後ろへは飛ばさない', `後ろ ${(-pass.late.behind).toFixed(1)} m`);
    // 蹴ったばかりの相手には光らず、続けて押しても当たらない・減らない
    const twice = await page.evaluate(() => { T.seed(500); STAGE.start({ lane: T.lanes[T.lanes.length >> 1], zs: [[8, .1]], press: 2.7, charges: 3, hp: 50 }); let light = 0, again = -1; for (let i = 0; i < 90; i++) { STAGE.one(false); if (!skyStrike.counts.used) continue; if (skyStrike.inRange && i > STAGE.S.pressed + 14) light++; if (again < 0 && !skyStrike.move) again = i; if (again === i) T.tap(); } return { used: skyStrike.counts.used, whiff: skyStrike.counts.whiff, n: skyStrike.charges, light }; });
    delete twice.whiff; assert.deepEqual(twice, { used: 1, n: 2, light: 0 }); ok('蹴ったばかりの相手には光らない・続けて押しても減らない');
    // (3) たまり方・ナイフ・銃（ノーマルの回数。難易度ごとの違いは (8)）
    const rule = await page.evaluate(() => {
      const S = skyStrike, I = __skyInternals, st = __game.stats, out = {}; STAGE.start({ lane: T.lanes[0], zs: [[9, 0]], press: -1 }); S.reset(); out.start = S.charges; const tick = () => { T.step(2, () => { I.z.spawnT = 1e9; }); return [S.charges, S.tricks]; };
      const R = S.rule; out.R = [R.start, R.max, R.need]; out.level = S.level;
      st.gapTricks += R.need - 1; out.a = tick(); st.leaps++; out.b = tick(); skyParry.stats.parries += R.need + 1; out.c = tick(); st.gapTricks += 5; out.d = tick();
      S.charges = 0; I.nn.cd = I.nn.t = 0; T.tap(); out.knife = I.nn.t > 0; out.none = !S.move;
      S.charges = 2; I.U.gunOn = true; I.Et.ammo = 5; I.Et.reloadT = 0; T.tap(); out.gun = !S.move && !S.bare; T.step(2); I.Et.ammo = 0; I.Et.reserve = 0; I.Et.reloadT = 0; I.Et.autoReload = 0; I.U.reserveAmmo = 24; out.dryBare = S.bare; T.tap(); out.dry = !!S.move; I.U.gunOn = false; T.step(60); return out;
    });
    const [s0, m, need] = rule.R; assert.equal(rule.level, 'normal'); assert.equal(rule.start, s0);
    assert.deepEqual([rule.a, rule.b, rule.c, rule.d], [[s0, need - 1], [s0 + 1, 0], [m, need - 1], [m, need - 1]], JSON.stringify(rule)); assert.equal(rule.knife && rule.none, true); assert.equal(rule.gun, true); assert.equal(rule.dryBare && rule.dry, true); ok(`ノーマルは技 ${need} つで 1 回分・${m} まで／0 ならナイフ／銃があれば銃／弾切れなら一撃`);
    // (4) 縁で落とす → 倒した数。1.3 倍
    const drop = await page.evaluate(() => {   // 飛ぶ線の下が 6.4 m 先までずっと 4.6 m 以上深い所だけを合否に使う（途中に別の足場があれば、そこへ着いて登り直して来る＝今の落下の決まりどおり）
      const I = __skyInternals, out = [], deepAt = (x0, y0, z0, dx, dz) => { let lip = false; for (let s = .4; s <= 6.4; s += .4) { const x = x0 + dx * s, z = z0 + dz * s; if (!I.oe(x, y0 + .35, z, .25, 1.2)) return false; if (!I.raycast(x, y0 + .4, z, 0, -1, 0, 5)) lip = true; else if (lip || s > 4.4) return false; } return lip; };
      // 先に絞る：当たるはずの所（5.2〜6.2 m 先）から、ゲームと同じ決まりで選ばれる向き（左右どちらの脚でも）が深い縁の通路だけ
      const R = skyStrike.rules, C = skyStrike.STRIKE, probe = (z, d) => { let room = 0; for (let s = .4; s <= C.fly; s += .4) { const x = z.pos.x + d.x * s, zz = z.pos.z + d.z * s; if (!I.oe(x, z.pos.y + .35, zz, .25, 1.2)) return { room, lip: null }; if (!I.raycast(x, z.pos.y + .4, zz, 0, -1, 0, C.drop + .4)) return { room: s, lip: s }; room = s; } return { room, lip: null }; };
      const near = STAGE.lanes(8, 1.2).filter(L => [5.2, 5.7, 6.2].every(f => { const z = { pos: { x: L.x + L.d[0] * f, y: L.y, z: L.z + L.d[1] * f } }, u = { x: L.d[0], z: L.d[1] }, k = R.pickSide([{ z, u, d: 1.2 }], u, 1, probe), w = R.throwOf(z, u, k, probe); return w.lip !== null && deepAt(z.pos.x, L.y, z.pos.z, w.dir.x, w.dir.z); })), step = Math.max(1, near.length / 60 | 0);
      T.seed(300); for (let k = 0; k < near.length && out.length < 4; k += step) { const lane = near[k]; STAGE.start({ lane, zs: [[8.4, 0]], press: 2.6, charges: 2, hp: 8 }); const z = STAGE.cast[0], k0 = __game.stats.kills || 0; let hit = null, deep = null;
        for (let i = 0; i < 420 && !z.dead; i++) { STAGE.one(false); if (STAGE.S.pressed >= 0) __game.keys.KeyW = false; if (skyStrike.counts.used && !hit) hit = [z.pos.x, z.pos.y, z.pos.z]; const v = Math.hypot(z.vel.x, z.vel.z); if (hit && deep === null && v > 8) { deep = deepAt(...hit, z.vel.x / v, z.vel.z / v); if (!deep) break; } }
        if (!deep) continue; T.step(5); out.push({ at: [lane.x, lane.y, lane.z], dead: z.dead, kills: (__game.stats.kills || 0) - k0, count: skyStrike.counts.kills, drops: skyStrike.counts.drops, lips: skyStrike.counts.lips }); } return out;
    });
    assert.ok(drop.length >= (file === 'temple.html' ? 1 : 2), '深い縁のある通路 ' + drop.length);   // 寺は、幅 2.4 m 以上の通路のすぐ横が 4.6 m 以上深い所が 2 本だけ（12/25 に数えた）
    for (const r of drop) { assert.equal(r.dead, true, JSON.stringify(r)); assert.deepEqual([r.kills, r.count, r.drops, r.lips], [1, 1, 1, 1], JSON.stringify(r)); } ok('縁の近くなら落ちて、倒した数になる', drop.length + ' か所');
    const bonus = await page.evaluate(() => { const s = __game.stats; s.kills = 3; s.shots = 0; s.jumpGunLaunches = 0; __game.GAME.t = 119.95; __skyInternals.c.life = 5; for (let i = 0; i < 12 && !__game.GAME.over; i++) __game.advance(1 / 60); __game.advance(1.5); return true; });
    assert.ok(bonus); await page.waitForFunction(() => document.getElementById('unityResultCard')?.dataset.complete === 'true', null, { timeout: 60000 });
    const card = JSON.parse(await page.locator('#unityResultCard').getAttribute('data-score')), sub = card.survival + card.damage + card.kill; assert.equal(card.kills, 3); assert.equal(card.parkour, true); assert.equal(card.parkourBonus, Math.floor(sub * .3 + 1e-7)); assert.equal(card.total, sub + card.parkourBonus);
    assert.equal(card.bare, true); assert.match(await page.locator('#unityParkourFormula').innerText(), /銃撃なしで完走/); assert.match(await page.locator('.unity-score-rule').textContent(), /素手で倒すのはよい/); ok('撃たずに逃げ切れば、3 体倒していても 1.3 倍（サーバーが対応している版）', `${sub} → ${card.total}`);
    assert.deepEqual(await page.evaluate(() => ['', '?strike=1', '?strike=0'].map(q => skyRuleFlags.inSearch(q).includes('strike'))), [false, false, true]); ok('URL なしと ?strike=1 は順位に入る・?strike=0 は入らない（rule-flags.js）');
    await close();
  } catch (e) { await close(); throw e; }
  { // (4') 記録サーバーが前の版（bareBonus なし）：倒していたら 1.3 倍にしない＝順位に入らない点を作らない
    const { page, errors, close } = await open({ page: file, port: port + 7, difficulty: 'normal', touch: true, viewport: { width: 844, height: 390 }, query: Q });
    await page.evaluate(() => { const g = __game, s = g.stats; g.debug.renderer.render = () => {}; for (let i = 0; i < 20; i++) g.frameOnce(1 / 60); s.kills = 3; s.shots = 0; s.jumpGunLaunches = 0; g.GAME.t = 119.95; __skyInternals.c.life = 5; for (let i = 0; i < 12 && !g.GAME.over; i++) g.advance(1 / 60); g.advance(1.5); });
    await page.waitForFunction(() => document.getElementById('unityResultCard')?.dataset.complete === 'true', null, { timeout: 60000 });
    const card = JSON.parse(await page.locator('#unityResultCard').getAttribute('data-score'));
    assert.equal(card.parkour, false); assert.equal(card.bare, undefined); assert.equal(card.total, card.survival + card.damage + card.kill); assert.match(await page.locator('.unity-score-rule').textContent(), /1体も倒さずに完走/); assert.deepEqual(real(errors), []); await close(); ok('記録サーバーが前の版の間は、前の条件のまま');
  }
  { // (5)(6) 次のページで（結果の後なので開き直す）
    const { page, errors, close } = await open({ page: file, port: port + 2, difficulty: 'normal', touch: true, viewport: { width: 844, height: 390 }, query: Q, api: BARE });
    await page.addScriptTag({ path: stage }); await page.waitForFunction(() => document.body.dataset.skyHumanLoaded === 'true');
    const r = await page.evaluate(() => {
      const S = skyStrike, I = __skyInternals, c = I.c, g = __game, F = skyFlowVault, out = {}, tap = () => { const b = document.getElementById('tFire'); for (const k of ['pointerdown', 'pointerup']) b.dispatchEvent(new PointerEvent(k, { bubbles: true, cancelable: true, pointerId: 77, pointerType: 'touch' })); }, lanes = STAGE.lanes(12, 1.2); const lane = lanes[lanes.length >> 1], [dx, dz] = lane.d;
      STAGE.start({ lane, zs: [[9, 0]], press: -1, charges: 2 }); for (const z of STAGE.cast) z.pos.y -= 40;
      // 決め技の線をそのまま出す（平らな床の上で 4 m。gap-trick.js の gapPlan）
      F.launch(F.gapPlan({ kind: 'tuck', from: { x: c.pos.x, y: c.pos.y, z: c.pos.z }, d: { x: dx, z: dz }, land: 4, y1: c.pos.y, out: 7.5, v: 6, edge: .2, far: 3.6 })); g.keys.KeyW = true; for (let i = 0; i < 6; i++) g.frameOnce(1 / 60);
      out.air = c.state; tap(); out.inAir = !!S.move; let began = -1, landed = -1; for (let i = 0; i < 80; i++) { g.frameOnce(1 / 60); if (landed < 0 && c.state === 'normal') landed = i; if (began < 0 && S.move) began = i; } out.wait = [landed, began]; g.keys.KeyW = false; for (let i = 0; i < 40; i++) g.frameOnce(1 / 60);
      const bite = Object.getOwnPropertyDescriptor(skyBite, 'locked'); Object.defineProperty(skyBite, 'locked', { configurable: true, get: () => true }); tap(); g.frameOnce(1 / 60); out.bitten = !!S.move; Object.defineProperty(skyBite, 'locked', bite); for (let i = 0; i < 40; i++) g.frameOnce(1 / 60);
      // 見た目：ボタン・シェーダー
      const r = g.debug.renderer; STAGE.start({ lane, zs: [[7, .3]], press: -1, charges: 2 }); for (let i = 0; i < 4; i++) STAGE.one(true); const programs = r.info.programs.length, fire = document.getElementById('tFire'); out.face = [fire.className, fire.dataset.n, fire.hidden]; let near = false, seen = 0;
      for (let i = 0; i < 120 && !STAGE.S.used; i++) { STAGE.one(i % 4 === 0); if (S.inRange && !near) { near = true; g.frameOnce(1 / 60); out.near = fire.classList.contains('strike-near'); tap(); } if (S.move) seen = Math.max(seen, S.view.count); } out.programs = r.info.programs.length - programs; out.used = S.counts.used; out.light = seen; out.clip = document.body.dataset.skyHumanDodgePoses; return out;
    });
    assert.equal(r.air, 'ledge'); assert.equal(r.inAir, false); assert.ok(r.wait[0] >= 0 && r.wait[1] >= r.wait[0] && r.wait[1] - r.wait[0] <= 2, '着いてすぐ出る ' + r.wait); assert.equal(r.bitten, false); ok('決め技の宙で押すと、着いた直後に出る。つかまれている間は出ない', JSON.stringify(r.wait));
    assert.match(r.face[0], /strike-face/); assert.match(r.face[0], /strike-on/); assert.equal(r.face[1], '2'); assert.equal(r.near, true); assert.equal(r.used, 1); assert.ok(r.light > 300, '光 ' + r.light); assert.equal(r.programs, 0, '新しいシェーダー ' + r.programs); ok('ボタンの絵・残りの点・届く相手がいると明るい。一撃で新しいシェーダーを組まない');
    assert.deepEqual(real(errors), []); await close();
  }
  { // (7) PC：左クリックで一撃・残弾の場所に絵が出る（スマホの射撃ボタンは触らない）
    const { page, errors, close } = await open({ page: file, port: port + 3, difficulty: 'normal', touch: false, viewport: { width: 1280, height: 720 }, query: Q, api: BARE });
    await page.addScriptTag({ path: stage }); await page.waitForFunction(() => document.body.dataset.skyHumanLoaded === 'true');
    await page.evaluate(() => { const lanes = STAGE.lanes(9, 1.6); STAGE.start({ lane: lanes[lanes.length >> 1], zs: [[9, 0]], press: -1, charges: 2 }); for (const z of STAGE.cast) z.pos.y -= 40; for (let i = 0; i < 3; i++) STAGE.one(true); });
    let r = null; for (let i = 0; i < 4 && !r?.pressed; i++) { await page.mouse.click(640, 300); await page.waitForTimeout(900); r = await page.evaluate(() => { for (let i = 0; i < 3; i++) STAGE.one(false); const b = document.getElementById('strikeBox'), q = b?.getBoundingClientRect(); return { pressed: skyStrike.counts.pressed, whiff: skyStrike.counts.whiff, mode: __skyInternals.modeRef(), box: b && !b.hidden && [Math.round(q.right), Math.round(q.bottom), b.className, b.dataset.n], fire: document.getElementById('tFire').className }; }); }   // 1 回めのクリックは、マウスをつかむだけ
    assert.ok(r.pressed >= 1, '左クリックで一撃 ' + JSON.stringify(r)); assert.ok(r.box && r.box[0] <= 1280 && r.box[1] <= 720, 'PC の絵 ' + JSON.stringify(r.box)); assert.match(r.box[2], /strike-face.*strike-on/); assert.equal(r.box[3], '2'); assert.doesNotMatch(r.fire, /strike-face/); ok('PC：左クリックで一撃が出る・残弾の場所に絵と残りの点');
    // 弾切れの間：残弾の箱・「EMPTY」と重ならない（PC）。スマホは、弾切れで薄くなるボタンが、一撃の間は濃いまま
    const dry = await page.evaluate(() => { const I = __skyInternals, g = __game, q = e => e.getBoundingClientRect(); for (let i = 0; i < 12; i++) { I.U.gunOn = true; I.U.weapon = 0; I.U.reserveAmmo = 24; Object.assign(I.Et, { ammo: 0, reserve: 0, reloadT: 0, autoReload: 0 }); g.frameOnce(1 / 60); } const b = document.getElementById('strikeBox'), a = document.getElementById('ammoBox'), f = document.getElementById('tFire'), was = f.className; f.className = 'tb manual-fire-button manual-fire-dry strike-face strike-on'; const op = getComputedStyle(f).opacity; f.className = 'tb manual-fire-button manual-fire-dry'; const old = getComputedStyle(f).opacity; f.className = was; return { shown: !b.hidden, right: q(b).right, left: Math.min(q(a).left || 9999, q(document.getElementById('ammoEmptyNote') || a).left || 9999), op, old }; });
    assert.equal(dry.shown, true); assert.ok(dry.right + 4 < dry.left, '残弾の箱と重ならない ' + JSON.stringify(dry)); assert.equal(dry.op, '1'); assert.equal(dry.old, '0.4'); assert.deepEqual(real(errors), []); await close(); ok('弾切れの間：残弾の箱と重ならない・スマホのボタンは薄くしない');
  }
  { // (8) 難易度ごとの回数とボタン：ハードは始め 1・点は 2 つ・次の 1 つまでを輪で
    const { page, errors, close } = await open({ page: file, port: port + 4, difficulty: 'hard', touch: true, viewport: { width: 844, height: 390 }, query: Q, api: BARE });
    await page.addScriptTag({ path: stage }); await page.waitForFunction(() => document.body.dataset.skyHumanLoaded === 'true');
    const hard = await page.evaluate(() => {
      const S = skyStrike, I = __skyInternals, g = __game, st = g.stats; const rr = g.debug.renderer; rr.render = () => {};
      for (let i = 0; i < 20; i++) g.frameOnce(1 / 60); I.U.gunOn = false; st.gapTricks = (st.gapTricks || 0) + 1; for (let i = 0; i < 4; i++) g.frameOnce(1 / 60);
      const b = document.getElementById('tFire'); return { level: S.level, R: [S.rule.start, S.rule.max, S.rule.need], charges: S.charges, data: [b.dataset.n, b.dataset.max], ring: [b.style.getPropertyValue('--sp'), b.style.getPropertyValue('--so')] };
    });
    const [s0, m, need] = hard.R; assert.equal(hard.level, 'hard'); assert.deepEqual(hard.R, await page.evaluate(() => [...SKY_STRIKE.STRIKE.levels.hard]));
    assert.equal(hard.charges, s0); assert.deepEqual(hard.data, [String(s0), String(m)]); assert.equal(hard.ring[1], '1'); assert.ok(Math.abs(+hard.ring[0] - 1 / need) < .002, '輪 ' + hard.ring); assert.deepEqual(real(errors), []); await close(); ok(`ハードは始め ${s0}・${m} まで・技 ${need} つで 1 回分。ボタンの点と輪`);
  }
  { // (10) 当てた後：早く押しても届くまで待つ・後ろの列をなぎ倒す・1 秒は噛まれない・点滅しない
    const { page, errors, close } = await open({ page: file, port: port + 6, difficulty: 'normal', touch: true, viewport: { width: 844, height: 390 }, query: Q, api: BARE });
    await page.addScriptTag({ path: stage }); await page.waitForFunction(() => document.body.dataset.skyHumanLoaded === 'true');
    const r = await page.evaluate(() => {
      const S = skyStrike, I = __skyInternals, c = I.c, g = __game, C = S.STRIKE, lanes = STAGE.lanes(12, 2), out = { rows: [] };
      for (const k of [0, .3, .6, .9]) { const lane = lanes[Math.min(lanes.length - 1, lanes.length * k | 0)], [dx, dz] = lane.d;
        STAGE.start({ lane, zs: [[9, 0], [10, 0], [11, 0]], press: -1, charges: 2, hp: 50 }); const put = back => STAGE.cast.forEach((z, i) => { z.pos.set(c.pos.x - dx * (back + i * 1.3), c.pos.y, c.pos.z - dz * (back + i * 1.3)); z.vel.set(dx * 6, 0, dz * 6); z.stun = 0; });
        let used = -1, inv = 0, blink = false, life = c.life, bowled = 0;
        for (let i = 0; i < 70; i++) { if (used < 0) put(i < 20 ? 3.8 : 2.4); if (i === 4) { const b = document.getElementById('tFire'); for (const e of ['pointerdown', 'pointerup']) b.dispatchEvent(new PointerEvent(e, { bubbles: true, cancelable: true, pointerId: 77, pointerType: 'touch' })); }
          STAGE.one(false); if (S.counts.used && used < 0) used = i; if (used >= 0) { inv = Math.max(inv, c.invuln - I.ceRef()); blink ||= skyBite.invulnerable; } }
        g.keys.KeyW = false; out.rows.push({ used, whiff: S.counts.whiff, inv: +inv.toFixed(2), blink, bowled: S.counts.bowled, stun: STAGE.cast.filter(z => z.stun > 0 || z.dead).length }); }
      out.guard = C.guard; return out;
    });
    for (const q of r.rows) { assert.ok(q.used >= 20 && q.used < 40, '3.8 m 後ろのときに押し、2.4 m に来てから当たる ' + JSON.stringify(q)); assert.equal(q.whiff, 0); assert.ok(q.inv > r.guard - .05 && q.inv <= r.guard + .02, '噛まれない長さ ' + q.inv); assert.equal(q.blink, false); }
    assert.ok(r.rows.filter(q => q.stun >= 2).length >= 3, '後ろの列も倒れる ' + JSON.stringify(r.rows)); assert.deepEqual(real(errors), []); await close(); ok('早く押しても届くまで待つ・列をなぎ倒す・当てて 1 秒は噛まれない（点滅しない）', JSON.stringify(r.rows.map(q => [q.used, q.bowled, q.stun])));
  }
  { // (9) 使い込み：当てた数が端末に残り、境目の 1 回で段が上がる。段が変わっても、減る体力・人の位置は同じ（追手の走り出しで押す所が 0.1 m ほど揺れるので 0.3 m まで。1 コマも違わないことは tools/strike/bots.cjs で strikeLook=1 と 3 を比べて見る）
    const { page, errors, close } = await open({ page: file, port: port + 5, difficulty: 'normal', touch: true, viewport: { width: 844, height: 390 }, query: Q, api: BARE });
    await page.addScriptTag({ path: stage }); await page.waitForFunction(() => document.body.dataset.skyHumanLoaded === 'true');
    const r = await page.evaluate(() => {
      const S = skyStrike, I = __skyInternals, lanes = STAGE.lanes(12, 1.4), lane = lanes[lanes.length >> 1], key = SKY_STRIKE.GROW.save, [a, b] = SKY_STRIKE.GROW.at, out = { first: [S.look, S.landed], rows: [] };
      const kick = far => { STAGE.start({ lane, zs: [[far ? 30 : 9, .3]], press: far ? undefined : 2.6, at: far ? 2 : undefined, charges: 3 }); const hp = STAGE.cast[0].hp; let i = -1, g = 0; while (i < 34 && g++ < 300) i = STAGE.S.pressed < 0 ? (STAGE.one(false), -1) : STAGE.one(i >= 6 && i <= 14).i; const z = STAGE.cast[0]; return { used: S.counts.used, hurt: +(hp - z.hp).toFixed(3), z: [z.pos.x, z.pos.z].map(v => +v.toFixed(2)), me: [I.c.pos.x, I.c.pos.z].map(v => +v.toFixed(3)) }; };
      kick(true); out.whiff = [S.look, S.landed, localStorage.getItem(key)];                       // 空振りは数えない
      out.warm = kick(false).me; localStorage.removeItem(key);   // 1 回めは追手の湧き方が違い、蹴り出す所が 1 m ほどずれる（段 1 どうしでも）。慣らしてから比べる
      for (const want of [1, 2, 3]) { localStorage.setItem(key, String(want === 1 ? 0 : [a, b][want - 2] - 1)); const k = kick(false); out.rows.push({ ...k, look: S.look, saved: +localStorage.getItem(key), grew: S.counts.grew, peak: S.view.peak }); }
      return out;
    });
    const [a, b] = await page.evaluate(() => [...SKY_STRIKE.GROW.at]); assert.deepEqual(r.first, [1, 0]); assert.deepEqual(r.whiff, [1, 0, null]);
    assert.deepEqual(r.rows.map(q => [q.used, q.look, q.saved, q.grew]), [[1, 1, 2, 0], [1, 2, a, 2], [1, 3, b, 3]], JSON.stringify(r.rows));
    for (const q of r.rows) { assert.equal(q.hurt, r.rows[0].hurt, '減る体力'); if (file !== 'temple.html') assert.ok(q.me.every((v, i) => Math.abs(v - r.rows[0].me[i]) < .3), '人の位置 ' + JSON.stringify(r.rows));   /* 寺は追手の走り出しで蹴る所がずれる（既定にする前の公開版でも同じ。12/25）。位置が変わらないことは bots で見る */ } assert.ok(r.rows[2].peak < 24000, '頂点の上限 ' + r.rows[2].peak);
    await page.reload(); await page.waitForFunction(() => window.skyStrike); assert.deepEqual(await page.evaluate(() => [skyStrike.look, skyStrike.landed]), [3, b], '開き直しても残る');
    assert.deepEqual(real(errors), []); await close(); ok(`使い込み：当てた ${a} 回・${b} 回で段が上がり、開き直しても残る。空振りは数えない・強さは同じ`, JSON.stringify([r.warm, ...r.rows.map(q => q.me)]));
  }
  assert.deepEqual(real(errors), []); console.log(`strike-browser ${file}：${n} 項目`);
})().catch(e => { console.error(e); process.exit(1); });
