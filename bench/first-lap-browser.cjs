// 最初の 1 周（first-lap.js、?firstNight=1、docs/FIRST_NIGHT_2026-12-28.md の 9 章）。node bench/first-lap-browser.cjs [ふつう|遅い|連打|スマホ]（この 1 つと、後ろの検査だけ）
//   ① 実際の入力だけで 行き（溝 → 柵 → 蹴り → ロープ → フック。どれも時間が止まり、押すまで進まない）→ 帰り（自分でつなぐ）→ 赤い缶 → 輪が出たらジャンプの通し → その場から本番。
//      右の手足 → 両手両足の順に光り、教える蹴りは本当に蹴りが出る。足した印・絞ったフック・時計は元に戻る  ⓪ スマホ＝壁を蹴って塔に着いた時、カメラも滑り台を向く  ② 遅い人（輪から 0.6〜0.9 秒）・連打の人も同じ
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
        const L = A.learned, held = F.stage === 'lap' && F.frozen ? F.log.at(-1).hold : null, x = c.pos.x, z = c.pos.z;
        if (held) { if (line === 'none' && window.__noPress) { } else { wait ??= react + rnd() * .3; if ((wait -= 1 / 60) <= 0) { await new Promise(r => setTimeout(r, 270)); tap(held === 'hook' || held === 'can' ? 'KeyQ' : 'Space'); wait = null; cool = .3; } } }
        else if (F.turn > 2 && F.stage !== 'lap') { const e = F.chaser?.pos; if ((F.frozen || F.slowing) && cool <= 0) press('Space'); else if (F.stage === 'done') { if (F.turn === 3) steer(-12.4, 2); } else if (e && Math.hypot(e.x - x, e.z - z) > 3) steer(e.x, e.z); }
        else if (F.stage !== 'lap') { if (Math.hypot(W[at][0] - x, W[at][1] - z) < 1.6) at = at + 1 < W.length ? at + 1 : 6; if (!F.frozen) steer(...W[at]); if ((F.frozen || F.slowing) && cool <= 0) { tap('Space'); cool = .6; } if (F.stage === 'run' && F.turn === 1 && z > -6.75 && z < -6.2 && x < -6 && !window.railed) { window.railed = true; tap('Space'); } }
        else { if (s === 'skill') steer(...!L.gap ? [-10.4, z > 4.6 ? 2.5 : -2] : z > -2 ? [-12.2, -2.6] : [-12.2, -6]);
          else if (s === 'rope') steer(...z < -3 && x > -11.6 ? [-12.6, -5] : z < 4 && x > -11.4 ? [-12.4, 1] : [-12, 12]);
          else if (s === 'hook') steer(-12, 12);
          else if (s === 'chain') steer(...A.leg === 0 ? [-10.4, 2.5] : A.leg === 1 ? z > -2 ? [-12, -2.6] : [-12.3, -5] : [-9, -8.6]);
          else if (s === 'can') steer(...x < -1 ? [-.5, -8.7] : [11.5, -6.5]);
          if (/縁で/.test(words()) && cool <= 0) { tap('Space'); cool = 1; } else if (['chain', 'can'].includes(s) && line === 'ring' && cool <= 0 && A.trick()) { tap('Space'); cool = .6; } }
        if (F.stage === 'lap' && s === 'line' && !held) { if (A.part === 'bridge' && !skyLineMoves.active && !skySwing.active && c.onGround) steer(32, -2.4); if (line === 'ring' && skyTownLine.ready && cool <= 0) press('Space'); else if (!skyTownLine.ready) wait = null; }
        each?.(i); const k = window.skyTimeScale ? window.skyTimeScale(1 / 60) : 1; g.frameOnce(k / 60); if (i % 3 === 0) await new Promise(r => requestAnimationFrame(r)); } g.keys.KeyW = false; return -1; };
      window.state = () => ({ stage: skyFirstNight.stage, live: skyFirstNight.live, step: skyFirstLap.step, us: __skyInternals.us.length, range: window.skyHookRange ?? null, mark: ['firstLapMark', 'firstLapSkip'].map(id => !!document.getElementById(id)?.checkVisibility()), cls: [...document.documentElement.classList].filter(n => n.startsWith('fl-')), life: c.life, max: skyChallenge.maxLives(3), t: g.GAME.t, n: g.zombies.length, want: skyChallenge.initial(5), at: c.pos.toArray().map(v => +v.toFixed(1)), log: skyFirstNight.log.filter(l => l.stage.startsWith('lap-')).map(l => l.stage + (l.part ? ':' + l.part : '')) });
    });
    await (touch ? p.locator('#onbStart').tap() : p.locator('#onbStart').click()); await p.waitForFunction(() => __game.mode === 'play'); return p;
  };
  const clean = (o, why) => { assert.deepEqual([o.stage, o.live, o.step, o.range, o.mark, o.cls], ['off', true, 'off', null, [false, false], []], why + ' ' + JSON.stringify(o)); assert.equal(o.us, 12, 'フックは全部戻る'); assert.equal(o.life, o.max); assert.ok(o.t < .1, '時計は 0 から ' + o.t); assert.ok(o.n >= o.want - 1 && o.n <= o.want, '追手の数 ' + o.n); };   // 始めの湧きは、場所によって 1 体遅れることがある（すぐ補われる）
  try {
    for (const [name, how] of [['ふつう', {}], ['遅い', { react: .6 }], ['連打', { line: 'mash' }], ['スマホ', {}]]) {
      if (process.argv[2] && process.argv[2] !== name) continue;
      const p = await open('&firstNight=1', name === 'スマホ'); assert.ok(await p.evaluate(how => play(60, () => skyFirstNight.stage === 'lap', how), how) > 0);
      const out = await p.evaluate(async how => { let low = 9, foes = 0, cam = null, half = 0; const said = [], kicks = skyStrike.counts.used; const took = await play(110, () => skyFirstNight.live, { ...how, each: i => { low = Math.min(low, __game.P.life); if (skyFirstLap.step === 'line') foes = Math.max(foes, __game.zombies.length); if (skyTownLine.dive && cam === null) cam = Math.cos(skyFollowCamera.view.yaw - Math.PI / 2); half = Math.max(half, !skyStrike.charges ? skyStrike.part : 0); const w = words(); if (w && said.at(-1) !== w) said.push(w); } }); return { took, low, foes, cam, said, kicks, half, holds: skyFirstNight.log.filter(l => l.hold).map(l => l.hold), taught: skyFirstNight.log.filter(l => l.stage === 'lap-kick')[0], used: skyFirstNight.log.filter(l => l.stage === 'done' && l.turn === 3).length, ...state() }; }, how);
      assert.ok(out.took > 30 && out.took < 100, '1 周して本番へ ' + JSON.stringify(out)); clean(out, name); assert.equal(out.low, 8, 'ライフは減らない'); if (name === 'スマホ') assert.ok(out.cam > .95, '塔に着いた時、カメラが滑り台（西）を向いている ' + out.cam); assert.equal(out.foes, 0, '通しの間は追手なし');
      const steps = out.log.filter(l => /^lap-(skill|rope|hook|chain|can|line)$/.test(l)); assert.deepEqual(steps, ['lap-skill', 'lap-rope', 'lap-hook', 'lap-chain', 'lap-can', 'lap-line']);
      for (const k of ['gap', 'vault', 'rope', 'hook', 'can', 'line']) assert.ok(out.holds.includes(k), '止めて教える ' + k + ' ' + out.holds); assert.ok(out.holds.indexOf('gap') < out.holds.indexOf('vault') && out.holds.indexOf('vault') < out.holds.indexOf('rope')); assert.ok(out.holds.filter(h => h !== 'line').length <= 8, '同じ所で何度も止めない ' + out.holds);
      assert.equal(out.half, 1, '1 回目で右の手足が光る'); assert.ok(out.used >= 1 && out.said.includes('蹴った！'), '蹴りを教えた ' + JSON.stringify(out.said));
      assert.deepEqual(out.log.filter(l => l.startsWith('lap-miss')), [], '外れない'); assert.ok(out.said.includes('一周、つながった！')); assert.equal(await p.evaluate(() => document.documentElement.classList.contains('fr-hook')), true, '覚えたフックは最初から出る');
      assert.deepEqual(p.errors, []); await p.context().close(); console.log('PASS', name, JSON.stringify({ took: +out.took.toFixed(1), log: out.log, at: out.at }));
    }
    {   // 押さない人：溝の前でも、通しの入口でも、時間が止まって待つ → 押せば始まる
      const p = await open('&firstNight=1'); const wait = async step => { assert.ok(await p.evaluate(step => { window.__noPress = false; return play(100, () => skyFirstNight.frozen && skyFirstNight.log.at(-1).hold === step, {}); }, step) > 0, step); return p.evaluate(async () => { window.__noPress = true; const a = __game.P.pos.x, t = __game.GAME.t; await play(4, () => false, { line: 'none' }); const o = [document.getElementById('firstNightStop').textContent, Math.abs(__game.P.pos.x - a), __game.GAME.t - t, !document.getElementById('firstLapTrace').hasAttribute('hidden')]; window.__noPress = false; return o; }); };
      const g = await wait('gap'); assert.ok(/跳び移る/.test(g[0]) && g[1] < .01 && g[2] < .01 && g[3], '止まって待つ・飛ぶ線が出る ' + g); const l = await wait('line'); assert.ok(/輪が出た/.test(l[0]) && l[1] < .01 && l[2] < .01, '入口で待つ ' + l);
      const go = await p.evaluate(async () => { window.__noPress = false; const took = await play(90, () => skyFirstNight.live, { line: 'none' }); return { took, holds: skyFirstNight.log.filter(l => l.hold === 'line').length, ...state() }; }); assert.ok(go.took > 0); clean(go, '押さない人'); assert.ok(go.holds >= 9, '輪ごとに止まって待つ ' + go.holds); assert.deepEqual(go.log.filter(l => l.startsWith('lap-miss')), [], '止まった所で押すだけで、外れずに最後まで'); assert.deepEqual(p.errors, []); await p.context().close(); console.log('PASS 押さない人', go.holds, JSON.stringify(go.log));
    }
    for (const [name, move, wild] of [['手がぶれる人', 'KeyW', 3], ['後ろへ倒し続ける人', 'KeyS', 0], ['スティックを離す人', null, 0]]) {   // 通しの間、行く線の上に保つ
      if (process.argv[2] && process.argv[2] === 'スマホ') continue; const p = await open('&firstNight=1'); assert.ok(await p.evaluate(() => play(100, () => skyFirstLap.step === 'line', {})) > 0, name);
      const go = await p.evaluate(async ([move, wild]) => { let n = 0, q = 11; const rnd = () => (q = q * 16807 % 2147483647) / 2147483647, k = __game.keys; const took = await play(90, () => skyFirstNight.live, { each: i => { if (i % 45 === 0) n = (rnd() - .5) * wild; __game.P.yaw += n * .02; if (skyFirstLap.riding) { k.KeyW = move === 'KeyW'; k.KeyS = move === 'KeyS'; } else k.KeyS = false; } }); k.KeyS = false; return { took, ...state() }; }, [move, wild]);
      assert.ok(go.took > 0, name); clean(go, name); assert.deepEqual(go.log.filter(l => l.startsWith('lap-miss')), [], name + ' は外れない'); assert.deepEqual(p.errors, []); await p.context().close(); console.log('PASS', name);
    }
    {   // 止まった画面のまま「本番へ」
      const p = await open('&firstNight=1'); assert.ok(await p.evaluate(() => play(80, () => skyFirstNight.frozen && skyFirstNight.log.at(-1).hold === 'gap', {})) > 0); await p.keyboard.press('Enter'); await p.evaluate(() => { for (let i = 0; i < 3; i++) __game.frameOnce(1 / 60); }); clean(await p.evaluate(() => state()), '止まった画面から本番へ'); assert.equal(await p.evaluate(() => skyFirstNight.frozen), false); await p.context().close(); console.log('PASS 止まった画面から本番へ');
    }
    for (const touch of [false, true]) {
      const p = await open('&firstNight=1', touch); assert.ok(await p.evaluate(() => play(80, () => skyFirstLap.step === 'hook', {})) > 0); const during = await p.evaluate(() => { __game.frameOnce(1 / 60); return state(); }); assert.deepEqual([during.us, during.mark[1], during.cls], [1, true, ['fl-hook']]);
      if (touch) await p.locator('#firstLapSkip').tap(); else await p.keyboard.press('Enter'); await p.evaluate(() => { __game.frameOnce(1 / 60); }); clean(await p.evaluate(() => state()), '本番へ'); assert.deepEqual(p.errors, []); await p.context().close(); console.log('PASS 本番へ', touch ? 'スマホ' : 'PC');
    }
    {
      const p = await open('&firstNight=1'); assert.ok(await p.evaluate(() => play(80, () => skyFirstLap.step === 'hook', {})) > 0); await p.evaluate(() => { __skyInternals.An('menu'); for (let i = 0; i < 6; i++) __game.frameOnce(1 / 60); }); const o = await p.evaluate(() => state()); assert.deepEqual([o.stage, o.step, o.us, o.range, o.mark, o.cls], ['off', 'off', 12, null, [false, false], []], 'ホームへ戻る ' + JSON.stringify(o)); await p.context().close(); console.log('PASS ホームへ');
    }
    {
      const p = await open('&firstNight=0'); assert.equal(await p.evaluate(() => !!window.skyFirstLap), false, '0 なら何も無い');
      const end = await p.evaluate(() => { const g = __game, c = g.P, Z = g.ZIPS[0]; for (let i = 0; i < 60 * 14 && window.skyParaglider?.holding?.(); i++) g.frameOnce(1 / 60); g.placeAt({ x: -11.4, y: 8.02, z: 11.4, yaw: Math.PI * .75 }); const out = []; for (let i = 0; i < 240; i++) { for (const e of g.zombies) e.dead = e.remove = true; if (i === 10) c.zipChoice = Z, c.jumpBuf = .15; if (i > 10 && c.state !== 'zip' && !out.length) c.jumpBuf = .15; g.frameOnce(1 / 60); if (c.state === 'zip') out.push([c.pos.x, c.pos.y]); else if (out.length) { out.push([c.pos.x, c.pos.y]); if (c.onGround) break; } } let jump = 0; for (let i = 1; i < out.length; i++) jump = Math.max(jump, Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1])); return { n: out.length, jump, last: out.at(-1) }; });
      assert.ok(end.n > 40, 'ロープに乗れた ' + JSON.stringify(end)); assert.ok(end.jump < 1, '1 歩で飛ばされない ' + JSON.stringify(end)); assert.ok(end.last[0] < -30, '着く所のそばに降りる ' + JSON.stringify(end)); await p.context().close(); console.log('PASS ロープの終わり', JSON.stringify(end));
    }
  } finally { await browser.close(); server.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
