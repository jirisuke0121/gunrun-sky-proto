// 初回カードの後の 3 つの行き先（entry-flow.js）と、負けた直後の一手（next-hint.js）を、人と同じ条件（navigator.webdriver=false）で通す。
//   node bench/entry-flow-browser.cjs [--port=23113] [--only=direct,short,exit,hint] [--shots=フォルダ]
const assert = require('node:assert/strict'), fs = require('node:fs'), { serve, launch, quiet } = require('../tools/entry/browser.cjs');
const arg = (k, d) => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=') || d;
const shots = arg('shots', ''), only = arg('only', 'direct,short,exit,hint').split(',');
(async () => {
  const server = await serve(+arg('port', 23113)), browser = await launch(); if (shots) fs.mkdirSync(shots, { recursive: true });
  const open = async (query, { touch = true, page = 'index.html', store = {} } = {}) => {
    const context = await browser.newContext({ locale: 'ja-JP', viewport: touch ? { width: 844, height: 390 } : { width: 1280, height: 720 }, hasTouch: touch, isMobile: touch });
    await context.addInitScript(() => { Object.defineProperty(navigator, 'webdriver', { get: () => false }); }); await context.addInitScript(o => { if (!sessionStorage.seeded) { sessionStorage.seeded = 1; for (const [k, v] of Object.entries(o)) localStorage.setItem(k, v); } }, store); await quiet(context);
    const p = await context.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); p.setDefaultTimeout(90000);
    p.shot = name => shots ? p.screenshot({ path: `${shots}/${name}.png` }) : null;
    await p.goto(server.url + page + '?lang=ja' + query); return p;
  };
  const press = (p, sel, touch = true) => touch ? p.locator(sel).tap() : p.locator(sel).click();
  const splash = async p => { await p.waitForFunction(() => { const b = document.getElementById('onbStart'); return b && !b.disabled; }); };
  try {
    for (const touch of only.includes('direct') ? [true, false] : []) {   // ① 直行（12/29 から、初めての人は練習の 1 周から始まるので、前の 1 行ずつの案内は ?firstNight=0 で見る）
      const p = await open((touch ? '&entry=direct' : '') + '&firstNight=0', { touch }), tag = touch ? 'touch' : 'pc'; await splash(p); await p.shot('direct-0-' + tag);
      assert.equal(await p.locator('.onb-splash-note').count(), 0);
      const url = p.url(); await press(p, '#onbStart', touch);
      await p.waitForFunction(() => __game.mode === 'play');
      assert.equal(new URL(p.url()).pathname, new URL(url).pathname, '同じページのまま');
      assert.equal(await p.evaluate(() => skyChallenge.id), 'easy');
      assert.deepEqual(await p.evaluate(() => [skyEntry.coach.text, skyEntry.coach.stage]), ['', 'air'], '機上・滑空の間は「進む」を出さない（12/24）');
      await p.waitForFunction(() => skyEntry.coach?.text && __game.GAME.t >= .5); const text = await p.evaluate(() => skyEntry.coach.text);
      assert.match(text, touch ? /左側をなぞって/ : /W A S D/); await p.waitForTimeout(300); await p.shot('direct-1-' + tag);
      await p.waitForTimeout(6000); assert.deepEqual(await p.evaluate(() => [skyEntry.coach.step, skyEntry.coach.stage]), ['move', 'mx-jx-dx-lx-gx'], '自分で動くまで「進む」のまま（滑空で進んだ分を数えない）');
      // 噛まれて押された分も数えない（12/24：立ったままの人が 4 回噛まれると消えていた）
      await p.evaluate(async () => { for (let i = 0; i < 8; i++) { __game.P.pos.x += i % 2 ? -1 : 1; await new Promise(r => setTimeout(r, 130)); } }); assert.equal(await p.evaluate(() => skyEntry.coach.step), 'move', '押されて動いた分を数えない');
      if (touch) {   // 1 行ずつ、できたら次へ
        await p.evaluate(() => { __game.frameOnce(0); });
        await p.evaluate(() => { __game.keys.KeyW = true; });
        await p.waitForFunction(() => skyEntry.coach?.step === 'jump'); assert.deepEqual(await p.evaluate(() => skyEntry.coach.done), ['move']);
      }
      assert.deepEqual(p.errors, []); await p.context().close(); console.log('direct', tag, 'ok');
    }
    for (const mode of ['short', 'exit'].filter(m => only.includes(m))) {   // ② 短い入門 ③ 今の入門を早く抜けられる形
      const p = await open('&entry=' + mode); await splash(p); await press(p, '#onbStart');
      await p.waitForURL(/canyon\.html/); assert.equal(new URL(p.url()).searchParams.get('entry'), mode);
      await p.waitForFunction(() => window.skyGuidedIntro && __game.mode === 'play' && skyControlsGuide.visible);
      assert.equal(await p.evaluate(() => document.getElementById('learnChoice').hidden), true, '選ぶ画面は出ない'); await p.shot(mode + '-1-guide');
      await press(p, '#controlsGuide .cg-ok');
      await p.waitForFunction(() => !skyGuidedIntro.trial); assert.equal(await p.evaluate(() => skyGuidedIntro.total), mode === 'short' ? 5 : 20);
      await p.waitForFunction(() => !document.getElementById('learnLeave').hidden); await p.waitForTimeout(300); await p.shot(mode + '-2-start');
      await press(p, '#learnLeave');   // いつでも本番へ
      await p.waitForURL(/index\.html\?.*learned=1/); await p.waitForFunction(() => window.__game?.mode === 'play', null, { timeout: 240000 });
      assert.equal(await p.evaluate(() => skyChallenge.id), 'easy');
      assert.deepEqual(p.errors, []); await p.context().close(); console.log(mode, 'ok');
    }
    if (only.includes('hint')) {   // 負けた直後の一手：ノーマルで早く負けたらイージーのボタン（2 回まで）、その後は言葉を 1 つだけ
      const p = await open('&paraglider=0&namegate=0', { store: { 'gunrun-onboarding-v1': '{"phase":"complete","namePrompted":true}', 'gunrun-first-run-guide-v1': '{"mission":1,"bonus":1}' } });
      await p.waitForFunction(() => window.skyStartReadiness?.ready && !document.getElementById('bStart').disabled);
      await p.evaluate(() => { const s = document.getElementById('challengeDifficulty'); s.value = 'normal'; s.dispatchEvent(new Event('change', { bubbles: true })); document.getElementById('bStart').click(); });
      const lose = async () => { await p.waitForFunction(() => __game.mode === 'play'); await p.waitForTimeout(600); await p.evaluate(() => { __game.P.life = 1; __skyInternals.c.invuln = 0; });
        await p.evaluate(() => { const g = __game, r = g.debug.renderer, old = r.render; r.render = () => {};   // 捕まるまでは描かない（ソフトで描く CI で 1 回 3 分掛かっていた）
          for (let i = 0; i < 60 * 60 && !g.GAME.over; i++) { g.P.life = Math.min(1, g.P.life); g.frameOnce(1 / 60); } r.render = old; });
        await p.waitForFunction(() => document.getElementById('unityResultCard') && !document.getElementById('unityResultCard').hidden && document.getElementById('unityResultCard').dataset.complete === 'true');
        return p.evaluate(() => ({ kind: document.getElementById('unityNextHint')?.dataset.kind, text: document.getElementById('unityNextHint')?.textContent, next: document.getElementById('unityNext') && !document.getElementById('unityNext').hidden ? document.getElementById('unityNext').textContent : null })); };
      const a = await lose(); await p.shot('hint-1'); assert.equal(a.kind, 'down'); assert.equal(a.next, 'イージーで逃げ切る');
      const fits = await p.evaluate(() => { const h = document.getElementById('unityNextHint').getBoundingClientRect(), b = document.getElementById('unityResultActions').getBoundingClientRect(); return h.height > 0 && b.bottom <= innerHeight + 1 && h.bottom < b.top && h.right <= document.getElementById('unityResultGoal').getBoundingClientRect().left; }); assert.ok(fits, 'カードに収まる');
      await press(p, '#unityRetry'); const b = await lose(); assert.equal(b.kind, 'down');
      await press(p, '#unityRetry'); const c = await lose(); await p.shot('hint-3'); assert.ok(['still', 'chain', 'dodge', 'fell'].includes(c.kind), JSON.stringify(c)); assert.equal(c.next, null);
      await p.evaluate(() => localStorage.removeItem('gunrun-next-hint-v1')); await press(p, '#unityRetry'); await lose(); await press(p, '#unityNext');
      await p.waitForFunction(() => __game.mode === 'play'); assert.equal(await p.evaluate(() => skyChallenge.id), 'easy', '押すとイージーで始まる');
      assert.deepEqual(p.errors, []); await p.context().close(); console.log('hint ok', c.kind);
    }
    console.log('entry-flow: ok');
  } finally { await browser.close(); server.stop(); }
})().catch(e => { console.error(e); process.exit(1); });
