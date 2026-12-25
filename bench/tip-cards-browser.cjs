// Tips (controlled browser checks, not a human test): the コツ screen and the one-time cards on the 2nd game-over screen.
const assert = require('node:assert/strict'), { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const port = Number(process.env.SKY_TEST_PORT || 18811), base = `http://127.0.0.1:${port}/`;
(async () => { let browser, server; try {
  server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
  browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const KEY = 'gunrun-tip-usage-v1';
  const mk = async (seed, size = { width: 844, height: 390 }) => {
    const ctx = await browser.newContext({ locale: 'ja-JP', viewport: size, hasTouch: true, isMobile: true });
    await ctx.addInitScript(s => { window.__hold = true; localStorage.setItem('gunrun-onboarding-v1', '{"phase":"complete","namePrompted":true}'); if (s) localStorage.setItem('gunrun-tip-usage-v1', s); }, seed);
    await ctx.route('https://**/*', r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0}' }));
    return ctx;
  };
  const open = async (ctx, url) => { const page = await ctx.newPage(); page.setDefaultTimeout(90000); page.errors = []; page.on('pageerror', e => page.errors.push(e.message));
    await page.goto(base + url); await page.waitForFunction(() => window.__game && window.skyStartReadiness?.ready); return page; };
  const finish = async page => { await page.evaluate(() => { __game.GAME.t = 40; __game.endGame('caught'); __game.advance(1.5); });
    await page.waitForFunction(() => document.getElementById('unityResultCard').dataset.complete === 'true'); await page.waitForTimeout(300); };
  const start = async page => { await page.click('#bStart'); await page.waitForFunction(() => __game.mode === 'play'); };
  const retry = async page => { await page.click('#unityRetry'); await page.waitForFunction(() => __game.mode === 'play'); };
  const usage = page => page.evaluate(k => JSON.parse(localStorage.getItem(k) || 'null'), KEY);
  const strip = page => page.evaluate(() => ({ visible: !document.getElementById('unityTips').hidden, cards: [...document.querySelectorAll('#unityTips .ut-card b')].map(b => b.textContent), canvases: document.querySelectorAll('.ut-canvas').length,
    retryY: Math.round(document.getElementById('unityRetry').getBoundingClientRect().y), cardH: Math.round(document.getElementById('unityResultCard').getBoundingClientRect().height),
    content: (c => [c.scrollHeight, c.clientHeight])(document.getElementById('unityResultContent')) }));

  // 1st run: nothing; 2nd run: the two top unused moves, same button position; 3rd run: never again.
  let ctx = await mk(null), page = await open(ctx, 'index.html'); await start(page); await finish(page);
  const first = await strip(page); assert.equal(first.visible, false, 'no tips after the 1st run'); assert.equal((await usage(page)).runs, 1);
  await retry(page); await finish(page);
  const second = await strip(page);
  assert.equal(second.visible, true, 'tips after the 2nd run'); assert.deepEqual(second.cards, ['かわし', '止まらず越える'], 'two cards, priority order, no reason text');
  assert.equal(second.canvases, 2); // 同じ結果画面で、カードがあってもなくてもボタンの位置は同じ（1回目とは、自己ベストの行の有無で高さが違う）。
  const plain = await page.evaluate(() => { const c = document.getElementById('unityResultCard'), y = () => [document.getElementById('unityRetry').getBoundingClientRect().y, c.getBoundingClientRect().height].map(Math.round); const h = c.style.height; c.removeAttribute('data-tips'); c.style.height = ''; document.getElementById('unityTips').hidden = true; const r = y(); document.getElementById('unityTips').hidden = false; c.dataset.tips = 'true'; c.style.height = h; return r; });
  assert.ok(Math.abs(second.retryY - plain[0]) <= 1 && Math.abs(second.cardH - plain[1]) <= 1, '"もう一度逃げる" does not move: ' + [second.retryY, second.cardH, ...plain]);
  assert.ok(second.content[0] <= second.content[1] + 1, 'the score lines are not cut off: ' + second.content);
  assert.equal((await usage(page)).shown, true);
  assert.equal(await page.locator('.ut-card').first().boundingBox().then(b => b.width > 250), true, 'cards are wide enough to read');
  await retry(page); assert.equal((await strip(page)).canvases, 0, 'demos are removed when the next run starts');
  await finish(page); const third = await strip(page); assert.equal(third.visible, false, 'shown once only'); assert.equal((await usage(page)).runs, 3);
  assert.deepEqual(page.errors, []); await ctx.close();

  // Moves already used are skipped; with only one unused move there is one card. Nothing unused: no strip.
  ctx = await mk(JSON.stringify({ runs: 1, moves: { dodge: 1, hook: 1, hang: 1, wallrun: 4, items: 1, rope: 1, zip: 1, blast: 1, jumpgun: 1, bar: 0, leap: 1, gap: 1 } })); page = await open(ctx, 'index.html'); await start(page); await finish(page);
  assert.deepEqual((await strip(page)).cards, ['鉄棒']); await ctx.close();
  ctx = await mk(JSON.stringify({ runs: 1, moves: { dodge: 1, hook: 1, hang: 1, wallrun: 1, items: 1, rope: 1, zip: 1, blast: 1, jumpgun: 1, bar: 1, leap: 1, gap: 1 } })); page = await open(ctx, 'index.html'); await start(page); await finish(page);
  assert.equal((await strip(page)).visible, false, 'a player who used everything sees no tips'); await ctx.close();

  // (12/06: the 渓谷 page no longer opens a real run - it forwards to the old town - so its "not counted" case is gone.)

  // Very short screens skip the strip and keep it for later.
  ctx = await mk(JSON.stringify({ runs: 1, moves: {} }), { width: 568, height: 320 }); page = await open(ctx, 'index.html'); await start(page); await finish(page);
  assert.equal((await strip(page)).visible, false); assert.equal((await usage(page)).shown, false, 'not marked as shown when it could not be shown'); await ctx.close();

  // コツ screen: unused moves carry an orange dot and the first unused move is selected; one demo at a time.
  ctx = await mk(JSON.stringify({ runs: 5, moves: { dodge: 2, hook: 1, wallrun: 3, rope: 1 } })); page = await open(ctx, 'index.html');
  await page.click('#homeGuide'); await page.waitForSelector('#onbTipList button');
  const dots = await page.evaluate(() => [...document.querySelectorAll('#onbTipList button')].map(b => [b.dataset.id, b.querySelector('.onb-dot').classList.contains('on')]));
  assert.deepEqual(dots, [['dodge', false], ['leap', true], ['gap', true], ['hook', false], ['items', true], ['wallrun', false], ['blast', true], ['jumpgun', true], ['zip', true], ['rope', false], ['bar', true], ['hang', true], ['big', true]]);
  assert.equal(await page.getAttribute('#onbTipList button[data-id=leap]', 'aria-current'), 'true'); assert.equal(await page.locator('#onbTipStage canvas').count(), 1);
  await page.click('#onbTipList button[data-id=bar]'); await page.waitForTimeout(500);
  assert.equal(await page.locator('#onbTipStage canvas').count(), 1); 
  // 手順は 3 つとも見え、いまの 1 つだけが光る。図は動いている（止まる瞬間があるので、離れた 2 コマで比べる）。
  assert.deepEqual(await page.evaluate(() => [document.querySelectorAll('#onbTipCap li').length, document.querySelectorAll('#onbTipCap li.on').length]), [3, 1]);
  const hash = () => page.evaluate(() => document.querySelector('#onbTipStage canvas').toDataURL().length);
  const frames = new Set(); for (let i = 0; i < 4; i++) { frames.add(await hash()); await page.waitForTimeout(700); } assert.ok(frames.size > 1, 'the diagram moves');
  // どの項目・どの言語でも、一覧・図・手順・ボタンがカードの中に収まる（スクロールなし）。
  for (const id of await page.evaluate(() => skyTips.ORDER)) { await page.click(`#onbTipList button[data-id=${id}]`);
    const over = await page.evaluate(() => { const c = document.querySelector('.onb-card'); return [c.scrollHeight - c.clientHeight, c.scrollWidth - c.clientWidth]; }); assert.ok(over[0] <= 1 && over[1] <= 1, id + ' fits: ' + over); }

  assert.equal(await page.textContent('#onbTitle'), 'コツ'); await page.click('#onbMain'); assert.equal(await page.locator('#onbTipStage canvas').count(), 0, 'the demo stops when the screen closes');
  assert.deepEqual(page.errors, []); await ctx.close();
  console.log('tip cards ok');
} finally { await browser?.close(); server?.kill(); } })().catch(e => { console.error(e); process.exit(1); });
