// A ranked start needs a nickname from the fifth recorded run on (2026-12-25; it was the second, and 「もう一度」 after the very first
// result opened a form with no way past it). The name that is asked for is already in the box: one tap goes on.
const assert = require('node:assert/strict'), { spawn } = require('node:child_process');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const port = Number(process.env.SKY_TEST_PORT || 18933), base = `http://127.0.0.1:${port}/`;
(async () => {
  const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const open = async (seed, query = '?namegate=1', phone = false) => {
    const ctx = await browser.newContext(phone ? { locale: 'ja-JP', viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } : { locale: 'ja-JP', viewport: { width: 1280, height: 720 } });
    await ctx.addInitScript(([seed]) => { window.__hold = true; for (const [k, v] of Object.entries(seed)) if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [seed]);
    await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0}' }));
    const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message)); page.setDefaultTimeout(90000);
    await page.goto(base + 'index.html' + query); await page.waitForFunction(() => window.__game && window.skyStartReadiness?.ready);
    await page.locator('#homeDifficulty [data-difficulty="normal"]').first().click();
    return { ctx, page, errors };
  };
  const runs = n => JSON.stringify(Array.from({ length: n }, (_, i) => ({ clientRunId: 'r' + i, at: '2026-11-27T00:00:00Z', map: 'old-town', difficulty: 'normal', reason: 'caught', t: 30, score: 300, state: 'saved' })));
  const played = runs(4);
  const dialog = page => page.locator('#onboarding');

  { // 1. First real run: no name, no earlier recorded run -> starts straight away.
    const { ctx, page, errors } = await open({ 'gunrun-onboarding-v1': JSON.stringify({ phase: 'complete' }) });
    await page.locator('#bStart').click(); await page.waitForFunction(() => __game.mode === 'play');
    assert.equal(await dialog(page).isHidden(), true, 'first real run is not asked for a name'); assert.equal(errors.length, 0, errors.join('\n')); await ctx.close(); console.log('PASS first real run starts without a name');
  }
  for (const n of [1, 3]) { // 1b. The second and the fourth start: still no form in the way (from the home, and 「もう一度」 on the result).
    const { ctx, page, errors } = await open({ 'gunrun-onboarding-v1': JSON.stringify({ phase: 'complete' }), 'gunrun-run-history-v1': runs(n) });
    await page.locator('#bStart').click(); await page.waitForFunction(() => __game.mode === 'play'); assert.equal(await dialog(page).isHidden(), true);
    await page.evaluate(() => { __game.GAME.t = 30; __game.endGame('caught'); __game.advance(1.5); }); await page.waitForFunction(() => document.getElementById('unityResultCard').dataset.complete === 'true');
    // the run just played counts as well (on 127.0.0.1 it is kept as "excluded", so put it in as a recorded one)
    await page.evaluate(rows => localStorage.setItem('gunrun-run-history-v1', rows), runs(n === 3 ? 3 : 2));
    await page.locator('#unityRetry').click(); await page.waitForFunction(() => __game.mode === 'play' && __game.GAME.t < 5); assert.equal(await dialog(page).isHidden(), true, `run ${n + 2} starts without a name`);
    assert.equal(errors.length, 0, errors.join('\n')); await ctx.close(); console.log(`PASS start ${n + 1} and the retry after it need no name`);
  }
  { // 2. Four recorded runs, still no name -> the start is held back by a required dialog (no way to skip), with a name ready in the box.
    const { ctx, page, errors } = await open({ 'gunrun-onboarding-v1': JSON.stringify({ phase: 'complete', namePrompted: true }), 'gunrun-run-history-v1': played });
    await page.locator('#bStart').click();
    await dialog(page).waitFor({ state: 'visible' });
    assert.notEqual(await page.evaluate(() => __game.mode), 'play', 'the run did not start');
    assert.equal(await page.locator('#onbMain').isHidden(), true, 'no "later" button'); assert.equal(await page.locator('#onbIntro').isHidden(), true);
    assert.match(await page.locator('#onboarding .onb-lead[data-for=need]').innerText(), /ニックネームを決めてください/);
    assert.match(await page.locator('#onbName').inputValue(), /^RUNNER\d{4}$/, 'a name is ready'); assert.equal(await page.locator('#onbSave').innerText(), 'この名前で始める');
    assert.doesNotMatch(await page.locator('#onboarding').innerText(), /空欄のまま/, 'does not say that it can stay empty');
    await page.keyboard.press('Escape'); assert.equal(await dialog(page).isVisible(), true, 'Escape does not skip');
    await page.locator('#onbName').fill(''); await page.locator('#onbSave').click(); assert.match(await page.locator('#onbError').innerText(), /名前を入力/);
    await page.locator('#onbName').fill('x'); await page.locator('#onbSave').click(); assert.ok((await page.locator('#onbError').innerText()).length, 'one letter is refused');
    await page.locator('#onbName').fill('Runner_9'); await page.locator('#onbSave').click();
    await page.waitForFunction(() => __game.mode === 'play'); assert.equal(await page.evaluate(() => localStorage.getItem('gunrun-name')), 'RUNNER_9');
    assert.equal(await dialog(page).isHidden(), true); assert.equal(errors.length, 0, errors.join('\n')); await ctx.close(); console.log('PASS fifth run needs a name, then starts');
  }
  { // 2b. A phone: one tap goes on, the same name is offered every time, and the keyboard is not called up (the button has the focus, not the box).
    const { ctx, page, errors } = await open({ 'gunrun-onboarding-v1': JSON.stringify({ phase: 'complete', namePrompted: true }), 'gunrun-run-history-v1': played }, '?namegate=1', true);
    await page.locator('#bStart').tap(); await dialog(page).waitFor({ state: 'visible' });
    const name = await page.locator('#onbName').inputValue(); assert.equal(await page.evaluate(() => document.activeElement?.id), 'onbSave'); assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('gunrun-onboarding-v1')).suggested), name);
    const box = await page.locator('#onboarding .onb-card').boundingBox(); assert.ok(box.y >= 0 && box.y + box.height <= 390, 'the card fits a phone');
    await page.locator('#onbSave').tap(); await page.waitForFunction(() => __game.mode === 'play'); assert.equal(await page.evaluate(() => localStorage.getItem('gunrun-name')), name);
    assert.equal(errors.length, 0, errors.join('\n')); await ctx.close(); console.log('PASS one tap on a phone');
  }
  { // 3. Named players, and the name chip / コツ dialogs, behave as before.
    const { ctx, page } = await open({ 'gunrun-name': 'HELLO', 'gunrun-run-history-v1': played });
    await page.locator('#bStart').click(); await page.waitForFunction(() => __game.mode === 'play'); assert.equal(await dialog(page).isHidden(), true); await ctx.close();
    const again = await open({ 'gunrun-run-history-v1': played, 'gunrun-onboarding-v1': JSON.stringify({ phase: 'complete', namePrompted: true }) });
    await again.page.evaluate(() => skyOnboarding.open('name'));
    assert.equal(await again.page.locator('#onbMain').isVisible(), true, 'the name chip keeps its "later" button'); assert.equal(await again.page.locator('#onbName').inputValue(), '', 'opened by the player: an empty box to type into'); assert.equal(await again.page.locator('#onbSave').innerText(), '保存する'); await again.ctx.close(); console.log('PASS named players and the name chip are unchanged');
  }
  { // 4. Automated browsers (the other bench scripts) are not gated unless asked.
    const { ctx, page } = await open({ 'gunrun-run-history-v1': played }, '');
    await page.locator('#bStart').click(); await page.waitForFunction(() => __game.mode === 'play'); await ctx.close(); console.log('PASS automated browsers are not gated by default');
  }
  await browser.close(); server.kill();
})().catch(e => { console.error(e); process.exit(1); });
