// 救済の回数（free-hook.js）は 1 ランに 2 回。12/06 まではポーズ→再開（プレイ以外の画面からプレイへ戻る）で 2 回に戻っていた。
// 旧市街・寺で、本物のボタンで確かめる：使って 1 回 → ポーズ→再開で 1 回のまま → 地図を開いて閉じて 1 回のまま
// → ポーズ→最初から で 2 回 → 使って 1 回 → 結果画面の「もう一度」の処理で 2 回。
const assert = require('node:assert/strict'), { spawn } = require('node:child_process'), { chromium } = require('playwright');
const { revealHomeControl } = require('./home-controls.cjs');
const PORT = 8806;
(async () => {
  const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { if (await fetch(`http://127.0.0.1:${PORT}/`).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const run = async file => {
    const context = await browser.newContext({ locale: 'ja-JP', viewport: { width: 1280, height: 720 } });
    await context.addInitScript(() => { window.__hold = true; });
    await context.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
    const page = await context.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message)); page.setDefaultTimeout(240000);
    await page.goto(`http://127.0.0.1:${PORT}/${file}?challengeDebug=1`);
    await page.waitForFunction(() => window.__game && window.skyRescue);
    const level = page.locator('[data-difficulty=normal]').first(); await revealHomeControl(page, level); await level.click(); await page.locator('#bStart').click();
    await page.waitForFunction(() => __game.mode === 'play');
    // 追手を消して進め、救済を 1 回使う（行き先のある床を経路の点から探す）。
    const use = () => page.evaluate(() => {
      const g = __game, s = __skyInternals, c = g.P, R = window.skyRescue, dt = 1 / 60;
      for (const z of g.zombies) { s.ue.remove(z.m.root); if (z.pool) s.ue.remove(z.pool); } g.zombies.length = 0; g.GAME.spawnT = g.GAME.surgeT = 1e9;
      const before = R.charges;
      for (const n of g.NAV.nodes) { if (n.y > .5) continue;
        c.state = 'normal'; c.hook = null; c.vel.set(0, 0, 0); g.placeAt({ x: n.x, y: n.y + .02, z: n.z, yaw: 0 });
        for (let i = 0; i < 6; i++) { c.invuln = 1e9; g.advance(dt); } R.step();
        if (R.activate()) { for (let i = 0; i < 240; i++) { c.invuln = 1e9; g.advance(dt); R.step(); } return { before, after: R.charges }; } }
      return { before, after: R.charges, none: true };
    });
    const charges = () => page.evaluate(() => { window.skyRescue.step(); return window.skyRescue.charges; });
    const frames = n => page.evaluate(n => { for (let i = 0; i < n; i++) { __game.P.invuln = 1e9; __game.advance(1 / 60); window.skyRescue.step(); } }, n);
    const out = { file };
    out.start = await charges();
    const u1 = await use(); out.used = u1;
    await page.keyboard.press('Escape'); await page.waitForFunction(() => __game.mode === 'pause'); await charges();
    await page.locator('#bResume').click(); await page.waitForFunction(() => __game.mode === 'play'); await frames(30);
    out.afterResume = await charges();
    const map = await page.evaluate(() => !!document.getElementById('skyMapDialog'));
    if (map) { await page.keyboard.press('KeyM'); await page.waitForTimeout(200); await charges(); await page.keyboard.press('Escape'); await page.waitForTimeout(200);
      if (await page.evaluate(() => __game.mode) !== 'play') { const resume = page.locator('#bResume'); if (await resume.isVisible()) await resume.click(); }
      await page.waitForFunction(() => __game.mode === 'play'); await frames(30); out.afterMap = await charges(); }
    await page.keyboard.press('Escape'); await page.waitForFunction(() => __game.mode === 'pause');
    await page.locator('#bRestart').click(); await page.waitForFunction(() => __game.mode === 'play'); await frames(30);
    out.afterRestart = await charges();
    out.used2 = await use();
    // 結果画面の「もう一度」（#bRetry）は「最初から」と同じ処理を呼ぶ。力尽きる場面を作らず、ボタンの処理を直接押す。
    await page.evaluate(() => document.getElementById('bRetry').click()); await page.waitForFunction(() => __game.mode === 'play'); await frames(30);
    out.afterRetry = await charges();
    out.errors = errors; await context.close(); return out;
  };
  try {
    for (const file of ['index.html', 'temple.html']) {
      const r = await run(file); const tag = file + ' ' + JSON.stringify(r);
      assert.equal(r.start, 2, `ランの始めは 2 回 ${tag}`);
      assert.ok(!r.used.none && r.used.after === 1, `救済を 1 回使える ${tag}`);
      assert.equal(r.afterResume, 1, `ポーズ→再開で回数が戻らない ${tag}`);
      if ('afterMap' in r) assert.equal(r.afterMap, 1, `地図を開いて閉じても回数が戻らない ${tag}`);
      assert.equal(r.afterRestart, 2, `ポーズ→最初から で 2 回に戻る ${tag}`);
      assert.ok(!r.used2.none && r.used2.after === 1, `最初からのあとも使える ${tag}`);
      assert.equal(r.afterRetry, 2, `「もう一度」で 2 回に戻る ${tag}`);
      assert.deepEqual(r.errors, [], `ページのエラーが無い ${tag}`);
      console.log('PASS rescue charges', file, JSON.stringify({ resume: r.afterResume, map: r.afterMap, restart: r.afterRestart, retry: r.afterRetry }));
    }
  } finally { await browser.close(); server.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
