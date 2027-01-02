// 練習と技の案内が、ほかの画面と重ならない・主人公が消えたまま止まらない（docs/GUIDE_BUGS_2027-01-02.md）。node bench/guide-overlap-browser.cjs
//   ① 時計を止めて待つ画面では、無敵の点滅の「消えている側」で止まっても、主人公が見える  ② 練習中・本番の待ち・初めての技で止まった所でメニューを開くと、案内が残らず「最初から」が押せる → 戻れば、また出る
//   ③ 予告（⚠）が出ている間は「追手を撒いた」・壁走り・ジップの文が出ない  ④ スマホ：下の通知とフックの残り秒が重ならない
const assert = require('node:assert/strict'), { serve, launch, quiet } = require('../tools/entry/browser.cjs');
(async () => {
  const server = await serve(23271), browser = await launch();
  const open = async touch => {
    const context = await browser.newContext({ locale: 'ja-JP', viewport: touch ? { width: 844, height: 390 } : { width: 1280, height: 720 }, hasTouch: touch, isMobile: touch }); await quiet(context);
    await context.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
    const p = await context.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); p.setDefaultTimeout(150000);
    await p.goto(server.url + 'index.html?lang=ja'); await p.waitForFunction(() => { const b = document.getElementById('onbStart'); return b && !b.disabled; });
    await p.evaluate(() => {
      __game.debug.renderer.render = () => {}; window.__hold = true; const g = __game, c = g.P; let n = 0;
      window.press = code => { for (const t of ['keydown', 'keyup']) document.body.dispatchEvent(new KeyboardEvent(t, { code, key: code === 'Space' ? ' ' : code, bubbles: true })); };
      window.step = () => g.frameOnce(skyTimeScale(1 / 60) / 60);
      window.go = async (sec, until) => { for (let i = 0; i < sec * 60; i++) { if (until?.()) return true; step(); if (++n % 2) await new Promise(r => requestAnimationFrame(r)); } return !until; };
      window.seen = id => { const e = document.getElementById(id); return !!e && e.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true }) && e.getBoundingClientRect().width > 0; };
      window.guides = () => ['firstNightSay', 'firstNightStop', 'firstNightDemo', 'firstLapMark', 'firstLapSkip', 'stopGuide', 'stopGuideTrace', 'firstRunGuide', 'turnWay', 'controlNudge', 'hookMiss', 'shakeMoment'].filter(seen).concat(document.getElementById('firstLapTrace')?.checkVisibility({ checkVisibilityCSS: true }) ? ['firstLapTrace'] : []);
      const W = [[-8.4, -6.6], [-7.5, -4.2], [-7.6, .4], [-7.6, 4.6], [-8.4, 11.4], [-2.8, 8.2], [2.7, 8], [9.8, 12.4], [9.8, 5.6], [3.8, 5.8]]; let at = 0, railed = false;
      // 練習の屋上を回る人（bench/first-night-default-browser.cjs と同じ道）。1 周では、溝の前まで走る
      window.walk = async (sec, until) => { for (let i = 0; i < sec * 60; i++) { if (until()) { g.keys.KeyW = false; return true; } const F = skyFirstNight, lap = F.stage === 'lap', to = lap ? [-10.4, c.pos.z > 4.6 ? 2.5 : -2] : W[at];
        if (!lap && Math.hypot(to[0] - c.pos.x, to[1] - c.pos.z) < 1.6) at = at + 1 < W.length ? at + 1 : 6; const w = Math.atan2(-(to[0] - c.pos.x), -(to[1] - c.pos.z)), d = Math.atan2(Math.sin(w - c.yaw), Math.cos(w - c.yaw)); if (!F.frozen) { c.yaw += Math.max(-.08, Math.min(.08, d * .15)); if (skyFollowCamera.touchDevice && skyFollowCamera.view) skyFollowCamera.view.yaw = c.yaw; } g.keys.KeyW = F.stage !== 'air';
        if (F.stage === 'run' && F.turn === 1 && c.pos.z > -6.75 && c.pos.z < -6.2 && c.pos.x < -6 && !railed) { railed = true; press('Space'); } if (!lap && (F.frozen || F.slowing) && i % 24 === 0) press('Space'); step(); if (i % 2) await new Promise(r => requestAnimationFrame(r)); } g.keys.KeyW = false; return false; };
    });
    await (touch ? p.locator('#onbStart').tap() : p.locator('#onbStart').click()); await p.waitForFunction(() => __game.mode === 'play'); return p;
  };
  // メニューを開く → 案内が無く、3 つのボタンが押せる → つづける → 前と同じ案内が戻る
  const menu = async (p, name, touch) => {
    await p.evaluate(() => { for (const k in __game.keys) __game.keys[k] = false; }); const before = await p.evaluate(() => guides()); assert.ok(before.length, name + '：案内が出ている');
    await p.evaluate(() => __skyInternals.An('pause')); await p.waitForFunction(() => document.documentElement.classList.contains('has-pause')); await p.waitForTimeout(400); await p.evaluate(() => { for (let i = 0; i < 3; i++) step(); });
    const o = await p.evaluate(() => ({ left: guides(), blocked: [...document.querySelectorAll('#ovPause .row:first-child button')].filter(b => b.checkVisibility()).filter(b => { const r = b.getBoundingClientRect(), e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !(e === b || b.contains(e)); }).map(b => b.textContent), buttons: document.querySelectorAll('#ovPause .row:first-child button').length }));
    assert.deepEqual([o.left, o.blocked], [[], []], `${name}：メニューの上に案内が残らない ${JSON.stringify(o)}`); assert.ok(o.buttons >= 3);
    await p.evaluate(() => { __skyInternals.An('play'); step(); }); const after = await p.evaluate(() => guides()); assert.deepEqual(after.filter(g => g !== 'firstNightSay'), before.filter(g => g !== 'firstRunGuide'), name + '：戻ると、同じ案内が出る'); if (before.includes('firstRunGuide')) assert.ok(after.includes('firstNightSay'), name + '：カードの代わりの 1 行'); console.log('PASS メニュー', touch ? 'スマホ' : 'PC', name, before.join());
  };
  try {
    for (const touch of [true, false]) {
      const p = await open(touch);
      assert.ok(await p.evaluate(() => walk(60, () => skyFirstNight.stage === 'lap' && skyFirstNight.frozen))); await menu(p, '溝で止まった所', touch);
      await p.evaluate(async () => { press('Enter'); await go(1, () => skyFirstNight.waiting); }); assert.ok(await p.evaluate(() => skyFirstNight.waiting)); await p.waitForFunction(() => skyFirstRunGuide.visible); await p.evaluate(() => go(2)); await menu(p, '本番の待ち', touch);
      // ① 点滅：動いている間は消える側があり、止まった画面では無い
      const blink = await p.evaluate(async () => { const c = __game.P, I = __skyInternals, out = { run: 0, held: 0, n: 0, wait: 0 }; for (let i = 0; i < 30; i++) { c.invuln = I.ceRef() + 1; if (skyBite.blinkOff) out.wait++; await new Promise(r => requestAnimationFrame(r)); }
        __game.keys.KeyW = true; await go(2, () => !skyFirstNight.waiting); __game.keys.KeyW = false; skyFirstRunGuide.dismiss?.(); for (let i = 0; i < 600 && out.run < 12; i++) { c.life = 8; for (const z of __game.zombies) z.pos.set(300, 0, 300); if (skyStopGuide.held) press({ jump: 'Space', slide: 'KeyE', mark: 'KeyQ' }[skyStopGuide.held.press]); c.invuln = I.ceRef() + 1; step(); if (skyBite.blinkOff) { out.run++; const S = skyStopGuide, was = S.held; S.held = { press: 'jump', name: 'move:bar', first: null, at: 0 }; if (skyBite.blinkOff) out.held++; S.held = was; out.n++; } } return out; });
      console.log('点滅', JSON.stringify(blink)); assert.ok(blink.run > 5, '走っている間は点滅する'); assert.deepEqual([blink.wait, blink.held], [0, 0], '止まった画面では消えない');
      // ③ 予告と同じ場所の文
      const over = await p.evaluate(async () => { const a = document.getElementById('alert'), calm = () => { __game.P.life = 8; __game.P.invuln = 0; for (const z of __game.zombies) z.pos.set(300, 0, 300); }; calm(); const html = document.documentElement; html.classList.remove('sky-stop', 'sky-ease');
        const clear = skyShakeMoment.show({ escapes: 1 }), shown = !document.getElementById('shakeMoment').hidden; a.textContent = '⚠ 群れが来る'; a.classList.add('on'); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); const hid = !seen('shakeMoment'), goal = (e => e && getComputedStyle(e).visibility)(document.getElementById('nightGoal')), again = skyShakeMoment.show({ escapes: 1 }), ids = ['wallrunGuide', 'hint', 'escapeRouteHint', 'blastHint'].filter(id => { const e = document.getElementById(id); return e && getComputedStyle(e).visibility !== 'hidden'; }); a.classList.remove('on'); await new Promise(r => requestAnimationFrame(r)); return { clear, shown, hid, goal, again, ids, back: getComputedStyle(document.getElementById('hint')).visibility }; });
      console.log('予告', JSON.stringify(over)); assert.deepEqual(over, { clear: true, shown: true, hid: true, goal: touch ? 'hidden' : 'visible', again: false, ids: [], back: 'visible' });
      if (touch) { const chip = await p.evaluate(() => { const I = __skyInternals; __game.P.hookCD = 4; step(); const t = document.getElementById('toast'), vis = () => getComputedStyle(document.getElementById('catchBox')).visibility; t.classList.remove('on'); const quiet = [vis(), seen('catchBox')]; I.rn?.('つかまれた'); t.classList.add('on'); const both = vis(); t.classList.remove('on'); return { quiet, both }; }); console.log('通知', JSON.stringify(chip)); assert.deepEqual(chip, { quiet: ['visible', true], both: 'hidden' }); }
      assert.deepEqual(p.errors, []); await p.context().close();
    }
    console.log('guide-overlap: ok');
  } finally { await browser.close(); server.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
