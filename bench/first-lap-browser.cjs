// 最初の 1 周（first-lap.js、?firstNight=1、docs/FIRST_NIGHT_2026-12-28.md の 9 章）。node bench/first-lap-browser.cjs [react 秒]
//   ① 実際の入力だけで ロープ → フック → 赤い缶 → 輪が出たらジャンプの通し → その場から本番。足した印・絞ったフック・時計は元に戻る  ⓪ スマホ＝壁を蹴って塔に着いた時、カメラも滑り台を向く  ② 遅い人（輪から 0.6〜0.9 秒）・連打の人も同じ
//   ③ 通しで押さない人：2 回めからは止まって待つ → 押せば始まる  ④「本番へ」（スマホ＝ボタン・PC＝Enter）とホームへ戻るで、元に戻る  ⑤ 西のロープの終わりで、体が遠くへ飛ばされない（ふつうの町）
const assert = require('node:assert/strict'), { serve, launch, quiet } = require('../tools/entry/browser.cjs');
(async () => {
  const server = await serve(23172), browser = await launch();
  const open = async (query, touch = false) => {
    const context = await browser.newContext({ locale: 'ja-JP', viewport: touch ? { width: 844, height: 390 } : { width: 960, height: 540 }, hasTouch: touch, isMobile: touch }); await quiet(context);
    await context.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
    const p = await context.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); p.setDefaultTimeout(150000);
    await p.goto(server.url + 'index.html?lang=ja' + query); await p.waitForFunction(() => { const b = document.getElementById('onbStart'); return b && !b.disabled; });
    await p.evaluate(() => {
      __game.debug.renderer.render = () => {}; window.__hold = true; const g = __game, c = g.P;
      window.tap = code => { for (const t of ['keydown', 'keyup']) document.body.dispatchEvent(new KeyboardEvent(t, { code, key: code === 'Space' ? ' ' : code, bubbles: true })); }; window.words = () => { const e = document.getElementById('firstNightSay'); return e && !e.hidden ? e.textContent : ''; };
      const steer = (x, z) => { const w = Math.atan2(-(x - c.pos.x), -(z - c.pos.z)), d = Math.atan2(Math.sin(w - c.yaw), Math.cos(w - c.yaw)); c.yaw += Math.max(-.08, Math.min(.08, d * .15)); if (skyFollowCamera.touchDevice) skyFollowCamera.view.yaw = c.yaw; };
      const W = [[-8.4, -6.6], [-7.5, -4.2], [-7.6, .4], [-7.6, 4.6], [-8.4, 11.4], [-2.8, 8.2], [2.7, 8], [9.8, 12.4], [9.8, 5.6], [3.8, 5.8]]; let at = 0, cool = 0, wait = null, q = 7; const rnd = () => (q = q * 16807 % 2147483647) / 2147483647;
      // 仮想の人。until が真になるまで進める。react：合図から押すまで（秒）・line：通しの押し方（ring＝輪が出たら・mash＝連打・none＝押さない）
      window.play = async (sec, until, { react = .2, line = 'ring', each } = {}) => { for (let i = 0; i < sec * 60; i++) { if (until()) { g.keys.KeyW = false; return i / 60; } const F = skyFirstNight, A = skyFirstLap, s = A.step; cool -= 1 / 60; g.keys.KeyW = F.stage !== 'air'; if (line === 'mash' && F.stage === 'lap' && i % 8 === 0) tap('Space');
        const press = code => { wait ??= react + rnd() * .3; if ((wait -= 1 / 60) <= 0) { tap(code); wait = null; cool = code === 'Space' ? .12 : 1.5; } };
        if (F.stage !== 'lap') { if (Math.hypot(W[at][0] - c.pos.x, W[at][1] - c.pos.z) < 1.6) at = at + 1 < W.length ? at + 1 : 6; if (!F.frozen) steer(...W[at]); if ((F.frozen || F.slowing) && cool <= 0) { tap('Space'); cool = .6; } if (F.stage === 'run' && F.turn === 1 && c.pos.z > -6.75 && c.pos.z < -6.2 && c.pos.x < -6 && !window.railed) { window.railed = true; tap('Space'); } }
        else if (s === 'rope') { steer(-12, 12); if (/下で/.test(words()) && Math.hypot(c.pos.x + 12, c.pos.z - 12) < 2.2 && cool <= 0) { tap('Space'); cool = .7; } }
        else if (s === 'hook') { g.keys.KeyW = false; if (document.getElementById('hookMark').classList.contains('on') && cool <= 0) press('KeyQ'); }
        else if (s === 'can') { const now = /乗る|タップ/.test(words()); steer(...now ? [11.5, -6.5] : c.pos.x < -3 && c.pos.z > 4 ? [-1, 8] : c.pos.x < 9 && c.pos.z > 2 ? [11.5, 7.5] : [11.5, -6.5]); if (now && cool <= 0) press('KeyB'); }
        else if (s === 'line') { if (A.part === 'bridge' && !skyLineMoves.active && !skySwing.active && c.onGround) steer(32, -2.4); if (line === 'ring' && skyTownLine.ready && cool <= 0) press('Space'); else if (!skyTownLine.ready) wait = null; }
        each?.(i); const k = window.skyTimeScale ? window.skyTimeScale(1 / 60) : 1; g.frameOnce(k / 60); if (i % 3 === 0) await new Promise(r => requestAnimationFrame(r)); } g.keys.KeyW = false; return -1; };
      window.state = () => ({ stage: skyFirstNight.stage, live: skyFirstNight.live, step: skyFirstLap.step, us: __skyInternals.us.length, range: window.skyHookRange ?? null, mark: ['firstLapMark', 'firstLapSkip'].map(id => !!document.getElementById(id)?.checkVisibility()), cls: [...document.documentElement.classList].filter(n => n.startsWith('fl-')), life: c.life, max: skyChallenge.maxLives(3), t: g.GAME.t, n: g.zombies.length, want: skyChallenge.initial(5), at: c.pos.toArray().map(v => +v.toFixed(1)), log: skyFirstNight.log.filter(l => l.stage.startsWith('lap-')).map(l => l.stage + (l.part ? ':' + l.part : '')) });
    });
    await (touch ? p.locator('#onbStart').tap() : p.locator('#onbStart').click()); await p.waitForFunction(() => __game.mode === 'play'); return p;
  };
  const clean = (o, why) => { assert.deepEqual([o.stage, o.live, o.step, o.range, o.mark, o.cls], ['off', true, 'off', null, [false, false], []], why + ' ' + JSON.stringify(o)); assert.equal(o.us, 12, 'フックは全部戻る'); assert.equal(o.life, o.max); assert.ok(o.t < .1, '時計は 0 から ' + o.t); assert.ok(o.n >= o.want - 1 && o.n <= o.want, '追手の数 ' + o.n); };   // 始めの湧きは、場所によって 1 体遅れることがある（すぐ補われる）
  try {
    for (const [name, how] of [['ふつう', {}], ['遅い', { react: .6 }], ['連打', { line: 'mash' }], ['スマホ', {}]]) {
      const p = await open('&firstNight=1', name === 'スマホ'); assert.ok(await p.evaluate(how => play(60, () => skyFirstNight.stage === 'lap', how), how) > 0);
      const out = await p.evaluate(async how => { let low = 9, foes = 0, cam = null; const said = []; const took = await play(110, () => skyFirstNight.live, { ...how, each: i => { low = Math.min(low, __game.P.life); if (skyFirstLap.step === 'can') foes = Math.max(foes, __game.zombies.length); if (skyTownLine.dive && cam === null) cam = Math.cos(skyFollowCamera.view.yaw - Math.PI / 2); const w = words(); if (w && said.at(-1) !== w) said.push(w); } }); return { took, low, foes, cam, said, ...state() }; }, how);
      assert.ok(out.took > 25 && out.took < 75, '1 周して本番へ ' + JSON.stringify(out)); clean(out, name); assert.equal(out.low, 8, 'ライフは減らない'); if (name === 'スマホ') assert.ok(out.cam > .95, '塔に着いた時、カメラが滑り台（西）を向いている ' + out.cam); assert.equal(out.foes, 0, '仕掛けの間は追手なし'); assert.deepEqual(out.log.filter(l => !l.startsWith('lap-miss')), ['lap-rope', 'lap-hook', 'lap-can', 'lap-line']);
      assert.ok(out.log.filter(l => l.startsWith('lap-miss')).length <= 1, 'やり直しは多くて 1 回 ' + out.log); assert.ok(out.said.includes('一周、つながった！')); assert.equal(await p.evaluate(() => document.documentElement.classList.contains('fr-hook')), true, '覚えたフックは最初から出る');
      assert.deepEqual(p.errors, []); await p.context().close(); console.log('PASS', name, JSON.stringify({ took: +out.took.toFixed(1), log: out.log, at: out.at }));
    }
    {
      const p = await open('&firstNight=1'); assert.ok(await p.evaluate(() => play(100, () => skyFirstLap.step === 'line', {})) > 0); await p.evaluate(() => play(12, () => skyFirstLap.retries > 0 && /^今/.test(words()), { line: 'none' }));
      const hold = await p.evaluate(async () => { const a = __game.P.pos.x, t = __game.time; await play(4, () => false, { line: 'none' }); return [words(), __game.P.pos.x - a, __game.time - t, skyFirstLap.retries]; }); assert.ok(/^今/.test(hold[0]), hold[0]); assert.ok(Math.abs(hold[1]) < .05 && hold[2] < .01, '止まって待つ ' + hold); assert.equal(hold[3], 1);
      const go = await p.evaluate(async () => { const took = await play(60, () => skyFirstNight.live); return { took, ...state() }; }); assert.ok(go.took > 0); clean(go, '押さない人'); assert.deepEqual(p.errors, []); await p.context().close(); console.log('PASS 押さない人', JSON.stringify(go.log));
    }
    for (const touch of [false, true]) {
      const p = await open('&firstNight=1', touch); assert.ok(await p.evaluate(() => play(80, () => skyFirstLap.step === 'hook', {})) > 0); const during = await p.evaluate(() => { __game.frameOnce(1 / 60); return state(); }); assert.deepEqual([during.us, during.mark[1], during.cls], [1, true, ['fl-hook']]);
      if (touch) await p.locator('#firstLapSkip').tap(); else await p.keyboard.press('Enter'); await p.evaluate(() => { __game.frameOnce(1 / 60); }); clean(await p.evaluate(() => state()), '本番へ'); assert.deepEqual(p.errors, []); await p.context().close(); console.log('PASS 本番へ', touch ? 'スマホ' : 'PC');
    }
    {
      const p = await open('&firstNight=1'); assert.ok(await p.evaluate(() => play(80, () => skyFirstLap.step === 'hook', {})) > 0); await p.evaluate(() => { __skyInternals.An('menu'); for (let i = 0; i < 6; i++) __game.frameOnce(1 / 60); }); const o = await p.evaluate(() => state()); assert.deepEqual([o.stage, o.step, o.us, o.range, o.mark, o.cls], ['off', 'off', 12, null, [false, false], []], 'ホームへ戻る ' + JSON.stringify(o)); await p.context().close(); console.log('PASS ホームへ');
    }
    {
      const p = await open(''); assert.equal(await p.evaluate(() => !!window.skyFirstLap), false, '付けなければ何も無い');
      const end = await p.evaluate(() => { const g = __game, c = g.P, Z = g.ZIPS[0]; for (let i = 0; i < 60 * 14 && window.skyParaglider?.holding?.(); i++) g.frameOnce(1 / 60); g.placeAt({ x: -11.4, y: 8.02, z: 11.4, yaw: Math.PI * .75 }); const out = []; for (let i = 0; i < 240; i++) { for (const e of g.zombies) e.dead = e.remove = true; if (i === 10) c.zipChoice = Z, c.jumpBuf = .15; if (i > 10 && c.state !== 'zip' && !out.length) c.jumpBuf = .15; g.frameOnce(1 / 60); if (c.state === 'zip') out.push([c.pos.x, c.pos.y]); else if (out.length) { out.push([c.pos.x, c.pos.y]); if (c.onGround) break; } } let jump = 0; for (let i = 1; i < out.length; i++) jump = Math.max(jump, Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1])); return { n: out.length, jump, last: out.at(-1) }; });
      assert.ok(end.n > 40, 'ロープに乗れた ' + JSON.stringify(end)); assert.ok(end.jump < 1, '1 歩で飛ばされない ' + JSON.stringify(end)); assert.ok(end.last[0] < -30, '着く所のそばに降りる ' + JSON.stringify(end)); await p.context().close(); console.log('PASS ロープの終わり', JSON.stringify(end));
    }
  } finally { await browser.close(); server.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
