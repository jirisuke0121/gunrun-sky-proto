// 12/22 docs/QUALITY_PASS_2026-12-22.md: first run on Easy, the next level on the result card after a clear,
// the way out of the 入門 course, the pause menu above the blood, nothing cut on a small Thai phone.
const assert = require('node:assert/strict'), { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const port = Number(process.env.SKY_TEST_PORT || 18931), base = `http://127.0.0.1:${port}/`;
(async () => {
  let browser, server;
  try {
    server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { stdio: 'ignore' });
    for (let i = 0; i < 60; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
    browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    const open = async (url, { lang = 'ja-JP', touch = true, w = 844, h = 390, seed, hold = true } = {}) => {
      const ctx = await browser.newContext({ locale: lang, viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });
      if (hold) await ctx.addInitScript(() => { window.__hold = true; });
      if (seed) await ctx.addInitScript(seed);
      await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
      const page = await ctx.newPage(); page.setDefaultTimeout(120000); page.errors = []; page.on('pageerror', e => page.errors.push(e.message));
      await page.goto(base + url); await page.waitForFunction(() => window.__game && window.skyStartReadiness?.ready);
      return { ctx, page };
    };
    const picked = page => page.evaluate(() => [skyChallenge.selected, document.querySelector('#homeDifficulty button[aria-pressed=true]')?.dataset.difficulty || document.getElementById('challengeDifficulty').value]);

    // 1. Nobody who has never played gets Normal; a saved pick, an old record or an automated browser is left alone.
    let { ctx, page } = await open('index.html?firstLevel=1');
    assert.deepEqual(await picked(page), ['easy', 'easy'], 'no saved level and no record: Easy');
    assert.equal(await page.evaluate(() => localStorage.getItem('gunrun-challenge-difficulty-v1')), null, 'nothing is written before a start (it would look like a returning player)');
    await page.evaluate(() => document.getElementById('bStart').click()); await page.waitForFunction(() => __game.mode === 'play');
    assert.equal(await page.evaluate(() => skyChallenge.id), 'easy');
    assert.equal(await page.evaluate(() => localStorage.getItem('gunrun-challenge-difficulty-v1')), 'easy', 'remembered once a run starts');
    await ctx.close();
    for (const [name, seed, want] of [
      ['a saved Normal stays', () => localStorage.setItem('gunrun-challenge-difficulty-v1', 'normal'), 'normal'],
      ['an old record without a saved level stays on Normal', () => localStorage.setItem('gunrun-run-history-v1', JSON.stringify([{ map: 'old-town', difficulty: 'normal', reason: 'caught' }])), 'normal'],
    ]) { ({ ctx, page } = await open('index.html?firstLevel=1', { seed })); assert.equal((await picked(page))[0], want, name); await ctx.close(); }
    ({ ctx, page } = await open('index.html')); assert.equal((await picked(page))[0], 'normal', 'tests and tools keep Normal'); await ctx.close();

    // 2. After a clear the first button starts the next level; the same level stays next to it.
    const clear = async (page, id) => {
      await page.evaluate(id => { const s = document.getElementById('challengeDifficulty'); s.value = id; s.dispatchEvent(new Event('change', { bubbles: true })); document.getElementById('bStart').click(); }, id);
      await page.waitForFunction(() => __game.mode === 'play'); await finish(page, 'time');
    };
    const finish = async (page, reason) => {
      await page.evaluate(reason => { __game.GAME.t = 119.9; __game.endGame(reason); __game.debug.renderer.render = () => {}; for (let i = 0; i < 1500 && __game.mode !== 'over'; i++) __game.frameOnce(1 / 60); }, reason);
      await page.waitForFunction(() => document.getElementById('unityResultCard').dataset.complete === 'true');
    };
    const actions = page => page.evaluate(() => [...document.querySelectorAll('#unityResultActions button')].filter(b => b.checkVisibility()).map(b => b.id));
    for (const map of ['index.html', 'temple.html']) {
      ({ ctx, page } = await open(map + '?clearScene=0'));
      await clear(page, 'easy');
      assert.deepEqual(await actions(page), ['unityNext', 'unityRetry', 'unityMenu', 'unityMore'], map);
      assert.equal(await page.textContent('#unityNext'), 'ノーマルで残り60秒まで逃げる', 'the next goal is 60 s on Normal (night-steps.js)'); assert.equal(await page.evaluate(() => document.activeElement.id), 'unityNext');
      await page.click('#unityNext'); await page.waitForFunction(() => __game.mode === 'play' && __game.GAME.t < 5);
      assert.equal(await page.evaluate(() => skyChallenge.id), 'normal', 'the next run is Normal'); assert.equal(await page.evaluate(() => __game.P.life), 5);
      await finish(page, 'caught');
      // 12/23 (night-steps.js): caught at 119.9 s = past the 90 s goal for the first time, so the result says so (12/31: no second start button, both did the same thing).
      assert.deepEqual(await actions(page), ['unityRetry', 'unityMenu', 'unityMore']); assert.equal(await page.textContent('#unityResultUnlock'), '目標達成！ 次は夜明けまで');
      await page.click('#unityRetry'); await page.waitForFunction(() => __game.mode === 'play' && __game.GAME.t < 5); assert.equal(await page.evaluate(() => skyChallenge.id), 'normal');
      await finish(page, 'caught');
      assert.deepEqual(await actions(page), ['unityRetry', 'unityMenu', 'unityMore'], 'nothing to offer after being caught again');
      await page.click('#unityRetry'); await page.waitForFunction(() => __game.mode === 'play' && __game.GAME.t < 5); assert.equal(await page.evaluate(() => skyChallenge.id), 'normal');
      await finish(page, 'time');
      assert.equal(await page.textContent('#unityNext'), '次はハードに挑戦', 'Hard opened by this very clear is offered at once');
      await page.click('#unityNext'); await page.waitForFunction(() => __game.mode === 'play' && __game.GAME.t < 5); assert.equal(await page.evaluate(() => skyChallenge.id), 'hard');
      await finish(page, 'time');
      // 12/23: Extreme is still locked (one map only), so the other map's Hard is offered (difficulty-unlock.js `suggest`).
      assert.deepEqual(await actions(page), ['unityNext', 'unityRetry', 'unityMenu', 'unityMore']);
      assert.equal(await page.textContent('#unityNext'), map === 'index.html' ? '暁鐘の寺でハードに挑戦' : '旧市街でハードに挑戦');
      assert.deepEqual(page.errors, []); await ctx.close();
    }

    // 3. A small Thai phone: the result rows and the skill bar are inside the scroll area without scrolling.
    ({ ctx, page } = await open('index.html?clearScene=0', { lang: 'th-TH', w: 667, h: 375 }));
    await clear(page, 'easy'); await page.waitForTimeout(2500);
    const cut = await page.evaluate(() => { const c = document.getElementById('unityResultContent'); return c.scrollHeight - c.clientHeight; });
    assert.ok(cut <= 1, 'the result card shows everything on 667x375 (cut ' + cut + ' px)'); await ctx.close();

    // 4. The blood of a bite never covers the pause menu.
    ({ ctx, page } = await open('index.html')); await page.evaluate(() => document.getElementById('bStart').click()); await page.waitForFunction(() => __game.mode === 'play' && document.getElementById('bloodSplat'));
    const blood = () => page.evaluate(() => getComputedStyle(document.getElementById('bloodSplat')).visibility);
    assert.equal(await blood(), 'visible'); await page.evaluate(() => __game.setMode('pause')); await page.waitForTimeout(100); assert.equal(await blood(), 'hidden');
    await page.evaluate(() => __game.setMode('play')); await page.waitForTimeout(100); assert.equal(await blood(), 'visible'); await ctx.close();

    // 5. The course: no way out during the five basics, then a button (touch) and Enter (PC) into the real Easy run.
    for (const touch of [true, false]) {
      ({ ctx, page } = await open('index.html', { touch, hold: false, w: touch ? 844 : 1280, h: touch ? 390 : 720 }));
      await page.goto(base + 'canyon.html?learn=1&return=town&controlpick=0'); await page.waitForFunction(() => window.skyGuidedIntro?.choice === 'choose' && window.__game?.mode === 'play');
      const shown = () => page.evaluate(() => document.getElementById('learnLeave').checkVisibility());
      assert.equal(await shown(), false, 'hidden while the controls are chosen');
      await page.evaluate(() => skyGuidedIntro.skipTo); await page.evaluate(() => { document.querySelector('[data-learn-adopt]').click(); });
      await page.waitForFunction(() => { const g = window.skyControlsGuide; if (g?.visible) g.close?.(); for (const b of document.querySelectorAll('button')) if (b.checkVisibility() && /わかった/.test(b.textContent)) b.click(); return !skyGuidedIntro.trial; });
      assert.equal(await shown(), false, 'hidden during the basics');
      await page.evaluate(() => skyGuidedIntro.skipTo('wallrun')); await page.waitForFunction(() => document.getElementById('learnLeave').checkVisibility());
      if (touch) await page.tap('#learnLeave'); else await page.keyboard.press('Enter');
      await page.waitForURL(/index\.html\?.*learned=1.*go=1/); await page.waitForFunction(() => window.skyChallenge?.id === 'easy');
      assert.deepEqual(page.errors, []); await ctx.close();
    }
    console.log('quality pass checks passed');
  } finally { await browser?.close(); server?.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
