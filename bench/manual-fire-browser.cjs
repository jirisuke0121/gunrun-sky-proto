// 手動射撃（manual-fire-option.js）。node bench/manual-fire-browser.cjs [dir] [port]
//   PC：マウス視点で選ぶと自動射撃が止まり、操作タブに項目が出る／自動カメラに切り替えると自動射撃に戻り項目が消える。
//   スマホ：FPS操作で選ぶと右下の射撃ボタンが出て、押すと1発撃てる／かんたん操作では出ない。
//   入門コース：項目は出ず、保存していても自動射撃のまま。
const {chromium} = require('playwright'), {spawn} = require('node:child_process'), path = require('node:path'), assert = require('node:assert/strict');
const dir = process.argv[2] || path.resolve(__dirname, '..'), port = process.argv[3] || '18881';
(async () => {
  const server = spawn('python3', ['-m', 'http.server', port, '--bind', '127.0.0.1'], {stdio: 'ignore', cwd: dir});
  await new Promise(r => setTimeout(r, 1000));
  const browser = await chromium.launch({headless: true, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-compositing', '--in-process-gpu']});
  const open = async (url, {touch = false, manual = true} = {}) => {
    const ctx = await browser.newContext(touch ? {viewport: {width: 844, height: 390}, hasTouch: true, isMobile: true} : {viewport: {width: 800, height: 450}});
    await ctx.addInitScript(manual => {
      window.__hold = true;
      try { localStorage.setItem('gunrun-render-quality-v1', 'minimum'); localStorage.setItem('gunrun-challenge-difficulty-v1', 'normal');
        if (manual) localStorage.setItem('gunrun-manual-fire-v1', '1'); } catch {}
    }, manual);
    await ctx.route('https://**/*', r => r.fulfill({status: 200, contentType: 'application/json', body: '{"top":[],"total":0}'}));
    const page = await ctx.newPage(), errors = [];
    page.setDefaultTimeout(150000); page.on('pageerror', e => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${port}/${url}`);
    await page.waitForFunction(() => window.__game && window.skyManualFire && window.skyFollowCamera);
    return {ctx, page, errors};
  };
  const state = page => page.evaluate(() => ({autoFire: __game.S.autoFire, active: skyManualFire.active, hidden: skyManualFire.box.hidden,
    cls: document.documentElement.classList.contains('manual-fire'), fire: (() => { const b = document.getElementById('tFire'); return b ? {hidden: b.hidden, manual: b.classList.contains('manual-fire-button')} : null; })(),
    mode: skyFollowCamera.mode, inPause: !!skyManualFire.box.closest('#ovPause')}));
  const tick = page => page.evaluate(() => { skyManualFire.apply(); });
  try {
    // PC
    {
      const {ctx, page, errors} = await open('index.html');
      await page.evaluate(() => skyFollowCamera.setMode('before'));
      await page.waitForFunction(() => window.skyStartReadiness?.ready);
      await page.locator('#bStart').click();
      await page.waitForFunction(() => __game.mode === 'play');
      await tick(page);
      let s = await state(page);
      assert.equal(s.autoFire, false, 'PC mouse view: auto-fire stops'); assert.equal(s.active, true); assert.equal(s.hidden, false); assert.equal(s.cls, true);
      assert.ok(!s.fire || s.fire.hidden, 'PC: no on-screen fire button');
      await page.evaluate(() => skyFollowCamera.setMode('after')); await tick(page);
      s = await state(page);
      assert.equal(s.autoFire, true, 'PC auto camera: back to auto-fire'); assert.equal(s.hidden, true); assert.equal(s.active, false);
      const snap = await page.evaluate(() => skyAutoFireGate.snapshot().manual);
      assert.equal(snap, false);
      await page.evaluate(() => skyFollowCamera.setMode('before')); await tick(page);
      assert.equal(await page.evaluate(() => skyAutoFireGate.snapshot().manual), true, 'record says manual');
      assert.deepEqual(errors, []); console.log('PC ok'); await ctx.close();
    }
    // PC, not chosen: auto-fire stays
    {
      const {ctx, page, errors} = await open('index.html', {manual: false});
      await page.evaluate(() => skyFollowCamera.setMode('before')); await tick(page);
      const s = await state(page);
      assert.equal(s.autoFire, true); assert.equal(s.hidden, false, 'option offered'); assert.equal(s.active, false);
      await page.evaluate(() => { const i = skyManualFire.input; i.checked = true; i.dispatchEvent(new Event('change')); });
      assert.equal((await state(page)).autoFire, false, 'checking the box stops auto-fire');
      assert.equal(await page.evaluate(() => localStorage.getItem('gunrun-manual-fire-v1')), '1');
      // コツ：選べる操作の人だけ一覧の最後に「手動で撃つ」。デモが描ける
      await page.evaluate(() => skyOnboarding.open('again'));
      let list = await page.evaluate(() => [...document.querySelectorAll('#onbTipList button')].map(b => b.dataset.id));
      assert.equal(list.at(-1), 'manual', 'tips list ends with manual: ' + list);
      await page.evaluate(() => document.querySelector('#onbTipList button[data-id="manual"]').click());
      await page.waitForFunction(() => /手動|Fire|左クリック|操作設定/.test(document.getElementById('onbTipCap').textContent));
      await page.evaluate(() => skyFollowCamera.setMode('after')); await tick(page);
      await page.evaluate(() => skyOnboarding.open('again'));
      list = await page.evaluate(() => [...document.querySelectorAll('#onbTipList button')].map(b => b.dataset.id));
      assert.ok(!list.includes('manual'), 'easy controls: no manual tip');
      await page.evaluate(() => skyFollowCamera.setMode('before')); await tick(page);
      // 結果画面の1回だけのコツ：5回目以降・まだ自動・予備まで尽きたとき
      const due = await page.evaluate(() => {
        const i = skyManualFire.input; i.checked = false; i.dispatchEvent(new Event('change'));
        localStorage.setItem('gunrun-tip-usage-v1', JSON.stringify({ runs: 6, moves: { wallrun: 1, items: 1, rope: 1, zip: 1, blast: 1, jumpgun: 1, bar: 1 }, shown: true }));
        const real = skyAutoFireGate.snapshot; skyAutoFireGate.snapshot = () => ({ ...real(), firstEmpty: 70 });
        const a = skyTipUsage.afterRun({}), b = skyTipUsage.afterRun({});
        skyAutoFireGate.snapshot = real; return [a, b];
      });
      assert.deepEqual(due, [['manual'], []], 'manual tip once after running dry');
      assert.deepEqual(errors, []); console.log('PC toggle + tips ok'); await ctx.close();
    }
    // Phone
    {
      const {ctx, page, errors} = await open('index.html', {touch: true});
      await page.evaluate(() => skyFollowCamera.setMode('before'));
      await page.waitForFunction(() => window.skyStartReadiness?.ready);
      await page.evaluate(() => document.getElementById('bStart').click());
      await page.waitForFunction(() => __game.mode === 'play');
      await page.evaluate(() => { __game.P.invuln = 1e9; for (let i = 0; i < 70; i++) __game.advance(.05); });   // 開幕の滑空を抜ける
      await tick(page);
      let s = await state(page);
      assert.equal(s.autoFire, false); assert.deepEqual(s.fire, {hidden: false, manual: true}, 'phone FPS: fire button shown');
      const shot = await page.evaluate(() => {
        const g = window.__skyInternals, before = __game.stats.shots, b = document.getElementById('tFire');
        g.Et.fireCD = 0; g.Et.reloadT = 0; g.Et.ammo = Math.max(1, g.Et.ammo); g.c.state = 'normal';
        const r = b.getBoundingClientRect(), o = {bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, isPrimary: true};
        b.dispatchEvent(new PointerEvent('pointerdown', o));
        for (let i = 0; i < 4; i++) __game.advance(.05);
        b.dispatchEvent(new PointerEvent('pointerup', o));
        return __game.stats.shots - before;
      });
      assert.ok(shot >= 1, `fire button shoots (${shot})`);
      await page.evaluate(() => skyFollowCamera.setMode('after')); await tick(page);
      s = await state(page);
      assert.equal(s.autoFire, true); assert.equal(s.fire.hidden, true, 'easy controls: no fire button'); assert.equal(s.hidden, true);
      assert.deepEqual(errors, []); console.log('phone ok'); await ctx.close();
    }
    // Guided course: never manual
    {
      const {ctx, page, errors} = await open('canyon.html?learn=1');
      await page.evaluate(() => skyFollowCamera.setMode('before')); await tick(page);
      const s = await state(page);
      assert.equal(s.autoFire, true, 'guided: auto-fire'); assert.equal(s.hidden, true); assert.equal(s.active, false);
      assert.deepEqual(errors, []); console.log('guided ok'); await ctx.close();
    }
  } finally { await browser.close(); server.kill(); }
  console.log('manual-fire: ok');
})().catch(e => { console.error(e); process.exit(1); });
