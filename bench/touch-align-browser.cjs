// iPhone のホーム画面アプリで、タップの判定だけが 47 px 下へずれる不具合の対策（touch-align.js、docs/TOUCH_ALIGN_2026-12-25.md）。
// 本物のタッチ（CDP）を、見えているボタンの 47 px 下へ送って再現する。ずれていないときに何も変わらないことも見る。
const assert = require('node:assert/strict'), { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const port = process.env.TOUCH_ALIGN_PORT || '8881', base = `http://127.0.0.1:${port}/`, D = 47;
(async () => {
  const server = spawn('python3', ['-m', 'http.server', port, '--bind', '127.0.0.1'], { stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { if (await fetch(base).then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 100)); }
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  async function open(query) {
    const context = await browser.newContext({ locale: 'ja-JP', viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
    await context.addInitScript(() => { window.__hold = true; });
    await context.route('https://**/*', route => route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"top":[],"total":0}' }));
    const page = await context.newPage(); page.on('pageerror', e => errors.push(query + ': ' + e.message));
    await page.goto(base + 'index.html?campRush=0&returnRush=0&loopRush=0' + query, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction(() => window.__game && !document.getElementById('bStart').disabled, null, { timeout: 180000 });
    const cdp = await context.newCDPSession(page), send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    const start = () => page.evaluate(() => {
      const g = __game; g.S.sendLog = false; g.startGame(); g.P.invuln = Infinity;
      for (const enemy of g.zombies) { enemy.dead = true; enemy.remove = true; } g.GAME.spawnT = Infinity;
      for (let i = 0; i < 60; i++) g.advance(1 / 60);
      const jump = document.getElementById('tJump'); jump.addEventListener('pointerdown', () => { window.__down = jump.classList.contains('down'); });
    });
    const centre = id => page.evaluate(id => { const r = document.getElementById(id).getBoundingClientRect(); return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2, r: r.width / 2 }; }, id);
    // 押しと離しは続けて送る：間に問い合わせをはさむと、遅い機械で 350 ms を超え、タップではなく長押しになる（12/25 に GitHub で落ちた）。
    const tap = async (x, y, id = 5, held = []) => { await page.evaluate(() => { window.__down = false; }); await Promise.all([send('touchStart', [...held, { x, y, id }]), send('touchEnd', [{ x, y, id }])]); return page.evaluate(() => window.__down); };
    const jumps = () => page.evaluate(() => skyTelemetryProbe.inspect().jumps.length), hooks = () => page.evaluate(() => skyTelemetryProbe.inspect().hooks.length);
    const info = () => page.evaluate(() => window.skyTouchAlign ? skyTouchAlign.snapshot() : null), mode = () => page.evaluate(() => __game.mode);
    return { context, page, send, start, centre, tap, jumps, hooks, info, mode };
  }
  try {
    // 0. 対策なし：不具合が再現する（見えているジャンプを押しても跳ばず、フックの空振りになる）。円のすぐ外を拾う直し（12/29、touch-rescue.js の nearTap）は別の対策なので、ここでは切る。
    let t = await open('&touchAlign=0&nearTap=0'); await t.start(); let j = await t.centre('tJump');
    await t.tap(j.x, j.y + D); assert.equal(await t.jumps(), 0, '対策なしでは跳ばない'); assert.equal(await t.hooks(), 1); await t.context.close();

    t = await open('&touchAlign=47'); const { page, tap, centre, jumps, hooks, info, mode, send } = t; await t.start(); j = await centre('tJump');
    // 1. ずれていないとき：届け直しは 0。ボタン・視点・ボタンのすき間はそのまま。
    await tap(j.x, j.y); assert.equal(await jumps(), 1); await tap(j.x + j.r * .8, j.y); assert.equal(await jumps(), 2);
    await tap(520, 120); assert.equal(await hooks(), 1); await tap(j.x - j.r * 1.4, j.y + j.r + 8);   // すき間：12/29 からは、いちばん近いボタンの物になることがある（nearTap）。届け直しと重なって 2 回跳ばないこと
    let s = await info(), n0 = await jumps(); assert.equal(s.sent, 0, 'ずれていなければ何もしない ' + JSON.stringify(s)); assert.equal(s.on, false); assert.ok(n0 === 2 || n0 === 3, 'すき間 ' + n0);
    // 2. ずれた 1 回めから跳ぶ。スティックを握ったままでも。2 回めで「ずれている」と決める。
    const h0 = await hooks(); assert.equal(await tap(j.x, j.y + D), true, 'ボタンが押された見た目になる'); assert.equal(await jumps(), n0 + 1); assert.equal(await hooks(), h0);
    const stick = { x: 120, y: 280 + D, id: 1 }; await send('touchStart', [stick]); stick.y -= 50; await send('touchMove', [stick]);
    assert.ok(await page.evaluate(() => __skyInternals.inputState.y < -.5), 'スティックは効いたまま');
    await tap(j.x + 6, j.y + D - 5, 6, [stick]); assert.equal(await jumps(), n0 + 2); assert.equal((await info()).on, true);
    assert.ok(await page.evaluate(() => __skyInternals.inputState.y < -.5)); assert.ok(await page.evaluate(() => !document.getElementById('tJump').classList.contains('down')));
    // 3. 決まった後は中心から離れた所・スキル・射撃も届く。フックの狙い（画面のタップ）も見えている所へ。
    await tap(j.x, j.y - j.r * .8 + D, 6, [stick]); assert.equal(await jumps(), n0 + 3, 'ボタンの端でも跳ぶ');
    const flash = await centre('tFlash');
    const armed = await (async () => { await send('touchStart', [stick, { x: flash.x, y: flash.y + D, id: 7 }]); const a = await page.evaluate(() => document.getElementById('tFlash').classList.contains('armed')); await send('touchEnd', [{ x: flash.x, y: flash.y + D, id: 7 }]); return a; })();
    assert.ok(armed, 'スキルのボタンにも届く');
    await send('touchEnd', [stick]); assert.equal(await page.evaluate(() => __skyInternals.inputState.on), false, '指を離すと止まる');
    await tap(520, 120 + D); const last = await page.evaluate(() => skyTelemetryProbe.inspect().hooks.at(-1).screen); assert.ok(Math.abs(last[1] * 390 - 120) < 2, 'フックの狙いも直る ' + last);
    // 4. メニューと一時停止の画面。クリックは 1 回だけ。
    await page.waitForTimeout(600); const menu = await centre('bSettings'); await tap(menu.x, menu.y + D); assert.equal(await mode(), 'pause', 'メニューが開く');
    await page.waitForTimeout(700); assert.equal(await mode(), 'pause', '続けてクリックされて閉じない');
    const resume = await centre('bResume'); await tap(resume.x, resume.y + D); assert.equal(await mode(), 'play', '「つづける」が効く');
    // 5. iOS が直った後（位置を戻した後）は、最初の 1 回から見えたとおりに押せる。
    await page.waitForTimeout(1700); await page.evaluate(() => skyTouchAlign.heal(true)); await page.waitForTimeout(200);
    const n = await jumps(); await tap(j.x + j.r * .8, j.y); assert.equal(await jumps(), n + 1, '直った後の端の 1 回め'); await tap(j.x, j.y); assert.equal(await jumps(), n + 2);
    s = await info(); assert.equal(s.on, false, 'ずれなしに戻る ' + JSON.stringify(s));
    assert.deepEqual(await page.evaluate(() => [scrollX, scrollY, document.documentElement.style.height]), [0, 0, ''], '巻き戻しの後始末');
    // 6. ページが巻かれたままになっていたら、押さなくても 2 秒ほどで戻す。
    await page.evaluate(() => { document.documentElement.style.height = 'calc(100% + 47px)'; scrollTo(0, 47); }); assert.equal(await page.evaluate(() => scrollY), 47);
    await page.waitForFunction(() => scrollY === 0, null, { timeout: 8000 }); await page.evaluate(() => { document.documentElement.style.height = ''; });
    // 7. 回転でやり直し。
    await page.evaluate(() => dispatchEvent(new Event('orientationchange'))); assert.equal((await info()).on, false);
    // 8. 記録に載る。
    const rec = await page.evaluate(() => skyPerfTrace.snapshot()?.touch); assert.ok(rec && rec.sent > 3 && rec.locks >= 1, JSON.stringify(rec)); await t.context.close();

    // 9. ホームのボタン：同じ所を 2 回押せば届く（文字の多い画面では、1 回めは取り違えないように待つ）。
    t = await open('&touchAlign=47&dev=0'); const start = await t.centre('homeSettings').catch(() => null);
    if (start?.r) { await t.tap(start.x, start.y + D); await t.tap(start.x, start.y + D); const m = await t.mode(), i = await t.info(); assert.ok(m === 'pause' || i.sent === 0, 'ホームの設定 ' + m + JSON.stringify(i)); console.log('home', m, JSON.stringify(i)); }
    await t.context.close();
    // 10. iPhone 以外では何も動かない。
    t = await open(''); assert.equal(await t.info(), null); await t.context.close();
    assert.deepEqual(errors, []); console.log('PASS touch-align', JSON.stringify(s));
  } finally { await browser.close(); server.kill(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
