// 12/27 docs/HOME_PLACES_2026-12-27.md：ホームの絵と場所の名前が、選んだ難易度の場所になる・まわりの画面の直し。
// 難易度で場所が変わるのは人の画面だけ（自動操作のブラウザは ?climb=1）なので、navigator.webdriver を false にして開く。
const assert = require('node:assert/strict'); const { chromium } = require('playwright');
(async () => {
  const base = await require('../tools/qa-server.cjs')(18951);
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const open = async ({ url = 'index.html', w = 844, h = 390, seed = {}, human = true, lang = 'ja-JP' } = {}) => {
    const ctx = await browser.newContext({ locale: lang, viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
    await ctx.addInitScript(({ seed, human }) => {
      window.__hold = true; if (human) Object.defineProperty(navigator, 'webdriver', { get: () => false });
      if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); for (const [k, v] of Object.entries(seed)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); }
    }, { seed, human });
    await ctx.route(u => !u.href.startsWith(base), r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"top":[],"total":0,"ok":true}' }));
    const page = await ctx.newPage(); page.setDefaultTimeout(180000); page.errors = []; page.on('pageerror', e => page.errors.push(e.message));
    return { ctx, page };
  };
  const ready = async (page, url = 'index.html') => { await page.goto(base + url); await page.waitForFunction(() => window.__game && window.skyStartReadiness?.ready); };
  const known = { 'gunrun-onboarding-v1': { phase: 'complete' }, 'gunrun-name': 'てすと', 'gunrun-first-run-guide-v1': { mission: 1, bonus: 1 } };
  const skills = extra => ({ 'gunrun-skill-tree-v1': { sp: 0, earned: 40, runs: 5, best: 120, seeded: true, owned: {}, told: { firstBuy: 1 }, ...extra } });
  const all = { 'gunrun-difficulty-clears-v1': { 'old-town': { hard: 1 }, temple: { hard: 1 } }, 'gunrun-difficulty-unlock-v1': { hard: 1, extreme: 1 } };
  const level = id => document.querySelector(`#homeDifficulty button[data-difficulty=${id}]`).click();
  const shown = () => { const layers = document.querySelectorAll('.home-scene>i'), top = layers[layers.length - 1]; return { name: document.querySelector('.home-place').checkVisibility() ? document.querySelector('.home-place').textContent : '', picture: (top || document.querySelector('.home-scene')).style.backgroundImage.match(/lobby\/([\w-]+)\.webp/)[1], layers: layers.length }; };
  const settled = (page, picture) => page.waitForFunction(p => { const l = document.querySelectorAll('.home-scene>i'); return l.length === 1 && !l[0].className && l[0].style.backgroundImage.includes(p); }, picture);

  // 1. どの難易度を選んでも、その場所の絵と名前。開いた直後の読み込みの 1 枚も、保存した難易度の場所
  let { ctx, page } = await open({ seed: { ...known, ...skills(), ...all, 'gunrun-challenge-difficulty-v1': 'easy' } });
  await page.goto(base + 'index.html', { waitUntil: 'commit' });
  await page.waitForFunction(() => document.querySelector('#skyBoot .sb-pic') || window.__game);
  const boot = await page.evaluate(() => document.querySelector('#skyBoot .sb-pic')?.style.backgroundImage || null); if (boot) assert.match(boot, /place-sea/);
  await page.waitForFunction(() => window.__game && window.skyStartReadiness?.ready);
  for (const [id, name, picture] of [['easy', '港町', 'place-sea'], ['normal', '密林', 'place-ruins'], ['hard', '雲の城', 'old-town-chase'], ['extreme', '星空', 'place-stars'], ['easy', '港町', 'place-sea']]) {
    await page.evaluate(level, id); await settled(page, picture); assert.deepEqual(await page.evaluate(shown), { name, picture, layers: 1 }, id);
  }
  // 続けて押しても、最後に選んだ場所で止まる
  await page.evaluate(() => { for (const id of ['normal', 'hard', 'extreme', 'normal']) document.querySelector(`#homeDifficulty button[data-difficulty=${id}]`).click(); });
  await settled(page, 'place-ruins'); assert.equal((await page.evaluate(shown)).name, '密林');
  assert.equal(await page.textContent('#bStart'), 'スタート');
  assert.equal(await page.evaluate(() => document.getElementById('bestLine').checkVisibility()), false, 'no best score yet: no line about it');
  // 設定：始める前は 0 点の内訳を出さない・項目は名前と説明
  await page.click('#homeSettings'); assert.equal(await page.textContent('#ovPause h2'), '設定');
  assert.equal(await page.evaluate(() => { document.getElementById('pauseTab_rules').click(); return document.getElementById('unityScorePause').checkVisibility(); }), false);
  assert.equal(await page.evaluate(() => { document.getElementById('pauseTab_controls').click(); const box = document.getElementById('aimAutoOption'), input = document.getElementById('t_aimAuto'); return box.querySelector('label').textContent.trim() + input.checked + box.contains(input); }), 'オートエイムtruetrue');
  await page.click('#bResume');
  // クレジット：開いた瞬間に「閉じる」が見えている
  await page.click('#homeCredits'); const close = await page.locator('#creditsClose').boundingBox(); assert.ok(close.y >= 0 && close.y + close.height <= 390); await page.click('#creditsClose');
  assert.equal(await page.evaluate(() => document.getElementById('creditsDialog').hidden), true);
  assert.deepEqual(page.errors, []); await ctx.close();

  // 2. 鍵つきの難易度を押しても、絵は変わらない
  ({ ctx, page } = await open({ seed: { ...known, ...skills(), 'gunrun-challenge-difficulty-v1': 'normal' } })); await ready(page); await settled(page, 'place-ruins');
  await page.evaluate(level, 'extreme'); await page.waitForTimeout(800); assert.equal((await page.evaluate(shown)).picture, 'place-ruins'); await ctx.close();

  // 3. 景色を選んだ端末は、その景色（名前は出さない）・自動操作のブラウザは前のまま城
  ({ ctx, page } = await open({ seed: { ...known, ...skills(), 'gunrun-scenery-v1': 'sea', 'gunrun-challenge-difficulty-v1': 'normal' } })); await ready(page); await settled(page, 'place-sea'); assert.equal((await page.evaluate(shown)).name, ''); await ctx.close();
  ({ ctx, page } = await open({ human: false, seed: { ...known, 'gunrun-challenge-difficulty-v1': 'easy' } })); await ready(page); assert.deepEqual(await page.evaluate(shown), { name: '', picture: 'old-town-chase', layers: 0 }); await ctx.close();

  // 4. 「スキルを解放できる」のボタンで、そのままスキルの画面が開く
  ({ ctx, page } = await open({ seed: { ...known, ...skills({ sp: 14, told: {} }), 'gunrun-challenge-difficulty-v1': 'normal' } })); await ready(page);
  await page.waitForSelector('#firstRunGuide .fg-ok'); assert.equal(await page.textContent('.fg-ok'), 'スキルを選ぶ'); await page.click('.fg-ok');
  assert.equal(await page.evaluate(() => document.getElementById('skillDialog').checkVisibility() && !document.getElementById('firstRunGuide')), true); await ctx.close();

  // 5. 縦持ち・小さい画面でも、コツの図・説明・「閉じる」が枠の中（前は図が 844 px の窓の高さで決まり、縦持ちで「閉じる」が枠の外だった）
  for (const [w, h, lang] of [[390, 844, 'ja-JP'], [844, 390, 'ja-JP'], [667, 375, 'en-US'], [640, 320, 'th-TH']]) {
    ({ ctx, page } = await open({ w, h, lang, seed: { ...known, ...skills(), 'gunrun-challenge-difficulty-v1': 'normal' } })); await ready(page);
    await page.evaluate(() => document.getElementById('homeGuide').click()); await page.waitForTimeout(500);
    const r = await page.evaluate(() => { const box = document.querySelector('.onb-card').getBoundingClientRect(), frame = document.getElementById('app').getBoundingClientRect(), canvas = document.querySelector('.onb-tip-canvas').getBoundingClientRect();
      const inside = el => { const a = el.getBoundingClientRect(); return a.height > 0 && a.bottom <= Math.min(box.bottom, frame.bottom) + 1 && a.right <= box.right + 1; };
      return { steps: [...document.querySelectorAll('.onb-tip-steps li')].every(inside), buttons: [...document.querySelectorAll('#onboarding footer button')].filter(b => b.checkVisibility()).every(inside), ratio: canvas.width / canvas.height }; });
    assert.ok(r.steps && r.buttons, `tips inside the frame ${w}x${h} ${lang} ${JSON.stringify(r)}`); assert.ok(Math.abs(r.ratio - 380 / 180) < .03, `not squashed ${w}x${h} ${r.ratio}`);
    await ctx.close();
  }
  // 6. 1 回遊んでホームへ戻ると、開き直さなくても新しいベスト得点が出る（前は開き直すまで古いまま）
  ({ ctx, page } = await open({ seed: { ...known, ...skills(), 'gunrun-challenge-difficulty-v1': 'normal' } })); await ready(page, 'index.html?paraglider=0&clearScene=0');
  await page.evaluate(() => document.getElementById('bStart').click()); await page.waitForFunction(() => __game.mode === 'play');
  await page.evaluate(() => { __game.GAME.t = 58; __game.endGame('caught'); __game.debug.renderer.render = () => {}; for (let i = 0; i < 1500 && __game.mode !== 'over'; i++) __game.frameOnce(1 / 60); });
  await page.waitForFunction(() => document.getElementById('unityResultCard').dataset.complete === 'true');
  await page.evaluate(() => document.getElementById('unityMenu').click()); await page.waitForFunction(() => !document.getElementById('ovStart').hidden && /\d/.test(document.getElementById('bestLine').textContent));
  assert.equal(await page.evaluate(() => document.getElementById('bestLine').checkVisibility()), true); assert.deepEqual(page.errors, []); await ctx.close();
  await browser.close(); console.log('home places ok'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
