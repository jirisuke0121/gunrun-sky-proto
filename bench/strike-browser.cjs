// 回し蹴り（strike.js・strike-view.js・auto-dodge.js の launch、12/26 からかわしで出る・`?strike=0` で前。docs/STRIKE_2026-12-25.md 12 章）を実ゲームで確かめる。
//   node bench/strike-browser.cjs [index.html|temple.html]
// (1) ?strike=0 では出ない・技の回数は次のランへ持ち越さない
// (2) オレンジ＋ため：走りながら、周り 3.2 m の追手が全部飛ぶ。人の速さは変わらない・噛まれない。ためが無ければ今までの技
// (3) 赤＋ため：周り 4.5 m を飛ばしてから、ためが無いときと同じ行き先へ着く
// (4) 射撃の連打では蹴らない（素手も、弾を撃ち切った直後も）・決め技と乗り越えでたまり、かわしではたまらない
// (5) 当たりの間だけ遅くなり、カメラが横へ回って、元へ戻る。新しいシェーダーを組まない
// (6) 撃たずに逃げ切れば、倒していても 1.3 倍（サーバーが対応している版のときだけ）
// (7) 使い込み：当てた数が端末に残り、境目の 1 回で段が上がる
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
    await page.evaluate(() => { window.T = { seed: v => { let q = v >>> 0; Math.random = () => ((q = (Math.imul(q, 1664525) + 1013904223) >>> 0) / 4294967296); for (let i = 0; i < 8; i++) Math.random(); }, lanes: STAGE.lanes(9, 1.6) };
      T.play = (o, frames = 80) => { T.seed(o.seed || 1); STAGE.start({ hp: 50, safe: true, ...o }); const c = __skyInternals.c, life = c.life, r = { slow: 9, k: 1, orbit: 0, life: 0, at: null, zs: null }; let i = 0, g = 0;
        while (i < frames && g++ < 700) { const q = STAGE.one(false); if (STAGE.S.pressed < 0) continue; if (!i) { r.took = STAGE.S.took; r.to = JSON.parse(document.body.dataset.skyAutoDodge || '{}'); r.from = [c.pos.x, c.pos.y, c.pos.z]; r.before = STAGE.cast.map(z => [Math.hypot(z.pos.x - c.pos.x, z.pos.z - c.pos.z), z]); r.fly0 = skyAutoDodge.flying; }
          i++; const k = skyTimeScale(1 / 60); r.k = Math.min(r.k, k); r.orbit = Math.max(r.orbit, Math.abs(skyStrike.film?.orbit || 0)); if (i < 30) r.slow = Math.min(r.slow, q.v); r.bit = c.life < life; if (o.red && i > 5 && !skyAutoDodge.flying && !r.end) r.end = [c.pos.x, c.pos.y, c.pos.z]; }
        if (!r.before) return null; r.kLast = skyTimeScale(1 / 60); r.film = !!skyStrike.film; r.hit = r.before.map(([d, z]) => [+d.toFixed(1), z.stun > 0 || z.dead]); r.counts = { ...skyStrike.counts }; r.charges = skyStrike.charges; delete r.before; delete r.zs; return r; }; });
    // (2) オレンジ
    const orange = await page.evaluate(() => { const out = [], step = Math.max(1, T.lanes.length / 9 | 0), zs = [[6, .1], [6.3, -.9], [6.4, .9]]; for (let k = 0; k < T.lanes.length && out.length < 5; k += step) { const r = T.play({ seed: 100 + k, lane: T.lanes[k], zs, press: 1.7, charges: 1 }); if (r) out.push(r); } return { out, none: T.lanes.reduce((a, lane) => a || T.play({ seed: 100, lane, zs, press: 1.7, charges: 0 }, 6), null) }; });
    assert.ok(orange.out.length >= 3); for (const r of orange.out) { assert.equal(r.took, true); assert.equal(r.fly0, false, '入力を奪わない'); assert.deepEqual([r.counts.used, r.counts.orange, r.charges], [1, 1, 0]); { const near = r.hit.filter(([d]) => d < 2.8).length; assert.ok(r.counts.hits >= near && near >= 1, '当たった数 ' + JSON.stringify([r.counts.hits, r.hit])); } assert.ok(r.slow > 5.5, '走りの速さ ' + r.slow); assert.equal(r.bit, false); }
    assert.equal(orange.none.took, true); assert.equal(orange.none.fly0, true); assert.equal(orange.none.counts.used, 0); ok('オレンジ＋ため：走ったまま、まわりの追手が全部飛ぶ。ためが無ければ今までの技', JSON.stringify(orange.out.map(r => [r.counts.hits, r.slow])));
    for (const r of orange.out) { assert.ok(r.k < .1, '当たりで止まる ' + r.k); assert.equal(r.kLast, 1); assert.equal(r.film, false); } assert.ok(orange.out.some(r => r.counts.hits >= 3), '3 体まとめて'); assert.ok(orange.out.some(r => r.orbit > .5), 'カメラが横へ回る'); ok('当たりの間だけ遅くなり、カメラが回って、元へ戻る', JSON.stringify(orange.out.map(r => +r.orbit.toFixed(2))));
    // (3) 赤
    const red = await page.evaluate(() => { const out = [], step = Math.max(1, T.lanes.length / 20 | 0), zs = [[6, .1], [6.3, -.9], [6.4, .9]]; for (let k = 0; k < T.lanes.length && out.length < 14; k += step) { const o = { seed: 200 + k, lane: T.lanes[k], zs, press: 1.6, red: true }; const was = T.play({ ...o, charges: 0 }, 150), now = was && T.play({ ...o, charges: 1 }, 190); if (now) out.push({ was: was.to, now: now.to, end: now.end, from: now.from, c: now.counts, bit: now.bit, falls: __game.stats.falls || 0, left: now.charges }); } return out; });
    const jumped = red.filter(r => r.c.used && r.now.kind !== 'spin'); assert.ok(jumped.length >= 8, '蹴ってから跳んだ ' + jumped.length); let up = 0;
    for (const r of jumped) { assert.equal(r.c.red, 1); assert.ok(r.c.hits >= 1, JSON.stringify(r)); assert.equal(r.bit, false); assert.ok(r.end, '着いた'); assert.ok(Math.hypot(r.end[0] - r.now.to[0], r.end[2] - r.now.to[1]) < .9, '計画した所へ着く ' + JSON.stringify(r)); assert.ok(Math.abs(r.end[1] - r.from[1] - r.now.up) < .3, '計画した高さ ' + JSON.stringify(r)); if (r.now.onto) up++; }
    { const sprung = jumped.filter(r => r.c.springs >= 1).length; assert.ok(sprung >= jumped.length * .7, `踏み台を蹴って跳んだ ${sprung}/${jumped.length}`); }   // 12/26 その 2：噛みに来た相手を最後に蹴って跳ぶ（何も無い所から宙返りしない）
    const same = jumped.filter(r => Math.hypot((r.now.to[0] - r.now.from[0]) - (r.was.to[0] - r.was.from[0]), (r.now.to[1] - r.now.from[1]) - (r.was.to[1] - r.was.from[1])) < 1.2).length; assert.ok(same >= jumped.length * .7, `行き先はためが無いときと同じ ${same}/${jumped.length}`); assert.ok(up >= 1, '物の上へも');
    ok('赤＋ため：まわりを飛ばしてから、今までと同じ行き先へ着く', `${jumped.length} 回（物の上 ${up}・同じ行き先 ${same}・ほかはその場の蹴り ${red.filter(r => r.now.kind === 'spin').length}・今までの技 ${red.filter(r => !r.c.used).length}）`);
    // (4) 射撃・たまり方
    const fire = await page.evaluate(() => { const g = __game, I = __skyInternals, S = skyStrike, b = document.getElementById('tFire'), tap = () => { for (const k of ['pointerdown', 'pointerup']) b.dispatchEvent(new PointerEvent(k, { bubbles: true, cancelable: true, pointerId: 77, pointerType: 'touch' })); }, out = {};
      STAGE.start({ lane: T.lanes[0], zs: [[3, 0]], charges: 1 }); let knife = 0; const mash = n => { for (let i = 0; i < n; i++) { if (i % 6 === 0) { tap(); if (I.nn.t > 0) knife++; } STAGE.cast[0].atkCD = 5; I.c.invuln = 1e9; g.frameOnce(1 / 60); } };
      I.U.gunOn = false; mash(60); out.bare = [S.counts.used, S.charges, knife > 0]; knife = 0; Object.assign(I.Et, { ammo: 2, reserve: 0, reloadT: 0, fireCD: 0 }); I.U.gunOn = true; mash(120); out.dry = [S.counts.used, S.charges, I.Et.ammo, I.U.gunOn, knife > 0]; I.c.invuln = 0;
      S.reset(); S.charges = 0; const st = g.stats, step = () => g.frameOnce(1 / 60), need = S.rule.need; step(); skyParry.stats.parries += 9; skyParry.stats.airKicks = (skyParry.stats.airKicks || 0) + 9; step(); out.parry = [S.charges, S.tricks]; for (let i = 0; i < need - 1; i++) { st[i % 2 ? 'leaps' : 'gapTricks'] = (st[i % 2 ? 'leaps' : 'gapTricks'] || 0) + 1; step(); } out.almost = S.charges; st.gapTricks++; step(); out.full = [S.charges, S.tricks]; st.gapTricks += 5; step(); out.more = [S.charges, S.tricks]; out.face = b.className; return out; });
    assert.deepEqual(fire.bare, [0, 1, true]); assert.deepEqual(fire.dry.slice(0, 2), [0, 1]); assert.equal(fire.dry[2], 0); assert.equal(fire.dry[4], true); assert.doesNotMatch(fire.face, /strike/); ok('射撃の連打では蹴らない：素手はナイフ・撃ち切った直後もナイフ', JSON.stringify([fire.bare, fire.dry]));
    assert.deepEqual([fire.parry, fire.almost, fire.full, fire.more], [[0, 0], 0, [1, 0], [1, 0]]); ok('決め技・乗り越えでたまる。かわしではたまらない・たまっている間は数えない');
    // (6) 1.3 倍
    const bonus = await page.evaluate(() => { const s = __game.stats; for (const z of __skyInternals.Jt) z.remove = z.dead = true; s.damage = 0; s.kills = 3; s.shots = 0; s.jumpGunLaunches = 0; __game.GAME.t = 119.95; __skyInternals.c.life = 5; for (let i = 0; i < 12 && !__game.GAME.over; i++) __game.advance(1 / 60); __game.advance(1.5); return true; });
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
  { // (5)(7) 初めての蹴りで新しいシェーダーを組まない・使い込み
    const { page, errors, close } = await open({ page: file, port: port + 5, difficulty: 'normal', touch: true, viewport: { width: 844, height: 390 }, query: Q, api: BARE });
    await page.addScriptTag({ path: stage }); await page.waitForFunction(() => document.body.dataset.skyHumanLoaded === 'true');
    const r = await page.evaluate(() => {
      const S = skyStrike, g = __game, info = g.debug.renderer.info, lanes = STAGE.lanes(12, 1.4), lane = lanes[lanes.length >> 1], key = SKY_STRIKE.GROW.save, [a, b] = SKY_STRIKE.GROW.at, out = { first: [S.look, S.landed], rows: [] };
      const kick = shoot => { STAGE.start({ lane, zs: [[9, .3]], press: 1.7, charges: 1 }); const hp = STAGE.cast[0].hp; let i = -1, k = 0; while (i < 34 && k++ < 300) i = STAGE.S.pressed < 0 ? (STAGE.one(shoot && k > 60 && k % 10 === 0), -1) : STAGE.one(i >= 4 && i <= 20).i; if (shoot === 1) out.progs ??= info.programs.length; const z = STAGE.cast[0]; return { used: S.counts.used, hurt: +(hp - z.hp).toFixed(3) }; };
      /* 先にまわりを全部描く（カメラが横へ回って初めて映る町の物を、蹴りの物と数えない） */ STAGE.start({ lane, zs: [[9, .3]], charges: 1, at: 1e9 }); for (let i = 0; i < 30; i++) STAGE.one(i % 6 === 0); for (const at of [0, 1, 2, 3]) { STAGE.start({ lane: { ...lane, d: [Math.sin(at * 1.57), Math.cos(at * 1.57)] }, zs: [[2, .3]], charges: 0, at: 1e9, standing: true, stand: true }); for (let i = 0; i < 6; i++) STAGE.one(true); } const before = info.programs.length; kick(true); out.programs = info.programs.length - before; localStorage.removeItem(key);
      for (const want of [1, 2, 3]) { localStorage.setItem(key, String(want === 1 ? 0 : [a, b][want - 2] - 1)); const k = kick(false); out.rows.push({ ...k, look: S.look, saved: +localStorage.getItem(key), grew: S.counts.grew, peak: S.view.peak }); }
      return out;
    });
    const [a, b] = await page.evaluate(() => [...SKY_STRIKE.GROW.at]); assert.deepEqual(r.first, [1, 0]); assert.equal(r.programs, 0, '新しいシェーダー'); ok('初めての蹴りで、新しいシェーダーを組まない');
    assert.deepEqual(r.rows.map(q => [q.used, q.look, q.saved, q.grew]), [[1, 1, 2, 0], [1, 2, a, 2], [1, 3, b, 3]], JSON.stringify(r.rows)); for (const q of r.rows) assert.equal(q.hurt, r.rows[0].hurt, '減る体力'); assert.ok(r.rows[2].peak < 24000, '頂点の上限 ' + r.rows[2].peak);
    await page.reload(); await page.waitForFunction(() => window.skyStrike); assert.deepEqual(await page.evaluate(() => [skyStrike.look, skyStrike.landed]), [3, b], '開き直しても残る');
    assert.deepEqual(real(errors), []); await close(); ok(`使い込み：当てた ${a} 回・${b} 回で段が上がり、開き直しても残る。強さは同じ`);
  }
  assert.deepEqual(real(errors), []); console.log(`strike-browser ${file}：${n} 項目`);
})().catch(e => { console.error(e); process.exit(1); });
